# Revie kit guidelines

Default look: editorial workshop. Paper field, ink type, one oxide stamp. Not a SaaS landing template.

## Voice

Short sentences. Concrete verbs. Name the thing (`hero-cta`), not “the button.” Prototype copy can be real product language; avoid lorem and fake metrics.

## Color

Paint only through tokens (`var(--color-accent)`). No hex, rgb, or gradients in surface HTML. One accent. Do not add a second brand color in a changeset.

## Type

Display/title use `.type-display` / `.type-title` (Fraunces). Body/UI use `.type-lead`, `.type-body`, `.type-caption`. Do not introduce a third font.

## Layout

Compose with `.stack`, `.cluster`, `.frame`, `.prose`, `.media`. Prefer a strong vertical stack and a narrow measure over a card grid. Break the grid only when hierarchy needs it.

## What not to do

- Purple-on-white gradients, glassmorphism, or “AI product” glow
- Interchangeable hero + three-feature-cards
- Hardcoded colors or font-family on nodes
- Rewriting the page from scratch instead of appending ops
