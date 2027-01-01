"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const zlib = require("node:zlib");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const readBuf = (file) => fs.readFileSync(path.join(ROOT, file));
const html = () => read("index.html");

const SITE_PAGES = ["index.html", "hub/index.html", "cv/index.html"];
const ALL_HTML_PAGES = ["index.html", "hub/index.html", "cv/index.html", "404.html"];
const VOID_TAGS = new Set([
  "area", "base", "br", "col", "embed", "hr", "img", "input",
  "link", "meta", "param", "source", "track", "wbr",
]);

const CATS = ["finance", "strategy", "org", "earlier"];
const PAPER_SLUGS = [
  "paper-1-chunking-rag",
  "paper-2-ai-banking",
  "paper-3-blockchain-banking",
  "paper-4-green-finance",
  "paper-5-prime-bank",
];
const REPORT_FILES = [
  "report-1-dse-event-study.pdf",
  "report-2-square-pharma-dcf.xlsx",
  "report-3-city-bank-prudential-risk.pdf",
  "report-4-crown-cement-working-capital.pdf",
  "report-5-strategic-hrm-analytics.pdf",
  "report-6-behavioral-governance.pdf",
  "report-7-grameenphone-strategy.pdf",
  "report-8-pharma-aids-fsa.pdf",
  "report-9-toyota-international-business.pdf",
  "report-10-sundarban-honey-marketing.pdf",
];
const IMAGES = [
  "ibadah-quest-mobile.png",
  "nori.jpg",
  "bangubhozon.jpg",
  "cafe-neptune.jpg",
];

