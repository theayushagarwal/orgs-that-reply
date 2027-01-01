// Turns data/ into a plain website in dist/. Run: node scripts/build.mjs
import { readFile, writeFile, mkdir, cp, rm } from "node:fs/promises";
import { loadNotes, SETUP, AI } from "./notes.mjs";

const root = new URL("../", import.meta.url);
const dist = new URL("dist/", root);
const json = async (p) => JSON.parse(await readFile(new URL(p, root), "utf8"));
const REPO = process.env.REPO_URL ?? "https://github.com/theayushagarwal/orgs-that-reply";
const SITE = (process.env.SITE_URL ?? "https://orgs-that-reply.pages.dev").replace(/\/$/, "");
const MIN = 10; // fewer outside people than this is too few to judge

const { orgs, updated, year } = await json("data/orgs.json");
const overrides = await json("data/overrides.json");
// People can replace a dead or wrong link from Google's list.
for (const [slug, fix] of Object.entries(overrides)) {
  const org = orgs.find((o) => o.slug === slug);
  const unknown = Object.keys(fix).filter((k) => !["source", "ideas", "guide", "elsewhere"].includes(k));
  if (!org || unknown.length) { console.error(`data/overrides.json: ${org ? `unknown field "${unknown[0]}" in` : "no organisation called"} "${slug}"`); process.exit(1); }
  for (const k of ["source", "ideas", "guide"]) if (fix[k]) org[k] = fix[k];
}
const mentions = await json("data/ai-mentions.json").catch((e) => { if (e.code === "ENOENT") return {}; throw e; });
const dead = new Set(await json("data/dead-links.json").catch((e) => { if (e.code === "ENOENT") return []; throw e; }));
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
// With one or two merges there is no "usually".
function speed({ merged, medianDaysToMerge: d }) {
  if (merged < 3) return "too few to say how fast";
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
  if (!o.prs) return /github\.com/.test(o.source ?? "") ? "Not measured: GitHub search can’t read this project" : "Not measured: its code isn’t on GitHub";
  if (!o.prs.people) return "No outside pull requests found in this period";
  return `Only ${plural(o.prs.people, "outside person", "outside people")} tried. Too few to judge`;
}
function facts(o) {
  if (!enough(o)) return `<p class="none">${why(o)}.</p>`;
  const p = o.prs;
  return `<p class="big"><strong>${p.peopleMerged} of ${p.people}</strong> outside people got a pull request merged${p.merged ? `, ${speed(p)}` : ""}.</p><p class="small">Pull requests opened ${period(o.measured)}. ${p.outside} from outsiders${p.total > p.sampled ? `, in a sample of ${p.sampled} out of ${p.total.toLocaleString("en-GB")}` : ""}.</p>${bar(p)}`;
}
function aiRule(o) {
  const said = (notes[o.slug] ?? []).filter((n) => n.ai);
  const answers = new Set(said.map((n) => n.ai));
  const rule = said.find((n) => n.aiSource);
  if (answers.size > 1) return `The notes don’t agree. ${rule ? link(rule.aiSource, "Read the rule") : "Read the rule"} yourself`;
  if (answers.size === 1) return rule ? `${AI[rule.ai]} (${link(rule.aiSource, "read the rule")})` : AI[said[0].ai];
  const url = o.aiPolicy ?? mentions[o.slug]?.url;
  return url ? `${link(url, "Mentions AI tools")}: read it before you start` : "Nothing found. Ask before you use AI tools.";
}
function people(o) {
  const list = notes[o.slug] ?? [];
  const one = (n) => `<li>${n.setup || n.setupNote ? `<p><strong>Setup.</strong> ${[n.setup && `${SETUP[n.setup]}.`, n.setupNote && esc(n.setupNote)].filter(Boolean).join(" ")}</p>` : ""}${n.tip ? `<p><strong>Tip.</strong> ${esc(n.tip)}</p>` : ""}${!n.setup && !n.setupNote && !n.tip ? `<p>AI tools: ${AI[n.ai]}</p>` : ""}
<p class="small"><a href="https://github.com/${esc(n.by)}">${esc(n.by)}</a>, ${date(n.checked)}. <a href="${esc(n.proof)}" rel="noopener">See their work there</a></p></li>`;
  return `<section class="notes"><h2>${list.length ? `From ${plural(list.length, "person", "people")} who tried it` : "From people who tried it"}</h2>${list.length ? `<ul>${list.map(one).join("")}</ul>` : "<p>Nobody has written about this project yet.</p>"}
<p><a href="${addNote(o)}">Tried this project? Add a note</a></p></section>`;
}

