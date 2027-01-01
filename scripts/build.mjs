// Turns data/ into a plain website in dist/. Run: node scripts/build.mjs
import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { loadNotes, SETUP, AI } from "./notes.mjs";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
const json = async (p) => JSON.parse(await readFile(new URL(p, root), "utf8"));
const REPO = process.env.REPO_URL ?? "https://github.com/theayushagarwal/orgs-that-reply";
const SITE = (process.env.SITE_URL ?? "https://theayushagarwal.github.io/orgs-that-reply").replace(/\/$/, "");
const MIN = 10; // fewer outside people than this is too few to judge

const { orgs, updated, year } = await json("data/orgs.json");
const overrides = await json("data/overrides.json");
const mentions = await json("data/ai-mentions.json").catch((e) => { if (e.code === "ENOENT") return {}; throw e; });
const { notes, errors } = await loadNotes(new Set(orgs.map((o) => o.slug)));
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const link = (url, text) => /^https?:\/\//.test(url ?? "") ? `<a href="${esc(url)}" rel="noopener">${text}</a>` : "";
const plural = (n, one, many = one + "s") => `${n} ${n === 1 ? one : many}`;
const date = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const elsewhere = (o) => overrides[o.slug]?.elsewhere; // accepts code by email or another system
const enough = (o) => !elsewhere(o) && o.prs && o.prs.people >= MIN;

// Counts people, not pull requests, so one busy person can't lift the result.
// Lower end of the 95% range, so 9 of 10 does not beat 180 of 200.
function score({ peopleMerged, people }) {
  const z = 1.96, p = peopleMerged / people, n = people;
  return (p + z * z / (2 * n) - z * Math.sqrt((p * (1 - p) + z * z / (4 * n)) / n)) / (1 + z * z / n);
}
function speed(d) {
  if (d === null) return "";
  if (d < 1) return "usually within a day";
  return `usually in ${plural(Math.round(d), "day")}`;
}
function bar(p) {
  const answered = p.open - p.silent;
  const parts = [["merged", p.merged, "merged"], ["closed", p.closed, "closed without merging"], ["waiting", answered, "open, with comments"], ["silent", p.silent, "open, no comments"]];
  const label = parts.map(([, n, t]) => `${n} ${t}`).join(", ");
  return `<div class="bar" role="img" aria-label="${label}">${parts.filter(([, n]) => n).map(([c, n]) => `<i class="${c}" style="flex-grow:${n}"></i>`).join("")}</div>`;
}
// The dates the pull requests were opened: 15 to 2 weeks before measuring.
const ago = (iso, days) => new Date(Date.parse(iso) - days * 86400000);
const short = (d) => d.toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const period = (iso) => `${short(ago(iso, 104))} to ${short(ago(iso, 14))} ${ago(iso, 14).getUTCFullYear()}`;
// The colour of a door is the organisation's field.
const FIELDS = { science: "Science", ai: "AI and data", code: "Languages and tools", apps: "Apps and media", systems: "Web and systems", other: "Other" };
const FIELD_OF = {
  "Science and medicine": "science", "Artificial Intelligence": "ai", Data: "ai", "Programming languages": "code", "Development tools": "code",
  "End user applications": "apps", Media: "apps", "Social and communication": "apps", Web: "systems", "Infrastructure and cloud": "systems", "Operating systems": "systems", Security: "systems",
};
const field = (o) => (o.categories ?? []).map((c) => FIELD_OF[c]).find(Boolean) ?? "other";

// How far the door opens is the share of outside people who got a pull request merged.
// Letters on the step are pull requests that are still open with no comment.
function letters({ silent, outside }) {
  const share = silent / outside;
  return silent === 0 ? 0 : share <= 0.05 ? 1 : share <= 0.15 ? 2 : share <= 0.3 ? 3 : 5;
}
function door(o) {
  const style = [...o.slug].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 4;
  if (!enough(o)) return `<div class="door blank ${field(o)}" aria-hidden="true"><span class="frame"></span></div>`;
  const share = o.prs.peopleMerged / o.prs.people;
  return `<div class="door ${field(o)} d${style}" style="--open:${share.toFixed(3)}" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span><span class="post">${"<i></i>".repeat(letters(o.prs))}</span></div>`;
}
function why(o) {
  if (elsewhere(o)) return esc(elsewhere(o));
  if (!o.prs) return "Not measured: no GitHub project found";
  return `Only ${plural(o.prs.people, "outside person", "outside people")} tried. Too few to judge`;
}
function facts(o) {
  if (!enough(o)) return `<p class="none">${why(o)}.</p>`;
  const p = o.prs;
  return `<p class="big"><strong>${p.peopleMerged} of ${p.people}</strong> outside people got a pull request merged${p.merged ? `, ${speed(p.medianDaysToMerge)}` : ""}.</p><p class="small">Pull requests opened ${period(o.measured)}. ${p.outside} from outsiders${p.total > p.sampled ? `, in a sample of ${p.sampled} out of ${p.total.toLocaleString("en-GB")}` : ""}.</p>${bar(p)}`;
}
function aiRule(o) {
  const n = notes[o.slug];
  if (n?.ai) return n.ai === "no-rule" ? AI[n.ai] : `${AI[n.ai]} (${link(n.aiSource, "read the rule")})`;
  const url = o.aiPolicy ?? mentions[o.slug]?.url;
  return url ? `${link(url, "Mentions AI tools")}: read it before you start` : "Nothing found. Ask before you use AI tools.";
}

