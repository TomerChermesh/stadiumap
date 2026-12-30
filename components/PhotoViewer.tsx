import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ImageOff, Trash2, X } from 'lucide-react';
import { VisitPhoto } from '../shared/visitedStadiums';
import { usePhotoUrl } from './PhotoThumb';
import { formatVisitDate } from '../services/dates';

export interface ViewerItem {
  photo: VisitPhoto;
  stadiumName: string;
  date?: string;
  match?: string;
}

interface PhotoViewerProps {
  items: ViewerItem[];
  startIndex: number;
  onClose: () => void;
  onDelete?: (item: ViewerItem) => void;
}

/** Full-screen photo with swipe, arrow keys and delete. */
export const PhotoViewer: React.FC<PhotoViewerProps> = ({ items, startIndex, onClose, onDelete }) => {
  const [index, setIndex] = useState(startIndex);
  const [touchX, setTouchX] = useState<number | null>(null);
  const item = items[Math.min(index, items.length - 1)];
  const url = usePhotoUrl(item?.photo ?? null, 'full');

  useEffect(() => {
    if (!items.length) onClose();
    else if (index >= items.length) setIndex(items.length - 1);
  }, [items.length, index, onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIndex((i) => Math.min(items.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIndex((i) => Math.max(0, i - 1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [items.length, onClose]);

  if (!item) return null;

  const nav =
    'absolute top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-slate-950/70 text-white hover:bg-slate-950 disabled:opacity-0 transition';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Photo"
      className="fixed inset-0 z-2300 bg-black flex flex-col"
      onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touchX === null) return;
        const dx = e.changedTouches[0].clientX - touchX;
        if (dx < -50) setIndex((i) => Math.min(items.length - 1, i + 1));
        if (dx > 50) setIndex((i) => Math.max(0, i - 1));
        setTouchX(null);
      }}
    >
      <div className="flex items-start gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3">
        <div className="min-w-0 flex-1">
          <div className="text-white font-semibold truncate">{item.stadiumName}</div>
          <div className="text-sm text-slate-400 truncate">
            {[item.date ? formatVisitDate(item.date) : 'No date', item.match].filter(Boolean).join(' · ')}
          </div>
        </div>
        <span className="text-sm text-slate-500 tabular-nums pt-0.5">
          {index + 1} / {items.length}
        </span>
        {onDelete && (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Delete this photo? It goes from every device.')) onDelete(item);
            }}
            className="p-2 rounded-full text-slate-300 hover:text-red-400 hover:bg-white/10"
            aria-label="Delete photo"
          >
            <Trash2 className="w-5 h-5" />
          </button>
        )}
        <button type="button" onClick={onClose} className="p-2 rounded-full text-slate-300 hover:text-white hover:bg-white/10" aria-label="Close">
          <X className="w-5 h-5" />
        </button>
      </div>
      <div className="relative flex-1 min-h-0 flex items-center justify-center px-2 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {url === null ? (
          <div className="text-center text-slate-400">
            <ImageOff className="w-8 h-8 mx-auto mb-2" aria-hidden />
            This photo is on another device.
          </div>
        ) : url ? (
          <img src={url} alt={`${item.stadiumName} photo`} className="max-w-full max-h-full object-contain rounded-lg select-none" draggable={false} />
        ) : (
          <div className="w-10 h-10 rounded-full border-2 border-slate-600 border-t-emerald-400 animate-spin" />
        )}
        <button type="button" className={`${nav} left-3 hidden sm:block`} onClick={() => setIndex((i) => i - 1)} disabled={index === 0} aria-label="Previous photo">
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          className={`${nav} right-3 hidden sm:block`}
          onClick={() => setIndex((i) => i + 1)}
          disabled={index >= items.length - 1}
          aria-label="Next photo"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
