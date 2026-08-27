# Layout

Use kit classes. Do not invent layout CSS in a surface.

| Class     | Use |
|-----------|-----|
| `.stack`  | Vertical rhythm. Default for `main` and sections. |
| `.cluster`| Horizontal groups that wrap (nav, CTA row). |
| `.frame`  | A bounded surface: quote, card, callout. Use sparingly. |
| `.prose`  | Cap line length for reading text. |
| `.media`  | Image/video frame with a fixed aspect. |

Spacing comes from `--gap` and the space scale on the section, not from extra wrappers.

Type steps: `.type-display`, `.type-title`, `.type-lead`, `.type-body`, `.type-caption`, `.mark`.

Actions: `.button` (primary), `.link` (secondary).