const head = (title, desc, path, up) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}/${path}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${SITE}/${path}">
<meta property="og:image" content="${SITE}/share.png"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#cbdfea" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#1c2b4d" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml"><link rel="preload" href="${up}fonts/familjen-grotesk.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="${up}fonts/dela-gothic-one.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${up}style.css"></head><body>`;
const foot = `<footer><p>Measured ${date(updated)} from public GitHub data. <a href="${REPO}">Code and data on GitHub</a>.</p><p>Made by <a href="https://theayush.pages.dev">Ayush Agarwal</a>. Not connected to Google or Google Summer of Code.</p></footer></body></html>\n`;

const ranked = [...orgs].sort((a, b) => (enough(b) ? score(b.prs) : -1) - (enough(a) ? score(a.prs) : -1) || a.name.localeCompare(b.name));
const techCount = {};
for (const o of orgs) for (const t of new Set((o.tech ?? []).map((t) => t.toLowerCase()))) techCount[t] = (techCount[t] ?? 0) + 1;
const techs = Object.entries(techCount).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]);

const row = (o, i) => `<li data-rank="${i}" data-name="${esc(o.name.toLowerCase())}" data-days="${enough(o) && o.prs.medianDaysToMerge !== null ? o.prs.medianDaysToMerge : 9999}" data-years="${o.years.length}" data-field="${field(o)}" data-tech="|${esc((o.tech ?? []).join("|").toLowerCase())}|" data-text="${esc([o.name, o.tagline, ...(o.tech ?? []), ...(o.topics ?? [])].join(" ").toLowerCase())}"${enough(o) ? " data-measured" : ""}>
${door(o)}<h2><a href="org/${esc(o.slug)}/">${esc(o.name)}</a></h2>${enough(o) ? `<p><strong>${o.prs.peopleMerged} of ${o.prs.people}</strong> people got in</p><p class="soft">${o.prs.merged ? speed(o.prs.medianDaysToMerge).replace(/^u/, "U") : "None in this period"}</p><p class="soft when">${period(o.measured)}</p>` : `<p class="soft">${why(o)}</p>`}</li>`;

const measured = orgs.filter(enough);
const totals = measured.reduce((t, o) => ({ outside: t.outside + o.prs.outside, people: t.people + o.prs.people }), { outside: 0, people: 0 });
const home = `${head("Which GSoC organisations reply to newcomers?", `How ${orgs.length} Google Summer of Code organisations treat pull requests from people outside the team: how many they merge, how fast, and how many get no comment.`, "", "")}
<header><h1>Find the GSoC door that opens</h1>
<p>Each door is one of the ${orgs.length} organisations in GSoC ${year}. It opens as far as the share of outside people who got a pull request merged. We counted ${totals.people.toLocaleString("en-GB")} people at ${measured.length} organisations.</p>
<p class="year"><strong>This is the ${year} list.</strong> Google hasn’t announced ${year + 1} yet, and some of these may not return.</p>
<ul class="key"><li><div class="door code d0" style="--open:.8" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span></div><span><strong>Wide open</strong> Most outside people got one merged</span></li>
<li><div class="door code d0" style="--open:.06" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span></div><span><strong>Nearly shut</strong> Few were merged in this period</span></li>
<li><div class="door code d0" style="--open:.4" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span><span class="post"><i></i><i></i><i></i></span></div><span><strong>Letters on the step</strong> Pull requests with no comment yet</span></li></ul></header>
<main><form id="f" role="search" hidden><label>Search<input id="q" type="search" placeholder="Name or topic" autocomplete="off"></label>
<label>Technology<select id="t"><option value="">Any</option>${techs.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join("")}</select></label>
<label>Order<select id="s"><option value="rank">Most open</option><option value="days">Fastest</option><option value="years">Most years</option><option value="name">A to Z</option></select></label>
<fieldset><legend>Field</legend><label><input type="radio" name="c" value="" checked><span>All</span></label>${Object.entries(FIELDS).map(([k, v]) => `<label class="${k}"><input type="radio" name="c" value="${k}"><span>${v}</span></label>`).join("")}</fieldset>
<label class="tick"><input id="m" type="checkbox">Measured only</label></form>
<p id="n" aria-live="polite">${orgs.length} organisations from GSoC ${year}</p>
<ol id="list">${ranked.map(row).join("\n")}</ol><p id="empty" hidden>No organisation matches. Try a shorter search or another technology.</p>
<section class="how" id="how"><h2>How this is measured</h2>
<p>A door opens as far as the share of outside people who got at least one pull request merged. One letter on the step means a few open pull requests with no comment. Five means more than 30% of them.</p>
<p>We take pull requests opened between 2 and 15 weeks ago, so each one has had time to get an answer. Bots and team members are left out. Busy projects are sampled at three points, up to 300 pull requests.</p>
<p>The doors and their order count people, not pull requests, so one busy contributor can’t make a project look friendly. The order is also careful with small numbers: 9 of 10 doesn’t automatically beat 180 of 200. With fewer than ${MIN} outside people, we don’t judge.</p>
<p>It has limits. GitHub hides some team members, so a few may be counted as outsiders. Some projects merge outside GitHub, which looks like “closed”. A low number can also mean many poor pull requests, or a small or quiet project. It doesn’t mean the team is unfriendly. GSoC years are matched by name, so an organisation that changed its name may show fewer.</p>
<p><a href="${REPO}/blob/main/CONTRIBUTING.md">Add a note about an organisation you know</a>, or <a href="${REPO}/issues">report a mistake</a>.</p></section></main>
<script src="app.js" defer></script>${foot}`;

