# Oddly — The "Overlap" Design Language (`STAGE DS1`)

> **Status:** Canonical Design System (supersedes Sticker Pop on `2026-12-15`).  
> **Core Idea:** Oddly is about two strangers whose answers overlap. Every key moment uses two offset translucent plates whose shared region creates a third colour — and pairs align on action.

---

## 3.1 Principles

1. **Overlap is the motif.** Key moments use two offset translucent "plates" whose shared region is a third colour.
2. **Quiet by default, loud at key moments.** Ordinary cards are calm; only one "hero" per screen uses full overlap treatment.
3. **No heavy outlines, no hard black offset shadows.** Those belong to the old Sticker Pop style. Use plates, soft ambient shadows, and hairlines.
4. **Pairs align on action.** Pressing, locking in an answer, or revealing a twin makes two plates slide together (offset goes to 0). This is the signature micro-interaction.
5. **Use the screen.** No narrow centred column on large screens.

## 3.2 Colour Tokens

Brand palette preserved (`@oddly/ui-tokens`):
- Cream `#FFF8F0` (page background)
- Paper `#FFFFFF` (plate surface)
- Ink `#14123A` (primary text)
- Violet `#6C4CF1`, Mint `#3DDBB0`, Coral `#FF6B5E`, Sun `#FFD23F`, Lavender `#EEEAFE`, Lilac `#CDBFFF`, Muted `#5B5780`, Error `#D92D4B`

Lane plate pairs (`[data-lane]` CSS variables `--plate-a`, `--plate-b`, `--plate-ab`):
- **`everyday` (and default):** `--plate-a: #6C4CF1`, `--plate-b: #3DDBB0`, `--plate-ab: #1A41A6`
- **`memes`:** `--plate-a: #FF6B5E`, `--plate-b: #FFD23F`, `--plate-ab: #FF5817`
- **`situations`:** `--plate-a: #3DDBB0`, `--plate-b: #CDBFFF`, `--plate-ab: #31A4B0`

Accessibility: Every text/background pair used must meet WCAG AA (`4.5:1` body, `3:1` for text `>= 24px` and UI icons), verified by `contrastRatio(hexA, hexB)` unit tests (`[MATH]`).

## 3.3 Typography

Loaded via `next/font/google` (`display: "swap"`, `latin` subset only, `<= 4` font files):
- **Display:** `Bricolage Grotesque` (weights 600–800)
- **Body & UI:** `Instrument Sans` (weights 400, 500, 600)

Scale:
- Display XL: `clamp(2.5rem, 6vw, 4.5rem)`, letter-spacing `-0.02em`
- H1: `clamp(1.75rem, 3.5vw, 2.5rem)`
- H2: `1.5rem`
- Body: `1rem / 1.5`
- Small: `0.875rem`
- Caption: `0.75rem` (never smaller)
- `font-variant-numeric: tabular-nums` for countdowns, percentages, and counters.

## 3.4 Shape, Surface & Elevation

- Radii: card `28px`, inner `20px`, small `14px`, pill `999px`.
- **Plate (default card):** paper `#FFFFFF` surface, no outline, soft ambient shadow `0 24px 48px -28px rgba(20,18,58,0.28)`, padding `20px–28px`.
- **Overlap Hero (one per screen):** two plates (`--plate-a`, `--plate-b`) at ~85% opacity, offset `8px / 8px`, isolated stacking context, `mix-blend-mode: multiply` so the shared region shows `--plate-ab`; content sits above with AA contrast. On press, offset animates `8px -> 0` in `140ms`.
- Hairlines: `1.5px` ink at `12%` opacity for separators and inputs; focus ring `3px` violet with a `2px` cream gap.
- Buttons: primary = violet plate with mint plate peeking offset `5px` (`7px` hover, `0` press); secondary = paper with hairline; tertiary = text; danger = error plate. Minimum `44x44px`.

## 3.5 Signature Element: `OverlapMeter`

`OverlapMeter({ similarity, size })` draws two equal circles whose overlap area fraction equals `similarity` (`0..1`):
- Geometry: $A(d) = 2r^2 \arccos(d / 2r) - \frac{d}{2}\sqrt{4r^2 - d^2}$, solved by bisection `overlapDistance(similarity, r)` on `[0, 2r]`.
- Clamps inputs outside `0..1`; `s=0 -> d=2r`, `s=1 -> d=0`.
- Displays visible percentage label and `aria-label` (e.g. `"86 percent overlap"`). Animates over `900ms` on reveal/recap (instant with `prefers-reduced-motion`).

## 3.6 Background & Watermark

- Fixed `aria-hidden` `pointer-events: none` layer behind everything:
  1. **Orbit pair watermark:** two `~70vmax` circles (`36vmax` below `480px`) at `7–10%` opacity in current lane plate colours, drifting gently on a `60s` `transform`-only loop (paused when `document.hidden` or `prefers-reduced-motion`).
  2. **Grain:** inline SVG `<feTurbulence>` noise overlay at `~3%` opacity.

## 3.7 Navigation (`AppNav`)

Replaces `BottomNav` and the separate `"Next Drop"` strip:
- **Mobile (`< 768px`):** floating pill dock (`64px` tall, `16px` from edges + safe area), `#14123A` ink background, cream icons, sliding twin-blob active indicator, active label only, collapsible to a `44px` mini pill on scroll-down (`aria-expanded`).
- **Tablet & Desktop (`>= 768px`):** sticky left rail (`88px` icons-only at `768–1279px`, `248px` with labels at `>= 1280px`) with logo, 4 tabs + twin-blob, and bottom profile button.
- `--dock-h` and `--rail-w` CSS vars guarantee main content is never covered.

## 3.8 Layout (`AppShell` & `Page`)

- Variants: `fluid` (max-width `1440px`, padding `clamp(16px, 4vw, 56px)`), `focus` (play flow up to `760px` + side progress at `>= 1280px`), `bleed` (Globe edge-to-edge).
- Sticky `64px` top bar: logo left; countdown chip middle (desktop) / right-aligned (mobile); streak chip + profile button right. Install App moves into Me + dismissible banner queue; `"Live"` chip removed.

## 3.9 Motion

- Fast `140ms`, base `240ms`, slow `600ms`, ease `cubic-bezier(0.22, 1, 0.36, 1)`. `transform` and `opacity` only; instant under `prefers-reduced-motion`.



---

## Stage 4 Verified Metrics (`2026-12-15`)
- **Fonts (`next/font/google`):** `Bricolage Grotesque` + `Instrument Sans` (`latin` subset, `display: "swap"`), `5` `.woff2` files totaling `109,024` bytes (`106.5 KB`).
- **AA Contrast Verification:** 14 token/plate text-background pairs verified in `apps/web/src/lib/overlap-math.test.ts` (`contrastRatio`).
- **Production Bundle (`next build`):** `/` = `158 kB` (`<= 159.5 KB`), `/orbit/[id]` = `155 kB` (`<= 250 KB`).
