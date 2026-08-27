---
name: revie
description: Versioned HTML/CSS prototyping via an append-only ops log, not page snapshots. Use when prototyping UI, designing pages or frontends, iterating on a mock, or when the user mentions revie, ops.jsonl, current.html, or design versions.
---

# Revie

Portable prototyping for the **current project**. Do not dump one-off HTML in `/tmp`. Do not rewrite a page from scratch.

`REVIE_HOME` defaults to `~/Projects/revie`. CLI: `revie` (after `npm link`) or `node ~/Projects/revie/engine/cli.mjs`.

Read before mutating (under `$REVIE_HOME`): `rules/ids.md`, `rules/layout.md`, `engine/schema.md`, `kit/guidelines.md`. When this skill is installed, copies also sit beside this file.

## Workflow

1. `revie log <name>` (or `revie init <name>` if the surface does not exist).
2. Read `prototypes/<name>/ops.jsonl` (last changesets) and `current.html`.
3. Append **one** changeset line to `ops.jsonl`. `v` is last `v+1`; `parent` is last `v`.
4. `revie apply <name>`. Never edit `current.html`.
5. Tell the user to open `prototypes/<name>/current.html`. Old version: `revie at <name> <n>` → `.revie/vN.html`.

Surfaces live in **this** project's `prototypes/`. The demo fixture is `$REVIE_HOME/examples/demo`.

## CLI

```
revie init <name>
revie apply <name>
revie at <name> <n>
revie log <name>
```

Names are kebab-case. Optional brand override: `prototypes/tokens.css` or `prototypes/revie.json` `{ "tokens": "./tokens.css" }`.

## Ops

One JSON object per line. Ops: `init` (v1 first op only), `insert`, `remove`, `move`, `text`, `attr`, `class`, `style` (CSS variables `--*` only). No replace-whole-page.

```json
{"v":3,"parent":2,"summary":"Tighten hero CTA","ops":[{"op":"text","id":"hero-cta","value":"Start reviewing"}]}
```

`insert` needs `id`, `parent`, `html` (fragment whose primary node has that id). Position: append, or `before` / `after` a sibling id.

## Contract

- Stable ids on every section, heading, CTA, image, form, repeating item. New thing = new id. Do not rename an id to update it.
- Prefer kit classes (`.stack`, `.cluster`, `.frame`, `.prose`, `.button`, `.type-*`). No hardcoded hex in surface HTML.
- Summaries say what changed, not "update page."
