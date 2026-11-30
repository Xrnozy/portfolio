# Design System: Dominic Casinto Portfolio

## 1. Visual Theme & Atmosphere
Gallery-airy and confident. A cool, quiet canvas where one oversized word and a handful of images carry the page. Variance 8 (asymmetric, off-axis), Motion 7 (scroll-scrubbed choreography, never looping noise), Density 3 (huge section gaps). Inspired by the reference's principles (full-bleed image that settles into a card stack, pinned stacking work, a focus-scrolling skills list), expressed with original structure, type, imagery and palette.

## 2. Color Palette & Roles
- **Fog Canvas** `#EEEFEC` : page background (light)
- **Paper** `#F8F8F6` : nav pills, caption bars
- **Ink** `#0F1113` : text, primary button
- **Slate Mute** `#6A7077` : secondary text
- **Hairline** `#D6D9D6` : 1px dividers
- **Vermilion** `#FF5A2C` : the only accent (dot marks, active line, focus ring)
- Dark mode: Canvas `#0D0E10`, Paper `#17191C`, Ink `#ECEDEA`, Mute `#8B9097`, Hairline `#26292C`. Accent unchanged.

## 3. Typography
- **Geist** (variable, self-hosted) for everything, **Geist Mono** only for tiny metadata.
- Display: weight 650-700, tracking -0.045em, line-height 0.85-1.02.
- Body: 1rem / 1.6, max 62ch, Slate Mute.
- Hierarchy through scale and opacity, not color.

## 4. Components
- **Shape lock:** pills for interactive (nav, buttons), 24px for media, 18px for bars on media.
- **Buttons:** Ink pill, Paper text, accent dot, 1px press on `:active`.
- **Work caption bar:** solid Paper bar overlapping the image bottom edge. No glass.
- **Case dialog:** native `<dialog>`, image on top, facts below.

## 5. Layout
Full-bleed hero stage, left-weighted statement, sticky-stack work panels, pinned skills stage, oversized footer link. Every multi-column layout collapses to one column below 768px.

## 6. Motion
GSAP ScrollTrigger scrubs only `transform` and `opacity`. Every motion has a reason: shrink (hierarchy: image becomes a card, name appears), flick (storytelling: next project), depth (the previous project recedes), focus list (what skill is current). `prefers-reduced-motion` gets a fully static layout.

## 7. Banned
Inter, pure black, neon glows, glass everywhere, gradient text, three-equal-card rows, scroll cues, section-number eyebrows, em-dashes, fake dashboards, status dots as decoration, custom cursors.
