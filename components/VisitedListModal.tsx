import React, { useEffect, useMemo, useRef } from 'react';
import { CheckCircle, MapPin, X } from 'lucide-react';
import { Stadium } from '../types';
import { CountryFlag } from './CountryFlag';

interface VisitedListModalProps {
  isOpen: boolean;
  onClose: () => void;
  stadiums: Stadium[];
  onSelect: (stadium: Stadium) => void;
  /** When set, the modal scrolls to this country section after opening. */
  focusCountry?: string | null;
}

interface CountryGroup {
  country: string;
  stadiums: Stadium[];
}

const sectionId = (country: string) =>
  `visited-country-${country.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;

export const VisitedListModal: React.FC<VisitedListModalProps> = ({
  isOpen,
  onClose,
  stadiums,
  onSelect,
  focusCountry = null,
}) => {
  const listRef = useRef<HTMLDivElement>(null);

  const groups = useMemo(() => {
    const byCountry = new Map<string, Stadium[]>();
    for (const stadium of stadiums) {
      const country = stadium.country || 'Unknown';
      const list = byCountry.get(country) ?? [];
      list.push(stadium);
      byCountry.set(country, list);
    }

    const result: CountryGroup[] = [...byCountry.entries()].map(([country, list]) => ({
      country,
      stadiums: list.sort((a, b) =>
        (a.commonName || a.name).localeCompare(b.commonName || b.name)
      ),
    }));

    result.sort((a, b) => b.stadiums.length - a.stadiums.length || a.country.localeCompare(b.country));
    return result;
  }, [stadiums]);

  const scrollToCountry = (country: string) => {
    const container = listRef.current;
    const el = document.getElementById(sectionId(country));
    if (!container || !el) return;
    const top =
      el.getBoundingClientRect().top - container.getBoundingClientRect().top + container.scrollTop;
    container.scrollTo({ top, behavior: 'smooth' });
  };

  useEffect(() => {
    if (!isOpen || !focusCountry) return;
    const timer = window.setTimeout(() => scrollToCountry(focusCountry), 50);
    return () => window.clearTimeout(timer);
  }, [isOpen, focusCountry, groups]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="w-full max-w-md max-h-[80vh] bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-5 h-5 text-emerald-400" />
            <h2 className="text-lg font-bold text-white">Visited stadiums</h2>
            <span className="text-xs text-slate-500 font-medium">{stadiums.length}</span>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {groups.length > 0 && (
          <div className="px-5 py-3 border-b border-slate-800 flex flex-wrap gap-2">
            {groups.map((group) => (
              <button
                key={group.country}
                type="button"
                onClick={() => scrollToCountry(group.country)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800/80 border border-slate-700 text-[11px] text-slate-300 hover:border-emerald-500/50 hover:bg-slate-800 transition-colors"
              >
                <CountryFlag country={group.country} className="w-4 h-3" />
                <span className="font-medium text-slate-200">{group.country}</span>
                <span className="text-emerald-400 font-bold">{group.stadiums.length}</span>
              </button>
            ))}
          </div>
        )}

        <div ref={listRef} className="overflow-y-auto custom-scrollbar flex-1">
          {stadiums.length === 0 ? (
            <p className="p-6 text-sm text-slate-500 text-center">
              No stadiums marked as visited yet.
            </p>
          ) : (
            groups.map((group) => (
              <section key={group.country} id={sectionId(group.country)}>
                <div className="sticky top-0 z-10 flex items-center justify-between px-5 py-2 bg-slate-950/95 border-b border-slate-800 backdrop-blur">
                  <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    <CountryFlag country={group.country} className="w-4 h-3" />
                    {group.country}
                  </span>
                  <span className="text-[11px] font-semibold text-emerald-400">
                    {group.stadiums.length}
                  </span>
                </div>
                <ul className="divide-y divide-slate-800/80">
                  {group.stadiums.map((stadium) => (
                    <li key={stadium.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onSelect(stadium);
                          onClose();
                        }}
                        className="w-full flex items-center gap-3 px-5 py-3 text-left hover:bg-slate-800/70 transition-colors"
                      >
                        <div className="w-9 h-9 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                          <MapPin className="w-4 h-4 text-emerald-400" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-sm font-semibold text-white truncate">
                            {stadium.commonName || stadium.name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{stadium.city}</div>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
