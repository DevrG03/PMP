import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./hooks/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: "#1A3C5E",
        accent: "#2471A3",
        success: "#1E8449",
        warning: "#D68910",
        danger: "#C0392B",
        placed: "#B7950B"
      },
      fontFamily: {
        sans: ["var(--font-inter)", "ui-sans-serif", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "SFMono-Regular", "monospace"]
      },
      boxShadow: {
        panel: "0 18px 40px -24px rgba(26, 60, 94, 0.38)"
      }
    }
  },
  plugins: []
};

export default config;
