import React from 'react';

const BALL_CENTER = { x: 30, y: 30 };
const BALL_RADIUS = 17.5;

const pentagon = (cx: number, cy: number, r: number, rotationDeg: number) =>
  Array.from({ length: 5 }, (_, i) => {
    const angle = ((rotationDeg + i * 72 - 90) * Math.PI) / 180;
    return `${(cx + r * Math.cos(angle)).toFixed(2)},${(cy + r * Math.sin(angle)).toFixed(2)}`;
  }).join(' ');

// Outer patches sit near the ball's edge and get clipped by it, like the original logo
const outerPatches = Array.from({ length: 5 }, (_, i) => {
  const angle = ((i * 72 - 85) * Math.PI) / 180;
  return pentagon(
    BALL_CENTER.x + 14.5 * Math.cos(angle),
    BALL_CENTER.y + 14.5 * Math.sin(angle),
    5.6,
    i * 72 + 185
  );
});

export const StadiumapLogo: React.FC<{ className?: string }> = ({ className }) => (
  <svg viewBox="0 0 60 100" className={className} role="img" aria-label="Stadiumap logo">
    <defs>
      <linearGradient id="stadiumap-pin" x1="0" y1="0" x2="0.6" y2="1">
        <stop offset="0%" stopColor="#34d399" />
        <stop offset="55%" stopColor="#22d3ee" />
        <stop offset="100%" stopColor="#3b82f6" />
      </linearGradient>
      <radialGradient id="stadiumap-ball" cx="0.38" cy="0.32" r="0.75">
        <stop offset="0%" stopColor="#ffffff" />
        <stop offset="100%" stopColor="#e2e8f0" />
      </radialGradient>
      <clipPath id="stadiumap-ball-clip">
        <circle cx={BALL_CENTER.x} cy={BALL_CENTER.y} r={BALL_RADIUS} />
      </clipPath>
    </defs>

    <path
      d="M30 0C13.4 0 0 13.4 0 30c0 14 9.5 25 17.5 38.5C23 78 27.5 88 30 100c2.5-12 7-22 12.5-31.5C50.5 55 60 44 60 30 60 13.4 46.6 0 30 0Z"
      fill="url(#stadiumap-pin)"
    />
    <circle cx={BALL_CENTER.x} cy={BALL_CENTER.y} r={22.5} fill="#0f172a" />
    <circle cx={BALL_CENTER.x} cy={BALL_CENTER.y} r={BALL_RADIUS} fill="url(#stadiumap-ball)" />
    <g clipPath="url(#stadiumap-ball-clip)" fill="#0f172a">
      <polygon points={pentagon(BALL_CENTER.x, BALL_CENTER.y + 0.5, 5.4, 0)} />
      {outerPatches.map((points) => (
        <polygon key={points} points={points} />
      ))}
    </g>
  </svg>
);
