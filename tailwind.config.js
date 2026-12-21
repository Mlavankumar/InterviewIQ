const withOpacity = (v) => ({ opacityValue }) =>
  opacityValue === undefined ? `rgb(var(${v}))` : `rgb(var(${v}) / ${opacityValue})`;

/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,ts,jsx,tsx}',
    './components/**/*.{js,ts,jsx,tsx}',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: withOpacity('--brand-50'), 100: withOpacity('--brand-100'),
          200: withOpacity('--brand-200'), 300: withOpacity('--brand-300'),
          400: withOpacity('--brand-400'), 500: withOpacity('--brand-500'),
          600: withOpacity('--brand-600'), 700: withOpacity('--brand-700'),
          800: withOpacity('--brand-800'), 900: withOpacity('--brand-900'),
          DEFAULT: withOpacity('--brand-500'),
        },
        ink: {
          50: withOpacity('--ink-50'), 100: withOpacity('--ink-100'),
          200: withOpacity('--ink-200'), 300: withOpacity('--ink-300'),
          400: withOpacity('--ink-400'), 500: withOpacity('--ink-500'),
          600: withOpacity('--ink-600'), 700: withOpacity('--ink-700'),
          800: withOpacity('--ink-800'), 900: withOpacity('--ink-900'),
          950: withOpacity('--ink-950'),
          DEFAULT: withOpacity('--ink-800'),
        },

        canvas: withOpacity('--canvas'),
        surface: {
          DEFAULT: withOpacity('--surface'),
          raised: withOpacity('--surface-raised'),
          sunken: withOpacity('--surface-sunken'),
          hover: withOpacity('--surface-hover'),
        },
        line: {
          DEFAULT: withOpacity('--border'),
          strong: withOpacity('--border-strong'),
        },
        content: {
          DEFAULT: withOpacity('--text-primary'),
          secondary: withOpacity('--text-secondary'),
          tertiary: withOpacity('--text-tertiary'),
          inverse: withOpacity('--text-inverse'),
        },
        accent: {
          DEFAULT: withOpacity('--accent'),
          hover: withOpacity('--accent-hover'),
          subtle: withOpacity('--accent-subtle'),
          text: withOpacity('--accent-text'),
        },
        success: { DEFAULT: withOpacity('--success'), subtle: withOpacity('--success-subtle') },
        warning: { DEFAULT: withOpacity('--warning'), subtle: withOpacity('--warning-subtle') },
        danger:  { DEFAULT: withOpacity('--danger'),  subtle: withOpacity('--danger-subtle') },
        info:    { DEFAULT: withOpacity('--info'),    subtle: withOpacity('--info-subtle') },

        // Chart-only marks. Validated with the dataviz palette validator in
        // both modes; see app/globals.css for the exact commands and results.
        chart: {
          good: withOpacity('--chart-good'),
          warn: withOpacity('--chart-warn'),
          bad: withOpacity('--chart-bad'),
          line: withOpacity('--chart-line'),
          grid: withOpacity('--chart-grid'),
        },
      },

      fontFamily: {
        sans: ['var(--font-sans)', 'ui-sans-serif', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },

      /* A real type scale rather than ad-hoc text-[13px] values scattered
         through the markup, which is what the original pages did. */
      fontSize: {
        '2xs':  ['0.6875rem', { lineHeight: '1rem',     letterSpacing: '0.01em' }],
        xs:     ['0.75rem',   { lineHeight: '1.125rem', letterSpacing: '0.005em' }],
        sm:     ['0.8125rem', { lineHeight: '1.25rem' }],
        base:   ['0.875rem',  { lineHeight: '1.375rem' }],
        md:     ['0.9375rem', { lineHeight: '1.5rem' }],
        lg:     ['1.0625rem', { lineHeight: '1.625rem', letterSpacing: '-0.01em' }],
        xl:     ['1.25rem',   { lineHeight: '1.75rem',  letterSpacing: '-0.015em' }],
        '2xl':  ['1.5rem',    { lineHeight: '1.95rem',  letterSpacing: '-0.02em' }],
        '3xl':  ['1.875rem',  { lineHeight: '2.25rem',  letterSpacing: '-0.025em' }],
        '4xl':  ['2.375rem',  { lineHeight: '2.6rem',   letterSpacing: '-0.03em' }],
        '5xl':  ['3rem',      { lineHeight: '3.15rem',  letterSpacing: '-0.035em' }],
        '6xl':  ['3.75rem',   { lineHeight: '3.9rem',   letterSpacing: '-0.04em' }],
      },

      borderRadius: {
        sm: '0.375rem', DEFAULT: '0.5rem', md: '0.625rem',
        lg: '0.75rem', xl: '1rem', '2xl': '1.25rem', '3xl': '1.75rem',
      },

      boxShadow: {
        xs: 'var(--shadow-xs)', sm: 'var(--shadow-sm)', md: 'var(--shadow-md)',
        lg: 'var(--shadow-lg)', xl: 'var(--shadow-xl)',
      },

      transitionTimingFunction: {
        /* One easing for the whole product. */
        out: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },

      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'fade-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.97) translateY(4px)' },
          to: { opacity: '1', transform: 'none' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'none' },
        },
      },
      animation: {
        shimmer: 'shimmer 1.6s infinite',
        'fade-in': 'fade-in 0.18s ease-out both',
        'scale-in': 'scale-in 0.16s cubic-bezier(0.22, 1, 0.36, 1) both',
        'slide-up': 'slide-up 0.24s cubic-bezier(0.22, 1, 0.36, 1) both',
      },
    },
  },
  plugins: [],
};