function parseAttrs(raw) {
  const attrs = [];
  const re = /([a-zA-Z_:][a-zA-Z0-9_.:-]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let m;
  while ((m = re.exec(raw))) {
    attrs.push({
      name: m[1].toLowerCase(),
      value: m[2] ?? m[3] ?? m[4] ?? "",
    });
  }
  return attrs;
}

function getAttr(node, name) {
  const found = node.attrs.find((a) => a.name === name);
  return found ? found.value : null;
}

function tokenizeHtml(source) {
  const tokens = [];
  const re = /<!--[\s\S]*?-->|<!DOCTYPE[^>]*>|<(script|style)\b([^>]*)>([\s\S]*?)<\/\1\s*>|<\/([a-zA-Z][a-zA-Z0-9-]*)\s*>|<([a-zA-Z][a-zA-Z0-9-]*)(\s[^>]*?)?\/?>/gi;
  let m;
  while ((m = re.exec(source))) {
    if (m[0].startsWith("<!--") || /^<!DOCTYPE/i.test(m[0])) continue;
    const line = source.slice(0, m.index).split("\n").length;
    if (m[1]) {
      const tag = m[1].toLowerCase();
      tokens.push({ type: "open", tag, attrs: parseAttrs(m[2] || ""), line, rawText: m[3] || "" });
      tokens.push({ type: "close", tag, line });
    } else if (m[4]) {
      tokens.push({ type: "close", tag: m[4].toLowerCase(), line });
    } else if (m[5]) {
      const tag = m[5].toLowerCase();
      tokens.push({ type: "open", tag, attrs: parseAttrs(m[6] || ""), line });
    }
  }
  return tokens;
}

function inspectHtml(relPath) {
  const source = read(relPath);
  const tokens = tokenizeHtml(source);
  const stack = [];
  const issues = [];
  const ids = new Map();
  const opens = [];
  const headings = [];
  const refs = [];
  const inlineScripts = [];

  for (const tok of tokens) {
    if (tok.type === "open") {
      opens.push(tok);
      const seen = new Set();
      for (const a of tok.attrs) {
        if (seen.has(a.name)) issues.push(`${relPath}:${tok.line} duplicate attr "${a.name}" on <${tok.tag}>`);
        seen.add(a.name);
        if (["href", "src", "data", "data-src"].includes(a.name)) {
          refs.push({ line: tok.line, tag: tok.tag, attr: a.name, value: a.value });
        }
      }
      const id = getAttr(tok, "id");
      if (id !== null) {
        if (!ids.has(id)) ids.set(id, []);
        ids.get(id).push(tok.line);
      }
      if (/^h[1-6]$/.test(tok.tag)) {
        headings.push({ line: tok.line, level: Number(tok.tag[1]) });
      }
      if (tok.tag === "script" && getAttr(tok, "src") === null) {
        const type = (getAttr(tok, "type") || "").toLowerCase();
        if (!type || type === "text/javascript" || type === "module") {
          inlineScripts.push({ line: tok.line, code: tok.rawText });
        }
      }
      if (!VOID_TAGS.has(tok.tag)) {
        stack.push({ tag: tok.tag, line: tok.line });
      }
    } else if (tok.type === "close") {
      if (VOID_TAGS.has(tok.tag)) continue;
      const top = stack[stack.length - 1];
      if (top && top.tag === tok.tag) {
        stack.pop();
      } else {
        const idx = stack.map((s) => s.tag).lastIndexOf(tok.tag);
        if (idx === -1) {
          issues.push(`${relPath}:${tok.line} stray </${tok.tag}>`);
        } else {
          while (stack.length > idx + 1) {
            const unclosed = stack.pop();
            issues.push(`${relPath}:${unclosed.line} unclosed <${unclosed.tag}> before </${tok.tag}> at L${tok.line}`);
          }
          stack.pop();
        }
      }
    }
  }
  for (const unclosed of stack) {
    issues.push(`${relPath}:${unclosed.line} unclosed <${unclosed.tag}> at EOF`);
  }
  return { source, opens, ids, headings, refs, inlineScripts, issues };
}

function resolveLocalRef(pageFile, rawRef) {
  const clean = rawRef.split("#")[0].split("?")[0];
  if (!clean) return null;
  if (clean.startsWith("/Portfolio/")) {
    return path.join(ROOT, clean.slice("/Portfolio/".length));
  }
  if (clean.startsWith("/")) {
    return path.join(ROOT, clean.slice(1));
  }
  return path.join(path.dirname(path.join(ROOT, pageFile)), clean);
}

function countPdfPages(buf) {
  const latin = buf.toString("latin1");
  const chunks = [latin];
  const streamRe = /stream\r?\n/g;
  let m;
  while ((m = streamRe.exec(latin))) {
    const start = m.index + m[0].length;
    const end = latin.indexOf("endstream", start);
    if (end === -1) break;
    let slice = buf.subarray(start, end);
    while (slice.length && (slice[slice.length - 1] === 0x0a || slice[slice.length - 1] === 0x0d)) {
      slice = slice.subarray(0, slice.length - 1);
    }
    try {
      chunks.push(zlib.inflateSync(slice).toString("latin1"));
    } catch {
      // Non-FlateDecode or encrypted/image stream
    }
  }
  const combined = chunks.join("\n");
  let maxCount = 0;
  for (const pm of combined.matchAll(/<<[\s\S]{0,400}?\/Type\s*\/Pages\b[\s\S]{0,400}?>>/g)) {
    const cm = pm[0].match(/\/Count\s+(\d+)/);
    if (cm) maxCount = Math.max(maxCount, Number(cm[1]));
  }
  if (maxCount > 0) return maxCount;
  return (combined.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
}

function formatExpectedSize(bytes) {
  if (bytes >= 1048576) return `${(bytes / 1048576).toFixed(2)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function getImageDimensions(buf, ext) {
  if (ext === ".png") {
    assert.ok(
      buf.length >= 24 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
      "invalid PNG magic bytes",
    );
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (ext === ".jpg" || ext === ".jpeg") {
    assert.ok(buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff, "invalid JPEG magic bytes");
    let offset = 2;
    while (offset < buf.length - 9) {
      if (buf[offset] !== 0xff) {
        offset += 1;
        continue;
      }
      const marker = buf[offset + 1];
      if (marker === 0xd8 || marker === 0xd9) {
        offset += 2;
        continue;
      }
      const len = buf.readUInt16BE(offset + 2);
      if (marker >= 0xc0 && marker <= 0xc3) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      offset += 2 + len;
    }
    throw new Error("JPEG SOF header not found");
  }
  throw new Error(`unsupported image extension ${ext}`);
}

function readZipEntries(buf) {
  // Locate End of Central Directory record
  let eocdOffset = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  assert.ok(eocdOffset !== -1, "invalid ZIP: EOCD not found");
  const entryCount = buf.readUInt16LE(eocdOffset + 10);
  let cdOffset = buf.readUInt32LE(eocdOffset + 16);
  const entries = new Map();

  for (let i = 0; i < entryCount; i++) {
    assert.strictEqual(buf.readUInt32LE(cdOffset), 0x02014b50, "invalid ZIP central dir entry");
    const method = buf.readUInt16LE(cdOffset + 10);
    const compSize = buf.readUInt32LE(cdOffset + 20);
    const nameLen = buf.readUInt16LE(cdOffset + 28);
    const extraLen = buf.readUInt16LE(cdOffset + 30);
    const commentLen = buf.readUInt16LE(cdOffset + 32);
    const localOffset = buf.readUInt32LE(cdOffset + 42);
    const name = buf.subarray(cdOffset + 46, cdOffset + 46 + nameLen).toString("utf8");
    cdOffset += 46 + nameLen + extraLen + commentLen;

    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    const raw = buf.subarray(dataStart, dataStart + compSize);
    const data = method === 0 ? raw : method === 8 ? zlib.inflateRawSync(raw) : null;
    if (data) entries.set(name, data);
  }
  return entries;
}

test("all HTML pages have valid markup, landmarks, single h1, unique IDs, and working anchors", () => {
  for (const pageFile of ALL_HTML_PAGES) {
    const doc = inspectHtml(pageFile);
    assert.deepStrictEqual(doc.issues, [], `HTML issues in ${pageFile}`);

    for (const [id, lines] of doc.ids.entries()) {
      assert.strictEqual(lines.length, 1, `${pageFile}: duplicate id "${id}" on lines ${lines.join(", ")}`);
    }

    assert.ok(doc.opens.some((el) => el.tag === "header"), `${pageFile}: missing <header>`);
    assert.ok(doc.opens.some((el) => el.tag === "main" && getAttr(el, "id") === "main" && getAttr(el, "tabindex") === "-1"), `${pageFile}: missing <main id="main" tabindex="-1">`);
    assert.ok(
      doc.opens.some((el) => el.tag === "a" && getAttr(el, "href") === "#main"),
      `${pageFile}: missing skip link to #main`,
    );

    const h1s = doc.headings.filter((h) => h.level === 1);
    assert.strictEqual(h1s.length, 1, `${pageFile}: expected exactly 1 <h1>, found ${h1s.length}`);

    for (let i = 1; i < doc.headings.length; i++) {
      assert.ok(
        doc.headings[i].level <= doc.headings[i - 1].level + 1,
        `${pageFile}: skipped heading level h${doc.headings[i - 1].level} -> h${doc.headings[i].level} at L${doc.headings[i].line}`,
      );
    }

    for (const ref of doc.refs) {
      if (ref.attr === "href" && ref.value.startsWith("#") && ref.value.length > 1) {
        const target = ref.value.slice(1);
        assert.ok(doc.ids.has(target), `${pageFile}:${ref.line} broken anchor href="${ref.value}"`);
      }
    }

    for (const el of doc.opens) {
      for (const attrName of ["aria-labelledby", "aria-controls"]) {
        const val = getAttr(el, attrName);
        if (!val) continue;
        for (const idRef of val.trim().split(/\s+/)) {
          assert.ok(doc.ids.has(idRef), `${pageFile}:${el.line} broken ${attrName}="${idRef}"`);
        }
      }
    }
  }

  const indexDoc = inspectHtml("index.html");
  assert.match(indexDoc.source, /<main id="main" tabindex="-1">/);
  assert.match(indexDoc.source, /<h1 id="hero-title">Md\. Mahin Ahmed<\/h1>/);
});

