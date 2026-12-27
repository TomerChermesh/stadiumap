import React from 'react';
import { Stadium } from '../types';
import { countryShortCode } from '../services/continents';

interface PassportStampProps {
  stadium: Stadium;
  /** Position on the page, used to stagger the "thunk" animation. */
  order: number;
  /** Times visited; above 1 adds a pen-circled count beside the stamp. */
  visits?: number;
  /** Leave out for a stamp that is only a picture (no button, hidden from screen readers). */
  onClick?: () => void;
}

const INKS = ['#b91c1c', '#1d4ed8', '#047857', '#7e22ce', '#c2410c', '#0e7490', '#1e293b'];
const SHAPES = ['circle', 'rect', 'oval', 'octagon'] as const;
type Shape = (typeof SHAPES)[number];

/** Stable 32-bit hash so a stadium always gets the same stamp. */
const hashOf = (text: string) => {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
};

const clip = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;

/** Splits a name into at most two lines of roughly `width` characters. */
const twoLines = (text: string, width: number): string[] => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (next.length <= width || !line) {
      line = next;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= 2) return lines.map((l) => clip(l, width + 2));
  return [lines[0], clip(lines.slice(1).join(' '), width + 2)];
};

/** Tiny stadium bowl drawn in ink, centred at (cx, cy). */
const Bowl = ({ cx, cy, w = 22 }: { cx: number; cy: number; w?: number }) => (
  <g fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round">
    <ellipse cx={cx} cy={cy} rx={w / 2} ry={w / 5} />
    <ellipse cx={cx} cy={cy} rx={w / 3.4} ry={w / 9} />
    <path d={`M${cx - w / 2} ${cy} v${w / 7} a${w / 2} ${w / 5} 0 0 0 ${w} 0 v-${w / 7}`} />
  </g>
);

