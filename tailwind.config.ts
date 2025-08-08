import type { Config } from 'tailwindcss';

export default {
  content: ['./src/**/*.{html,js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'status-online': '#1B5E20',
        'status-offline': '#B71C1C', 
        'uptime': '#8D6E63',
        'latency': '#689F38',
        'download': '#E65100',
        'upload': '#BF8C00',
      }
    }
  },
  plugins: []
} satisfies Config;