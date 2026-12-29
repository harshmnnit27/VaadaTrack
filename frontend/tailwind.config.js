/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: ['./src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#31582c',
          light: '#49743b',
          dark: '#203f22',
          50: '#eaf0d8',
          100: '#d8e4bf',
        },
        accent: {
          DEFAULT: '#bc491e',
          light: '#fb923c',
          dark: '#ea580c',
        },
        surface: {
          DEFAULT: '#faf6eb',
          card: '#fffdf6',
          muted: '#f3eddb',
        },
        border: {
          DEFAULT: '#dfd5bb',
          dark: '#caba9b',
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
