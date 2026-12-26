/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './*.{ts,tsx}', './components/**/*.{ts,tsx}', './services/**/*.ts'],
  theme: {
    extend: {
      fontFamily: {
        // Barlow has the plain, slightly squared feel of stadium signage
        sans: ['Barlow', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Self-hosted (CSP allows fonts from 'self' only); used for passport data and stamps
        passport: ['"IBM Plex Mono"', 'ui-monospace', 'monospace'],
      },
    },
  },
  plugins: [],
};