const head = (title, desc, path, up) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${SITE}/${path}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website"><meta property="og:url" content="${SITE}/${path}">
<meta property="og:image" content="${SITE}/share.png"><meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#cbdfea" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#1c2b4d" media="(prefers-color-scheme: dark)">
<link rel="alternate" type="application/json" href="${up}data.json" title="All data"><link rel="alternate" type="text/plain" href="${up}llms.txt" title="For AI agents"><link rel="icon" href="${up}icon.svg" type="image/svg+xml"><link rel="preload" href="${up}fonts/familjen-grotesk.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="${up}fonts/dela-gothic-one.woff2" as="font" type="font/woff2" crossorigin><link rel="stylesheet" href="${up}style.css"></head><body>`;
const foot = (up) => `<footer><p>Measured ${date(updated)} from public GitHub data. <a href="${REPO}">Code on GitHub</a>, where you can star it if it helped you. For programs and AI agents: <a href="${up}data.json">data.json</a> and <a href="${up}llms.txt">llms.txt</a>.</p><p>Made by <a href="https://theayush.pages.dev">Ayush Agarwal</a>. Not connected to Google or Google Summer of Code.</p></footer></body></html>\n`;

const ranked = [...orgs].sort((a, b) => (enough(b) ? score(b.prs) : -1) - (enough(a) ? score(a.prs) : -1) || a.name.localeCompare(b.name));
const rankOf = new Map(ranked.map((o, i) => [o, i]));
const byName = [...orgs].sort((a, b) => a.name.localeCompare(b.name, "en")); // the starting order favours nobody
const techCount = {};
for (const o of orgs) for (const t of new Set((o.tech ?? []).map((t) => t.toLowerCase()))) techCount[t] = (techCount[t] ?? 0) + 1;
const techs = Object.entries(techCount).filter(([, n]) => n >= 4).sort((a, b) => b[1] - a[1]);

const row = (o) => `<li data-rank="${rankOf.get(o)}" data-name="${esc(o.name.toLowerCase())}" data-days="${enough(o) && o.prs.merged >= 3 ? o.prs.medianDaysToMerge : 9999}" data-years="${o.years.length}" data-field="${field(o)}" data-tech="|${esc((o.tech ?? []).join("|").toLowerCase())}|" data-text="${esc([o.name, o.tagline, ...(o.tech ?? []), ...(o.topics ?? [])].join(" ").toLowerCase())}"${enough(o) ? " data-measured" : ""}>
${door(o)}<h2><a href="org/${esc(o.slug)}/">${esc(o.name)}</a></h2>${enough(o) ? `<p><strong>${o.prs.peopleMerged} of ${o.prs.people}</strong> people got in</p><p class="soft">${o.prs.merged ? speed(o.prs).replace(/^[a-z]/, (c) => c.toUpperCase()) : "None in this period"}</p><p class="soft when">${period(o.measured)}</p>` : `<p class="soft">${why(o)}</p>`}</li>`;

