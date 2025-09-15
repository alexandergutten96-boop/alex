/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          green: "#10b981",
          dark: "#065f46"
        }
      }
    }
  },
  plugins: []
};