const page = (o) => {
  const n = notes[o.slug], edit = n ? `${REPO}/edit/main/data/notes/${o.slug}.json` : `${REPO}/new/main/data/notes?filename=${o.slug}.json`;
  const list = [[link(o.ideas, "Project ideas")], [link(o.guide, "Contributor guide")], [link(o.source, "Source code")], [link(o.website, "Website")]].filter(([l]) => l);
  return `${head(`${o.name}: does it reply to GSoC newcomers?`, enough(o) ? `${o.prs.peopleMerged} of ${o.prs.people} outside contributors recently got a pull request merged in ${o.name}. See its speed, AI rules and links.` : `${o.name} in Google Summer of Code ${year}: years taken part, technologies, AI rules and links.`, `org/${o.slug}/`, "../../")}
<header class="org"><p><a href="../../">All organisations</a></p><h1>${esc(o.name)}</h1><p>${esc(o.tagline)}</p></header>
<main class="org">${door(o)}<section><h2>Pull requests from outsiders</h2>${facts(o)}${enough(o) ? `<dl><dt><i class="merged"></i>Merged</dt><dd>${o.prs.merged}</dd><dt><i class="closed"></i>Closed, not merged</dt><dd>${o.prs.closed}</dd><dt><i class="waiting"></i>Open, with comments</dt><dd>${o.prs.open - o.prs.silent}</dd><dt><i class="silent"></i>Open, no comments</dt><dd>${o.prs.silent}</dd></dl>` : ""}${o.prs ? `<p class="small">Measured ${date(o.measured)} on <code>${esc(o.prs.scope.replace(/^\w+:/, "github.com/"))}</code>. <a href="../../#how">How this works</a></p>` : ""}</section>
<section><h2>Before you start</h2><dl class="wide"><dt>AI tools</dt><dd>${aiRule(o)}</dd><dt>Setup</dt><dd>${n?.setup ? `${SETUP[n.setup]}${n.setupNote ? `. ${esc(n.setupNote)}` : ""}` : "Nobody has written this yet."}</dd>${n?.tip ? `<dt>Tip</dt><dd>${esc(n.tip)}</dd>` : ""}<dt>GSoC years</dt><dd>${o.years.join(", ")}</dd><dt>Technologies</dt><dd>${esc((o.tech ?? []).join(", "))}</dd></dl>
<p class="small">${n ? `Notes by <a href="https://github.com/${esc(n.by)}">${esc(n.by)}</a>, checked ${date(n.checked)}, from <a href="${esc(n.proof)}" rel="noopener">their own work there</a>. ` : ""}<a href="${edit}">${n ? "Update these notes" : "Tried this project? Add your notes"}</a></p></section>
<section><h2>Links</h2><ul>${list.map(([l]) => `<li>${l}</li>`).join("")}</ul></section></main>${foot}`;
};

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(new URL("site/", root), dist, { recursive: true });
await writeFile(new URL("index.html", dist), home);
await Promise.all(orgs.map(async (o) => { const d = new URL(`org/${o.slug}/`, dist); await mkdir(d, { recursive: true }); await writeFile(new URL("index.html", d), page(o)); }));
await writeFile(new URL("sitemap.xml", dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["", ...orgs.map((o) => `org/${o.slug}/`)].map((p) => `<url><loc>${SITE}/${p}</loc><lastmod>${updated.slice(0, 10)}</lastmod></url>`).join("")}</urlset>\n`);
await writeFile(new URL("robots.txt", dist), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Built ${orgs.length + 1} pages, ${measured.length} organisations measured.`);
