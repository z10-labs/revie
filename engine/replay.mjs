import { readFileSync } from "node:fs";
import { parseHTML } from "linkedom";

export class ReplayError extends Error {
  constructor(message) {
    super(message);
    this.name = "ReplayError";
  }
}

const ROOT_IDS = new Set(["doc", "head", "body"]);

export function parseOpsJsonl(text, fileLabel = "ops.jsonl") {
  const changesets = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const trimmed = lines[i].trim();
    if (!trimmed) continue;
    let obj;
    try {
      obj = JSON.parse(trimmed);
    } catch {
      throw new ReplayError(`${fileLabel}:${i + 1}: invalid JSON`);
    }
    changesets.push(obj);
  }
  return changesets;
}

export function loadOps(filePath) {
  return parseOpsJsonl(readFileSync(filePath, "utf8"), filePath);
}

export function replay(changesets, { seedHtml, through } = {}) {
  if (!Array.isArray(changesets) || changesets.length === 0) {
    throw new ReplayError("ops.jsonl is empty");
  }
  const end = through === undefined ? changesets.length : through;
  if (!Number.isInteger(end) || end < 1 || end > changesets.length) {
    throw new ReplayError(`version ${through} is out of range (1–${changesets.length})`);
  }

  let document = null;
  let sawInit = false;

  for (let i = 0; i < end; i += 1) {
    const cs = changesets[i];
    const expectedV = i + 1;
    validateChangeset(cs, expectedV, i === 0 ? 0 : expectedV - 1);

    for (let j = 0; j < cs.ops.length; j += 1) {
      const op = cs.ops[j];
      const loc = `v${cs.v} op[${j}] ${op?.op ?? "?"}`;
      if (!op || typeof op.op !== "string") {
        throw new ReplayError(`${loc}: missing op`);
      }
      if (op.op === "init") {
        if (sawInit) throw new ReplayError(`${loc}: init already applied`);
        if (cs.v !== 1 || j !== 0) {
          throw new ReplayError(`${loc}: init is only allowed as the first op of v1`);
        }
        const html = typeof op.html === "string" && op.html.trim() ? op.html : seedHtml;
        if (!html) throw new ReplayError(`${loc}: no seed HTML`);
        document = parseDocument(html);
        sawInit = true;
        assertUniqueIds(document, loc);
        continue;
      }
      if (!document) {
        throw new ReplayError(`${loc}: document not initialized`);
      }
      applyOp(document, op, loc);
      assertUniqueIds(document, loc);
    }
  }

  if (!document) throw new ReplayError("replay produced no document");
  return document;
}

export function serializeDocument(document) {
  const root = document.documentElement?.outerHTML ?? "";
  return `<!DOCTYPE html>\n${root}\n`;
}

export function ensureKitLinks(document) {
  const head = document.getElementById("head") ?? document.querySelector("head");
  if (!head) throw new ReplayError("seed document is missing head");
  for (const href of ["../_kit/tokens.css", "../_kit/primitives.css"]) {
    const exists = [...head.querySelectorAll("link[rel='stylesheet']")].some(
      (link) => link.getAttribute("href") === href,
    );
    if (!exists) {
      const link = document.createElement("link");
      link.setAttribute("rel", "stylesheet");
      link.setAttribute("href", href);
      head.appendChild(link);
    }
  }
}

export function idsTouched(changeset, seedHtml = "") {
  const ids = new Set();
  for (const op of changeset.ops ?? []) {
    if (op.id) ids.add(op.id);
    if (op.parent) ids.add(op.parent);
    if (op.before) ids.add(op.before);
    if (op.after) ids.add(op.after);
    if (op.op === "init") {
      const html = op.html || seedHtml;
      if (html) for (const id of idsInHtml(html)) ids.add(id);
    }
    if (op.op === "insert" && op.html) {
      for (const id of idsInHtml(op.html)) ids.add(id);
    }
  }
  return [...ids];
}

