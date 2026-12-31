import type { Config } from "tailwindcss";

const color = (token: string) =>
  `color-mix(in srgb, var(--${token}) calc(<alpha-value> * 100%), transparent)`;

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
        bg: color("bg"),
        s1: color("s1"),
        s2: color("s2"),
        s3: color("s3"),
        tx: color("tx"),
        tx2: color("tx2"),
        tx3: color("tx3"),
        line: color("line"),
        "line-strong": color("line-strong"),
        violet: color("violet"),
        mint: color("mint"),
        coral: color("coral"),
        "danger-tx": color("danger-tx"),
        sun: color("sun"),
        lilac: color("lilac"),

        /* Legacy aliases */
        cream: color("color-cream"),
        paper: color("color-paper"),
        ink: color("color-ink"),
        muted: color("color-muted"),
        lavender: color("color-lavender"),
      },
      borderRadius: {
        card: "var(--radius-m)",
        control: "var(--radius-s)",
        chip: "var(--radius-s)",
        s: "var(--radius-s)",
        m: "var(--radius-m)",
        l: "var(--radius-l)",
      },
      boxShadow: { sticker: "var(--shadow-sticker)", card: "var(--shadow-card)" },
    },
  },
  plugins: [],
};

export default config;
