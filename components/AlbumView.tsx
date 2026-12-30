import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ImagePlus, Images, X } from 'lucide-react';
import { VisitedStadium } from '../shared/visitedStadiums';
import { formatVisitDate } from '../services/dates';
import { PhotoThumb } from './PhotoThumb';
import { PhotoViewer, ViewerItem } from './PhotoViewer';

interface AlbumViewProps {
  isOpen: boolean;
  onClose: () => void;
  visited: VisitedStadium[];
  onAddPhotos: () => void;
  onOpenStadium: (stadiumId: string) => void;
  onDeletePhoto: (stadiumId: string, entryId: string, photoId: string) => void;
}

interface AlbumSection {
  key: string;
  stadiumId: string;
  entryId: string;
  title: string;
  date?: string;
  match?: string;
  items: (ViewerItem & { stadiumId: string; entryId: string })[];
}

/** Every visit photo, newest visit first. */
export const AlbumView: React.FC<AlbumViewProps> = ({ isOpen, onClose, visited, onAddPhotos, onOpenStadium, onDeletePhoto }) => {
  const [viewerAt, setViewerAt] = useState<number | null>(null);

  const sections = useMemo<AlbumSection[]>(() => {
    const list: AlbumSection[] = [];
    for (const stadium of visited) {
      const title = stadium.commonName || stadium.name;
      for (const entry of stadium.log ?? []) {
        if (!entry.photos?.length) continue;
        list.push({
          key: `${stadium.id}:${entry.id}`,
          stadiumId: stadium.id,
          entryId: entry.id,
          title,
          date: entry.date,
          match: entry.match,
          items: entry.photos.map((photo) => ({
            photo,
            stadiumName: title,
            date: entry.date,
            match: entry.match,
            stadiumId: stadium.id,
            entryId: entry.id,
          })),
        });
      }
    }
    return list.sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''));
  }, [visited]);

  const flat = useMemo(() => sections.flatMap((s) => s.items), [sections]);
  const stadiumCount = new Set(sections.map((s) => s.stadiumId)).size;

  useEffect(() => {
    if (!isOpen) {
      setViewerAt(null);
      return;
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && viewerAt === null && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, viewerAt]);

  if (!isOpen) return null;

  let offset = 0;
  return (
    <div role="dialog" aria-modal="true" aria-labelledby="album-title" className="fixed inset-0 z-2000 bg-slate-950 flex flex-col">
      <div className="shrink-0 px-4 sm:px-6 pt-[max(0.875rem,env(safe-area-inset-top))] pb-3 border-b border-slate-800">
        <div className="max-w-5xl mx-auto flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <h2 id="album-title" className="text-xl font-bold text-white leading-tight">
            Album
          </h2>
          <p className="text-sm text-slate-400 truncate">
            {flat.length
              ? `${flat.length} ${flat.length === 1 ? 'photo' : 'photos'} from ${stadiumCount} ${stadiumCount === 1 ? 'stadium' : 'stadiums'}`
              : 'Your match-day photos'}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddPhotos}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold"
        >
          <ImagePlus className="w-4 h-4" />
          Add photos
        </button>
        <button type="button" onClick={onClose} className="p-2 rounded-full text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Close album">
          <X className="w-5 h-5" />
        </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-4 sm:px-6 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {sections.length === 0 ? (
          <div className="max-w-sm mx-auto text-center pt-[12vh]">
            <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-slate-800 flex items-center justify-center text-emerald-400">
              <Images className="w-7 h-7" aria-hidden />
            </div>
            <h3 className="text-lg font-semibold text-white">No photos yet</h3>
            <p className="text-slate-400 mt-1.5 leading-relaxed">
              Add photos from match days. Each one is dated and put at its stadium, and new grounds go into your passport.
            </p>
            <button
              type="button"
              onClick={onAddPhotos}
              className="mt-5 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold"
            >
              <ImagePlus className="w-5 h-5" />
              Choose photos
            </button>
          </div>
        ) : (
          <div className="max-w-5xl mx-auto space-y-6">
            {sections.map((section) => {
              const start = offset;
              offset += section.items.length;
              return (
                <section key={section.key} data-testid="album-section">
                  <button
                    type="button"
                    onClick={() => {
                      onOpenStadium(section.stadiumId);
                      onClose();
                    }}
                    className="group flex items-center gap-1 text-left mb-2 max-w-full"
                  >
                    <span className="min-w-0">
                      <span className="block text-white font-semibold truncate group-hover:text-emerald-300">{section.title}</span>
                      <span className="block text-sm text-slate-400 truncate">
                        {[section.date ? formatVisitDate(section.date) : 'No date', section.match].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-500 shrink-0" />
                  </button>
                  <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-1.5">
                    {section.items.map((item, i) => (
                      <PhotoThumb
                        key={item.photo.id}
                        photo={item.photo}
                        alt={`${section.title} photo ${i + 1}`}
                        className="aspect-square w-full"
                        onClick={() => setViewerAt(start + i)}
                      />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>

      {viewerAt !== null && (
        <PhotoViewer
          items={flat}
          startIndex={viewerAt}
          onClose={() => setViewerAt(null)}
          onDelete={(item) => {
            const target = flat.find((f) => f.photo.id === item.photo.id);
            if (target) onDeletePhoto(target.stadiumId, target.entryId, target.photo.id);
          }}
        />
      )}
    </div>
  );
};
