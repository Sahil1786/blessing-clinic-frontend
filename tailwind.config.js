/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#24362d",
        muted: "#738076",
        canvas: "#f7f7f1",
        leaf: "#496653",
        lime: "#dce8c3",
        line: "#e3e8df",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["Manrope", "Inter", "ui-sans-serif", "sans-serif"],
      },
      boxShadow: {
        card: "0 18px 48px rgba(34, 53, 41, .08)",
      },
    },
  },
  plugins: [],
};
