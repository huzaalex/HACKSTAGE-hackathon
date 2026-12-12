# Hero (temporary, replaceable)

The hero is isolated so the final design can replace it without touching the rest of the app.

**Contract.** `src/app/page.tsx` renders `<Hero {...props} />` above the app shell. The hero receives plain values
and imports nothing from the dashboard, the client store or the API.

| Prop | Type | Notes |
|---|---|---|
| `targetTourists` | `number` | From the backend constant `TOURIST_TARGET` (the same value `/api/campaign` returns as `target.tourists`) |
| `deadline` | `string` (YYYY-MM-DD) | From the backend constant `CAMPAIGN_END` (`target.deadline`) |
| `ctaHref` | `string` | Anchor of the market ranking section (`#ranking`). Scrolling is native smooth scroll |
| `ctaLabel` | `string?` | Call-to-action text |
| `facts` | `string[]?` | Short facts under the headline |
| `image` | `string?` | Background photo in `public/` |

**To replace it:** build the new hero in this folder (or a new one), keep exporting `Hero` with the same props,
or change the single import in `src/app/page.tsx`. Nothing else depends on it. The navbar becomes solid once the
page scrolls past the first viewport, so a hero of any height works.

**Pieces used now**

- `src/components/ui/fluid-type.tsx`: WebGL2 liquid-glass outlined type (21st.dev). Falls back to outlined CSS
  type when WebGL2 is unavailable.
- `src/components/ui/apple-tahoe-liquid-glass-button.tsx`: liquid glass call-to-action (21st.dev).
- `public/images/hero-crowd-nightvision.jpg`: green duotone of the Unsplash photo
  https://images.unsplash.com/photo-1533174072545-7a4b6ad7a6c3 (Unsplash License).
