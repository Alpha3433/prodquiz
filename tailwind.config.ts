import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: "#5b3df5",
          50: "#f1eefe",
          100: "#e3ddfd",
          200: "#c7bbfb",
          300: "#aa98f9",
          400: "#8e76f7",
          500: "#5b3df5",
          600: "#4a2fd6",
          700: "#3a24a8",
          800: "#2a1a7a",
          900: "#1b104d",
        },
      },
      fontFamily: {
        sans: ["ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "Roboto", "Helvetica", "Arial", "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(16,24,40,0.1), 0 1px 2px rgba(16,24,40,0.06)",
      },
    },
  },
  plugins: [],
};

export default config;
