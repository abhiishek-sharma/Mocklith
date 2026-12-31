import type { Config } from "tailwindcss";

// Tailwind v4 reads the color, shape and elevation tokens from globals.css.
export default {
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Inter Variable"', "Inter", "system-ui", "sans-serif"],
        mono: ['"JetBrains Mono Variable"', '"JetBrains Mono"', "ui-monospace", "monospace"],
      },
    },
  },
} satisfies Partial<Config>;
