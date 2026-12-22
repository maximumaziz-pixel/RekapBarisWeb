/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--next-font-sans, "Plus Jakarta Sans")', 'system-ui', 'sans-serif'],
        display: ['var(--next-font-display, "Rajdhani")', 'sans-serif'],
        mono: ['var(--next-font-mono, "JetBrains Mono")', 'monospace'],
        heading: ['var(--next-font-display, "Rajdhani")', 'sans-serif'],
        numeric: ['var(--next-font-mono, "JetBrains Mono")', 'monospace'],
      },
      borderRadius: {
        card: '18px',
        'card-sm': '14px',
        control: '12px',
      },
      colors: {
        dark: 'rgb(var(--brand-bg) / <alpha-value>)',
        navy: 'rgb(var(--brand-surface) / <alpha-value>)',
        primary: 'rgb(var(--brand-blue) / <alpha-value>)',
        cyan: 'rgb(var(--brand-gold) / <alpha-value>)',
        neon: 'rgb(var(--brand-gold) / <alpha-value>)',
        brand: {
          blue: 'rgb(var(--brand-blue) / <alpha-value>)',
          gold: 'rgb(var(--brand-gold) / <alpha-value>)',
          bg: 'rgb(var(--brand-bg) / <alpha-value>)',
          surface: 'rgb(var(--brand-surface) / <alpha-value>)',
          card: 'rgb(var(--brand-card) / <alpha-value>)',
          text: 'rgb(var(--brand-text) / <alpha-value>)',
          muted: 'rgb(var(--brand-muted) / <alpha-value>)',
          border: 'rgb(var(--brand-border) / <alpha-value>)',
        },
      },
      backgroundImage: {
        'tech-gradient': 'linear-gradient(135deg, rgb(var(--brand-bg)) 0%, rgb(var(--brand-surface)) 50%, rgb(var(--brand-blue) / 0.14) 100%)',
        'radial-glow': 'radial-gradient(circle at center, rgb(var(--brand-gold) / 0.18) 0%, transparent 70%)',
        'gold-gradient': 'linear-gradient(135deg, #FCD34D 0%, #F59E0B 55%, #D97706 100%)',
        'royal-gradient': 'linear-gradient(135deg, #0F2966 0%, #1D4ED8 100%)',
      },
      boxShadow: {
        gold: '0 12px 30px rgb(var(--brand-gold) / 0.2)',
        'cyan-glow': '0 0 25px -5px rgb(var(--brand-gold) / 0.28)',
        glass: '0 8px 32px 0 rgb(var(--brand-blue) / 0.12)',
        'gold-strong': '0 10px 26px -4px rgba(245, 158, 11, 0.38)',
        'card-soft': '0 8px 24px -12px rgba(15, 23, 42, 0.14)',
      },
      zIndex: {
        'portal-header': '30',
        'portal-nav': '35',
        float: '40',
        drawer: '50',
        modal: '60',
        pwa: '65',
        toast: '70',
      },
    },
  },
  plugins: [],
};
