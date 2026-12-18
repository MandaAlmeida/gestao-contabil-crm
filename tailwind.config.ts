import type { Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        sans: ["Onest", "Segoe UI", "system-ui", "sans-serif"],
      },
      colors: {
        subtle: "hsl(var(--subtle))",
        divider: "hsl(var(--divider))",
        "row-hover": "hsl(var(--row-hover))",
        segment: "hsl(var(--segment))",
        column: "hsl(var(--column))",
        danger: "hsl(var(--danger-text))",
        link: "hsl(var(--link))",
        tone: {
          amber: "hsl(var(--tone-amber))",
          blue: "hsl(var(--tone-blue))",
          sky: "hsl(var(--tone-sky))",
          red: "hsl(var(--tone-red))",
          green: "hsl(var(--tone-green))",
          violet: "hsl(var(--tone-violet))",
          stone: "hsl(var(--tone-stone))",
        },
        chip: {
          amber: "hsl(var(--chip-amber))",
          "amber-fg": "hsl(var(--chip-amber-fg))",
          green: "hsl(var(--chip-green))",
          "green-fg": "hsl(var(--chip-green-fg))",
          red: "hsl(var(--chip-red))",
          "red-fg": "hsl(var(--chip-red-fg))",
          blue: "hsl(var(--chip-blue))",
          "blue-fg": "hsl(var(--chip-blue-fg))",
          gold: "hsl(var(--chip-gold))",
          "gold-fg": "hsl(var(--chip-gold-fg))",
          neutral: "hsl(var(--chip-neutral))",
          "neutral-fg": "hsl(var(--chip-neutral-fg))",
        },
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
          border: "hsl(var(--primary-border))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        success: {
          DEFAULT: "hsl(var(--success))",
          foreground: "hsl(var(--success-foreground))",
        },
        warning: {
          DEFAULT: "hsl(var(--warning))",
          foreground: "hsl(var(--warning-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          muted: "hsl(var(--sidebar-muted))",
          active: "hsl(var(--sidebar-active))",
          "active-foreground": "hsl(var(--sidebar-active-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
          badge: "hsl(var(--sidebar-badge))",
          "badge-foreground": "hsl(var(--sidebar-badge-foreground))",
          alert: "hsl(var(--sidebar-alert))",
          "alert-foreground": "hsl(var(--sidebar-alert-foreground))",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: {
            height: "0",
          },
          to: {
            height: "var(--radix-accordion-content-height)",
          },
        },
        "accordion-up": {
          from: {
            height: "var(--radix-accordion-content-height)",
          },
          to: {
            height: "0",
          },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
