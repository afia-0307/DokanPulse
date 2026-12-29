/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--bg-canvas)',
        surface: 'var(--bg-surface)',
        elevated: 'var(--bg-elevated)',
        rail: 'var(--bg-rail)',
        hover: 'var(--bg-hover)',
        border: {
          subtle: 'var(--border-subtle)',
          strong: 'var(--border-strong)',
        },
        text: {
          primary: 'var(--text-primary)',
          secondary: 'var(--text-secondary)',
          muted: 'var(--text-muted)',
          inverse: 'var(--text-inverse)',
        },
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          soft: 'var(--accent-soft)',
          ink: 'var(--accent-ink)',
        },
        emerald: {
          status: 'var(--status-emerald)',
          soft: 'var(--status-emerald-soft)',
          border: 'var(--status-emerald-border)',
        },
        rose: {
          status: 'var(--status-rose)',
          soft: 'var(--status-rose-soft)',
          border: 'var(--status-rose-border)',
        },
        amber: {
          status: 'var(--status-amber)',
          soft: 'var(--status-amber-soft)',
          border: 'var(--status-amber-border)',
        },
        sky: {
          status: 'var(--status-sky)',
          soft: 'var(--status-sky-soft)',
          border: 'var(--status-sky-border)',
        },
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', '"Noto Sans Bengali"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      boxShadow: {
        card: 'var(--shadow-card)',
        pop: 'var(--shadow-pop)',
      },
    },
  },
  plugins: [],
};
