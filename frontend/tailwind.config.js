/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F4FAFD',
        surface: '#FFFFFF',
        subtle: '#F6FBFE',
        ink: '#0F172A',
        muted: '#475569',
        border: '#DCECF5',
        accent: '#0284C7',
        'accent-hover': '#0369A1',
        turquoise: '#14B8A6',
        status: {
          green: '#15803D',
          red: '#B91C1C',
          amber: '#B45309',
          grey: '#64748B',
        },
      },
      boxShadow: {
        saas: '0 1px 2px rgba(14, 116, 144, 0.04), 0 8px 24px -12px rgba(2, 132, 199, 0.10)',
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
        mono: [
          '"JetBrains Mono"',
          '"Fira Code"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
};
