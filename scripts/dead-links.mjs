// Finds links in Google's list that no longer exist (404 or 410), so the site can say so.
import { readFile, writeFile } from "node:fs/promises";
const { orgs } = JSON.parse(await readFile(new URL("../data/orgs.json", import.meta.url), "utf8"));
const queue = [...new Set(orgs.flatMap((o) => [o.ideas, o.guide, o.source, o.website]).filter((u) => /^https?:\/\//.test(u ?? "")))];
const total = queue.length, dead = [];
const gone = async (url) => {
  try { return [404, 410].includes((await fetch(url, { signal: AbortSignal.timeout(12000), headers: { "User-Agent": "Mozilla/5.0" } })).status); }
  catch { return false; } // slow or blocked is not the same as gone
};
await Promise.all(Array.from({ length: 30 }, async () => {
  while (queue.length) { const url = queue.shift(); if (await gone(url) && await gone(url)) dead.push(url); }
}));
await writeFile(new URL("../data/dead-links.json", import.meta.url), JSON.stringify(dead.sort(), null, 1) + "\n");
console.log(`${dead.length} of ${total} links are gone.`);
