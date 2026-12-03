/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { 50: "#eef3fb", 100: "#d7e2f4", 200: "#aec3e8", 500: "#2c4f8f", 600: "#1e3c75", 700: "#16305f", 800: "#0f2347", 900: "#0a1a36", 950: "#06112a" },
        volt: { 50: "#ecfdf3", 100: "#d1fae1", 300: "#6ee7a7", 400: "#34d77f", 500: "#12b863", 600: "#0a9a52", 700: "#097a43" },
      },
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Roboto", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(10,26,54,.06), 0 8px 24px -12px rgba(10,26,54,.18)" },
    },
  },
  plugins: [],
};
