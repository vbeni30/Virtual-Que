/** @type {import('tailwindcss').Config} */
const config = {
  content: ["./app/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        ink: "var(--ink)",
        line: "var(--line)",
        wait: "var(--wait)",
        ready: "var(--ready)",
        alert: "var(--alert)",
      },
      fontFamily: {
        sans: ["var(--font-figtree)", "var(--font-ethiopic)", "sans-serif"],
      },
      fontSize: {
        14: ["14px", { lineHeight: "20px" }],
        16: ["16px", { lineHeight: "24px" }],
        20: ["20px", { lineHeight: "28px" }],
        28: ["28px", { lineHeight: "36px" }],
        48: ["48px", { lineHeight: "56px" }],
        96: ["96px", { lineHeight: "1" }],
      },
      borderRadius: {
        control: "var(--radius-control)",
      },
      maxWidth: {
        guest: "420px",
        admin: "40rem",
      },
      minHeight: {
        control: "52px",
      },
    },
  },
};

export default config;
