#!/usr/bin/env node

import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  ReplayError,
  ensureKitLinks,
  idsTouched,
  loadOps,
  replay,
  serializeDocument,
} from "./replay.mjs";

const PKG_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const KIT_DIR = join(PKG_ROOT, "kit");
const SEED_PATH = join(KIT_DIR, "page.html");
const NAME_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const usage = `revie — versioned HTML/CSS prototypes for agents

Usage:
  revie init <name>       Create prototypes/<name> with v1 and apply
  revie apply <name>      Replay ops.jsonl → current.html
  revie at <name> <n>     Materialize version n to .revie/vN.html
  revie log <name>        Print changesets and ids touched
`;

function main() {
  const [cmd, ...args] = process.argv.slice(2);
  try {
    switch (cmd) {
      case "init":
        return cmdInit(args[0]);
      case "apply":
        return cmdApply(args[0]);
      case "at":
        return cmdAt(args[0], args[1]);
      case "log":
        return cmdLog(args[0]);
      case "-h":
      case "--help":
      case "help":
      case undefined:
        process.stdout.write(usage);
        return;
      default:
        fail(`unknown command "${cmd}"\n\n${usage}`);
    }
  } catch (err) {
    if (err instanceof ReplayError) fail(err.message);
    throw err;
  }
}

function cmdInit(name) {
  assertName(name);
  const projectRoot = findProjectRoot(process.cwd());
  const dir = join(projectRoot, "prototypes", name);
  if (existsSync(join(dir, "ops.jsonl"))) {
    fail(`surface "${name}" already exists at ${dir}`);
  }
  mkdirSync(dir, { recursive: true });
  const changeset = {
    v: 1,
    parent: 0,
    summary: "Seed the document shell",
    ops: [{ op: "init" }],
  };
  writeFileSync(join(dir, "ops.jsonl"), `${JSON.stringify(changeset)}\n`);
  writeFileSync(
    join(dir, "meta.json"),
    `${JSON.stringify({ name, created: new Date().toISOString() }, null, 2)}\n`,
  );
  applySurface(projectRoot, name);
  process.stdout.write(`initialized ${dir}\n`);
}

function cmdApply(name) {
  assertName(name);
  const projectRoot = findProjectRoot(process.cwd());
  const path = applySurface(projectRoot, name);
  process.stdout.write(`applied ${path}\n`);
}

function cmdAt(name, versionRaw) {
  assertName(name);
  const n = Number(versionRaw);
  if (!Number.isInteger(n) || n < 1) fail("version must be a positive integer");
  const projectRoot = findProjectRoot(process.cwd());
  const surface = mustSurface(projectRoot, name);
  const changesets = loadOps(join(surface.dir, "ops.jsonl"));
  const html = render(changesets, n);
  const outDir = join(surface.dir, ".revie");
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, `v${n}.html`);
  copyKit(surface.surfacesRoot);
  writeFileSync(outPath, html);
  process.stdout.write(`${outPath}\n`);
}

function cmdLog(name) {
  assertName(name);
  const projectRoot = findProjectRoot(process.cwd());
  const surface = mustSurface(projectRoot, name);
  const seedHtml = readFileSync(SEED_PATH, "utf8");
  const changesets = loadOps(join(surface.dir, "ops.jsonl"));
  for (const cs of changesets) {
    const ids = idsTouched(cs, seedHtml);
    process.stdout.write(`v${cs.v}  parent=${cs.parent}  ${cs.summary}\n`);
    process.stdout.write(`    ids: ${ids.join(", ") || "(none)"}\n`);
  }
}

function applySurface(projectRoot, name) {
  const surface = mustSurface(projectRoot, name);
  const changesets = loadOps(join(surface.dir, "ops.jsonl"));
  const html = render(changesets);
  copyKit(surface.surfacesRoot);
  const outPath = join(surface.dir, "current.html");
  writeFileSync(outPath, html);
  return outPath;
}

function render(changesets, through) {
  const seedHtml = readFileSync(SEED_PATH, "utf8");
  const document = replay(changesets, { seedHtml, through });
  ensureKitLinks(document);
  return serializeDocument(document);
}

function copyKit(surfacesRoot) {
  const dest = join(surfacesRoot, "_kit");
  mkdirSync(dest, { recursive: true });
  copyFileSync(resolveTokens(surfacesRoot), join(dest, "tokens.css"));
  copyFileSync(join(KIT_DIR, "primitives.css"), join(dest, "primitives.css"));
}

function resolveTokens(surfacesRoot) {
  const configPath = join(surfacesRoot, "revie.json");
  if (existsSync(configPath)) {
    let config;
    try {
      config = JSON.parse(readFileSync(configPath, "utf8"));
    } catch {
      throw new ReplayError(`${configPath}: invalid JSON`);
    }
    if (config.tokens) {
      const p = resolve(surfacesRoot, config.tokens);
      if (!existsSync(p)) throw new ReplayError(`tokens not found: ${p}`);
      return p;
    }
  }
  const local = join(surfacesRoot, "tokens.css");
  if (existsSync(local)) return local;
  return join(KIT_DIR, "tokens.css");
}

function mustSurface(projectRoot, name) {
  const found = findSurface(projectRoot, name);
  if (!found) {
    throw new ReplayError(
      `surface "${name}" not found (looked in prototypes/${name} and examples/${name})`,
    );
  }
  return found;
}

function findSurface(projectRoot, name) {
  const candidates = [
    { dir: join(projectRoot, "prototypes", name), surfacesRoot: join(projectRoot, "prototypes") },
    { dir: join(projectRoot, "examples", name), surfacesRoot: join(projectRoot, "examples") },
  ];
  return candidates.find((c) => existsSync(join(c.dir, "ops.jsonl"))) ?? null;
}

function findProjectRoot(start) {
  let dir = start;
  let gitRoot = null;
  while (true) {
    if (existsSync(join(dir, "prototypes")) || existsSync(join(dir, "examples"))) {
      return dir;
    }
    if (existsSync(join(dir, ".git"))) gitRoot = dir;
    const parent = dirname(dir);
    if (parent === dir) return gitRoot || start;
    dir = parent;
  }
}

function assertName(name) {
  if (!name) fail("surface name is required");
  if (!NAME_RE.test(name)) {
    fail("surface name must be kebab-case (e.g. checkout-flow)");
  }
}

function fail(message) {
  process.stderr.write(`revie: ${message}\n`);
  process.exit(1);
}

main();
