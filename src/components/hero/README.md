# Hero (temporary, replaceable)

The hero is isolated so the final design can replace it without touching the rest of the app.

**Contract.** `src/app/page.tsx` renders `<Hero {...props} />` above the app shell. The hero receives plain values
and imports nothing from the dashboard, the client store or the API.

| Prop | Type | Notes |
|---|---|---|
| `deadline` | `string` (YYYY-MM-DD) | From the backend constant `CAMPAIGN_END` (`target.deadline`) |
| `ctaHref` | `string` | Anchor of the market ranking section (`#ranking`). Scrolling is native smooth scroll |
| `ctaLabel` | `string?` | Call-to-action text |
| `facts` | `string[]?` | Short facts under the headline |
| `image` | `string?` | Background photo in `public/` |

**To replace it:** build the new hero in this folder (or a new one), keep exporting `Hero` with the same props,
or change the single import in `src/app/page.tsx`. Nothing else depends on it. The navbar is a fixed glass bar
over the page, so a hero of any height works.

**Intro.** `HeroIntro.tsx` plays over the hero on every page load, for about five seconds. A liquid-glass sniper
scope searches the dark screen, locks on to the title, fires (an abstract flash of light and a shockwave, no weapon
imagery), and the light floods out to the page. The hero is never redrawn: it shows through a hole in a dark veil
that follows the scope, so the page after the intro is exactly the page without it.

- One `requestAnimationFrame` loop sets only transforms and opacity, from a single clock. The clock moves at most
  50 ms a frame, so a busy main thread delays the intro instead of making the scope jump.
- The search path is a spring that follows an aim point through three points to the title centre. It is
  recomputed on resize, and so are the scope size (in `vmin`) and the lock point. The scope never follows the pointer.
- The lens is `LiquidGlass` from `src/components/ui/apple-tahoe-liquid-glass-button.tsx`. On Chromium it refracts
  and magnifies through an SVG backdrop filter. Other browsers get a light frost, and the glowing rim stays.
  No WebGL is needed.
- **Skip** (button) and **Esc** end it at once. The overlay is `aria-hidden`. Scrolling is locked while it runs.
  It does not run with `prefers-reduced-motion` or in a background tab. If the script never runs, a CSS failsafe
  hides it after 8 s.
- Do not put `opacity` (below 1), `filter` or `mask` on `.hero-intro` or on the scope during the search: that
  cuts the lens's backdrop filter off from the page. The failsafe animates `visibility` for this reason.

Tuning lives in the `--intro-*` variables on `.hero-intro` in `src/app/globals.css`:

| Variable | What it sets |
|---|---|
| `--intro-search`, `--intro-lock`, `--intro-shot`, `--intro-ignite` | Phase lengths in ms (3000, 700, 300, 1000). The search path scales with `--intro-search`, so a shorter search means a faster scope |
| `--intro-scope` | Scope diameter, `clamp(150px, 40vmin, 460px)` |
| `--intro-dark` | Darkness around the scope, 0 to 1 |
| `--intro-flash` | Peak opacity of the shot's flash, 0 to 1 |
| `--intro-shake` | Screen shake at the shot, in px |

**Pieces used now**

- `src/components/ui/fluid-type.tsx`: WebGL2 liquid-glass outlined type (21st.dev). Falls back to outlined CSS
  type when WebGL2 is unavailable.
- `src/components/ui/apple-tahoe-liquid-glass-button.tsx`: liquid glass call-to-action (21st.dev).
- `public/images/hero-crowd-nightvision.jpg`: green duotone of the Unsplash photo
  https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3 (Unsplash License).
