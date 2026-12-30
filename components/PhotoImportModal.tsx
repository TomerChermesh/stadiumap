import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ImagePlus, Loader2, MapPin, Sparkles, X } from 'lucide-react';
import { Stadium } from '../types';
import { VisitedStadium, visitsOf } from '../shared/visitedStadiums';
import { defaultAction, groupPhotos, ImportAction, ImportChoice, ImportGroup } from '../shared/photoMatch';
import { discardPhotos, importPhotos, ImportProgress, ImportResult, MAX_PHOTOS_PER_IMPORT, PlacedPhoto, PlaceSource } from '../services/photoImport';
import { formatVisitDate } from '../services/dates';
import { PhotoThumb } from './PhotoThumb';
import { DateField } from './DateField';

interface PhotoImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  known: Stadium[];
  visited: VisitedStadium[];
  /** Adding photos from one stadium's card: skip placing, only read the dates */
  forStadium?: Stadium | null;
  onApply: (choices: ImportChoice[], discovered: Stadium[]) => void;
}

type Step = 'pick' | 'working' | 'review';

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const actionKey = (a: ImportAction) => (a.kind === 'attach' ? `attach:${a.entryId}` : a.kind);
const actionFromKey = (key: string): ImportAction =>
  key.startsWith('attach:') ? { kind: 'attach', entryId: key.slice(7) } : key === 'fill' ? { kind: 'fill' } : { kind: 'new' };

const SOURCE_LABEL: Record<PlaceSource, string> = {
  location: "From the photo's location",
  ai: 'Recognised from the photo. Check it',
  chosen: '',
};

