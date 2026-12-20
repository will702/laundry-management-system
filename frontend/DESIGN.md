---
name: Mass Laundry POS
description: Fast, calm point-of-sale for Indonesian laundry businesses
colors:
  brand-primary:   "oklch(0.45 0.18 264)"
  brand-hover:     "oklch(0.37 0.17 264)"
  brand-active:    "oklch(0.30 0.14 264)"
  brand-tint:      "oklch(0.93 0.05 260)"
  brand-subtle:    "oklch(0.97 0.02 258)"
  accent:          "oklch(0.62 0.17 264)"
  gradient-hero:   "linear-gradient(135deg, oklch(0.30 0.07 264) 0%, oklch(0.40 0.13 268) 60%, oklch(0.50 0.17 270) 100%)"
  chrome-material: "oklch(1 0 0 / 0.78) + blur(20px) saturate(180%)"
  surface:         "oklch(1.00 0 0)"
  surface-raised:  "oklch(0.99 0.003 255)"
  surface-sunken:  "oklch(0.965 0.007 255)"
  surface-overlay: "oklch(0.93 0.008 255)"
  surface-inverse: "oklch(0.21 0.040 265)"
  ink:             "oklch(0.16 0.018 258)"
  ink-muted:       "oklch(0.45 0.022 257)"
  ink-faint:       "oklch(0.55 0.016 256)"
  ink-on-dark:     "oklch(0.97 0.010 260)"
  border:          "oklch(0.88 0.010 255)"
  border-strong:   "oklch(0.78 0.016 258)"
  success:         "oklch(0.53 0.17 148)"
  success-light:   "oklch(0.95 0.05 148)"
  warning:         "oklch(0.66 0.17 65)"
  warning-light:   "oklch(0.96 0.05 75)"
  danger:          "oklch(0.54 0.22 27)"
  danger-light:    "oklch(0.96 0.05 20)"
  amount:          "oklch(0.58 0.14 52)"
typography:
  family: "System stack — SF Pro on Apple, Segoe UI / Roboto elsewhere"
  mono: "ui-monospace / SF Mono"
  body: "16px / 1.55"
radius:
  card: "16px"
  modal: "20px"
---

# Mass Laundry — "Quiet Counter" Design Language

Apple-style deference for a POS used at a bright laundry counter: light
materials, one navy accent, hairline structure, calm motion. The interface
recedes; the work is the focus.

## Principles (from Apple's design foundations)

1. **Deference.** The UI helps, never shows off. Chrome is a frosted
   translucent material (`.chrome-material`: `oklch(1 0 0 / 0.78)` +
   `backdrop-filter: blur(20px) saturate(180%)`); content scrolls beneath
   sidebar, top bar, and bottom nav instead of being cut by opaque bars.
   `prefers-reduced-transparency` gets a solid fallback.
2. **One accent.** Navy `brand-600` is the only saturated color that acts.
   Buttons, active pills, and links are flat `brand-600` with quiet ambient
   shadows — no gradients, no glows. The **single remaining gradient** is the
   login hero banner; nothing else may add one.
3. **Clarity via hierarchy, not decoration.** Weight and spacing carry
   hierarchy. Headline numbers sit on the quiet `.metric-tile` (white surface,
   hairline border, layered ambient shadow) — not on gradient-lit panels.
4. **Craft.** Tabular numerals everywhere money or counts appear; money is
   always the amber `--amount` in system mono (`.price`); radii stay in the
   4→20px family (cards cap at 16px, modals 20px — big radii on small cards
   reads as sloppiness, not style).

## Typography

- **System stack only** (`-apple-system, BlinkMacSystemFont, system-ui, …`) —
  SF Pro on Apple devices with native optical sizing and tracking tables, zero
  font network cost, and no offline breakage.
- **Tracking is size-specific:** captions get `+0.01em`, body `0`, headings
  tighten progressively to `-0.035em` at display sizes. Never one value.
- Body is **16px / 1.55**. Hierarchy comes from weight and size as a set.

## Motion (Apple "Designing Fluid Interfaces")

- **Springs are critically damped by default** — `bounce: 0, duration: 0.35`
  (`spring()` in `lib/motion.ts`). No overshoot on nav pills, tabs, or panels.
- Bounce is reserved for momentum or rare delight (`successPop` on receipt
  creation) — never on passive UI.
- **Route transitions cross-fade** (~180ms); no directional slides.
- Interruption-safe by construction (Framer springs re-target from current
  values). Global `prefers-reduced-motion` kill-switch stays.
- Feedback on pointer-down: buttons `active:scale-[0.97]` with 150ms ease-out.

## Structure

- Layout constants unchanged: 64rem content cap (72rem on xl+), 44px touch
  targets, safe-area insets for Capacitor iOS.
- Hairline `border` dividers; shadow scale is ambient-only (`xs…xl`); the
  legacy `glow*` names remain but render as quiet ambient shadows.
- Dark inverse colors exist only for scrims and the login hero.

## Accessibility

- `--ink-faint` ≥ 4.5:1 on white (AA for small text).
- Keyboard: sidebar expands on `focus-within`; modals trap focus AND restore
  it to the trigger on close; Tabs implement the full ARIA pattern with
  `aria-controls`/`aria-labelledby` wiring; pinch-zoom is never disabled.
