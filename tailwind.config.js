/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.{ts,tsx}', './components/**/*.{ts,tsx}', './services/**/*.ts'],
  theme: {
    extend: {
      fontFamily: {
        // Self-hosted (CSP allows fonts from 'self' only); used for passport data and stamps
        passport: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
