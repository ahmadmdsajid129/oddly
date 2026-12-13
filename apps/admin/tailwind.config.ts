import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        cream: "var(--color-cream)",
        paper: "var(--color-paper)",
        ink: "var(--color-ink)",
        muted: "var(--color-muted)",
        violet: "var(--color-violet)",
        mint: "var(--color-mint)",
        coral: "var(--color-coral)",
        sun: "var(--color-sun)",
        lavender: "var(--color-lavender)",
      },
    },
  },
  plugins: [],
};

export default config;

