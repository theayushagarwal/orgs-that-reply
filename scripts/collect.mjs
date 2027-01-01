// Collects everything the site shows. Run: node scripts/collect.mjs
// Works without a token (slow). With GITHUB_TOKEN set it is about 3x faster.
// Results are saved after every organisation; rerun to continue.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { parseGitHub, slim, summarise } from "./lib.mjs";

const YEAR = 2026;
const FIRST_YEAR = 2016;
const MAX_AGE_DAYS = 6; // organisations measured more recently than this are skipped
const OUT = new URL("../data/orgs.json", import.meta.url);
const OVERRIDES = new URL("../data/overrides.json", import.meta.url);
const token = process.env.GITHUB_TOKEN;
const GAP = token ? 2100 : 6200;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = async (url, fallback) => {
  try { return JSON.parse(await readFile(url, "utf8")); } catch (e) { if (e.code === "ENOENT") return fallback; throw e; }
};
const day = (ago) => new Date(Date.now() - ago * 86400000).toISOString().slice(0, 10);

async function program(year) {
  // Google moved everything before 2022 to an archive address.
  const path = year < 2022 ? `archive/programs/${year}` : `program/${year}`;
  const r = await fetch(`https://summerofcode.withgoogle.com/api/${path}/organizations/`);
  if (!r.ok) throw new Error(`Google answered ${r.status} for ${year}`);
  return r.json();
}

let last = 0;
async function search(scope, from, to) {
  const q = `${scope} type:pr created:${from}..${to}`;
  const url = `https://api.github.com/search/issues?q=${encodeURIComponent(q)}&sort=created&order=desc&per_page=100`;
  for (let attempt = 0; attempt < 5; attempt++) {
    await sleep(Math.max(0, last + GAP - Date.now()));
    last = Date.now();
    const r = await fetch(url, { headers: { "User-Agent": "orgs-that-reply", Accept: "application/vnd.github+json", ...(token && { Authorization: `Bearer ${token}` }) } });
    if (r.status === 422) return null; // renamed, private or deleted
    if (r.status === 403 || r.status === 429) {
      const reset = Number(r.headers.get("x-ratelimit-reset")) * 1000;
      await sleep(Math.min(70000, Math.max(5000, reset - Date.now() + 1500)));
      continue;
    }
    if (!r.ok) { await sleep(5000); continue; }
    return r.json();
  }
  throw new Error(`GitHub kept refusing: ${q}`);
}

// Projects move. Search refuses an old address, so follow GitHub's redirect to the new one.
async function resolve(gh) {
  const r = await fetch(`https://github.com/${gh.owner}${gh.repo ? `/${gh.repo}` : ""}`).catch(() => null);
  return (r?.ok && parseGitHub(r.url)) || gh;
}

// Pull requests opened 2 to 15 weeks ago: recent, but old enough to have had an answer.
// Busy projects open 100 in a day or two, so those are sampled at three points instead of one.
async function measure(scope) {
  const first = await search(scope, day(104), day(14));
  if (!first) return null;
  let items = first.items;
  if (first.total_count > 100) {
    for (const [from, to] of [[104, 74], [73, 44]]) {
      const more = await search(scope, day(from), day(to));
      if (more) items = items.concat(more.items);
    }
  }
  return { scope, total: first.total_count, ...summarise(items.map(slim)) };
}

await mkdir(new URL("../data/", import.meta.url), { recursive: true });
const overrides = await readJson(OVERRIDES, {});
const old = await readJson(OUT, { orgs: [] });
const before = new Map(old.orgs.map((o) => [o.slug, o]));
const current = await program(YEAR);

const years = {};
await Promise.all(Array.from({ length: YEAR - FIRST_YEAR }, (_, i) => FIRST_YEAR + i).map(async (y) => {
  for (const o of await program(y)) (years[o.name.trim().toLowerCase()] ??= []).push(y);
}));

const orgs = current.map((o) => ({
  slug: o.slug, name: o.name.trim(), tagline: o.tagline, website: o.website_url,
  ideas: o.ideas_link, guide: o.contributor_guidance_url || null, aiPolicy: o.ai_policy_url || null,
  tech: o.tech_tags, topics: o.topic_tags, categories: o.categories, source: o.source_code,
  years: [...new Set([...(years[o.name.trim().toLowerCase()] ?? []), YEAR])].sort(),
  measured: before.get(o.slug)?.measured ?? null, prs: before.get(o.slug)?.prs ?? null,
})).sort((a, b) => a.name.localeCompare(b.name));
const save = () => writeFile(OUT, JSON.stringify({ year: YEAR, updated: new Date().toISOString(), orgs }, null, 1) + "\n");
await save();

let failed = 0;
for (const [i, org] of orgs.entries()) {
  if (org.prs && Date.now() - Date.parse(org.measured) < MAX_AGE_DAYS * 86400000) continue;
  const link = parseGitHub(overrides[org.slug]?.source ?? org.source);
  if (!link) { org.prs = null; continue; }
  try {
    const gh = await resolve(link);
    let prs = gh.repo ? await measure(`repo:${gh.owner}/${gh.repo}`) : null;
    // A link to a small "gsoc ideas" repo says little: look at the whole account.
    if (!prs || prs.people < 10) {
      const wide = (await measure(`org:${gh.owner}`)) ?? (await measure(`user:${gh.owner}`));
      if (wide && (!prs || wide.people > prs.people)) prs = wide;
    }
    org.prs = prs; org.measured = new Date().toISOString();
    console.log(`${i + 1}/${orgs.length} ${org.name}: ${prs ? `${prs.merged}/${prs.outside} merged` : "no data"}`);
    await save();
  } catch (e) { failed++; console.error(`${org.name}: ${e.message}`); }
}
await save();
console.log(`Done. ${orgs.filter((o) => o.prs).length} measured, ${failed} failed.`);
if (failed > orgs.length / 4) process.exit(1);
