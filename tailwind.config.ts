import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--background)',
        foreground: 'var(--foreground)',
        brand: {
          50: '#fff4f3',
          100: '#ffe4e2',
          200: '#ffc9c6',
          300: '#ff9994',
          400: '#ff625c',
          500: '#f32929',
          600: '#db1e24',
          700: '#b4161c',
          800: '#93191e',
          900: '#781c20',
          950: '#42090c',
        },
      },
    },
  },
  plugins: [],
}
export default config