export const PhotoImportModal: React.FC<PhotoImportModalProps> = ({ isOpen, onClose, known, visited, forStadium, onApply }) => {
  const [step, setStep] = useState<Step>('pick');
  const [progress, setProgress] = useState<ImportProgress | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [actions, setActions] = useState<Record<string, string>>({});
  const [excluded, setExcluded] = useState<Record<string, boolean>>({});
  const [dates, setDates] = useState<Record<string, string>>({});
  const [unplacedTarget, setUnplacedTarget] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const appliedRef = useRef(false);

  const reset = () => {
    setStep('pick');
    setProgress(null);
    setResult(null);
    setError(null);
    setActions({});
    setExcluded({});
    setDates({});
    setUnplacedTarget('');
    appliedRef.current = false;
  };

  useEffect(() => {
    if (isOpen) reset();
  }, [isOpen]);

  const close = () => {
    // Photos stored for this import but never added are removed again
    if (result && !appliedRef.current) discardPhotos(result.photos.map((p) => p.photo.id));
    onClose();
  };

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && step !== 'working' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const stadiumsById = useMemo(() => {
    const map = new Map<string, Stadium>(known.map((s) => [s.id, s]));
    result?.discovered.forEach((s) => map.set(s.id, s));
    if (forStadium) map.set(forStadium.id, forStadium);
    return map;
  }, [known, result, forStadium]);

  const visitedById = useMemo(() => new Map(visited.map((v) => [v.id, v])), [visited]);

  const placed: PlacedPhoto[] = useMemo(() => {
    if (!result) return [];
    return result.photos.map((p) =>
      !p.stadiumId && unplacedTarget ? { ...p, stadiumId: unplacedTarget, source: 'chosen' as const } : p
    );
  }, [result, unplacedTarget]);

  const groups = useMemo(() => groupPhotos(placed), [placed]);
  const unplaced = result?.photos.filter((p) => !p.stadiumId) ?? [];
  const sourceOf = (group: ImportGroup): PlaceSource | undefined =>
    placed.find((p) => p.photo.id === group.photos[0]?.id)?.source;

  const handleFiles = async (files: FileList | null) => {
    const list = files ? [...files] : [];
    if (!list.length) return;
    setStep('working');
    setError(null);
    try {
      const res = await importPhotos(list, known, setProgress, forStadium?.id);
      setResult(res);
      setStep('review');
    } catch (e) {
      console.error('Photo import failed', e);
      setError("Something went wrong while reading the photos. Your passport hasn't changed.");
      setStep('pick');
    }
  };

  const groupDate = (g: ImportGroup) => g.date ?? dates[g.key];

  const included = groups.filter((g) => !excluded[g.key]);
  const photoCount = included.reduce((n, g) => n + g.photos.length, 0);
  const newVisits = included.filter((g) => {
    const action = actions[g.key] ?? actionKey(defaultAction({ ...g, date: groupDate(g) }, visitedById.get(g.stadiumId)));
    return action === 'new';
  }).length;

  const apply = () => {
    const choices: ImportChoice[] = included.map((g) => {
      const group = { ...g, date: groupDate(g) };
      const key = actions[g.key] ?? actionKey(defaultAction(group, visitedById.get(g.stadiumId)));
      return { group, action: actionFromKey(key) };
    });
    const kept = new Set(included.flatMap((g) => g.photos.map((p) => p.id)));
    discardPhotos((result?.photos ?? []).map((p) => p.photo.id).filter((id) => !kept.has(id)));
    const usedStadiums = new Set(included.map((g) => g.stadiumId));
    appliedRef.current = true;
    onApply(choices, (result?.discovered ?? []).filter((s) => usedStadiums.has(s.id)));
    onClose();
  };

  if (!isOpen) return null;

  const optionsFor = (g: ImportGroup) => {
    const existing = visitedById.get(g.stadiumId);
    const firstVisit = !existing && groups.filter((x) => x.stadiumId === g.stadiumId).length === 1;
    const opts: { key: string; label: string }[] = [{ key: 'new', label: firstVisit ? 'Your first visit' : 'A new visit' }];
    if (existing) {
      const log = existing.log ?? [];
      if (visitsOf(existing) > log.length) {
        opts.push({ key: 'fill', label: 'One of the visits you already counted' });
      }
      log.forEach((e) =>
        opts.push({
          key: `attach:${e.id}`,
          label: `Add to your visit ${e.date ? `on ${formatVisitDate(e.date)}` : 'with no date'}`,
        })
      );
    }
    return opts;
  };

  const sortedVisited = [...visited].sort((a, b) => a.name.localeCompare(b.name));
  const pct = progress && progress.total ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="fixed inset-0 z-2100 flex items-end sm:items-center justify-center bg-black/70 sm:p-4" onClick={() => step !== 'working' && close()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-title"
        className="bg-slate-900 border border-slate-700 w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col max-h-[calc(100dvh-env(safe-area-inset-top)-1.5rem)] pb-[env(safe-area-inset-bottom)] sm:pb-0"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative px-5 sm:px-6 py-4 border-b border-slate-800 shrink-0">
          <h2 id="import-title" className="text-lg sm:text-xl font-bold text-white pr-8">
            {forStadium ? `Photos from ${forStadium.commonName || forStadium.name}` : 'Add visits from photos'}
          </h2>
          {step !== 'working' && (
            <button onClick={close} className="absolute top-4 right-4 p-1 text-slate-400 hover:text-white" aria-label="Close">
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        <input
          ref={inputRef}
          type="file"
          // Listing HEIC lets iPhones hand over the original photos instead of converting each to JPEG first,
          // which with dozens of photos left the picker's Add button looking stuck
          accept="image/*,image/heic,image/heif,.heic,.heif"
          multiple
          className="sr-only"
          data-testid="photo-input"
          onChange={(e) => {
            handleFiles(e.target.files);
            e.target.value = '';
          }}
        />

        {step === 'pick' && (
          <div className="p-5 sm:p-6 space-y-4">
            <p className="text-[15px] text-slate-300 leading-relaxed">
              {forStadium
                ? 'Pick photos from your visits here. Photos from the same day become one visit, dated from the photo.'
                : "Pick photos from match days. We read when each one was taken and where, and put it at the right stadium. When a photo has no location, the AI looks at the picture itself."}
            </p>
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold transition-colors"
            >
              <ImagePlus className="w-5 h-5" />
              Choose photos
            </button>
            {isIos() && (
              <p className="text-sm text-slate-400 leading-relaxed">
                On iPhone, tap <span className="text-slate-200 font-semibold">Options</span> at the top of the photo picker and turn on{' '}
                <span className="text-slate-200 font-semibold">Location</span>. Otherwise the place is removed before the site sees it.
              </p>
            )}
            <p className="text-xs text-slate-500 leading-relaxed">
              Up to {MAX_PHOTOS_PER_IMPORT} at a time. Photos kept in iCloud have to download first, so a big batch can take a minute. Photos are shrunk and kept in this browser
              {' '}(and in your account, when you're signed in). Their location data isn't stored.
            </p>
            {error && <p className="text-sm text-red-400">{error}</p>}
          </div>
        )}

        {step === 'working' && (
          <div className="p-6 space-y-3" aria-live="polite">
            <div className="flex items-center gap-2 text-white font-semibold">
              <Loader2 className="w-5 h-5 animate-spin text-emerald-400" />
              {progress?.stage === 'placing' ? 'Finding the stadiums' : 'Reading your photos'}
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div className="h-full bg-emerald-500 transition-all" style={{ width: `${pct}%` }} />
            </div>
            <p className="text-sm text-slate-400 tabular-nums">
              {progress ? `${progress.done} of ${progress.total}` : 'Starting'}
            </p>
          </div>
        )}

        {step === 'review' && result && (
          <>
            <div className="p-4 sm:p-5 space-y-3 overflow-y-auto overscroll-contain min-h-0">
              {result.photos.length > 0 && !forStadium && result.withLocation === 0 && (
                <Note>
                  None of these photos carried a location, so the AI looked at the pictures instead.
                  {isIos() && ' Next time, tap Options at the top of the photo picker and turn on Location.'}
                </Note>
              )}
              {result.unreadable > 0 && (
                <Note>
                  {result.unreadable === 1 ? "1 photo couldn't be opened" : `${result.unreadable} photos couldn't be opened`}{' '}
                  in this browser. HEIC photos open in Safari, or save them as JPEG first.
                </Note>
              )}
              {result.aiUnavailable && <Note>The AI isn't available right now, so photos without a location weren't placed.</Note>}

              {groups.length === 0 && unplaced.length === 0 && (
                <p className="text-slate-400 text-center py-6">No photos to add.</p>
              )}

              {groups.map((g) => {
                const stadium = stadiumsById.get(g.stadiumId);
                const opts = optionsFor({ ...g, date: groupDate(g) });
                const current = actions[g.key] ?? actionKey(defaultAction({ ...g, date: groupDate(g) }, visitedById.get(g.stadiumId)));
                const source = sourceOf(g);
                const off = Boolean(excluded[g.key]);
                return (
                  <div
                    key={g.key}
                    data-testid="import-group"
                    className={`rounded-xl border p-3 transition-opacity ${off ? 'border-slate-800 opacity-50' : 'border-slate-700 bg-slate-800/40'}`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={!off}
                        onChange={(e) => setExcluded((x) => ({ ...x, [g.key]: !e.target.checked }))}
                        className="mt-1 w-4 h-4 accent-emerald-500 shrink-0"
                        aria-label={`Add ${stadium?.name ?? 'this stadium'}`}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-white font-semibold leading-tight truncate">{stadium?.name ?? g.stadiumId}</div>
                        <div className="text-sm text-slate-400 truncate">
                          {[stadium?.city, g.date ? formatVisitDate(g.date) : 'No date in the photo'].filter(Boolean).join(' · ')}
                        </div>
                        {source && SOURCE_LABEL[source] && (
                          <div className={`mt-1 inline-flex items-center gap-1 text-xs ${source === 'ai' ? 'text-amber-300' : 'text-emerald-400'}`}>
                            {source === 'ai' ? <Sparkles className="w-3 h-3" /> : <MapPin className="w-3 h-3" />}
                            {SOURCE_LABEL[source]}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="mt-2.5 flex gap-1.5 overflow-x-auto no-scrollbar">
                      {g.photos.slice(0, 8).map((p) => (
                        <PhotoThumb key={p.id} photo={p} alt={`Photo at ${stadium?.name ?? 'the stadium'}`} className="w-14 h-14 shrink-0" />
                      ))}
                      {g.photos.length > 8 && (
                        <span className="w-14 h-14 shrink-0 rounded-lg bg-slate-800 text-slate-300 text-sm font-semibold flex items-center justify-center">
                          +{g.photos.length - 8}
                        </span>
                      )}
                    </div>
                    {!off && (
                      <div className="mt-2.5 grid gap-2 sm:grid-cols-[1fr_auto]">
                        {opts.length > 1 ? (
                          <select
                            value={current}
                            onChange={(e) => setActions((a) => ({ ...a, [g.key]: e.target.value }))}
                            className="w-full bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-200 px-2.5 py-2"
                            aria-label="How to add these photos"
                          >
                            {opts.map((o) => (
                              <option key={o.key} value={o.key}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span className="text-sm text-slate-300 py-2">{opts[0].label}</span>
                        )}
                        {!g.date && (
                          <DateField
                            value={dates[g.key] ?? ''}
                            onChange={(value) => setDates((d) => ({ ...d, [g.key]: value }))}
                            label="Date of the visit"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {unplaced.length > 0 && (
                <div className="rounded-xl border border-dashed border-slate-700 p-3" data-testid="unplaced">
                  <div className="text-white font-semibold">
                    {unplaced.length === 1 ? "1 photo we couldn't place" : `${unplaced.length} photos we couldn't place`}
                  </div>
                  <div className="mt-2 flex gap-1.5 overflow-x-auto no-scrollbar">
                    {unplaced.slice(0, 8).map((p) => (
                      <PhotoThumb key={p.photo.id} photo={p.photo} alt="Photo without a stadium" className="w-14 h-14 shrink-0" />
                    ))}
                  </div>
                  <select
                    value={unplacedTarget}
                    onChange={(e) => setUnplacedTarget(e.target.value)}
                    className="mt-2.5 w-full bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-200 px-2.5 py-2"
                    aria-label="Stadium for these photos"
                  >
                    <option value="">Leave them out</option>
                    {sortedVisited.map((v) => (
                      <option key={v.id} value={v.id}>
                        Put them at {v.name}
                      </option>
                    ))}
                  </select>
                  {!visited.length && (
                    <p className="text-xs text-slate-500 mt-1.5">Mark a stadium as visited first, then add these from its card.</p>
                  )}
                </div>
              )}
            </div>
            <div className="shrink-0 border-t border-slate-800 p-4 sm:p-5 flex items-center gap-3">
              <div className="text-sm text-slate-400 flex-1 min-w-0">
                {photoCount ? (
                  <>
                    {photoCount} {photoCount === 1 ? 'photo' : 'photos'}
                    {newVisits > 0 && ` · ${newVisits} new ${newVisits === 1 ? 'visit' : 'visits'}`}
                  </>
                ) : (
                  'Nothing selected'
                )}
              </div>
              <button type="button" onClick={close} className="px-3 py-2 text-sm font-semibold text-slate-300 hover:text-white">
                Cancel
              </button>
              <button
                type="button"
                onClick={apply}
                disabled={!photoCount}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 disabled:pointer-events-none text-slate-950 text-sm font-semibold"
              >
                Add to passport
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

const Note: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex gap-2 rounded-lg bg-amber-400/10 border border-amber-400/20 px-3 py-2 text-sm text-amber-200">
    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden />
    <span>{children}</span>
  </div>
);