test("SEO, canonical, OG/Twitter, favicon, 404.html, robots.txt, and sitemap.xml are complete", () => {
  const expected = {
    "index.html": "https://ahnafmohsieu.github.io/Portfolio/",
    "cv/index.html": "https://ahnafmohsieu.github.io/Portfolio/cv/",
    "hub/index.html": "https://ahnafmohsieu.github.io/Portfolio/hub/",
  };
  for (const [pageFile, canonicalUrl] of Object.entries(expected)) {
    const doc = inspectHtml(pageFile);
    const meta = (attrName, key) => {
      const el = doc.opens.find((e) => e.tag === "meta" && getAttr(e, attrName) === key);
      return el ? getAttr(el, "content") : null;
    };
    const canonical = doc.opens.find((e) => e.tag === "link" && getAttr(e, "rel") === "canonical");
    const icon = doc.opens.find((e) => e.tag === "link" && getAttr(e, "rel") === "icon");
    assert.strictEqual(canonical ? getAttr(canonical, "href") : null, canonicalUrl, `${pageFile}: bad canonical`);
    assert.ok(icon && getAttr(icon, "href").endsWith("favicon.svg"), `${pageFile}: missing favicon.svg`);
    assert.ok(meta("name", "description"), `${pageFile}: missing description`);
    assert.strictEqual(meta("name", "theme-color"), "#F4F8FC", `${pageFile}: bad theme-color`);
    assert.strictEqual(meta("property", "og:url"), canonicalUrl, `${pageFile}: bad og:url`);
    assert.ok(meta("property", "og:title"), `${pageFile}: missing og:title`);
    assert.ok(meta("property", "og:description"), `${pageFile}: missing og:description`);
    assert.strictEqual(
      meta("property", "og:image"),
      "https://ahnafmohsieu.github.io/Portfolio/assets/og.png",
      `${pageFile}: bad og:image`,
    );
    assert.strictEqual(meta("property", "og:image:width"), "1200", `${pageFile}: bad og:image:width`);
    assert.strictEqual(meta("property", "og:image:height"), "630", `${pageFile}: bad og:image:height`);
    assert.strictEqual(meta("name", "twitter:card"), "summary_large_image", `${pageFile}: bad twitter:card`);
    assert.strictEqual(
      meta("name", "twitter:image"),
      "https://ahnafmohsieu.github.io/Portfolio/assets/og.png",
      `${pageFile}: bad twitter:image`,
    );
    assert.ok(meta("name", "twitter:image:alt"), `${pageFile}: missing twitter:image:alt`);
  }

  const errPage = read("404.html");
  assert.match(errPage, /<meta name="robots" content="noindex">/);
  assert.match(errPage, /href="\/Portfolio\/"/);
  assert.match(errPage, /href="\/Portfolio\/cv\/"/);
  assert.match(errPage, /href="\/Portfolio\/hub\/"/);

  const robots = read("robots.txt");
  assert.match(robots, /User-agent:\s*\*/i);
  assert.match(robots, /Allow:\s*\//i);
  assert.match(robots, /Sitemap:\s*https:\/\/ahnafmohsieu\.github\.io\/Portfolio\/sitemap\.xml/i);

  const sitemap = read("sitemap.xml");
  assert.match(sitemap, /^<\?xml version="1\.0" encoding="UTF-8"\?>/);
  for (const url of Object.values(expected)) {
    assert.ok(sitemap.includes(`<loc>${url}</loc>`), `sitemap.xml missing ${url}`);
  }
});

test("stylesheets and cv share Sky Light & Black-Text tokens, valid CSS, and reduced motion", () => {
  for (const file of ["styles.css", "hub/styles.css", "cv/index.html", "404.html"]) {
    const content = read(file);
    assert.ok(content.includes("#F4F8FC"), `${file} missing #F4F8FC`);
    assert.ok(content.includes("#111111"), `${file} missing #111111`);
    assert.ok(content.includes("#38BDF8"), `${file} missing #38BDF8`);
    if (file !== "404.html") {
      assert.ok(content.includes("--control-border: #8EB2CC"), `${file} missing --control-border: #8EB2CC`);
    }

    const css = file.endsWith(".html")
      ? (content.match(/<style[^>]*>([\s\S]*?)<\/style>/i) || ["", ""])[1]
      : content;
    const stripped = css.replace(/\/\*[\s\S]*?\*\//g, "");
    const opens = (stripped.match(/\{/g) || []).length;
    const closes = (stripped.match(/\}/g) || []).length;
    assert.strictEqual(opens, closes, `${file}: unbalanced CSS braces (${opens}/${closes})`);
    assert.match(stripped, /prefers-reduced-motion:\s*reduce/, `${file}: missing prefers-reduced-motion rule`);

    const defined = new Set([...stripped.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)].map((m) => m[1]));
    for (const m of stripped.matchAll(/var\(\s*(--[a-zA-Z0-9-]+)/g)) {
      assert.ok(defined.has(m[1]), `${file}: undefined CSS variable ${m[1]}`);
    }
    for (const m of stripped.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) {
      const ref = m[1].trim();
      if (/^(https?:|data:|#)/.test(ref)) continue;
      assert.ok(fs.existsSync(resolveLocalRef(file, ref)), `${file}: missing CSS url() asset ${ref}`);
    }
  }
});

test("no inline event handlers, unsafe links, or dead 404 repo links", () => {
  for (const file of ALL_HTML_PAGES) {
    const doc = inspectHtml(file);
    for (const el of doc.opens) {
      for (const a of el.attrs) {
        assert.doesNotMatch(a.name, /^on[a-z]+$/, `${file}:${el.line} inline handler "${a.name}" on <${el.tag}>`);
        if (["href", "src", "data", "data-src"].includes(a.name)) {
          assert.doesNotMatch(a.value.trim(), /^javascript:/i, `${file}:${el.line} javascript: URL on <${el.tag}>`);
        }
      }
      if (el.tag === "a" && getAttr(el, "target") === "_blank") {
        const rel = (getAttr(el, "rel") || "").toLowerCase();
        assert.ok(rel.includes("noopener"), `${file}:${el.line} target="_blank" missing rel="noopener"`);
      }
    }
    assert.doesNotMatch(doc.source, /Iron-Build|Clash-of-Clans-Exp-Simulator/i, `${file} references deleted repo`);
    assert.doesNotMatch(doc.source, /github\.io\/CV\//i, `${file} references moved CV URL`);
  }
});

test("builds section references all 4 images with valid PNG/JPEG dimensions and alt text", () => {
  const doc = inspectHtml("index.html");
  assert.match(doc.source, /id="builds"/);
  for (const name of ["Ibadah Quest", "NORI", "Bangu Bhozon", "Cafe Neptune"]) {
    assert.ok(doc.source.includes(name), `index.html missing "${name}"`);
  }

  const imgEls = doc.opens.filter((el) => el.tag === "img");
  assert.strictEqual(imgEls.length, IMAGES.length, `expected ${IMAGES.length} <img> elements`);
  const referenced = new Set();
  for (const el of imgEls) {
    const src = getAttr(el, "src");
    const alt = getAttr(el, "alt");
    const width = Number(getAttr(el, "width"));
    const height = Number(getAttr(el, "height"));
    assert.ok(alt && alt.trim().length >= 10, `img ${src} missing descriptive alt`);
    const filePath = resolveLocalRef("index.html", src);
    assert.ok(fs.existsSync(filePath), `missing image ${src}`);
    const buf = fs.readFileSync(filePath);
    assert.ok(buf.length > 20000, `image too small: ${src}`);
    const dims = getImageDimensions(buf, path.extname(filePath).toLowerCase());
    assert.strictEqual(width, dims.width, `${src}: width attr ${width} != actual ${dims.width}`);
    assert.strictEqual(height, dims.height, `${src}: height attr ${height} != actual ${dims.height}`);
    referenced.add(path.basename(filePath));
  }
  assert.deepStrictEqual([...referenced].sort(), [...IMAGES].sort());
});

test("research section links five manuscripts accurately with valid PDFs and page/size labels", () => {
  const page = html();
  const doc = inspectHtml("index.html");
  const paperItems = doc.opens.filter((el) => el.tag === "li" && (getAttr(el, "class") || "").split(/\s+/).includes("paper"));
  assert.strictEqual(paperItems.length, 5);

  for (const file of ["index.html", "hub/index.html", "README.md"]) {
    const text = read(file);
    assert.doesNotMatch(
      text,
      /peer[- ]reviewed article|published in|accepted in|forthcoming in|in press|journal article/i,
      `${file} makes an unverified publication claim`,
    );
  }
  assert.doesNotMatch(page, /Diffusion Ledger/i);
  assert.match(page, /None is published or accepted yet\./i);

  const paperLinks = [...page.matchAll(/<a\b[^>]*href="(assets\/papers\/[^"]+\.pdf)"[^>]*>([^<]+)<\/a>/g)];
  assert.deepStrictEqual(
    paperLinks.map((m) => path.basename(m[1], ".pdf")).sort(),
    [...PAPER_SLUGS].sort(),
  );

  for (const [, relHref, label] of paperLinks) {
    const buf = readBuf(relHref);
    assert.ok(buf.length > 100000, `${relHref} looks truncated`);
    assert.strictEqual(buf.subarray(0, 5).toString("latin1"), "%PDF-", `${relHref} invalid PDF header`);
    const pages = countPdfPages(buf);
    const size = formatExpectedSize(buf.length);
    assert.ok(label.includes(`${pages}p`), `${relHref}: label "${label}" does not match actual ${pages}p`);
    assert.ok(label.includes(size), `${relHref}: label "${label}" does not match actual ${size}`);
  }
});

test("finance section links ten deliverables with matching filter counts, PDFs, and clean XLSX", () => {
  const page = html();
  const doc = inspectHtml("index.html");

  const rows = doc.opens.filter(
    (el) => el.tag === "li" && (getAttr(el, "class") || "").split(/\s+/).includes("report-row"),
  );
  assert.strictEqual(rows.length, 10);

  const rowCounts = { all: rows.length };
  for (const row of rows) {
    const cat = getAttr(row, "data-cat");
    assert.ok(CATS.includes(cat), `unknown category ${cat}`);
    rowCounts[cat] = (rowCounts[cat] || 0) + 1;
  }

  const chipMatches = [...page.matchAll(/<button\b[^>]*class="[^"]*\bchip\b[^"]*"[^>]*data-cat="([a-z]+)"[^>]*>([^<]+)<\/button>/g)];
  assert.deepStrictEqual(
    chipMatches.map((m) => m[1]).sort(),
    ["all", "earlier", "finance", "org", "strategy"],
  );
  for (const [, cat, label] of chipMatches) {
    const m = label.match(/\((\d+)\)\s*$/);
    assert.ok(m, `chip "${label}" missing count`);
    assert.strictEqual(Number(m[1]), rowCounts[cat], `chip "${label}" count != actual ${rowCounts[cat]}`);
  }

  assert.match(page, /<p class="sr-only" aria-live="polite" id="filter-status"><\/p>/);

  const reportLinks = [...page.matchAll(/<a\b[^>]*href="(assets\/reports\/[^"]+)"[^>]*>([^<]+)<\/a>/g)];
  assert.deepStrictEqual(
    reportLinks.map((m) => path.basename(m[1])).sort(),
    [...REPORT_FILES].sort(),
  );

  for (const [, relHref, label] of reportLinks) {
    const buf = readBuf(relHref);
    assert.ok(buf.length > 15000, `report file too small: ${relHref}`);
    const size = formatExpectedSize(buf.length);
    assert.ok(label.includes(size), `${relHref}: label "${label}" does not match actual ${size}`);
    if (relHref.endsWith(".pdf")) {
      assert.strictEqual(buf.subarray(0, 5).toString("latin1"), "%PDF-", `${relHref} invalid PDF header`);
      const pages = countPdfPages(buf);
      assert.ok(label.includes(`${pages}p`), `${relHref}: label "${label}" does not match actual ${pages}p`);
    } else if (relHref.endsWith(".xlsx")) {
      const entries = readZipEntries(buf);
      const wbXml = entries.get("xl/workbook.xml").toString("utf8");
      const sheetCount = (wbXml.match(/<sheet\b/g) || []).length;
      let formulas = 0;
      let uncached = 0;
      let errCells = 0;
      for (const [name, data] of entries.entries()) {
        if (!/^xl\/worksheets\/sheet\d+\.xml$/.test(name)) continue;
        const xml = data.toString("utf8");
        for (const cm of xml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
          if (/\bt="e"/.test(cm[1])) errCells += 1;
          if (/<f\b/.test(cm[2])) {
            formulas += 1;
            if (!/<v>[^<]+<\/v>/.test(cm[2])) uncached += 1;
          }
        }
      }
      assert.strictEqual(sheetCount, 5, `XLSX sheet count ${sheetCount} != 5`);
      assert.strictEqual(formulas, 238, `XLSX formula count ${formulas} != 238`);
      assert.strictEqual(uncached, 0, `XLSX has ${uncached} uncached formulas`);
      assert.strictEqual(errCells, 0, `XLSX has ${errCells} error cells`);
      assert.match(page, /5 sheets\s*&middot;\s*238 formulas/);
    }
  }
});

test("CV viewer has ARIA tabs, noscript links, valid inline script, and 1-page PDF editions", () => {
  assert.match(html(), /href="cv\/"/);
  const cvDoc = inspectHtml("cv/index.html");
  assert.ok(cvDoc.opens.some((e) => getAttr(e, "role") === "tablist"), "cv missing role=tablist");
  const tabs = cvDoc.opens.filter((e) => getAttr(e, "role") === "tab");
  assert.strictEqual(tabs.length, 2, "cv should have 2 role=tab buttons");
  assert.strictEqual(getAttr(tabs[0], "aria-selected"), "true");
  assert.strictEqual(getAttr(tabs[1], "aria-selected"), "false");
  assert.ok(cvDoc.opens.some((e) => getAttr(e, "role") === "tabpanel"), "cv missing role=tabpanel");
  assert.match(cvDoc.source, /<noscript>[\s\S]*Mahin_Ahmed_General_CV\.pdf[\s\S]*Mahin_Ahmed_Banking_CV\.pdf[\s\S]*<\/noscript>/);

  assert.ok(cvDoc.inlineScripts.length >= 1, "cv missing inline script");
  for (const s of cvDoc.inlineScripts) {
    new vm.Script(s.code, { filename: `cv/index.html:${s.line}` });
  }

  for (const file of ["Mahin_Ahmed_General_CV.pdf", "Mahin_Ahmed_Banking_CV.pdf"]) {
    const buf = readBuf(path.join("cv", file));
    assert.ok(buf.length > 1000, `cv/${file} looks truncated`);
    assert.strictEqual(buf.subarray(0, 5).toString("latin1"), "%PDF-", `cv/${file} invalid PDF header`);
    assert.strictEqual(countPdfPages(buf), 1, `cv/${file} expected 1 page`);
    assert.ok(cvDoc.source.includes(file), `cv/index.html does not reference ${file}`);
  }
  assert.match(cvDoc.source, /1 PAGE/i);
});

test("about and contact sections include real destinations and LinkedIn", () => {
  const page = html();
  assert.match(page, /id="about"/);
  assert.match(page, /id="contact"/);
  assert.match(page, /mailto:mahinahmed923@gmail\.com/);
  assert.match(page, /https:\/\/github\.com\/AhnafMohsieu/);
  assert.match(page, /https:\/\/linkedin\.com\/in\/mdmahinahmed/);
  assert.match(page, /id="year">\d{4}</);
});

test("every local reference across HTML and Markdown resolves, with no orphan assets", () => {
  const referencedAssets = new Set();
  for (const pageFile of ALL_HTML_PAGES) {
    const doc = inspectHtml(pageFile);
    const localRefs = doc.refs.filter((r) => !/^(https?:|mailto:|tel:|#|data:)/i.test(r.value));
    assert.ok(localRefs.length >= 3, `${pageFile}: expected local references`);
    for (const ref of localRefs) {
      const target = resolveLocalRef(pageFile, ref.value);
      if (!target) continue;
      assert.ok(fs.existsSync(target), `${pageFile}:${ref.line} missing local ${ref.attr}="${ref.value}"`);
      if (pageFile === "index.html") referencedAssets.add(path.resolve(target));
    }
  }

  for (const dir of ["assets/images", "assets/papers", "assets/reports"]) {
    for (const entry of fs.readdirSync(path.join(ROOT, dir))) {
      const full = path.resolve(ROOT, dir, entry);
      assert.ok(referencedAssets.has(full), `unreferenced orphan asset: ${dir}/${entry}`);
    }
  }

  for (const md of ["README.md", "docs/profile-readme.md"]) {
    const text = read(md);
    for (const m of text.matchAll(/(?:src="([^"]+)"|\]\(([^)]+)\))/g)) {
      const ref = m[1] || m[2];
      if (/^(https?:|mailto:|#)/i.test(ref)) continue;
      assert.ok(fs.existsSync(resolveLocalRef(md, ref)), `${md}: missing local ref ${ref}`);
    }
  }
});

test("og.png, favicon.svg, and README screenshots are valid rendered assets", () => {
  const ogBuf = readBuf("assets/og.png");
  assert.ok(ogBuf.length > 15000, "og.png looks blank or tiny");
  assert.deepStrictEqual(getImageDimensions(ogBuf, ".png"), { width: 1200, height: 630 });

  const favicon = read("assets/favicon.svg");
  assert.match(favicon, /<svg\b[^>]*>[\s\S]*<\/svg>/i);

  for (const shot of ["docs/screenshots/desktop.png", "docs/screenshots/mobile.png"]) {
    const buf = readBuf(shot);
    const dims = getImageDimensions(buf, ".png");
    assert.ok(dims.width >= 320 && dims.height >= 400, `${shot}: unexpected dimensions ${dims.width}x${dims.height}`);
  }
});

test("script.js parses cleanly and manages filters, hashchange, aria-live, and year at runtime", () => {
  assert.match(html(), /<script src="script\.js" defer><\/script>/);
  const code = read("script.js");
  new vm.Script(code, { filename: "script.js" });

  function makeEl(cat, text = "") {
    const listeners = {};
    const classes = new Set();
    return {
      dataset: cat ? { cat } : {},
      textContent: text,
      attrs: {},
      classList: {
        toggle(cls, force) {
          if (force) classes.add(cls);
          else classes.delete(cls);
        },
        contains(cls) {
          return classes.has(cls);
        },
      },
      setAttribute(k, v) { this.attrs[k] = v; },
      addEventListener(type, fn) { listeners[type] = fn; },
      click() { if (listeners.click) listeners.click(); },
    };
  }

  const chips = [
    makeEl("all", "All (10)"),
    makeEl("finance", "Finance (5)"),
    makeEl("earlier", "Earlier (1)"),
  ];
  const rows = [makeEl("finance"), makeEl("earlier")];
  const statusEl = makeEl(null, "");
  const yearEl = makeEl(null, "2026");
  const winListeners = {};
  const location = { hash: "#finance-unknown" };
  const windowObj = {
    addEventListener(type, fn) { winListeners[type] = fn; },
    location,
  };

  vm.runInNewContext(code, {
    window: windowObj,
    document: {
      querySelectorAll(sel) { return sel.includes(".chip") ? chips : rows; },
      getElementById(id) {
        if (id === "filter-status") return statusEl;
        if (id === "year") return yearEl;
        return null;
      },
    },
    location,
    history: { replaceState(_, __, nextHash) { location.hash = nextHash; } },
    addEventListener(type, fn) { winListeners[type] = fn; },
    Date,
  });

  assert.strictEqual(yearEl.textContent, String(new Date().getFullYear()));
  assert.strictEqual(location.hash, "#finance", "invalid #finance-* hash should normalize to #finance");
  assert.strictEqual(chips[0].attrs["aria-pressed"], "true");

  chips[2].click();
  assert.strictEqual(location.hash, "#finance-earlier");
  assert.strictEqual(chips[2].attrs["aria-pressed"], "true");
  assert.strictEqual(rows[0].classList.contains("is-hidden"), true);
  assert.strictEqual(rows[1].classList.contains("is-hidden"), false);
  assert.strictEqual(statusEl.textContent, "Showing 1 Earlier study");

  assert.ok(winListeners.hashchange, "script.js must register a hashchange listener");
  location.hash = "#finance-finance";
  winListeners.hashchange();
  assert.strictEqual(chips[1].attrs["aria-pressed"], "true");
  assert.strictEqual(rows[0].classList.contains("is-hidden"), false);
  assert.strictEqual(rows[1].classList.contains("is-hidden"), true);
});
