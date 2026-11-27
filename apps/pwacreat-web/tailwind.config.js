/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: '#0E7A5F',
          hover: '#0A5E49',
          light: '#E6F4F0',
          subtle: '#F0F9F6',
        },
        canvas: {
          DEFAULT: '#FAF7F2',
          card: '#FFFFFF',
          muted: '#F3EFEA',
          border: '#E8E2D8',
          borderHover: '#D5CDBD',
        },
        charcoal: {
          DEFAULT: '#1E1E1E',
          secondary: '#4A504C',
          muted: '#717873',
          border: '#DDE2DF',
        },
        studio: {
          emerald: '#0E7A5F',
          crimson: '#BA1A1A',
          ochre: '#814400',
          navy: '#0F2B38',
        },
      },
      fontFamily: {
        sans: ['Vazirmatn', 'system-ui', '-apple-system', 'sans-serif'],
        vazir: ['Vazirmatn', 'sans-serif'],
      },
      borderRadius: {
        editorial: '12px',
        card: '16px',
        pill: '9999px',
      },
      boxShadow: {
        card: '0 1px 3px rgba(0, 0, 0, 0.04), 0 4px 12px rgba(0, 0, 0, 0.03)',
        floating: '0 8px 24px -4px rgba(14, 122, 95, 0.12), 0 4px 12px -2px rgba(0, 0, 0, 0.04)',
        hover: '0 12px 32px -4px rgba(14, 122, 95, 0.16), 0 4px 12px rgba(0, 0, 0, 0.05)',
      },
    },
  },
  plugins: [],
};
