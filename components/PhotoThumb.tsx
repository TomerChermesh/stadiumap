import React, { useEffect, useState } from 'react';
import { ImageOff } from 'lucide-react';
import { VisitPhoto } from '../shared/visitedStadiums';
import { photoUrl, PhotoSize } from '../services/photoStore';

/** The URL of a stored photo; undefined while loading, null when it isn't on this device. */
export const usePhotoUrl = (photo: VisitPhoto | null, size: PhotoSize) => {
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    if (!photo) return;
    let live = true;
    setUrl(undefined);
    photoUrl(photo, size).then((u) => live && setUrl(u));
    return () => {
      live = false;
    };
  }, [photo?.id, photo?.cloud, size]);
  return url;
};

interface PhotoThumbProps {
  photo: VisitPhoto;
  alt: string;
  className?: string;
  onClick?: () => void;
}

/** A square crop of a visit photo. Photos kept on another device show a quiet placeholder. */
export const PhotoThumb: React.FC<PhotoThumbProps> = ({ photo, alt, className = '', onClick }) => {
  const url = usePhotoUrl(photo, 'thumb');
  const [failed, setFailed] = useState(false);
  const missing = url === null || failed;

  const inner = missing ? (
    <span className="w-full h-full flex items-center justify-center text-slate-600" title="This photo is on another device">
      <ImageOff className="w-5 h-5" aria-hidden />
    </span>
  ) : url ? (
    <img src={url} alt={alt} className="w-full h-full object-cover" loading="lazy" onError={() => setFailed(true)} />
  ) : (
    <span className="block w-full h-full animate-pulse bg-slate-800" />
  );

  const base = `relative block overflow-hidden rounded-lg bg-slate-800/80 ${className}`;
  return onClick ? (
    <button type="button" onClick={onClick} className={`${base} focus-visible:outline-2 focus-visible:outline-emerald-400`} aria-label={alt}>
      {inner}
    </button>
  ) : (
    <span className={base}>{inner}</span>
  );
};
