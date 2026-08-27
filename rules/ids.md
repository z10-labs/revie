# ID contract

IDs are the identity layer. Comments, diffs, and later versions all key off them.

## Required

Give a stable `id` to every section, heading, CTA, image, form, and repeating item. Root seed ids are already taken: `doc`, `head`, `body`, `main`, `title`.

## Naming

Kebab-case: `{region}-{role}` or `{region}-{item}-{role}`. Examples: `hero-cta`, `masthead-nav`, `proof-item-2-quote`.

Do not prefix with the surface name inside the HTML id (the folder is the surface). Keep ids unique **within the surface**.

## Stability

- Do not rename an id to “update” it. Change text, class, or attributes instead.
- New thing → new id. Gone thing → `remove`.
- Never reuse a retired id for a different element.
- Repeating items: `proof-item-1`, `proof-item-2`. Do not shift numbers to fill a hole after a remove; just remove that id.

## Inserts

The fragment’s primary node must carry the op’s `id`. Nested commentable nodes in that fragment need their own ids at insert time.
