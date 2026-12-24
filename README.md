# Bayu Aziz — Cloud Portfolio Website (`bay.is-a.dev`)

Personal portfolio for **Bayu Aziz — Data Engineer & Applied AI Engineer**, built with pure static HTML5, CSS3, and native ES Modules (zero build step, zero Tailwind/Lucide CDN) hosted on GitHub Pages.

- **Live Website:** https://bay.is-a.dev/
- **Companion Game:** https://bay.is-a.dev/profile-land/ (separate repo `azbayou/profile-land`)

## Key Features
- **Daylight & Storm Themes:** Smooth `720ms` crossfade between sunlit clouds (`hero-gate-unified.webp`) and storm clouds (`hero-gate-storm.webp`), transparent RGBA photographic lightning strikes in dark mode, theme-adaptive brand logo & dynamic favicon, and anti-FOUC persistence via `localStorage` + `prefers-color-scheme`.
- **Photorealistic Cloud Entrance:** Parting cumulus cloud curtain when arriving from the village game (`?from=game&theme=light|dark`).
- **Gate & Classic Profile Modes:** Focused cloud-gate landing (`Enter Dungeon` / `Classic Profile`) with simultaneous slide-up reveal for the classic portfolio cards (`25%` solid glass in Light, `50%` solid glass in Dark).
- **Google Sheets CMS with Smart Cache Diffing:** Instant render from `localStorage['portfolioData']` with background refresh from Apps Script and diffing to skip redundant DOM updates.
- **Collapsible Folder Skills:** All skill categories grouped inside a single folder-style accordion card (collapsed by default) with Expand All / Collapse All.
- **Featured Projects:** Filter tabs with live category counts, expandable long overviews (`Read more ▾`), expandable tool pills (`+N more`), and an image lightbox with direct project link.
- **Miyo AI Assistant Widget:** Floating chat assistant backed by Vercel serverless API (`Gemini & Groq`) with `sessionStorage` conversation history and safe markdown rendering.

## Project Structure
```text
.
├── CNAME                    # bay.is-a.dev
├── index.html               # Semantic markup, anti-FOUC script & Miyo widget HTML
├── css/
│   ├── profile.css          # Cloud theme, frosted glass cards, skills accordion, modals
│   └── miyo.css             # Isolated Miyo chat widget styles (light & dark)
├── js/
│   ├── main.js              # Bootstrapping, theme + favicon sync, navigation & modals
│   ├── cms.js               # Google Sheets Apps Script loader, cache diffing & fallback
│   ├── render.js            # Hero, Skills folder, Projects, Timeline, Contact & CV renderers
│   ├── miyo.js              # Miyo AI chat widget logic & safe markdown parser
│   ├── cloudCurtain.js      # Photorealistic parting/closing cloud curtain controller
│   ├── stormLightning.js    # Transparent RGBA lightning controller for storm mode
│   └── helpers.js           # Pure utilities (theme, URL/Drive resolvers, HTML escaping)
└── asset/
    ├── img/                 # favicon.png, favicon-light.png, logo-bay.png, Miyo avatar
    └── clouds/              # Active WebP backdrops, curtain clouds & lightning sprites
```