function validateChangeset(cs, expectedV, expectedParent) {
  if (!cs || typeof cs !== "object") throw new ReplayError(`v${expectedV}: changeset is not an object`);
  if (cs.v !== expectedV) {
    throw new ReplayError(`expected v=${expectedV}, got v=${cs.v}`);
  }
  if (cs.parent !== expectedParent) {
    throw new ReplayError(`v${cs.v}: parent must be ${expectedParent}, got ${cs.parent}`);
  }
  if (typeof cs.summary !== "string" || !cs.summary.trim()) {
    throw new ReplayError(`v${cs.v}: summary is required`);
  }
  if (!Array.isArray(cs.ops) || cs.ops.length === 0) {
    throw new ReplayError(`v${cs.v}: ops must be a non-empty array`);
  }
}

function parseDocument(html) {
  const { document } = parseHTML(html);
  if (!document?.documentElement) {
    throw new ReplayError("init HTML did not parse to a document");
  }
  for (const id of ["doc", "head", "body", "main"]) {
    if (!document.getElementById(id)) {
      throw new ReplayError(`seed HTML is missing required id "${id}"`);
    }
  }
  return document;
}

function applyOp(document, op, loc) {
  switch (op.op) {
    case "insert":
      return opInsert(document, op, loc);
    case "remove":
      return opRemove(document, op, loc);
    case "move":
      return opMove(document, op, loc);
    case "text":
      return opText(document, op, loc);
    case "attr":
      return opAttr(document, op, loc);
    case "class":
      return opClass(document, op, loc);
    case "style":
      return opStyle(document, op, loc);
    default:
      throw new ReplayError(`${loc}: unknown op "${op.op}"`);
  }
}

function opInsert(document, op, loc) {
  const parent = mustGet(document, op.parent, loc, "parent");
  if (typeof op.html !== "string" || !op.html.trim()) {
    throw new ReplayError(`${loc}: insert requires html`);
  }
  if (typeof op.id !== "string" || !op.id) {
    throw new ReplayError(`${loc}: insert requires id`);
  }
  const nodes = parseFragment(document, op.html);
  if (nodes.length === 0) throw new ReplayError(`${loc}: insert html was empty`);

  const firstEl = nodes.find((n) => n.nodeType === 1);
  if (firstEl && !firstEl.id) firstEl.id = op.id;

  const fragmentIds = collectIdsFromNodes(nodes);
  if (new Set(fragmentIds).size !== fragmentIds.length) {
    throw new ReplayError(`${loc}: insert html has duplicate ids`);
  }
  if (!fragmentIds.includes(op.id)) {
    throw new ReplayError(`${loc}: insert html does not contain id "${op.id}"`);
  }
  for (const id of fragmentIds) {
    if (document.getElementById(id)) {
      throw new ReplayError(`${loc}: id "${id}" already exists`);
    }
  }
  place(document, parent, nodes, op, loc);
}

function opRemove(document, op, loc) {
  const el = mustGet(document, op.id, loc, "id");
  if (ROOT_IDS.has(el.id)) {
    throw new ReplayError(`${loc}: cannot remove root id "${el.id}"`);
  }
  el.remove();
}

function opMove(document, op, loc) {
  const el = mustGet(document, op.id, loc, "id");
  if (ROOT_IDS.has(el.id) || el.id === "main") {
    throw new ReplayError(`${loc}: cannot move id "${el.id}"`);
  }
  const parent = mustGet(document, op.parent, loc, "parent");
  if (el.contains(parent)) {
    throw new ReplayError(`${loc}: cannot move "${op.id}" into its descendant`);
  }
  place(document, parent, [el], op, loc);
}

function opText(document, op, loc) {
  const el = mustGet(document, op.id, loc, "id");
  if (typeof op.value !== "string") {
    throw new ReplayError(`${loc}: text requires string value`);
  }
  el.textContent = op.value;
}

function opAttr(document, op, loc) {
  const el = mustGet(document, op.id, loc, "id");
  if (typeof op.name !== "string" || !op.name) {
    throw new ReplayError(`${loc}: attr requires name`);
  }
  if (op.name === "id") throw new ReplayError(`${loc}: cannot change id via attr`);
  if (op.value === null) {
    el.removeAttribute(op.name);
    return;
  }
  if (typeof op.value !== "string") {
    throw new ReplayError(`${loc}: attr value must be a string or null`);
  }
  el.setAttribute(op.name, op.value);
}