const measured = orgs.filter(enough);
const totals = measured.reduce((t, o) => ({ outside: t.outside + o.prs.outside, people: t.people + o.prs.people }), { outside: 0, people: 0 });
const home = `${head("Which GSoC organisations reply to newcomers?", `How ${orgs.length} Google Summer of Code organisations treat pull requests from people outside the team: how many they merge, how fast, and how many get no comment.`, "", "")}
<header><h1>Find the GSoC door that opens</h1>
<p>Each door is one of the ${orgs.length} organisations in GSoC ${year}. It opens as far as the share of outside people who got a pull request merged. We counted ${totals.people.toLocaleString("en-GB")} people at ${measured.length} organisations.</p>
<p class="year"><strong>This is the ${year} list.</strong> Google hasn’t announced ${year + 1} yet, and some of these may not return.</p>
<p class="year"><strong>Worked with one of these?</strong> Open its page and choose “Add a note”. No code needed.</p>
<ul class="key"><li><div class="door code d0" style="--open:.8" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span></div><span><strong>Wide open</strong> Most outside people got one merged</span></li>
<li><div class="door code d0" style="--open:.06" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span></div><span><strong>Nearly shut</strong> Few were merged in this period</span></li>
<li><div class="door code d0" style="--open:.4" aria-hidden="true"><span class="frame"><span class="leaf"><b></b></span></span><span class="beam"></span><span class="post"><i></i><i></i><i></i></span></div><span><strong>Letters on the step</strong> Pull requests with no comment yet</span></li></ul></header>
<main><form id="f" role="search" hidden><label>Search<input id="q" type="search" placeholder="Name or topic" autocomplete="off"></label>
<label>Technology<select id="t"><option value="">Any</option>${techs.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join("")}</select></label>
<label>Order<select id="s"><option value="name">A to Z</option><option value="rank">Most open</option><option value="days">Fastest</option><option value="years">Most years</option></select></label>
<fieldset><legend>Field</legend><label><input type="radio" name="c" value="" checked><span>All</span></label>${Object.entries(FIELDS).map(([k, v]) => `<label class="${k}"><input type="radio" name="c" value="${k}"><span>${v}</span></label>`).join("")}</fieldset>
<label class="tick"><input id="m" type="checkbox">Measured only</label></form>
<p id="n" aria-live="polite">${orgs.length} organisations from GSoC ${year}</p>
<ol id="list">${byName.map(row).join("\n")}</ol><p id="empty" hidden>No organisation matches. Try a shorter search or another technology.</p>
<section class="how" id="how"><h2>How this is measured</h2>
<p>A door opens as far as the share of outside people who got at least one pull request merged. One letter on the step means a few open pull requests with no comment. Five means more than 30% of them.</p>
<p>We take pull requests opened between 2 and 15 weeks ago, so each one has had time to get an answer. Bots and team members are left out. Busy projects are sampled at three points, up to 300 pull requests.</p>
<p>The doors count people, not pull requests, so one busy contributor can’t make a project look friendly. The list starts from A to Z. If you order it by “Most open”, it is careful with small numbers: 9 of 10 doesn’t automatically beat 180 of 200. With fewer than ${MIN} outside people, we don’t judge.</p>
<p>It has limits. GitHub hides some team members, so a few may be counted as outsiders. Outsiders aren’t always beginners: some have sent pull requests there before. Some projects merge outside GitHub, which looks like “closed”. A low number can also mean many poor pull requests, or a small or quiet project. It doesn’t mean the team is unfriendly. GSoC years are matched by name, so an organisation that changed its name may show fewer.</p>
<p><a href="${REPO}/issues/new/choose">Report a mistake</a></p></section>
<section class="how wanted"><h2>Notes wanted</h2><p>Numbers can’t tell you how hard the setup is or how a review feels. ${Object.keys(notes).length} of ${orgs.length} organisations have one so far, and each can have many, because one person’s view isn’t the whole story. If you have sent a pull request to one of them, open its page and choose “Add a note”. It takes a few minutes, and no code.</p><p><a href="${REPO}/blob/main/CONTRIBUTING.md">How notes work</a></p></section></main>
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@type": "Dataset", name: "How GSoC organisations treat pull requests from outside contributors", description: `For ${measured.length} Google Summer of Code ${year} organisations: how many outside people got a pull request merged, how fast, and how many pull requests have no comment.`, url: `${SITE}/`, license: "https://opensource.org/license/mit", dateModified: updated, isAccessibleForFree: true, creator: { "@type": "Person", name: "Ayush Agarwal", url: "https://theayush.pages.dev" }, distribution: { "@type": "DataDownload", encodingFormat: "application/json", contentUrl: `${SITE}/data.json` } }).replace(/</g, "\\u003c")}</script><script src="app.js" defer></script>${foot("")}`;

