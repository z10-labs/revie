# Ops schema

`ops.jsonl` is the source of truth. One changeset per line. Version *n* is the first *n* lines replayed in order. Do not edit `current.html`.

## Changeset

```json
{
  "v": 3,
  "parent": 2,
  "summary": "Tighten hero CTA and add social proof",
  "ops": []
}
```

- `v` is 1-based and consecutive.
- `parent` is `v - 1` (`0` for v1).
- `summary` is for humans and the next agent: what changed.

## Ops

`init` — v1 only, first op. Loads the seed page (`kit/page.html`) unless `html` is provided.

```json
{ "op": "init" }
```

`insert` — parse `html`, place under `parent`. Position: `append` (default), or `before` / `after` (sibling id). Primary node must have `id`. Nested commentable nodes need ids too.

```json
{ "op": "insert", "id": "hero", "parent": "main", "after": "masthead", "html": "<section id=\"hero\" class=\"stack\"></section>" }
```

`remove` — detach by `id`. History still has it in earlier versions.

`move` — reparent / reorder. `parent` plus `before` / `after` / append.

`text` — set `textContent` (replaces children).

`attr` — set one attribute. `"value": null` deletes it. Cannot change `id`.

`class` — `{ "add": ["frame"], "remove": ["prose"] }`.

`style` — CSS variables only (`--*`). `{ "set": { "--gap": "var(--space-6)" }, "unset": ["--gap"] }`.

## Fail closed

Replay writes no HTML if: bad JSON, broken `v`/`parent` chain, unknown op, missing id, duplicate id, `before`/`after` not a child of `parent`, `style` that is not a custom property, `init` after v1.
