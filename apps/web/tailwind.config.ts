import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        success: '#15803D',
        'on-success': '#FFFFFF',
        'success-container': '#DCFCE7',
        'on-success-container': '#14532D',
        warning: '#B45309',
        'on-warning': '#FFFFFF',
        'warning-container': '#FEF3C7',
        'on-warning-container': '#78350F',
        'light-primary': '#3525CD',
        'light-on-primary': '#FFFFFF',
        'light-primary-container': '#4F46E5',
        'light-on-primary-container': '#DAD7FF',
        'light-primary-tint': '#EEF0FF',
        'light-on-primary-tint': '#1D00A5',
        'light-secondary': '#0051D5',
        'light-secondary-container': '#316BF3',
        'light-tertiary': '#5C00CA',
        'light-error': '#BA1A1A',
        'light-background': '#F8F9FC',
        'light-surface': '#F8F9FC',
        'light-surface-container-lowest': '#FFFFFF',
        'light-surface-container-low': '#F3F4F9',
        'light-surface-container': '#ECEEF5',
        'light-surface-container-high': '#E4E6F0',
        'light-on-surface': '#1B1B24',
        'light-on-surface-variant': '#464555',
        'light-outline': '#777587',
        'light-outline-variant': '#D5D7E4',
        'dark-background': '#13121B',
        'dark-surface-container-low': '#1B1B24',
        'dark-surface-container': '#1F1F28',
        'dark-on-surface': '#E4E1EE',
        'dark-on-surface-variant': '#C7C4D8',
        'dark-outline-variant': '#464555',
      },
      fontFamily: {
        display: ['var(--font-red-hat-text)', 'sans-serif'],
        body: ['var(--font-instrument-sans)', 'sans-serif'],
        mono: ['var(--font-source-code-pro)', 'monospace'],
      },
    },
  },
  plugins: [],
};

export default config;
