import { VisitPhoto } from "../shared/visitedStadiums";

/**
 * Visit photos live in this browser (IndexedDB). For accounts with cloud photos on,
 * they are also uploaded, so they show up on other devices.
 */

const DB_NAME = "stadiumap-photos";
const STORE = "photos";

export type PhotoSize = "full" | "thumb";

interface StoredPhoto {
  id: string;
  full: Blob;
  thumb: Blob;
}

let dbPromise: Promise<IDBDatabase> | null = null;

const openDb = (): Promise<IDBDatabase> => {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE, { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        dbPromise = null;
        reject(request.error);
      };
    });
  }
  return dbPromise;
};

const tx = async <T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> => {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const request = run(db.transaction(STORE, mode).objectStore(STORE));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const saveLocalPhoto = (id: string, full: Blob, thumb: Blob) =>
  tx("readwrite", (store) => store.put({ id, full, thumb } satisfies StoredPhoto));

const readLocal = async (id: string): Promise<StoredPhoto | undefined> => {
  try {
    return await tx<StoredPhoto | undefined>("readonly", (store) => store.get(id));
  } catch {
    return undefined;
  }
};

export const deleteLocalPhoto = (id: string) => tx("readwrite", (store) => store.delete(id)).catch(() => undefined);

export const localPhotoIds = async (): Promise<string[]> => {
  try {
    return (await tx<IDBValidKey[]>("readonly", (store) => store.getAllKeys())).map(String);
  } catch {
    return [];
  }
};

// ---- cloud (accounts) ----

const cloudUrl = (id: string, size: PhotoSize) => `/api/photos/${encodeURIComponent(id)}/${size}`;

export const uploadCloudPhoto = async (id: string, size: PhotoSize, blob: Blob): Promise<void> => {
  const response = await fetch(cloudUrl(id, size), {
    method: "PUT",
    headers: { "Content-Type": "image/jpeg" },
    body: blob,
  });
  if (!response.ok) throw new Error(`upload_${response.status}`);
};

export const deleteCloudPhoto = async (id: string): Promise<void> => {
  await fetch(`/api/photos/${encodeURIComponent(id)}`, {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  }).catch(() => undefined);
};

// ---- reading, with object URLs cached per photo ----

const urlCache = new Map<string, Promise<string | null>>();

/** A URL the page can show, or null when the photo isn't on this device or in the cloud. */
export const photoUrl = (photo: VisitPhoto, size: PhotoSize): Promise<string | null> => {
  const key = `${photo.id}:${size}`;
  let pending = urlCache.get(key);
  if (!pending) {
    pending = (async () => {
      const local = await readLocal(photo.id);
      if (local) return URL.createObjectURL(local[size]);
      if (photo.cloud) return cloudUrl(photo.id, size);
      return null;
    })();
    urlCache.set(key, pending);
  }
  return pending;
};

export const forgetPhotoUrls = (id: string) => {
  for (const size of ["full", "thumb"] as const) {
    const key = `${id}:${size}`;
    const pending = urlCache.get(key);
    urlCache.delete(key);
    pending?.then((url) => url?.startsWith("blob:") && URL.revokeObjectURL(url));
  }
};

/** Removes a photo from this browser and, if it was uploaded, from the cloud. */
export const deletePhoto = async (photo: VisitPhoto) => {
  forgetPhotoUrls(photo.id);
  await deleteLocalPhoto(photo.id);
  if (photo.cloud) await deleteCloudPhoto(photo.id);
};

/** Uploads both sizes of a local photo. Returns false if it isn't stored here. */
export const uploadLocalPhoto = async (id: string): Promise<boolean> => {
  const local = await readLocal(id);
  if (!local) return false;
  await uploadCloudPhoto(id, "thumb", local.thumb);
  await uploadCloudPhoto(id, "full", local.full);
  return true;
};
