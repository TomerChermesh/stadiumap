import React from 'react';

/** Passport booklet in the same stroke style as lucide icons. */
export const PassportIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden
  >
    <rect x="4.5" y="2.5" width="15" height="19" rx="2" />
    <circle cx="12" cy="10" r="3.5" />
    <path d="M8.5 10h7M12 6.5c-1.2 1-1.2 6 0 7M12 6.5c1.2 1 1.2 6 0 7" />
    <path d="M9 17.5h6" />
  </svg>
);
