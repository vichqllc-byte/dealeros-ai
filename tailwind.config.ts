import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Archivo Variable"', 'system-ui', 'sans-serif'] },
      colors: {
        ink: '#131417',
        coal: '#1f2125',
        mute: '#5d626b',
        line: '#dcdfe3',
        page: '#f2f3f5',
        gold: { DEFAULT: '#e0ac2b', deep: '#7d5a08', wash: '#fbf3dc' },
        go: { DEFAULT: '#16734a', wash: '#e2f3ea' },
        stop: { DEFAULT: '#b02a22', wash: '#fbe8e6' }
      }
    }
  },
  plugins: []
};

export default config;
