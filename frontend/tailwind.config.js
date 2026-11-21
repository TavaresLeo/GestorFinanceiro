/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Fundo base e superfícies do tema Sovereign Gold & Obsidian Glass.
        midnight: '#0A0806',
        abyss: '#120E0B',
        glass: '#16110D',
        espresso: '#1A1410',
        mahogany: '#261D16',
        mint: {
          50: '#FAF7F2',
          100: '#F5EFE6',
          200: '#E8DFD1',
          300: '#FDE68A',
          400: '#D4AF37',
          500: '#C59B27',
          600: '#B45309',
          950: '#0A0806',
        },
        muted: '#B8AEA2',
        coral: {
          300: '#FDA4AF',
          400: '#FB7185',
          500: '#F43F5E',
        },
        gold: {
          200: '#FEF3C7',
          300: '#FDE68A',
          400: '#D4AF37',
          500: '#C59B27',
          600: '#B45309',
        },
        // Tokens herdados atualizados para Obsidiana & Ouro.
        surface: {
          950: '#0A0806',
          900: '#16110D',
          800: '#1A1410',
          700: '#261D16',
          600: '#3B2D22',
        },
        accent: {
          400: '#D4AF37',
          500: '#C59B27',
          600: '#B45309',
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
