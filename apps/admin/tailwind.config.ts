import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      fontFamily: {
        display: ["var(--font-display)", "system-ui", "sans-serif"],
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "monospace"],
      },
      colors: {
        bg: "var(--bg)",
        s1: "var(--s1)",
        s2: "var(--s2)",
        s3: "var(--s3)",
        tx: "var(--tx)",
        tx2: "var(--tx2)",
        tx3: "var(--tx3)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        violet: "var(--violet)",
        mint: "var(--mint)",
        coral: "var(--coral)",
        "danger-tx": "var(--danger-tx)",
        sun: "var(--sun)",
        lilac: "var(--lilac)",

        /* Legacy aliases */
        cream: "var(--color-cream)",
        paper: "var(--color-paper)",
        ink: "var(--color-ink)",
        muted: "var(--color-muted)",
        lavender: "var(--color-lavender)",
      },
      borderRadius: {
        card: "14px",
        control: "10px",
        chip: "8px",
      },
    },
  },
  plugins: [],
};

export default config;
