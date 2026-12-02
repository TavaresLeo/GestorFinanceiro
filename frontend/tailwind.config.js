/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Design System — Âmbar Elegante
        midnight: '#0B0907',
        abyss: '#17120D',
        glass: '#2D2014',
        espresso: '#2D2014',
        mahogany: '#3A2919',
        amberBrand: {
          DEFAULT: '#FFB52E',
          soft: '#FFD580',
          deep: '#F59E0B',
        },
        mint: {
          50: '#F5F0E8',
          100: '#F5F0E8',
          200: '#E7DFD3',
          300: '#FFD580',
          400: '#FFB52E',
          500: '#F59E0B',
          600: '#D97706',
          950: '#0B0907',
        },
        muted: '#A9A198',
        income: {
          DEFAULT: '#55DDA5',
        },
        coral: {
          300: '#F47791',
          400: '#F47791',
          500: '#E15372',
        },
        gold: {
          200: '#FFE8B8',
          300: '#FFD580',
          400: '#FFB52E',
          500: '#F59E0B',
          600: '#D97706',
        },
        surface: {
          950: '#0B0907',
          900: '#17120D',
          800: '#241A11',
          700: '#2D2014',
          600: '#3A2919',
        },
        accent: {
          400: '#FFB52E',
          500: '#F59E0B',
          600: '#D97706',
        },
        danger: {
          400: '#F47791',
          500: '#E15372',
        },
      },
      borderRadius: {
        card: '1.375rem',
        xl2: '1.375rem',
        '4xl': '2rem',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 8px 32px rgba(0, 0, 0, 0.25)',
        glass: '0 8px 32px rgba(0, 0, 0, 0.25), inset 0 1px 0 rgba(255, 255, 255, 0.04)',
        amber: '0 8px 24px -6px rgba(255, 181, 46, 0.35)',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
