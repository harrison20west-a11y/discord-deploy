/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50:  '#f0f4ff',
          100: '#e0eaff',
          200: '#c2d5ff',
          300: '#93b4ff',
          400: '#6090ff',
          500: '#3d6ef7',
          600: '#2450ec',
          700: '#1c3ed9',
          800: '#1c34b0',
          900: '#1c308a',
          950: '#141f5c',
        },
        surface: {
          DEFAULT: '#0d0f14',
          1: '#12151c',
          2: '#181c26',
          3: '#1f2433',
          4: '#252b3b',
        },
        accent: {
          green:  '#22c55e',
          red:    '#ef4444',
          yellow: '#f59e0b',
          blue:   '#3b82f6',
          purple: '#a855f7',
        }
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-jetbrains)', 'Menlo', 'monospace'],
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4,0,0.6,1) infinite',
        'fade-in': 'fadeIn 0.2s ease-out',
        'slide-up': 'slideUp 0.2s ease-out',
      },
      keyframes: {
        fadeIn:  { '0%': { opacity: 0 },              '100%': { opacity: 1 } },
        slideUp: { '0%': { transform: 'translateY(8px)', opacity: 0 }, '100%': { transform: 'translateY(0)', opacity: 1 } },
      },
    },
  },
  plugins: [],
};
