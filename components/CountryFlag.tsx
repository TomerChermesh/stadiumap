import React from 'react';
import { countryFlagUrl } from '../services/countryFlags';

interface CountryFlagProps {
  country: string;
  className?: string;
}

export const CountryFlag: React.FC<CountryFlagProps> = ({ country, className = 'w-4 h-3' }) => {
  const src = countryFlagUrl(country);
  if (!src) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-[2px] bg-slate-700 text-[9px] text-slate-300 ${className}`}
        aria-hidden
      >
        ?
      </span>
    );
  }

  return (
    <img
      src={src}
      alt=""
      loading="lazy"
      className={`inline-block object-cover rounded-[2px] shadow-sm ${className}`}
    />
  );
};
