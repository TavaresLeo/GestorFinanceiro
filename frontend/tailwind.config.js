/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Fundo base e superfícies do tema Midnight Emerald Glass.
        midnight: '#050E0C',
        abyss: '#081411',
        glass: '#0B1916',
        mint: {
          50: '#ECFDF5',
          100: '#D1FAE5',
          200: '#A7F3D0',
          300: '#6EE7B7',
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
          950: '#022C22',
        },
        muted: '#86A89E',
        coral: {
          300: '#FDA4AF',
          400: '#FB7185',
          500: '#F43F5E',
        },
        gold: {
          300: '#FCD34D',
          400: '#FBBF24',
        },
        // Tokens herdados: continuam válidos em toda a aplicação, já no tema novo.
        surface: {
          950: '#050E0C',
          900: '#0B1916',
          800: '#102622',
          700: '#17382F',
          600: '#215045',
        },
        accent: {
          400: '#34D399',
          500: '#10B981',
          600: '#059669',
        },
        danger: {
          400: '#FB7185',
          500: '#F43F5E',
        },
      },
      borderRadius: {
        xl2: '1.25rem',
        '4xl': '2rem',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 8px 30px -12px rgba(0, 0, 0, 0.45)',
        glass: '0 18px 48px -24px rgba(0, 0, 0, 0.85)',
        glow: '0 0 0 1px rgba(52, 211, 153, 0.22), 0 0 40px -12px rgba(52, 211, 153, 0.45)',
      },
      backgroundImage: {
        'emerald-aura':
          'radial-gradient(circle at 50% -10%, rgba(16, 185, 129, 0.16), transparent 65%)',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