// Opens GitHub's editor with a note ready to fill in. Saving it there makes a pull request.
const starter = JSON.stringify({ setupNote: "", ai: "no-rule", aiSource: "", tip: "", by: "your-github-username", proof: "https://github.com/OWNER/REPO/pull/123", checked: new Date(updated).toISOString().slice(0, 10) }, null, 2) + "\n";
const addNote = (o) => `${REPO}/new/main/data/notes?filename=${o.slug}/your-github-username.json&value=${encodeURIComponent(starter)}`;
const page = (o) => {
  const list = [[o.ideas, "Project ideas"], [o.guide, "Contributor guide"], [o.source, "Source code"], [o.website, "Website"]].map(([u, t]) => [dead.has(u) ? `<span class="soft">${t}: Google’s link no longer works</span>` : link(u, t)]).filter(([l]) => l);
  return `${head(`${o.name}: does it reply to GSoC newcomers?`, enough(o) ? `${o.prs.peopleMerged} of ${o.prs.people} outside contributors recently got a pull request merged in ${o.name}. See its speed, AI rules and links.` : `${o.name} in Google Summer of Code ${year}: years taken part, technologies, AI rules and links.`, `org/${o.slug}/`, "../../")}
<header class="org"><p><a href="../../">All organisations</a></p><h1>${esc(o.name)}</h1><p>${esc(o.tagline)}</p><p class="ask"><a class="button" href="${addNote(o)}">Add a note</a><span>Worked with this project? Tell newcomers how it went. Opens on GitHub.</span></p></header>
<main class="org">${door(o)}<section><h2>Pull requests from outsiders</h2>${facts(o)}${enough(o) ? `<dl><dt><i class="merged"></i>Merged</dt><dd>${o.prs.merged}</dd><dt><i class="closed"></i>Closed, not merged</dt><dd>${o.prs.closed}</dd><dt><i class="waiting"></i>Open, with comments</dt><dd>${o.prs.open - o.prs.silent}</dd><dt><i class="silent"></i>Open, no comments</dt><dd>${o.prs.silent}</dd></dl>` : ""}${o.prs ? `<p class="small">Measured ${date(o.measured)} on <code>${esc(o.prs.scope.replace(/^\w+:/, "github.com/"))}</code>. <a href="../../#how">How this works</a></p>` : ""}</section>
<section><h2>Before you start</h2><dl class="wide"><dt>AI tools</dt><dd>${aiRule(o)}</dd><dt>GSoC years</dt><dd>${o.years.join(", ")}</dd><dt>Technologies</dt><dd>${esc((o.tech ?? []).join(", "))}</dd></dl></section>
${people(o)}
<section><h2>Links</h2><ul>${list.map(([l]) => `<li>${l}</li>`).join("")}</ul></section></main>${foot("../../")}`;
};

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });
await cp(new URL("site/", root), dist, { recursive: true });
await writeFile(new URL("index.html", dist), home);
await Promise.all(orgs.map(async (o) => { const d = new URL(`org/${o.slug}/`, dist); await mkdir(d, { recursive: true }); await writeFile(new URL("index.html", d), page(o)); }));
// For programs and AI agents: the same facts without the design.
const plain = (o) => ({
  name: o.name, page: `${SITE}/org/${o.slug}/`, tagline: o.tagline, website: o.website, source: o.source, ideas: o.ideas, contributorGuide: o.guide, brokenLinks: [...new Set([o.website, o.source, o.ideas, o.guide].filter((u) => dead.has(u)))],
  field: FIELDS[field(o)], technologies: o.tech ?? [], gsocYears: o.years,
  result: enough(o) ? {
    outsidePeople: o.prs.people, peopleWithAMerge: o.prs.peopleMerged, sharePercent: Math.round(100 * o.prs.peopleMerged / o.prs.people),
    medianDaysToMerge: o.prs.merged >= 3 ? o.prs.medianDaysToMerge : null,
    pullRequests: { fromOutsiders: o.prs.outside, merged: o.prs.merged, closedNotMerged: o.prs.closed, openWithComments: o.prs.open - o.prs.silent, openNoComments: o.prs.silent },
    openedFrom: ago(o.measured, 104).toISOString().slice(0, 10), openedTo: ago(o.measured, 14).toISOString().slice(0, 10), measuredOn: o.prs.scope.replace(/^\w+:/, "https://github.com/"),
  } : null,
  whyNoResult: enough(o) ? null : why(o),
  aiToolsMention: o.aiPolicy ?? mentions[o.slug]?.url ?? null, notes: notes[o.slug] ?? [],
});
const LIMITS = [
  `This is the GSoC ${year} list. The ${year + 1} organisations are not announced, and some of these may not return.`,
  "An outsider is anyone GitHub does not show as owner, member or collaborator. Hidden team members can be counted as outsiders.",
  "Projects that merge outside GitHub look like they close everything.",
  "A low share can mean many poor pull requests, or a small or quiet project. It does not mean the team is unfriendly.",
  `Organisations with fewer than ${MIN} outside people have no result.`,
  "aiToolsMention only links to a file that mentions AI tools. Read the rule itself before you use them.",
];
await writeFile(new URL("data.json", dist), JSON.stringify({ about: "How often people outside each Google Summer of Code organisation get a pull request merged", updated, year, limits: LIMITS, organisations: byName.map(plain) }, null, 1) + "\n");
const cell = (s) => String(s ?? "").replace(/\s+/g, " ").replace(/\|/g, "\\|");
await writeFile(new URL("llms.txt", dist), `# Find the GSoC door that opens

> How often people outside each Google Summer of Code organisation get a pull request merged, measured ${date(updated)} on ${measured.length} of ${orgs.length} organisations from GSoC ${year}.

- [All data as JSON](${SITE}/data.json): every organisation, with counts, dates, links and notes
- [Website](${SITE}/): the same data to look at
- [How to add a note](${REPO}/blob/main/CONTRIBUTING.md): notes need a link to the person's own pull request, so don't write one for somebody who hasn't tried the project

## When you quote a number

Give the sample size and the dates with it, for example "34 of 72 people, 19 Sept to 18 Dec 2026".

${LIMITS.map((l) => `- ${l}`).join("\n")}

## Results, A to Z

| Organisation | People with a merge | Typical time to merge | Open with no comment | Opened | Technologies |
|---|---|---|---|---|---|
${byName.filter(enough).map((o) => `| [${cell(o.name)}](${SITE}/org/${o.slug}/) | ${o.prs.peopleMerged} of ${o.prs.people} | ${o.prs.merged >= 3 ? plural(o.prs.medianDaysToMerge, "day") : "too few"} | ${o.prs.silent} of ${o.prs.outside} | ${period(o.measured)} | ${cell((o.tech ?? []).join(", "))} |`).join("\n")}

## No result

${byName.filter((o) => !enough(o)).map((o) => `- [${cell(o.name)}](${SITE}/org/${o.slug}/): ${why(o)}`).join("\n")}
`);
// Without this file Cloudflare answers every wrong address with the home page. Links start with "/" because the address can be any depth.
await writeFile(new URL("404.html", dist), `${head("Page not found", "This page doesn't exist.", "", "/").replace(/<link rel="canonical"[^>]*>/, '<meta name="robots" content="noindex">')}
<header class="org"><h1>This door doesn’t exist</h1><p>The address may be wrong, or the organisation may have left the list.</p></header>
<main><p class="big"><a href="/">See all organisations</a></p></main>${foot("/")}`);
await writeFile(new URL("sitemap.xml", dist), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${["", ...orgs.map((o) => `org/${o.slug}/`)].map((p) => `<url><loc>${SITE}/${p}</loc><lastmod>${updated.slice(0, 10)}</lastmod></url>`).join("")}</urlset>\n`);
await writeFile(new URL("robots.txt", dist), `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n`);
console.log(`Built ${orgs.length + 1} pages, ${measured.length} organisations measured.`);
