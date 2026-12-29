/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'deep-velvet-purple': '#2E1065',
        'velvet-night': '#1A0B2E',
        'royal-amethyst': '#6D28D9',
        'royal-amethyst-hover': '#5B21B6',
        'champagne-gold': '#E5C158',
        'lavender-mist': '#F8F7FC',
        'crisp-white': '#FFFFFF',
        'subtle-divider': '#E9E4F5',
        'charcoal-purple': '#1F1633',
        'slate-purple': '#6B6080',
        'primary-soft': '#F3E8FF',
        'primary-soft-tint': '#F7EDFF',
        'primary-soft-ink': '#250059',
        'primary-tonal-border': '#D3BBFF',
        error: '#BA1A1A',
        'on-error': '#FFFFFF',
        'dark-muted': '#CEC0E5',
        'badge-emerald': '#D1FAE5',
        'badge-emerald-ink': '#065F46',
        'badge-amber': '#FEF3C7',
        'badge-amber-ink': '#92400E',
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'ui-sans-serif',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          '"Segoe UI"',
          'Roboto',
          'sans-serif',
        ],
      },
      boxShadow: {
        'velvet-card': '0 20px 50px -12px rgba(46, 16, 101, 0.08)',
        'velvet-dropdown': '0 16px 40px -10px rgba(46, 16, 101, 0.14)',
        'velvet-emblem': '0 24px 60px -15px rgba(26, 11, 46, 0.7)',
      },
      screens: {
        tall: { raw: '(min-height: 860px)' },
      },
    },
  },
  plugins: [],
};