export const PassportStamp: React.FC<PassportStampProps> = ({ stadium, order, visits = 1, onClick }) => {
  const hash = hashOf(stadium.id);
  const shape: Shape = SHAPES[hash % SHAPES.length];
  const ink = INKS[(hash >>> 3) % INKS.length];
  const rotation = ((hash >>> 7) % 25) - 12;
  const nudgeX = ((hash >>> 12) % 9) - 4;
  const nudgeY = ((hash >>> 16) % 9) - 4;
  const uid = `stamp-${stadium.id.replace(/[^a-zA-Z0-9_-]/g, '')}-${hash % 9973}`;

  const repeat = visits > 1;
  // Pen contrasts with the stamp's ink: blue pen on warm inks, dark red pen on blue ones
  const pen = ['#1d4ed8', '#0e7490', '#1e293b'].includes(ink) ? '#9f1239' : '#1e3a8a';

  const label = stadium.commonName || stadium.name;
  const city = stadium.city && stadium.city !== 'Unknown' ? stadium.city : '';
  const code = countryShortCode(stadium.country);

  const text = (props: React.SVGProps<SVGTextElement>, content: React.ReactNode) => (
    <text fill="currentColor" stroke="none" textAnchor="middle" fontFamily="'IBM Plex Mono', ui-monospace, monospace" {...props}>
      {content}
    </text>
  );

  let art: React.ReactNode;
  if (shape === 'circle') {
    art = (
      <>
        <circle cx={60} cy={60} r={55} strokeWidth={3} />
        <circle cx={60} cy={60} r={49} strokeWidth={1} />
        <circle cx={60} cy={60} r={29} strokeWidth={1.2} />
        <defs>
          <path id={`${uid}-top`} d="M 21 60 A 39 39 0 0 1 99 60" />
          <path id={`${uid}-bottom`} d="M 17 60 A 43 43 0 0 0 103 60" />
        </defs>
        {text(
          { fontSize: 9.5, fontWeight: 700, letterSpacing: 0.6 },
          <textPath href={`#${uid}-top`} startOffset="50%">{clip(label.toUpperCase(), 22)}</textPath>
        )}
        {city &&
          text(
            { fontSize: 8, letterSpacing: 1.2 },
            <textPath href={`#${uid}-bottom`} startOffset="50%">{clip(city.toUpperCase(), 20)}</textPath>
          )}
        <Bowl cx={60} cy={52} w={24} />
        {text({ x: 60, y: 76, fontSize: 13, fontWeight: 800, letterSpacing: 1.5 }, code)}
      </>
    );
  } else if (shape === 'rect') {
    const lines = twoLines(label.toUpperCase(), 13);
    art = (
      <>
        <rect x={6} y={18} width={108} height={84} rx={6} strokeWidth={3} />
        <rect x={11} y={23} width={98} height={74} rx={3} strokeWidth={1} strokeDasharray="3 2" />
        {text({ x: 60, y: 37, fontSize: 8, fontWeight: 700, letterSpacing: 2.5 }, '★ ADMITTED ★')}
        {lines.map((line, i) =>
          <React.Fragment key={i}>{text({ x: 60, y: 54 + i * 12, fontSize: 10.5, fontWeight: 800 }, line)}</React.Fragment>
        )}
        <line x1={22} y1={lines.length > 1 ? 74 : 63} x2={98} y2={lines.length > 1 ? 74 : 63} strokeWidth={1} />
        {text(
          { x: 60, y: lines.length > 1 ? 87 : 78, fontSize: 8, letterSpacing: 1 },
          `${clip(city.toUpperCase(), 14)}${city && code ? ' · ' : ''}${code}`
        )}
        {lines.length === 1 && stadium.capacity > 0 &&
          text({ x: 60, y: 90, fontSize: 7, letterSpacing: 1, opacity: 0.8 }, `CAP ${stadium.capacity.toLocaleString('en-US')}`)}
      </>
    );
  } else if (shape === 'oval') {
    const lines = twoLines(label.toUpperCase(), 12);
    art = (
      <>
        <ellipse cx={60} cy={60} rx={56} ry={42} strokeWidth={3} />
        <ellipse cx={60} cy={60} rx={50} ry={36} strokeWidth={1} />
        {text({ x: 60, y: 34, fontSize: 9, fontWeight: 800, letterSpacing: 3 }, code)}
        {lines.map((line, i) =>
          <React.Fragment key={i}>{text({ x: 60, y: (lines.length > 1 ? 55 : 62) + i * 12, fontSize: 10, fontWeight: 800 }, line)}</React.Fragment>
        )}
        {city && text({ x: 60, y: 88, fontSize: 7.5, letterSpacing: 1.2 }, clip(city.toUpperCase(), 16))}
        {text({ x: 22, y: 63, fontSize: 9 }, '★')}
        {text({ x: 98, y: 63, fontSize: 9 }, '★')}
      </>
    );
  } else {
    const lines = twoLines(label.toUpperCase(), 11);
    art = (
      <>
        <polygon points="38,6 82,6 114,38 114,82 82,114 38,114 6,82 6,38" strokeWidth={3} strokeLinejoin="round" />
        <polygon points="40,12 80,12 108,40 108,80 80,108 40,108 12,80 12,40" strokeWidth={1} strokeLinejoin="round" />
        <Bowl cx={60} cy={32} w={22} />
        {lines.map((line, i) =>
          <React.Fragment key={i}>{text({ x: 60, y: (lines.length > 1 ? 58 : 64) + i * 12, fontSize: 10, fontWeight: 800 }, line)}</React.Fragment>
        )}
        <line x1={30} y1={82} x2={90} y2={82} strokeWidth={1} />
        {text({ x: 60, y: 95, fontSize: 8, letterSpacing: 1.2 }, `${clip(city.toUpperCase(), 12)}${city && code ? ' ' : ''}${code}`)}
      </>
    );
  }

  const a11yLabel = `${stadium.name}${city ? `, ${city}` : ''}${repeat ? `, ${visits} visits` : ''}`;
  const Root = onClick ? 'button' : 'div';
  const rootProps = onClick
    ? { type: 'button' as const, onClick, title: `${a11yLabel}: show on map`, 'aria-label': `${a11yLabel}. Show on map` }
    : { 'aria-hidden': true };
  return (
    <Root
      {...rootProps}
      className="passport-stamp group relative w-full h-full flex items-center justify-center rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-500/60"
      style={{ animationDelay: `${120 + order * 70}ms` }}
    >
      <span
        className="relative flex items-center justify-center w-full h-full max-w-[9.5rem] max-h-[9.5rem]"
        style={{ transform: `translate(${nudgeX}px, ${nudgeY}px) rotate(${rotation}deg)` }}
      >
        <svg
          viewBox="0 0 120 120"
          className="w-full h-full transition-transform duration-200 ease-out group-hover:scale-[1.07] group-focus-visible:scale-[1.07]"
          style={{ color: ink, mixBlendMode: 'multiply', opacity: 0.88 }}
          aria-hidden
        >
          <defs>
            {/* Rough edges and missing ink, like a real rubber stamp */}
            <filter id={`${uid}-ink`} x="-5%" y="-5%" width="110%" height="110%">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={hash % 97} result="noise" />
              <feDisplacementMap in="SourceGraphic" in2="noise" scale={2.4} result="rough" />
              <feComponentTransfer in="noise" result="speckle">
                <feFuncA type="discrete" tableValues="0 0 1 1 1 1 1 1 1 1" />
              </feComponentTransfer>
              <feComposite in="rough" in2="speckle" operator="in" />
            </filter>
          </defs>
          <g fill="none" stroke="currentColor" filter={`url(#${uid}-ink)`}>
            {art}
          </g>
        </svg>
      </span>
      {repeat && (
        // Visit count added by hand in pen, like an officer's tally next to the stamp
        <span
          className="absolute bottom-[8%] right-[6%] flex items-center justify-center min-w-[1.9rem] h-[1.9rem] px-1 rounded-full border-[1.5px] font-passport text-[13px] font-bold leading-none pointer-events-none"
          style={{ color: pen, borderColor: pen, transform: 'rotate(-9deg)', mixBlendMode: 'multiply', opacity: 0.9 }}
          aria-hidden
        >
          ×{visits}
        </span>
      )}
    </Root>
  );
};
