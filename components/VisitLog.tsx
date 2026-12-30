import React, { useState } from 'react';
import { CalendarPlus, ImagePlus, Pencil, Trash2 } from 'lucide-react';
import { VisitedStadium, VisitEntry, visitsOf } from '../shared/visitedStadiums';
import { formatVisitDate, todayIso } from '../services/dates';
import { PhotoThumb } from './PhotoThumb';
import { PhotoViewer, ViewerItem } from './PhotoViewer';

interface VisitLogProps {
  entry: VisitedStadium;
  stadiumName: string;
  onAddPhotos: () => void;
  onAddDated: (date: string, match: string) => void;
  onUpdate: (entry: VisitEntry) => void;
  onRemove: (entryId: string, uncount: boolean) => void;
  onDeletePhoto: (entryId: string, photoId: string) => void;
}

/** A stadium's dated visits and their photos, in the stadium card. */
export const VisitLog: React.FC<VisitLogProps> = ({ entry, stadiumName, onAddPhotos, onAddDated, onUpdate, onRemove, onDeletePhoto }) => {
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [draftDate, setDraftDate] = useState('');
  const [draftMatch, setDraftMatch] = useState('');
  const [viewer, setViewer] = useState<{ items: (ViewerItem & { entryId: string })[]; at: number } | null>(null);

  const log = entry.log ?? [];
  const total = visitsOf(entry);
  const undated = total - log.length;

  const startEdit = (e: VisitEntry) => {
    setAdding(false);
    setEditing(e.id);
    setDraftDate(e.date ?? '');
    setDraftMatch(e.match ?? '');
  };
  const startAdd = () => {
    setEditing(null);
    setAdding(true);
    setDraftDate('');
    setDraftMatch('');
  };

  const fieldClass = 'bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-200 px-2.5 py-2 min-w-0';
  const editor = (onSave: () => void, onCancel: () => void) => (
    <div className="mt-2 grid gap-2">
      <div className="grid grid-cols-[auto_1fr] gap-2">
        <input
          type="date"
          max={todayIso()}
          value={draftDate}
          onChange={(e) => setDraftDate(e.target.value)}
          className={`${fieldClass} scheme-dark`}
          aria-label="Date of the visit"
        />
        <input
          type="text"
          value={draftMatch}
          maxLength={120}
          onChange={(e) => setDraftMatch(e.target.value)}
          placeholder="Match, e.g. Barça 3-1 Real Madrid"
          className={fieldClass}
          aria-label="Match"
        />
      </div>
      <div className="flex justify-end gap-2">
        <button type="button" onClick={onCancel} className="px-3 py-1.5 text-sm font-semibold text-slate-300 hover:text-white">
          Cancel
        </button>
        <button type="button" onClick={onSave} className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-sm font-semibold">
          Save
        </button>
      </div>
    </div>
  );

  return (
    <div className="mb-6" data-testid="visit-log">
      <div className="flex items-center justify-between gap-2 mb-2">
        <h3 className="text-sm font-semibold text-slate-300">Your visits</h3>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={startAdd}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-slate-300 hover:text-white hover:bg-slate-800"
          >
            <CalendarPlus className="w-3.5 h-3.5" />
            Add a date
          </button>
          <button
            type="button"
            onClick={onAddPhotos}
            className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-semibold text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10"
          >
            <ImagePlus className="w-3.5 h-3.5" />
            Add photos
          </button>
        </div>
      </div>

      {adding && (
        <div className="rounded-xl border border-slate-700 bg-slate-800/40 p-3 mb-2">
          <div className="text-sm text-slate-300">
            {undated > 0
              ? `Dates one of the ${undated} ${undated === 1 ? 'visit' : 'visits'} you counted`
              : 'Adds a new visit'}
          </div>
          {editor(
            () => {
              if (!draftDate) return;
              onAddDated(draftDate, draftMatch.trim());
              setAdding(false);
            },
            () => setAdding(false)
          )}
        </div>
      )}

      {log.length === 0 && !adding ? (
        <p className="text-sm text-slate-500 rounded-xl border border-dashed border-slate-800 px-3 py-3">
          Add the date of a visit or photos from it. They show up here and in your album.
        </p>
      ) : (
        <ul className="space-y-2">
          {log.map((e) => {
            const photos = e.photos ?? [];
            const items = photos.map((photo) => ({ photo, stadiumName, date: e.date, match: e.match, entryId: e.id }));
            return (
              <li key={e.id} className="rounded-xl border border-slate-800 bg-slate-950/50 p-3">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-white">{e.date ? formatVisitDate(e.date) : 'No date'}</div>
                    {e.match && <div className="text-sm text-slate-400 truncate">{e.match}</div>}
                  </div>
                  <button type="button" onClick={() => startEdit(e)} className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800" aria-label="Edit visit">
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const text = photos.length
                        ? `Remove this visit and its ${photos.length} ${photos.length === 1 ? 'photo' : 'photos'}?`
                        : 'Remove this visit?';
                      if (window.confirm(text)) onRemove(e.id, total > 1);
                    }}
                    className="p-1.5 rounded-md text-slate-400 hover:text-red-400 hover:bg-slate-800"
                    aria-label="Remove visit"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
                {photos.length > 0 && (
                  <div className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                    {photos.map((p, i) => (
                      <PhotoThumb
                        key={p.id}
                        photo={p}
                        alt={`${stadiumName} photo ${i + 1}`}
                        className="w-16 h-16 shrink-0"
                        onClick={() => setViewer({ items, at: i })}
                      />
                    ))}
                  </div>
                )}
                {editing === e.id &&
                  editor(
                    () => {
                      onUpdate({
                        id: e.id,
                        ...(draftDate ? { date: draftDate } : {}),
                        ...(draftMatch.trim() ? { match: draftMatch.trim() } : {}),
                        ...(photos.length ? { photos } : {}),
                      });
                      setEditing(null);
                    },
                    () => setEditing(null)
                  )}
              </li>
            );
          })}
          {undated > 0 && log.length > 0 && (
            <li className="text-xs text-slate-500 px-1">
              + {undated} more {undated === 1 ? 'visit' : 'visits'} with no date
            </li>
          )}
        </ul>
      )}

      {viewer && (
        <PhotoViewer
          items={viewer.items}
          startIndex={viewer.at}
          onClose={() => setViewer(null)}
          onDelete={(item) => {
            const target = viewer.items.find((x) => x.photo.id === item.photo.id);
            if (!target) return;
            onDeletePhoto(target.entryId, target.photo.id);
            setViewer((v) => (v ? { ...v, items: v.items.filter((x) => x.photo.id !== item.photo.id) } : v));
          }}
        />
      )}
    </div>
  );
};
