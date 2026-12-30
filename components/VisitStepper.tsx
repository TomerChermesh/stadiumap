import React, { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { MAX_VISITS } from '../shared/visitedStadiums';

interface VisitStepperProps {
  visits: number;
  onChange: (visits: number) => void;
  stadiumName: string;
  /** Visits with a date or photos can't be stepped away */
  min?: number;
}

/** How many times you've been: tap +/− or type a number for past trips. */
export const VisitStepper: React.FC<VisitStepperProps> = ({ visits, onChange, stadiumName, min = 1 }) => {
  const [draft, setDraft] = useState(String(visits));
  useEffect(() => setDraft(String(visits)), [visits]);

  const commit = () => {
    const value = Number.parseInt(draft, 10);
    if (Number.isFinite(value) && value >= 1) onChange(Math.min(MAX_VISITS, Math.max(min, value)));
    else setDraft(String(visits));
  };

  const stepButton =
    'w-9 h-9 flex items-center justify-center rounded-md text-slate-300 hover:text-white hover:bg-slate-800 disabled:opacity-30 disabled:pointer-events-none transition-colors';

  return (
    <div className="flex items-center rounded-lg bg-slate-950/70 border border-slate-800 p-0.5">
      <button
        type="button"
        onClick={() => onChange(visits - 1)}
        disabled={visits <= min}
        className={stepButton}
        aria-label={`One visit fewer to ${stadiumName}`}
      >
        <Minus className="w-4 h-4" />
      </button>
      <input
        type="text"
        inputMode="numeric"
        pattern="[0-9]*"
        value={draft}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
        }}
        className="w-10 bg-transparent text-center text-base font-semibold text-white tabular-nums focus:outline-hidden focus:ring-1 focus:ring-emerald-500 rounded-sm"
        aria-label={`Times you've visited ${stadiumName}`}
      />
      <button
        type="button"
        onClick={() => onChange(visits + 1)}
        disabled={visits >= MAX_VISITS}
        className={stepButton}
        aria-label={`Add a visit to ${stadiumName}`}
      >
        <Plus className="w-4 h-4" />
      </button>
    </div>
  );
};
