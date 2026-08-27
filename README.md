# Revie

A portable tool agents use **inside any project** to prototype HTML/CSS in versions, not snapshots.

The log (`ops.jsonl`) is the source of truth. `current.html` is generated. Open it in a browser.

## Install

```bash
cd ~/Projects/revie
npm install
npm link
```

`npm link` puts `revie` on your PATH. Without it: `node ~/Projects/revie/engine/cli.mjs`.

The Cursor skill is copied to `~/.cursor/skills/revie` so every workspace can load it.

```bash
mkdir -p ~/.cursor/skills/revie
cp skill/SKILL.md ~/.cursor/skills/revie/SKILL.md
cp rules/ids.md rules/layout.md engine/schema.md kit/guidelines.md ~/.cursor/skills/revie/
```

## In another project

```bash
cd /path/to/your-app
revie init checkout-flow
# open prototypes/checkout-flow/current.html
```

Iterate: append a changeset to `prototypes/checkout-flow/ops.jsonl`, then:

```bash
revie apply checkout-flow
revie log checkout-flow
revie at checkout-flow 2          # writes .revie/v2.html (gitignored)
```

Do not edit `current.html`. Replay overwrites it.

## Brand override

Drop `prototypes/tokens.css`, or:

```json
{ "tokens": "./brand-tokens.css" }
```

in `prototypes/revie.json`. Primitives stay; paint changes. `revie apply` copies CSS into `prototypes/_kit/` so `file://` works.

## This repo

Fixture (four versions): `examples/demo`. From here:

```bash
revie apply demo
revie log demo
```

Open `examples/demo/current.html`.
