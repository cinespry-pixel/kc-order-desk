import type { Config } from "tailwindcss";

const config: Config = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: "var(--bg-canvas)",
        surface: "var(--bg-surface)",
        panel: "var(--bg-panel)",
        "panel-hover": "var(--bg-panel-hover)",
        elevated: "var(--bg-elevated)",
        ink: "var(--text-ink)",
        muted: "var(--text-muted)",
        subtle: "var(--text-subtle)",
        rule: "var(--border-rule)",
        "rule-strong": "var(--border-strong)",
        accent: "var(--accent-primary)",
        "accent-hover": "var(--accent-hover)",
        "accent-ink": "var(--accent-ink)",
        "accent-soft": "var(--accent-soft)",
        emerald: "var(--status-emerald)",
        "emerald-soft": "var(--status-emerald-soft)",
        amber: "var(--status-amber)",
        "amber-soft": "var(--status-amber-soft)",
        crimson: "var(--status-crimson)",
        "crimson-soft": "var(--status-crimson-soft)",
        steel: "var(--status-steel)",
        "steel-soft": "var(--status-steel-soft)",
      },
      fontFamily: {
        sans: ["'Inter Variable'", "Inter", "var(--font-sans)", "system-ui", "-apple-system", "sans-serif"],
        mono: ["var(--font-mono)", "ui-monospace", "SFMono-Regular", "monospace"],
      },
      borderRadius: {
        btn: "10px",
        input: "10px",
        card: "14px",
        modal: "20px",
      },
      boxShadow: {
        none: "none",
        card: "var(--shadow-card)",
        elevated: "var(--shadow-elevated)",
        modal: "var(--shadow-modal)",
        hairline: "0 1px 0 0 var(--border-rule)",
      },
    },
  },
  plugins: [],
};

export default config;
