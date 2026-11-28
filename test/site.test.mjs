// =============================================================================
// Checks for the ectolink holding page. Run with:   node --test
// =============================================================================
//
// Built-in Node modules only: nothing to install, no package.json. Everything
// under public/ is served as-is by whatever static host the folder is pointed
// at, so these tests are the only thing standing between a bad commit and the
// live page. They check the files, not a running server.
// =============================================================================

import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PUBLIC = path.join(REPO, "public");
const SITE_URL = "https://ectolink.org/";
const CANONICAL = `<link rel="canonical" href="${SITE_URL}">`;
const HTML_FILES = ["index.html", "404.html"];

const read = (rel) => fs.readFileSync(path.join(PUBLIC, rel), "utf8");

// Comments in these pages quote tags and URLs while explaining them; only real
// markup counts, so every check on tags runs against the comment-free version.
const stripComments = (html) => html.replace(/<!--[\s\S]*?-->/g, "");

// Every file under a directory, as forward-slash paths relative to it.
function walk(dir, skip = new Set()) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skip.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      for (const rel of walk(full, skip)) out.push(`${entry.name}/${rel}`);
    } else {
      out.push(entry.name);
    }
  }
  return out;
}

for (const file of HTML_FILES) {
  test(`${file}: is a complete document`, () => {
    const html = read(file);
    assert.match(html, /^<!doctype html>\n/);
    assert.match(html, /<\/html>\s*$/);
  });

  test(`${file}: every local href/src points at a file in public/`, () => {
    const html = stripComments(read(file));
    const refs = [...html.matchAll(/\b(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    assert.ok(refs.length > 0, "expected at least one href/src");

    for (const ref of refs) {
      if (/^[a-z]+:/i.test(ref)) continue; // absolute URLs are checked below
      const rel = ref.split(/[?#]/)[0];
      assert.ok(!rel.startsWith("/"), `${ref}: use a relative path, not root-relative`);
      assert.ok(
        fs.existsSync(path.join(PUBLIC, rel)),
        `${ref} does not exist in public/`,
      );
    }
  });

  test(`${file}: loads nothing from other sites`, () => {
    const html = stripComments(read(file));
    const urls = [...html.matchAll(/(?:https?:)?\/\/[^\s"'<>)]+/g)].map((m) => m[0]);
    for (const url of urls) {
      assert.ok(url.startsWith(SITE_URL), `${url} points outside ${SITE_URL}`);
    }
  });

  test(`${file}: never carries noindex`, () => {
    assert.doesNotMatch(stripComments(read(file)), /noindex/i);
  });
}

test("index.html: canonical names the domain, exactly once", () => {
  const html = stripComments(read("index.html"));
  const canonicals = html.match(/<link rel="canonical"[^>]*>/g) ?? [];
  assert.deepEqual(canonicals, [CANONICAL]);
});

test("404.html: has no canonical (it is not the homepage)", () => {
  assert.doesNotMatch(stripComments(read("404.html")), /rel="canonical"/);
});

test("404.html: is index.html minus the canonical, plus its leading comment", () => {
  const index = read("index.html");
  const notFound = read("404.html");

  // 404.html = "<!doctype html>\n" + "<!-- ... -->\n" + the rest of index.html.
  const match = notFound.match(/^<!doctype html>\n<!--[\s\S]*?-->\n/);
  assert.ok(match, "404.html must open with the doctype then its explanatory comment");
  const rebuilt = "<!doctype html>\n" + notFound.slice(match[0].length);

  const expected = index
    .split("\n")
    .filter((line) => line.trim() !== CANONICAL)
    .join("\n");

  assert.equal(
    rebuilt,
    expected,
    "404.html has drifted from index.html — regenerate it from index.html",
  );
});

test("site.webmanifest: parses and every icon exists", () => {
  const manifest = JSON.parse(read("site.webmanifest"));
  assert.ok(Array.isArray(manifest.icons) && manifest.icons.length > 0);
  for (const icon of manifest.icons) {
    assert.ok(fs.existsSync(path.join(PUBLIC, icon.src)), `${icon.src} missing`);
  }
});

test("og-image.png: is 1200×630, the size the preview-card tags declare", () => {
  const png = fs.readFileSync(path.join(PUBLIC, "icons/og-image.png"));
  assert.equal(png.toString("latin1", 1, 4), "PNG");
  // The IHDR chunk always comes first: width and height are the big-endian
  // 32-bit integers at bytes 16 and 20.
  assert.equal(png.readUInt32BE(16), 1200);
  assert.equal(png.readUInt32BE(20), 630);
});

test("public/: holds only servable site files", () => {
  const allowed = new Set([".html", ".ico", ".png", ".svg", ".webmanifest"]);
  for (const rel of walk(PUBLIC)) {
    assert.ok(
      !rel.split("/").some((part) => part.startsWith(".")),
      `${rel}: dotfiles must not be published`,
    );
    assert.ok(allowed.has(path.extname(rel)), `${rel}: not a site file`);
  }
});

test("wrangler.jsonc: serves public/ as static assets with the branded 404", () => {
  // JSONC: drop whole-line // comments, then it is plain JSON.
  const source = fs
    .readFileSync(path.join(REPO, "wrangler.jsonc"), "utf8")
    .split("\n")
    .filter((line) => !line.trim().startsWith("//"))
    .join("\n");
  const config = JSON.parse(source);

  assert.equal(config.name, "ectolink-coming-soon", "must match the Worker in the dashboard");
  assert.equal(config.assets?.directory, "./public");
  assert.equal(config.assets?.not_found_handling, "404-page");
  assert.equal(config.main, undefined, "static assets only: no Worker script");
});

test("repo: no npm, and no leftovers from earlier hosting setups", () => {
  for (const name of ["package.json", "package-lock.json", "node_modules"]) {
    assert.ok(!fs.existsSync(path.join(REPO, name)), `${name} should not exist`);
  }

  const self = path.relative(REPO, fileURLToPath(import.meta.url)).split(path.sep).join("/");
  const banned = /heroku|github\.io|github pages|jekyll|slugignore|procfile|python/i;

  for (const rel of walk(REPO, new Set([".git", ".DS_Store", ".wrangler"]))) {
    if (rel === self || /\.(png|ico)$/.test(rel)) continue;
    const text = fs.readFileSync(path.join(REPO, rel), "utf8");
    const hit = text.match(banned);
    assert.equal(hit, null, `${rel} mentions "${hit?.[0]}"`);
  }
});
