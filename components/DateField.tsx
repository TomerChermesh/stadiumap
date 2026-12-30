import React from 'react';
import { todayIso } from '../services/dates';

interface DateFieldProps {
  value: string;
  onChange: (value: string) => void;
  label: string;
  placeholder?: string;
  className?: string;
}

/**
 * A date input that looks empty when it is. iPhones show today's date in an empty date field,
 * which reads as if a date were already set.
 */
export const DateField: React.FC<DateFieldProps> = ({ value, onChange, label, placeholder = 'Add the date', className = '' }) => (
  <span className={`relative block min-w-0 ${className}`}>
    <input
      type="date"
      max={todayIso()}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-label={label}
      className="w-full bg-slate-950 border border-slate-700 rounded-lg text-sm text-slate-200 px-2.5 py-2 min-h-9.5 scheme-dark"
      style={value ? undefined : { color: 'transparent', WebkitTextFillColor: 'transparent' }}
    />
    {!value && (
      <span className="pointer-events-none absolute inset-y-0 left-2.5 flex items-center text-sm text-slate-500">{placeholder}</span>
    )}
  </span>
);
