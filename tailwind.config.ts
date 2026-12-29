import type { Config } from "tailwindcss";

// A colour token from src/styles/globals.css, as Tailwind needs it for
// opacity modifiers (bg-wash-coral/40).
const tok = (name: string) => `rgb(var(--${name}) / <alpha-value>)`;

export default {
  // dark: follows the same rule as the tokens: the device's dark setting
  // unless the visitor pinned Light, or a pinned Dark (data-theme on <html>).
  darkMode: [
    "variant",
    [
      "@media screen and (prefers-color-scheme: dark) { &:not([data-theme=light] *) }",
      "@media screen { &:is([data-theme=dark] *) }",
    ],
  ],
  content: [
    "./src/**/*.{astro,html,js,jsx,md,mdx,svelte,ts,tsx,vue}",
    // Unit tests sit beside the modules they cover. They never render, and
    // their prose contains words such as "lowercase" that the scanner would
    // otherwise emit as utility classes into the shipped stylesheet.
    "!./src/**/*.test.ts",
  ],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: '2rem',
      screens: {
        '2xl': '1400px'
      }
    },
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        'noto-mono': ['Noto Sans Mono Variable', 'monospace'],
      },
      // Every colour is a token from src/styles/globals.css, so
      // the templates follow the theme. The shadcn names are the controls'
      // theme (CORE-3258): primary is the main action's brand cyan,
      // destructive the delete coral, ring the focus, input a field's edge,
      // accent the surface a quiet control takes under the pointer.
      colors: {
        border: tok('border'),
        input: tok('input'),
        ring: tok('ring'),
        background: tok('bg'),
        foreground: tok('ink'),
        primary: { DEFAULT: tok('primary'), foreground: tok('primary-foreground') },
        secondary: { DEFAULT: tok('secondary'), foreground: tok('secondary-foreground') },
        destructive: { DEFAULT: tok('destructive'), foreground: tok('destructive-foreground') },
        muted: { DEFAULT: tok('surface-sunk'), foreground: tok('muted-ink') },
        accent: { DEFAULT: tok('accent'), foreground: tok('accent-foreground') },
        popover: { DEFAULT: tok('surface'), foreground: tok('ink') },
        card: { DEFAULT: tok('surface'), foreground: tok('ink'), edge: tok('card-edge') },

        bg: tok('bg'),
        surface: {
          DEFAULT: tok('surface'),
          raised: tok('surface-raised'),
          sunk: tok('surface-sunk'),
          muted: tok('surface-muted'),
        },
        chip: tok('chip'),
        control: { DEFAULT: tok('control'), hover: tok('control-hover') },
        inverse: { DEFAULT: tok('inverse'), hover: tok('inverse-hover') },
        'on-inverse': tok('on-inverse'),
        tooltip: tok('tooltip'),
        ink: {
          DEFAULT: tok('ink'),
          strong: tok('ink-strong'),
          emphasis: tok('ink-emphasis'),
          body: tok('ink-body'),
          soft: tok('ink-soft'),
          subtle: tok('ink-subtle'),
          muted: tok('ink-muted'),
          faint: tok('ink-faint'),
        },
        'outline-ink': tok('outline-ink'),
        hairline: {
          DEFAULT: tok('hairline'),
          soft: tok('hairline-soft'),
          strong: tok('hairline-strong'),
        },
        rule: tok('rule'),
        frame: tok('frame'),
        underline: tok('underline'),
        'field-edge': tok('field-edge'),
        tone: {
          coral: tok('tone-coral'),
          'coral-deep': tok('tone-coral-deep'),
          cyan: tok('tone-cyan'),
        },
        focus: { DEFAULT: tok('focus'), deep: tok('focus-deep') },
        wash: {
          cyan: tok('wash-cyan'),
          'cyan-strong': tok('wash-cyan-strong'),
          'cyan-edge': tok('wash-cyan-edge'),
          'cyan-line': tok('wash-cyan-line'),
          coral: tok('wash-coral'),
          yellow: tok('wash-yellow'),
        },
        check: { wash: tok('check-wash'), ink: tok('check-ink') },
        status: { danger: tok('status-danger') },
        mark: { danger: tok('mark-danger'), success: tok('mark-success') },
        'on-action': tok('on-action'),
        'on-brand': tok('on-brand'),
        'lead-band': tok('lead-band'),
        'newsletter-band': tok('newsletter-band'),
        'on-coral': tok('on-coral'),
        shade: tok('shade'),
        // The demo windows and the code in them.
        win: {
          DEFAULT: tok('win'),
          bar: tok('win-bar'),
          chip: tok('win-chip'),
          edge: tok('win-edge'),
          'edge-soft': tok('win-edge-soft'),
          deep: tok('win-deep'),
          panel: tok('win-panel'),
          ink: tok('win-ink'),
          code: tok('win-code'),
          muted: tok('win-muted'),
          dim: tok('win-dim'),
          dot: tok('win-dot'),
          accent: tok('win-accent'),
          ok: tok('win-ok'),
          same: tok('win-same'),
          error: tok('win-error'),
          mark: tok('win-mark'),
          find: tok('win-find'),
          'find-ink': tok('win-find-ink'),
        },
        syntax: {
          keyword: tok('syntax-keyword'),
          fn: tok('syntax-fn'),
          punct: tok('syntax-punct'),
          param: tok('syntax-param'),
          string: tok('syntax-string'),
          op: tok('syntax-op'),
          brace: tok('syntax-brace'),
          var: tok('syntax-var'),
        },

        // The same in both themes.
        brand: {
          cyan: tok('brand-cyan'),
          'light-cyan': tok('brand-light-cyan'),
          'background-cyan': tok('brand-background-cyan'),
          coral: tok('brand-coral'),
          'light-coral': tok('brand-light-coral'),
          'background-coral': tok('brand-background-coral'),
          gray: tok('brand-gray'),
          'light-gray': tok('brand-light-gray'),
          yellow: tok('brand-yellow'),
          'light-yellow': tok('brand-light-yellow'),
        },
        band: {
          DEFAULT: tok('band'),
          deep: tok('band-deep'),
          panel: tok('band-panel'),
          ink: tok('band-ink'),
          'ink-soft': tok('band-ink-soft'),
        },
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)'
      },
      keyframes: {
        'accordion-down': {
          from: { height: '0' },
          to: { height: 'var(--radix-accordion-content-height)' }
        },
        'accordion-up': {
          from: { height: 'var(--radix-accordion-content-height)' },
          to: { height: '0' }
        },
        'fade-in': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'float': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-10px)' },
        },
      },
      animation: {
        'accordion-down': 'accordion-down 0.2s ease-out',
        'accordion-up': 'accordion-up 0.2s ease-out',
        'fade-in': 'fade-in 0.5s ease-out',
        'float': 'float 3s ease-in-out infinite',
      }
    }
  },
  plugins: [require("tailwindcss-animate"), require('@tailwindcss/typography')],
} satisfies Config; 