#!/usr/bin/env node

/**
 * Collects public search/reference metadata without fetching stat blocks or
 * media. The importer remains offline: this script writes an explicit JSON
 * file into the caller-selected staging directory.
 *
 * Both publisher sites currently advertise `Content-Signal: use=reference`.
 * Therefore this collector intentionally keeps names, links, and the small
 * metadata summaries exposed by the search tables only.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

const DEFAULT_OUTPUT = process.env.RPG_CREATURE_STAGING
  ? resolve(process.env.RPG_CREATURE_STAGING, "external-reference", "records.json")
  : undefined;
const BFRD_INDEX = "https://bfrd.net/page-sitemap.xml";
const BFRD_ROBOTS = "https://bfrd.net/robots.txt";
const BFRD_API = "https://bfrd.net/wp-json/wp/v2/posts?categories=9&per_page=100&_fields=slug,link,title&page=";
const KOBOLD_INDEX = "https://koboldpress.com/tools/kobold-press-monsters/";
const KOBOLD_ROBOTS = "https://koboldpress.com/robots.txt";

const htmlDecode = (value) => String(value ?? "")
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&(?:amp|#38);/g, "&")
  .replace(/&(?:apos|#39);/g, "'")
  .replace(/&quot;/g, '"')
  .replace(/&lt;/g, "<")
  .replace(/&gt;/g, ">")
  .replace(/&nbsp;/g, " ")
  .replace(/&hellip;/g, "…");

const stripTags = (value) => htmlDecode(value).replace(/<[^>]*>/g, "").replace(/\s+/g, " ").trim();
const slugify = (value) => stripTags(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("en-US").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "") || "entry";

async function getText(url) {
  const response = await fetch(url, { headers: { accept: "text/html, text/plain, application/xml" } });
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.text();
}

function assertReferenceSignal(robots, origin) {
  const signal = robots.match(/^Content-Signal:\s*([^\n\r]+)/im)?.[1]?.trim();
  if (/\buse\s*=\s*no\b/i.test(signal ?? "") || /\bai-input\s*=\s*no\b/i.test(signal ?? "")) {
    throw new Error(`${origin}: robots.txt does not permit reference collection (${signal})`);
  }
  return signal ?? "not-declared";
}

function sitemapUrls(xml, pattern) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)]
    .map((match) => htmlDecode(match[1]))
    .filter((url) => pattern.test(url));
}

function parseBfrdCategory(html, categoryUrl) {
  const records = [];
  const rowPattern = /<tr[^>]*>\s*<td[^>]*>\s*<a[^>]+href=["'](https:\/\/bfrd\.net\/monsters\/[^"'#?]+)["'][^>]*>([\s\S]*?)<\/a>\s*<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
  for (const match of html.matchAll(rowPattern)) {
    const url = match[1];
    const name = stripTags(match[2]);
    if (!name || !url) continue;
    records.push({
      id: slugify(url.split("/").pop()),
      name,
      url,
      description: stripTags(match[3]),
      source: "Black Flag Reference Document",
      publisher: "Kobold Press",
      book: "Black Flag Reference Document",
      categoryUrl,
    });
  }
  return records;
}

function parseBfrdSitemap(xml) {
  return sitemapUrls(xml, /\/rules\/monsters\//i).filter((url) => !/\/rules\/monsters\/?$/i.test(url));
}

function parseBfrdApiPage(json) {
  let values;
  try { values = JSON.parse(json); } catch { values = []; }
  if (!Array.isArray(values)) return [];
  return values.flatMap((entry) => {
    const url = String(entry?.link ?? "");
    const name = stripTags(entry?.title?.rendered ?? entry?.title ?? "");
    return /https:\/\/bfrd\.net\/monsters\//i.test(url) && name ? [{
      id: slugify(entry.slug ?? url.split("/").pop()),
      name,
      url,
      source: "Black Flag Reference Document",
      publisher: "Kobold Press",
      book: "Black Flag Reference Document",
    }] : [];
  });
}

function parseKoboldTable(html) {
  const records = [];
  const rowPattern = /<tr[^>]*id=["']table_8_row_(\d+)["'][^>]*>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<td[^>]*>([\s\S]*?)<\/td>\s*<\/tr>/gi;
  for (const match of html.matchAll(rowPattern)) {
    const [rowIndex, rawName, rawCr, rawSize, rawType, rawTerrain, rawBook] = match.slice(1);
    const name = stripTags(rawName);
    if (!name) continue;
    records.push({
      id: `row-${rowIndex}`,
      name,
      challenge_rating: stripTags(rawCr),
      size: stripTags(rawSize),
      type: stripTags(rawType),
      terrain: stripTags(rawTerrain),
      book: stripTags(rawBook),
      url: KOBOLD_INDEX,
      source: "5E Kobold Press Monsters",
      publisher: "Kobold Press",
    });
  }
  return records;
}

async function collect() {
  const outputFlag = process.argv.indexOf("--output");
  const output = (outputFlag >= 0 ? process.argv[outputFlag + 1] : undefined) || DEFAULT_OUTPUT;
  if (!output) throw new Error("Informe --output ou RPG_CREATURE_STAGING");

  const [bfrdRobots, koboldRobots] = await Promise.all([getText(BFRD_ROBOTS), getText(KOBOLD_ROBOTS)]);
  const signals = {
    bfrd: assertReferenceSignal(bfrdRobots, "bfrd.net"),
    kobold: assertReferenceSignal(koboldRobots, "koboldpress.com"),
  };
  const bfrdSitemap = await getText(BFRD_INDEX);
  const bfrdCategories = [...new Set(parseBfrdSitemap(bfrdSitemap))].sort();
  const bfrdPages = await Promise.all(bfrdCategories.map(async (url) => ({ url, html: await getText(url) })));
  const bfrdByUrl = new Map();
  for (const page of bfrdPages) for (const record of parseBfrdCategory(page.html, page.url)) bfrdByUrl.set(record.url, record);
  // WordPress exposes the category's 362 link/title records. Request only
  // those search-index fields; never ask the API for rendered post content.
  for (let page = 1; page <= 20; page += 1) {
    const records = parseBfrdApiPage(await getText(`${BFRD_API}${page}`));
    if (!records.length) break;
    for (const record of records) bfrdByUrl.set(record.url, { ...record, ...bfrdByUrl.get(record.url) });
    if (records.length < 100) break;
  }

  const koboldHtml = await getText(KOBOLD_INDEX);
  const koboldRecords = parseKoboldTable(koboldHtml);
  const records = [
    ...[...bfrdByUrl.values()].sort((a, b) => a.id.localeCompare(b.id)),
    ...koboldRecords.sort((a, b) => a.id.localeCompare(b.id)),
  ];
  const document = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    collectionPolicy: "reference-only; no stat blocks, detail pages, images, or media bytes",
    signals,
    sources: {
      bfrd: { index: BFRD_INDEX, api: BFRD_API.replace(/page=$/, "{page}"), categories: bfrdCategories.length, records: bfrdByUrl.size },
      kobold: { index: KOBOLD_INDEX, records: koboldRecords.length },
    },
    creatures: records,
  };
  const bfrdDocument = { ...document, sources: { bfrd: document.sources.bfrd }, creatures: records.filter((record) => record.source === "Black Flag Reference Document") };
  const koboldDocument = { ...document, sources: { kobold: document.sources.kobold }, creatures: records.filter((record) => record.source === "5E Kobold Press Monsters") };
  await mkdir(dirname(resolve(output)), { recursive: true });
  await writeFile(resolve(output), `${JSON.stringify(document)}\n`);
  await writeFile(resolve(dirname(output), "bfrd.json"), `${JSON.stringify(bfrdDocument)}\n`);
  await writeFile(resolve(dirname(output), "kobold-press.json"), `${JSON.stringify(koboldDocument)}\n`);
  console.log(`bfrd=${bfrdByUrl.size} kobold=${koboldRecords.length} output=${resolve(output)}`);
}

if (import.meta.url === `file://${process.argv[1]}`) collect().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});

export { parseBfrdApiPage, parseBfrdCategory, parseBfrdSitemap, parseKoboldTable };
