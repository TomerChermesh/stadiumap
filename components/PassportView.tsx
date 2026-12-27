import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Share2, User, X } from 'lucide-react';
import { Stadium } from '../types';
import { CountryFlag } from './CountryFlag';
import { PassportStamp } from './PassportStamp';
import { PassportIcon } from './PassportIcon';
import { Continent, CONTINENT_ORDER, continentOf } from '../services/continents';

interface PassportViewProps {
  isOpen: boolean;
  onClose: () => void;
  stadiums: Stadium[];
  onSelect: (stadium: Stadium) => void;
  holderName: string;
  holderPicture?: string | null;
  /** Visits per stadium id; stadiums not listed count once. */
  visitsById: Map<string, number>;
  showVisitCounts: boolean;
  onShare: () => void;
}

const STAMPS_PER_PAGE = 6;

type PassportPage =
  | { kind: 'identity' }
  | { kind: 'records' }
  | { kind: 'blank' }
  | { kind: 'locating'; stadiums: Stadium[] }
  | {
      kind: 'country';
      continent: Continent;
      country: string;
      stadiums: Stadium[];
      total: number;
      part: number;
      parts: number;
    };

interface CountryGroup {
  country: string;
  stadiums: Stadium[];
}

interface ContinentGroup {
  continent: Continent;
  countries: CountryGroup[];
  total: number;
  visits: number;
}

const UNKNOWN = 'Unknown';
const isUnknown = (country: string) => !country || country === UNKNOWN;
/** A country page whose country is still being looked up from the coordinates. */
const countryLabel = (country: string, continent: Continent) =>
  isUnknown(country) ? `Somewhere in ${continent}` : country;

const byName = (a: Stadium, b: Stadium) =>
  (a.commonName || a.name).localeCompare(b.commonName || b.name);

const useIsWide = () => {
  const query = '(min-width: 768px)';
  const [wide, setWide] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = () => setWide(media.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);
  return wide;
};

const MRZ_LENGTH = 44;

/** ICAO 9303 check digit (weights 7, 3, 1), so the zone reads like a real passport. */
const checkDigit = (text: string) => {
  const weights = [7, 3, 1];
  let sum = 0;
  [...text].forEach((ch, i) => {
    const value = /[0-9]/.test(ch) ? Number(ch) : /[A-Z]/.test(ch) ? ch.charCodeAt(0) - 55 : 0;
    sum += value * weights[i % 3];
  });
  return String(sum % 10);
};

const mrzText = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '<')
    .replace(/^<+|<+$/g, '');

/** Stable, believable document number from the holder's name, e.g. SM4829173. */
const passportNumber = (name: string) => {
  let h = 2166136261;
  for (const ch of name) {
    h ^= ch.charCodeAt(0);
    h = Math.imul(h, 16777619);
  }
  return `SM${String((h >>> 0) % 10_000_000).padStart(7, '0')}`;
};

/**
 * Line 1: holder, app and document number. Line 2: stadium count, and visits when counts are on.
 * Both are exactly 44 characters, padded with "<".
 */
const mrzLines = (name: string, stadiums: number, visits: number | null) => {
  const id = passportNumber(name || 'Guest');
  const idWithCheck = `${id}${checkDigit(id)}`;
  const tail = `<<STADIUMAP<<${idWithCheck}`;
  const holder = (mrzText(name) || 'GUEST').slice(0, MRZ_LENGTH - 2 - tail.length);
  const line1 = `P<${holder}`.padEnd(MRZ_LENGTH - tail.length, '<') + tail;

  const counts = `STADIUMS<${String(stadiums).padStart(3, '0')}${
    visits === null ? '' : `<<VISITS<${String(visits).padStart(4, '0')}`
  }`;
  const body = counts.padEnd(MRZ_LENGTH - 1, '<');
  return [line1, body + checkDigit(body)];
};

