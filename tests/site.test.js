"use strict";

const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(ROOT, file), "utf8");
const html = () => read("index.html");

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

test("page shell has skip link, header, main landmark, and one h1", () => {
  const page = html();
  assert.match(page, /class="skip-link" href="#main"/);
  assert.match(page, /<header class="site-header">/);
  assert.match(page, /<main id="main">/);
  assert.strictEqual((page.match(/<h1\b/g) || []).length, 1);
  assert.match(page, /<h1 id="hero-title">Md\. Mahin Ahmed<\/h1>/);
});

test("stylesheet, cv, and hub share Petrol & Paper design tokens", () => {
  for (const file of ["styles.css", "hub/styles.css", "cv/index.html"]) {
    const content = read(file);
    assert.ok(content.includes("#F4F6F8"), `${file} missing #F4F6F8`);
    assert.ok(content.includes("#14202B"), `${file} missing #14202B`);
    assert.ok(content.includes("#0E5A6B"), `${file} missing #0E5A6B`);
  }
});

test("no inline event handlers and no dead 404 repo links", () => {
  for (const file of ["index.html", "hub/index.html"]) {
    const content = read(file);
    assert.doesNotMatch(content, /\son[a-z]+\s*=\s*"/i, `${file} has inline handler`);
    assert.doesNotMatch(content, /Iron-Build|Clash-of-Clans-Exp-Simulator/i, `${file} references deleted repo`);
    assert.doesNotMatch(content, /github\.io\/CV\//i, `${file} references moved CV URL`);
  }
});

test("builds section showcases Ibadah Quest and 3 storefronts with real images", () => {
  const page = html();
  assert.match(page, /id="builds"/);
  assert.match(page, /Ibadah Quest/);
  assert.match(page, /NoriBD/);
  assert.match(page, /Bangu Bhozon/);
  assert.match(page, /Cafe Neptune/);
  for (const img of IMAGES) {
    const p = path.join(ROOT, "assets", "images", img);
    assert.ok(fs.existsSync(p), `missing image ${img}`);
    assert.ok(fs.statSync(p).size > 20000, `image too small: ${img}`);
  }
});

test("research section documents five manuscripts without claiming publication", () => {
  const page = html();
  const papers = page.match(/<li class="paper">/g) || [];
  assert.strictEqual(papers.length, 5);
  assert.doesNotMatch(page, /peer-reviewed article|published in/i);
  assert.doesNotMatch(page, /Diffusion Ledger/i);
  assert.match(page, /None are published or accepted yet/i);
  for (const slug of PAPER_SLUGS) {
    const file = path.join(ROOT, "assets", "papers", `${slug}.pdf`);
    assert.ok(fs.existsSync(file), `missing ${file}`);
    assert.ok(fs.statSync(file).size > 100000, `${file} looks truncated`);
  }
});

test("finance section lists ten deliverables with valid filters and files", () => {
  const page = html();
  const rows = page.match(/<li class="report-row" data-cat="[a-z]+">/g) || [];
  assert.strictEqual(rows.length, 10);
  for (const row of rows) {
    const cat = row.match(/data-cat="([a-z]+)"/)[1];
    assert.ok(CATS.includes(cat), `unknown category ${cat}`);
  }
  const chips = page.match(/<button[^>]*class="chip[^"]*"[^>]*data-cat="[a-z]+"/g) || [];
  const values = chips.map((c) => c.match(/data-cat="([a-z]+)"/)[1]).sort();
  assert.deepStrictEqual(values, ["all", "earlier", "finance", "org", "strategy"]);

  for (const file of REPORT_FILES) {
    const filePath = path.join(ROOT, "assets", "reports", file);
    assert.ok(fs.existsSync(filePath), `missing report file: ${filePath}`);
    assert.ok(fs.statSync(filePath).size > 15000, `report file too small: ${filePath}`);
  }
});

test("CV viewer and both CV editions live inside the portfolio", () => {
  assert.match(html(), /href="cv\/"/);
  for (const file of ["index.html", "Mahin_Ahmed_General_CV.pdf", "Mahin_Ahmed_Banking_CV.pdf"]) {
    const p = path.join(ROOT, "cv", file);
    assert.ok(fs.existsSync(p), `missing cv/${file}`);
    assert.ok(fs.statSync(p).size > 1000, `cv/${file} looks truncated`);
  }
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

test("every local link and asset in index.html and hub/index.html resolves on disk", () => {
  for (const pageFile of ["index.html", "hub/index.html"]) {
    const base = path.dirname(path.join(ROOT, pageFile));
    const refs = [...read(pageFile).matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]);
    const local = refs.filter((r) => !/^(https?:|mailto:|#)/.test(r));
    assert.ok(local.length >= 4, `${pageFile}: expected local references`);
    for (const ref of local) {
      assert.ok(fs.existsSync(path.join(base, ref)), `${pageFile}: missing local asset ${ref}`);
    }
  }
});

test("og.png is a real rendered preview image, not a blank rectangle", () => {
  const og = path.join(ROOT, "assets", "og.png");
  assert.ok(fs.existsSync(og));
  assert.ok(fs.statSync(og).size > 15000, "og.png looks blank or tiny");
});

test("script.js parses cleanly and manages filter state", () => {
  const { execFileSync } = require("node:child_process");
  assert.match(html(), /<script src="script\.js" defer><\/script>/);
  const js = read("script.js");
  assert.match(js, /aria-pressed/);
  assert.match(js, /replaceState/);
  assert.match(js, /is-hidden/);
  execFileSync(process.execPath, ["--check", path.join(ROOT, "script.js")]);
});