function opClass(document, op, loc) {
  const el = mustGet(document, op.id, loc, "id");
  const add = op.add ?? [];
  const remove = op.remove ?? [];
  if (!Array.isArray(add) || !Array.isArray(remove)) {
    throw new ReplayError(`${loc}: class add/remove must be arrays`);
  }
  if (add.length === 0 && remove.length === 0) {
    throw new ReplayError(`${loc}: class requires add or remove`);
  }
  for (const name of remove) el.classList.remove(name);
  for (const name of add) el.classList.add(name);
}

function opStyle(document, op, loc) {
  const el = mustGet(document, op.id, loc, "id");
  const set = op.set ?? {};
  const unset = op.unset ?? [];
  if (typeof set !== "object" || set === null || Array.isArray(set)) {
    throw new ReplayError(`${loc}: style set must be an object`);
  }
  if (!Array.isArray(unset)) throw new ReplayError(`${loc}: style unset must be an array`);
  const keys = [...Object.keys(set), ...unset];
  if (keys.length === 0) throw new ReplayError(`${loc}: style requires set or unset`);
  for (const name of keys) {
    if (!name.startsWith("--")) {
      throw new ReplayError(`${loc}: style only allows CSS variables (got "${name}")`);
    }
  }
  for (const name of unset) el.style.removeProperty(name);
  for (const [name, value] of Object.entries(set)) {
    if (typeof value !== "string") {
      throw new ReplayError(`${loc}: style value for "${name}" must be a string`);
    }
    el.style.setProperty(name, value);
  }
}

function place(document, parent, nodes, op, loc) {
  if (op.before && op.after) {
    throw new ReplayError(`${loc}: use before or after, not both`);
  }
  const frag = document.createDocumentFragment();
  for (const node of nodes) frag.appendChild(node);

  if (op.before) {
    const ref = mustGet(document, op.before, loc, "before");
    if (ref.parentNode !== parent) {
      throw new ReplayError(`${loc}: before "${op.before}" is not a child of "${parent.id}"`);
    }
    parent.insertBefore(frag, ref);
    return;
  }
  if (op.after) {
    const ref = mustGet(document, op.after, loc, "after");
    if (ref.parentNode !== parent) {
      throw new ReplayError(`${loc}: after "${op.after}" is not a child of "${parent.id}"`);
    }
    parent.insertBefore(frag, ref.nextSibling);
    return;
  }
  parent.appendChild(frag);
}

function parseFragment(document, html) {
  const template = document.createElement("template");
  template.innerHTML = html;
  const nodes = [...template.content.childNodes].filter((node) => {
    if (node.nodeType === 3) return node.textContent.trim().length > 0;
    return node.nodeType === 1;
  });
  if (nodes.length > 0) return nodes;

  const { document: tmp } = parseHTML(`<!DOCTYPE html><html><body>${html}</body></html>`);
  const fallback = [...tmp.body.childNodes].filter((node) => {
    if (node.nodeType === 3) return node.textContent.trim().length > 0;
    return node.nodeType === 1;
  });
  return fallback.map((node) => document.importNode(node, true));
}

function mustGet(document, id, loc, field) {
  if (typeof id !== "string" || !id) {
    throw new ReplayError(`${loc}: ${field} is required`);
  }
  const el = document.getElementById(id);
  if (!el) throw new ReplayError(`${loc}: ${field} "${id}" not found`);
  return el;
}

function collectIds(root) {
  const ids = [];
  const walk = (el) => {
    if (el.nodeType !== 1) return;
    if (el.id) ids.push(el.id);
    for (const child of el.children ?? []) walk(child);
  };
  walk(root);
  return ids;
}

function collectIdsFromNodes(nodes) {
  return nodes.flatMap((node) => collectIds(node));
}

function idsInHtml(html) {
  const wrapped = /<html[\s>]/i.test(html)
    ? html
    : `<!DOCTYPE html><html><body>${html}</body></html>`;
  const { document } = parseHTML(wrapped);
  return [...document.querySelectorAll("[id]")].map((el) => el.id);
}

function assertUniqueIds(document, loc) {
  const ids = [...document.querySelectorAll("[id]")].map((el) => el.id);
  const seen = new Set();
  for (const id of ids) {
    if (seen.has(id)) throw new ReplayError(`${loc}: duplicate id "${id}"`);
    seen.add(id);
  }
}
