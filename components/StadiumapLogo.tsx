import React from 'react';

// A passport-paper pin whose head is the pitch's centre circle
export const PIN_PATH =
  'M30 0C13.4 0 0 13.4 0 30c0 14 9.5 25 17.5 38.5C23 78 27.5 88 30 100c2.5-12 7-22 12.5-31.5C50.5 55 60 44 60 30 60 13.4 46.6 0 30 0Z';

const PAPER = '#efe6d2';
const INK = '#0f172a';
const GRASS = '#10b981';
const LINE = '#f8fafc';

const clipId = 'stadiumap-pitch';

export const StadiumapLogo: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="-2 -2 64 104" className={className} role="img" aria-label="Stadiumap logo">
    <defs>
      <clipPath id={clipId}>
        <circle cx="30" cy="30" r="20.5" />
      </clipPath>
    </defs>
    <path
      d={PIN_PATH}
      fill={PAPER}
      stroke={INK}
      strokeWidth="3.2"
      strokeLinejoin="round"
      paintOrder="stroke"
    />
    <circle cx="30" cy="30" r="20.5" fill={GRASS} />
    <g clipPath={`url(#${clipId})`}>
      <line x1="30" y1="8" x2="30" y2="52" stroke={LINE} strokeWidth="2.6" />
    </g>
    <circle cx="30" cy="30" r="10.5" fill="none" stroke={LINE} strokeWidth="2.6" />
    <circle cx="30" cy="30" r="2.6" fill={LINE} />
  </svg>
);
