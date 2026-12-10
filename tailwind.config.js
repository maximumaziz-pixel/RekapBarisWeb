/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './app/**/*.{js,ts,jsx,tsx}', './components/**/*.{js,ts,jsx,tsx}', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--next-font-sans, "Plus Jakarta Sans")', 'system-ui', 'sans-serif'],
        display: ['var(--next-font-display, "Rajdhani")', 'sans-serif'],
        mono: ['var(--next-font-mono, "JetBrains Mono")', 'monospace'],
        heading: ['var(--next-font-display, "Rajdhani")', 'sans-serif'],
        numeric: ['var(--next-font-mono, "JetBrains Mono")', 'monospace'],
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
      },
      boxShadow: {
        gold: '0 12px 30px rgb(var(--brand-gold) / 0.2)',
        'cyan-glow': '0 0 25px -5px rgb(var(--brand-gold) / 0.28)',
        glass: '0 8px 32px 0 rgb(var(--brand-blue) / 0.12)',
      },
    },
  },
  plugins: [],
};
