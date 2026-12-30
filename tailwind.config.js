/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#FFFFFF',
        ink: '#262626',
        electric: '#C90D20',
        coral: '#C90D20',
        lime: '#E5E5E5',
        mid: '#777777',
        line: '#E4E4E4',
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', 'sans-serif'],
        body: ['"Inter"', 'sans-serif'],
        mono: ['"Space Mono"', 'monospace'],
      },
      borderRadius: {
        blob: '2rem 0.5rem 2rem 0.5rem',
      },
    },
  },
  plugins: [],
}