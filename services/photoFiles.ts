import { Coordinates } from "../types";

export interface PhotoMeta {
  /** YYYY-MM-DD in the camera's local time */
  date?: string;
  /** YYYY-MM-DDTHH:mm in the camera's local time */
  takenAt?: string;
  coords?: Coordinates;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** exifr turns EXIF times into Dates in this browser's zone, keeping the camera's wall-clock fields. */
const localStamp = (d: Date) =>
  `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;

const validCoords = (lat: unknown, lng: unknown): Coordinates | undefined =>
  typeof lat === "number" &&
  typeof lng === "number" &&
  Number.isFinite(lat) &&
  Number.isFinite(lng) &&
  Math.abs(lat) <= 90 &&
  Math.abs(lng) <= 180 &&
  !(lat === 0 && lng === 0)
    ? { lat, lng }
    : undefined;

/** Date and place from a photo's EXIF. Phones often strip the place when a browser uploads it. */
export const readPhotoMeta = async (file: Blob): Promise<PhotoMeta> => {
  try {
    // Metadata sits at the start of a JPEG; read a slice first, the whole file if that finds nothing
    const head = await file.slice(0, 512 * 1024).arrayBuffer();
    const options = {
      gps: true,
      tiff: true,
      exif: true,
      pick: ["DateTimeOriginal", "CreateDate", "DateTimeDigitized", "latitude", "longitude", "GPSLatitude", "GPSLongitude"],
    };
    // Loaded on first use, so the map doesn't wait for it
    const { default: exifr } = await import("exifr");
    let tags = await exifr.parse(head, options).catch(() => undefined);
    if (!tags && file.size > head.byteLength) tags = await exifr.parse(await file.arrayBuffer(), options).catch(() => undefined);
    if (!tags) return {};
    const when: unknown = tags.DateTimeOriginal ?? tags.CreateDate ?? tags.DateTimeDigitized;
    const takenAt = when instanceof Date && !Number.isNaN(when.getTime()) ? localStamp(when) : undefined;
    return {
      takenAt,
      date: takenAt?.slice(0, 10),
      coords: validCoords(tags.latitude, tags.longitude),
    };
  } catch {
    return {};
  }
};

export interface ResizedPhoto {
  full: Blob;
  thumb: Blob;
  width: number;
  height: number;
}

const FULL_EDGE = 1600;
const THUMB_EDGE = 420;

const toJpeg = (canvas: HTMLCanvasElement, quality: number) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("encode_failed"))), "image/jpeg", quality)
  );

const draw = (source: CanvasImageSource, w: number, h: number, edge: number) => {
  const scale = Math.min(1, edge / Math.max(w, h));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(w * scale));
  canvas.height = Math.max(1, Math.round(h * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no_canvas");
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
};

/** Opens an image file. Some browsers (Safari with HEIC) only decode it through an <img>. */
const decode = async (file: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; done: () => void }> => {
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { source: bitmap, width: bitmap.width, height: bitmap.height, done: () => bitmap.close() };
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.decoding = "async";
      img.src = url;
      await img.decode();
      if (!img.naturalWidth) throw new Error("decode_failed");
      return { source: img, width: img.naturalWidth, height: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
};

/** Shrinks a photo for storage (and strips its metadata, location included). Throws if the browser can't open it. */
export const resizePhoto = async (file: Blob): Promise<ResizedPhoto> => {
  const image = await decode(file);
  try {
    const fullCanvas = draw(image.source, image.width, image.height, FULL_EDGE);
    const thumbCanvas = draw(fullCanvas, fullCanvas.width, fullCanvas.height, THUMB_EDGE);
    const [full, thumb] = await Promise.all([toJpeg(fullCanvas, 0.84), toJpeg(thumbCanvas, 0.8)]);
    return { full, thumb, width: fullCanvas.width, height: fullCanvas.height };
  } finally {
    image.done();
  }
};

/** A small JPEG as base64, for asking the AI where a photo was taken. */
export const photoForAi = async (thumbSource: Blob): Promise<string> => {
  const image = await decode(thumbSource);
  try {
    const canvas = draw(image.source, image.width, image.height, 640);
    const blob = await toJpeg(canvas, 0.75);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    return btoa(binary);
  } finally {
    image.done();
  }
};