export const PassportView: React.FC<PassportViewProps> = ({
  isOpen,
  onClose,
  stadiums,
  onSelect,
  holderName,
  holderPicture,
  visitsById,
  showVisitCounts,
  onShare,
}) => {
  const isWide = useIsWide();
  const perView = isWide ? 2 : 1;
  /** First page in view; the spread index is derived, so resizing keeps the same page open. */
  const [pageIndex, setPageIndex] = useState(0);
  const [direction, setDirection] = useState<'next' | 'prev'>('next');
  const touchStartX = useRef<number | null>(null);
  const [photoFailed, setPhotoFailed] = useState(false);

  const visitsOf = (stadium: Stadium) => visitsById.get(stadium.id) ?? 1;

  const { continents, locating } = useMemo(() => {
    const map = new Map<Continent, Map<string, Stadium[]>>();
    const unplaced: Stadium[] = [];
    for (const stadium of stadiums) {
      const country = stadium.country || UNKNOWN;
      const continent = continentOf(country, stadium.coordinates);
      if (!continent) {
        unplaced.push(stadium);
        continue;
      }
      const countries = map.get(continent) ?? new Map<string, Stadium[]>();
      countries.set(country, [...(countries.get(country) ?? []), stadium]);
      map.set(continent, countries);
    }
    const visitsIn = (list: Stadium[]) => list.reduce((n, st) => n + (visitsById.get(st.id) ?? 1), 0);
    const groups: ContinentGroup[] = CONTINENT_ORDER.filter((c) => map.has(c)).map((continent) => {
      const countries = [...map.get(continent)!.entries()]
        .map(([country, list]) => ({ country, stadiums: [...list].sort(byName) }))
        .sort((a, b) => {
          if (isUnknown(a.country)) return 1;
          if (isUnknown(b.country)) return -1;
          return b.stadiums.length - a.stadiums.length || a.country.localeCompare(b.country);
        });
      const all = countries.flatMap((c) => c.stadiums);
      return { continent, countries, total: all.length, visits: visitsIn(all) };
    });
    return { continents: groups, locating: [...unplaced].sort(byName) };
  }, [stadiums, visitsById]);

  const totalVisits = useMemo(
    () => stadiums.reduce((n, st) => n + (visitsById.get(st.id) ?? 1), 0),
    [stadiums, visitsById]
  );

  const topFive = useMemo(
    () =>
      [...stadiums]
        .sort((a, b) => (visitsById.get(b.id) ?? 1) - (visitsById.get(a.id) ?? 1) || byName(a, b))
        .slice(0, 5),
    [stadiums, visitsById]
  );

  const showRecords = showVisitCounts && stadiums.length > 0;

  const pages = useMemo<PassportPage[]>(() => {
    const list: PassportPage[] = [{ kind: 'identity' }];
    if (showRecords) list.push({ kind: 'records' });
    for (const { continent, countries } of continents) {
      for (const { country, stadiums: group } of countries) {
        const parts = Math.ceil(group.length / STAMPS_PER_PAGE);
        for (let part = 0; part < parts; part++) {
          list.push({
            kind: 'country',
            continent,
            country,
            stadiums: group.slice(part * STAMPS_PER_PAGE, (part + 1) * STAMPS_PER_PAGE),
            total: group.length,
            part,
            parts,
          });
        }
      }
    }
    for (let i = 0; i < locating.length; i += STAMPS_PER_PAGE) {
      list.push({ kind: 'locating', stadiums: locating.slice(i, i + STAMPS_PER_PAGE) });
    }
    if (list.length === 1) list.push({ kind: 'blank' });
    while (list.length % perView !== 0) list.push({ kind: 'blank' });
    return list;
  }, [continents, locating, perView, showRecords]);

  const viewCount = Math.ceil(pages.length / perView);
  const view = Math.min(Math.floor(pageIndex / perView), viewCount - 1);
  const visible = pages.slice(view * perView, view * perView + perView);
  const visibleCountryPage = visible.find(
    (p): p is Extract<PassportPage, { kind: 'country' }> => p.kind === 'country'
  );
  const activeContinent = visibleCountryPage?.continent ?? null;
  const activeCountry = visibleCountryPage?.country ?? null;
  const countryCount = continents.reduce(
    (n, c) => n + c.countries.filter((g) => !isUnknown(g.country)).length,
    0
  );
  const realContinents = continents.length;

  const goToView = (next: number) => {
    const clamped = Math.max(0, Math.min(viewCount - 1, next));
    if (clamped === view) return;
    setDirection(clamped > view ? 'next' : 'prev');
    setPageIndex(clamped * perView);
  };

  const goToPage = (index: number) => goToView(Math.floor(index / perView));

  const firstPageWhere = (test: (p: PassportPage) => boolean) => {
    const index = pages.findIndex(test);
    if (index >= 0) goToPage(index);
  };

  // Always open on the data page
  useEffect(() => {
    if (isOpen) setPageIndex(0);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') goToView(view + 1);
      if (e.key === 'ArrowLeft') goToView(view - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!isOpen) return null;

  const mrz = mrzLines(holderName, stadiums.length, showVisitCounts ? totalVisits : null);
  const topCountry = continents
    .flatMap((c) => c.countries)
    .filter((g) => !isUnknown(g.country))
    .sort((x, y) => y.stadiums.length - x.stadiums.length)[0]?.country;
  const renderStamps = (list: Stadium[]) =>
    list.map((stadium, i) => (
      <PassportStamp
        key={stadium.id}
        stadium={stadium}
        order={i}
        visits={showVisitCounts ? visitsOf(stadium) : 1}
        onClick={() => {
          onSelect(stadium);
          onClose();
        }}
      />
    ));

  const pageWidth = isWide
    ? 'min(calc((100vw - 9rem) / 2), calc((100dvh - 16.5rem) / 1.42), 25rem)'
    : 'min(calc(100vw - 2.5rem), calc((100dvh - 17rem) / 1.42), 23rem)';

  const renderPage = (page: PassportPage, slot: number) => {
    const index = view * perView + slot;
    const side = isWide ? (slot === 0 ? 'left' : 'right') : 'single';
    const pageNo = (
      <div className="absolute bottom-2 inset-x-0 text-center font-passport text-[10px] text-[#8a7f66]">
        {index + 1}
      </div>
    );

    let body: React.ReactNode;
    if (page.kind === 'identity') {
      body = (
        <div className="relative h-full flex flex-col px-4 pt-4 pb-3 sm:px-5 sm:pt-5">
          <div className="flex items-start justify-between gap-2">
            <div className="font-passport text-[13px] font-semibold text-[#3d3624]">Stadiumap passport</div>
            <PassportIcon className="w-5 h-5 text-[#7a6f55]" />
          </div>

          <div className="mt-4 flex gap-3">
            <div className="w-[34%] aspect-[3/4] rounded-md bg-[#e5dcc6] border border-[#cfc3a5] flex items-center justify-center overflow-hidden shrink-0">
              {holderPicture && !photoFailed ? (
                <img
                  src={holderPicture}
                  alt=""
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover grayscale-[35%] sepia-[25%]"
                  onError={() => setPhotoFailed(true)}
                />
              ) : (
                <User className="w-1/2 h-1/2 text-[#a39778]" strokeWidth={1.5} />
              )}
            </div>
            <dl className="min-w-0 flex-1 grid grid-cols-2 gap-x-2 gap-y-2.5 content-start text-[#2b2618] font-passport">
              <div className="col-span-2 min-w-0">
                <dt className="text-[10px] text-[#8a7f66]">Holder</dt>
                <dd className="text-sm font-bold truncate">{holderName}</dd>
              </div>
              <div>
                <dt className="text-[10px] text-[#8a7f66]">Stadiums</dt>
                <dd className="text-lg font-bold leading-none">{stadiums.length}</dd>
              </div>
              <div>
                <dt className="text-[10px] text-[#8a7f66]">Countries</dt>
                <dd className="text-lg font-bold leading-none">{countryCount}</dd>
              </div>
              <div>
                <dt className="text-[10px] text-[#8a7f66]">Continents</dt>
                <dd className="text-lg font-bold leading-none">{realContinents}</dd>
              </div>
              {showVisitCounts ? (
                <div>
                  <dt className="text-[10px] text-[#8a7f66]">Visits</dt>
                  <dd className="text-lg font-bold leading-none">{totalVisits}</dd>
                </div>
              ) : (
                topCountry && (
                  <div className="min-w-0">
                    <dt className="text-[10px] text-[#8a7f66]">Top country</dt>
                    <dd className="text-[11px] font-semibold leading-tight pt-1 truncate">{topCountry}</dd>
                  </div>
                )
              )}
            </dl>
          </div>

          {continents.length > 0 && (
            <div className="mt-4 font-passport text-[11px]">
              <div className="flex items-center gap-2 pb-1 text-[10px] text-[#8a7f66]">
                <span className="flex-1">By continent</span>
                {showVisitCounts && <span className="w-11 text-right">Stamps</span>}
                {showVisitCounts && <span className="w-11 text-right">Visits</span>}
              </div>
              <div className="space-y-1.5">
                {continents.map((c) => (
                  <button
                    key={c.continent}
                    type="button"
                    onClick={() => firstPageWhere((p) => p.kind === 'country' && p.continent === c.continent)}
                    className="w-full flex items-center gap-2 text-left group/row"
                    aria-label={`${c.continent}: ${c.total} stamps${showVisitCounts ? `, ${c.visits} visits` : ''}`}
                  >
                    <span className="text-[#7a6f55] w-[6.5rem] shrink-0 truncate group-hover/row:text-[#2b2618]">
                      {c.continent}
                    </span>
                    <span className="flex-1 h-1.5 rounded-full bg-[#e5dcc6] overflow-hidden">
                      <span
                        className="block h-full rounded-full bg-emerald-700/70"
                        style={{ width: `${Math.max(8, (c.total / stadiums.length) * 100)}%` }}
                      />
                    </span>
                    <span className={`font-bold text-[#2b2618] text-right tabular-nums ${showVisitCounts ? 'w-11' : 'w-7'}`}>{c.total}</span>
                    {showVisitCounts && (
                      <span className="font-bold text-[#2b2618] w-11 text-right tabular-nums">{c.visits}</span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="mt-auto pt-3 font-passport text-[#3d3624] leading-[1.35] tracking-[0.06em] overflow-hidden whitespace-nowrap select-all"
            style={{ fontSize: `calc(${pageWidth} / 44 * 1.26)` }}
            aria-label="Machine readable zone"
          >
            <div>{mrz[0]}</div>
            <div>{mrz[1]}</div>
          </div>
        </div>
      );
    } else if (page.kind === 'records') {
      const most = topFive.length ? visitsOf(topFive[0]) : 1;
      body = (
        <div className="h-full flex flex-col px-4 pt-4 pb-7 sm:px-5 sm:pt-5 font-passport text-[#2b2618]">
          <div className="flex items-baseline justify-between border-b border-dashed border-[#cfc3a5] pb-2">
            <div className="text-base font-bold">Most visited</div>
            <div className="text-[11px] text-[#8a7f66]">
              {totalVisits} {totalVisits === 1 ? 'visit' : 'visits'} in total
            </div>
          </div>
          <ol className="mt-3 space-y-3">
            {topFive.map((stadium, i) => {
              const visits = visitsOf(stadium);
              const place = [stadium.city, stadium.country].filter((x) => x && !isUnknown(x)).join(', ');
              return (
                <li key={stadium.id}>
                  <button
                    type="button"
                    onClick={() => {
                      onSelect(stadium);
                      onClose();
                    }}
                    className="w-full flex items-center gap-3 text-left group/top"
                  >
                    <span className="w-4 text-sm font-bold text-[#a39778] tabular-nums">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <CountryFlag country={stadium.country} className="w-4 h-3 shrink-0" />
                        <span className="text-[13px] font-semibold truncate group-hover/top:underline">
                          {stadium.commonName || stadium.name}
                        </span>
                      </span>
                      {place && <span className="block text-[10px] text-[#8a7f66] truncate">{place}</span>}
                      <span className="mt-1 block h-1 rounded-full bg-[#e5dcc6] overflow-hidden">
                        <span
                          className="block h-full rounded-full bg-[#b45309]/70"
                          style={{ width: `${Math.max(6, (visits / most) * 100)}%` }}
                        />
                      </span>
                    </span>
                    <span className="text-right shrink-0">
                      <span className="block text-lg font-bold leading-none tabular-nums">{visits}</span>
                      <span className="block text-[9px] text-[#8a7f66]">{visits === 1 ? 'visit' : 'visits'}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          {totalVisits === stadiums.length && (
            <p className="mt-auto text-[11px] leading-snug text-[#8a7f66]">
              One visit each so far. Open a stadium and use + to add the times you've been back.
            </p>
          )}
        </div>
      );
    } else if (page.kind === 'locating') {
      body = (
        <div className="h-full flex flex-col px-3 pt-3.5 pb-6 sm:px-4 sm:pt-4">
          <div className="border-b border-dashed border-[#cfc3a5] pb-2">
            <div className="font-passport text-base font-bold text-[#2b2618] leading-tight">Finding the country</div>
            <div className="font-passport text-[10px] text-[#8a7f66] leading-snug mt-0.5">
              These came from an older save without a location. They move to their country once found.
            </div>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-1 pt-2">{renderStamps(page.stadiums)}</div>
        </div>
      );
    } else if (page.kind === 'blank') {
      body = (
        <div className="h-full flex flex-col items-center justify-center text-center px-8 text-[#a39778]">
          <PassportIcon className="w-10 h-10 mb-3 opacity-40" />
          <div className="font-passport text-xs font-semibold text-[#8a7f66]">
            {stadiums.length === 0 ? 'No stamps yet' : 'Empty page'}
          </div>
          <div className="mt-1 text-xs leading-snug">
            {stadiums.length === 0
              ? 'Mark a stadium as visited to get your first stamp.'
              : 'Room for your next stadium.'}
          </div>
        </div>
      );
    } else {
      body = (
        <div className="h-full flex flex-col px-3 pt-3.5 pb-6 sm:px-4 sm:pt-4">
          <div className="flex items-center justify-between gap-2 border-b border-dashed border-[#cfc3a5] pb-2">
            <div className="flex items-center gap-2 min-w-0">
              {!isUnknown(page.country) && <CountryFlag country={page.country} className="w-6 h-4 shrink-0" />}
              <div className="min-w-0 font-passport text-base font-bold text-[#2b2618] truncate leading-tight">
                {countryLabel(page.country, page.continent)}
              </div>
            </div>
            <div className="shrink-0 font-passport text-[11px] text-[#8a7f66]">
              {page.total} {page.total === 1 ? 'stamp' : 'stamps'}
              {page.parts > 1 && ` · ${page.part + 1}/${page.parts}`}
            </div>
          </div>
          <div className="flex-1 min-h-0 grid grid-cols-2 grid-rows-3 gap-1 pt-2">{renderStamps(page.stadiums)}</div>
        </div>
      );
    }

    return (
      <div
        key={`${index}-${page.kind}`}
        className={`passport-page relative overflow-hidden ${
          side === 'left' ? 'rounded-l-lg' : side === 'right' ? 'rounded-r-lg' : 'rounded-lg'
        }`}
        style={{ width: pageWidth, aspectRatio: '1 / 1.42' }}
      >
        {side !== 'single' && (
          <div
            className={`absolute inset-y-0 w-8 pointer-events-none z-10 ${
              side === 'left'
                ? 'right-0 bg-gradient-to-l from-black/15 to-transparent'
                : 'left-0 bg-gradient-to-r from-black/15 to-transparent'
            }`}
          />
        )}
        {body}
        {page.kind !== 'identity' && pageNo}
      </div>
    );
  };

  const navButton =
    'shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-medium transition-colors';

  return (
    <div
      className="fixed inset-0 z-[2000] flex flex-col bg-slate-950/90 backdrop-blur-md animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-label="Stadium passport"
    >
      {/* Navigation above the passport */}
      <div className="w-full max-w-3xl mx-auto px-4 pt-[max(0.75rem,env(safe-area-inset-top))] shrink-0">
        <div className="flex items-center justify-between py-2">
          <div className="flex items-center gap-2 min-w-0">
            <PassportIcon className="w-5 h-5 text-emerald-400 shrink-0" />
            <h2 className="text-base md:text-lg font-bold text-white">Passport</h2>
            <span className="text-xs text-slate-500 truncate">
              {stadiums.length} {stadiums.length === 1 ? 'stamp' : 'stamps'} · {countryCount}{' '}
              {countryCount === 1 ? 'country' : 'countries'}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={onShare}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 text-sm font-semibold text-slate-200 hover:border-slate-500 hover:text-white transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
            <button
              onClick={onClose}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
              aria-label="Close passport"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {continents.length > 0 && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2">
            {showRecords && (
              <button
                type="button"
                onClick={() => firstPageWhere((p) => p.kind === 'records')}
                className={`${navButton} ${
                  visible.some((p) => p.kind === 'records') && !activeContinent
                    ? 'bg-amber-400 border-amber-300 text-slate-950'
                    : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-amber-400/50'
                }`}
              >
                Most visited
              </button>
            )}
            {continents.map((c) => {
              const active = c.continent === activeContinent;
              return (
                <button
                  key={c.continent}
                  type="button"
                  onClick={() => firstPageWhere((p) => p.kind === 'country' && p.continent === c.continent)}
                  className={`${navButton} ${
                    active
                      ? 'bg-emerald-500 border-emerald-400 text-slate-950'
                      : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-emerald-500/50'
                  }`}
                  aria-pressed={active}
                >
                  {c.continent}
                  <span className={active ? 'font-bold' : 'font-bold text-emerald-400'}>{c.total}</span>
                </button>
              );
            })}
          </div>
        )}

        {activeContinent && (
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-2">
            {continents
              .find((c) => c.continent === activeContinent)!
              .countries.map((group) => {
                const active = group.country === activeCountry;
                return (
                  <button
                    key={group.country}
                    type="button"
                    onClick={() => firstPageWhere((p) => p.kind === 'country' && p.country === group.country)}
                    className={`${navButton} ${
                      active
                        ? 'bg-slate-100 border-white text-slate-900'
                        : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-600'
                    }`}
                    aria-pressed={active}
                  >
                    {!isUnknown(group.country) && <CountryFlag country={group.country} className="w-4 h-3" />}
                    {isUnknown(group.country) ? 'Country to come' : group.country}
                    <span className="font-bold">{group.stadiums.length}</span>
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {/* The booklet */}
      <div
        className="flex-1 min-h-0 flex items-center justify-center gap-3 md:gap-5 px-3"
        onTouchStart={(e) => {
          touchStartX.current = e.touches[0].clientX;
        }}
        onTouchEnd={(e) => {
          if (touchStartX.current === null) return;
          const dx = e.changedTouches[0].clientX - touchStartX.current;
          touchStartX.current = null;
          if (Math.abs(dx) > 45) goToView(view + (dx < 0 ? 1 : -1));
        }}
      >
        <button
          type="button"
          onClick={() => goToView(view - 1)}
          disabled={view === 0}
          className="hidden md:flex p-3 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:border-emerald-500/60 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <div className="passport-cover p-1.5 md:p-2 rounded-xl">
          <div
            key={`${view}-${perView}`}
            className={`flex ${direction === 'next' ? 'passport-turn-next' : 'passport-turn-prev'}`}
          >
            {visible.map((page, slot) => renderPage(page, slot))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => goToView(view + 1)}
          disabled={view >= viewCount - 1}
          className="hidden md:flex p-3 rounded-full bg-slate-900 border border-slate-700 text-slate-300 hover:text-white hover:border-emerald-500/60 disabled:opacity-30 disabled:pointer-events-none transition-colors"
          aria-label="Next page"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Page controls */}
      <div className="shrink-0 flex items-center justify-center gap-4 pt-3 pb-2">
        <button
          type="button"
          onClick={() => goToView(view - 1)}
          disabled={view === 0}
          className="md:hidden p-2.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 disabled:opacity-30"
          aria-label="Previous page"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <div className="flex items-center gap-1.5" aria-label={`Page ${view + 1} of ${viewCount}`}>
          {viewCount <= 12 ? (
            Array.from({ length: viewCount }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => goToView(i)}
                className={`h-1.5 rounded-full transition-all ${
                  i === view ? 'w-5 bg-emerald-400' : 'w-1.5 bg-slate-600 hover:bg-slate-400'
                }`}
                aria-label={`Go to page ${i + 1}`}
              />
            ))
          ) : (
            <span className="text-xs text-slate-400 font-mono">
              {view + 1} / {viewCount}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={() => goToView(view + 1)}
          disabled={view >= viewCount - 1}
          className="md:hidden p-2.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300 disabled:opacity-30"
          aria-label="Next page"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      <p className="shrink-0 pb-[max(0.5rem,env(safe-area-inset-bottom))] -mt-1 text-center text-[11px] text-slate-600">
        © 2026 Tomer Chermesh · Stadium info by Gemini
      </p>
    </div>
  );
};
