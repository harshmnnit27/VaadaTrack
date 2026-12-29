/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#116753',
          light: '#17846c',
          dark: '#0b4e42',
          50: '#e6f5ef',
          100: '#c7e5d9',
        },
        accent: {
          DEFAULT: '#b34b0d',
          light: '#fb923c',
          dark: '#ea580c',
        },
        surface: {
          DEFAULT: '#f7f6f2',
          card: '#ffffff',
          muted: '#edf2f6',
        },
        border: {
          DEFAULT: '#dce3ea',
          dark: '#c1cedb',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      boxShadow: {
        card: '0 1px 3px 0 rgba(0,0,0,0.06), 0 1px 2px -1px rgba(0,0,0,0.04)',
        'card-hover': '0 4px 12px 0 rgba(0,0,0,0.08), 0 2px 4px -1px rgba(0,0,0,0.04)',
        nav: '0 1px 0 0 rgba(0,0,0,0.06)',
      },
      borderRadius: {
        xl: '0.75rem',
        '2xl': '1rem',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.25, 0.46, 0.45, 0.94)',
      },
    },
  },
  plugins: [
    require('@tailwindcss/typography'),
  ],
};
