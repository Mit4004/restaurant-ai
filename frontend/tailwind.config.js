/** @type {import('tailwindcss').Config} */
export default {
    content: [
        "./index.html",
        "./src/**/*.{js,ts,jsx,tsx}",
    ],
    theme: {
        extend: {
            colors: {
                // ── Surfaces ────────────────────────────────
                canvas:  '#FBF7F0',   // page background — warm cream
                surface: '#FFFFFF',   // cards
                sand:    '#F3EBDF',   // subtle fills, table headers
                line:    '#E8DDCC',   // borders

                // ── Text ────────────────────────────────────
                ink: {
                    DEFAULT: '#2B1D16', // espresso — headings & primary text
                    soft:    '#6B5749', // body / secondary
                    mute:    '#9C8877', // labels, captions
                },

                // ── Brand ───────────────────────────────────
                clay: {                 // terracotta — primary action colour
                    DEFAULT: '#C0472F',
                    dark:    '#9E3524',
                    soft:    '#FBEAE5',
                },
                saffron: {              // warm amber — accent / highlight
                    DEFAULT: '#E08A3C',
                    dark:    '#C06F26',
                    soft:    '#FDF1E2',
                },

                // ── Semantic ────────────────────────────────
                basil: { DEFAULT: '#2F7D5B', soft: '#E6F2EC' },  // positive
                chili: { DEFAULT: '#B03A2E', soft: '#FBE9E7' },  // negative
                indigo_ink: { DEFAULT: '#3B5BA5', soft: '#E9EDF7' }, // informational
                plum:  { DEFAULT: '#7A4E7F', soft: '#F3ECF4' },  // extra chart series

                // ── Back-compat aliases (older class names in pages) ──
                gold:    '#E08A3C',
                emerald: '#2F7D5B',
            },
            fontFamily: {
                sans: ['Outfit', 'sans-serif'],
            },
            boxShadow: {
                card:  '0 1px 2px rgba(43,29,22,0.04), 0 4px 16px rgba(43,29,22,0.06)',
                lift:  '0 4px 8px rgba(43,29,22,0.06), 0 16px 40px rgba(43,29,22,0.10)',
                inset: 'inset 0 1px 0 rgba(255,255,255,0.6)',
            },
            borderRadius: {
                xl2: '1.25rem',
            },
        },
    },
    plugins: [],
}
