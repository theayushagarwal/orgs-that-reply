// Pure functions, so they can be tested without the network.
const DAY = 86400000;
const INSIDER = new Set(["OWNER", "MEMBER", "COLLABORATOR"]);

/** "https://github.com/JabRef/jabref" -> { owner: "JabRef", repo: "jabref" } */
export function parseGitHub(url) {
  const m = /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9-]+)(?:\/([A-Za-z0-9._-]+))?/i.exec(url || "");
  if (!m || ["orgs", "search", "topics"].includes(m[1].toLowerCase())) {
    const org = /github\.com\/orgs\/([A-Za-z0-9-]+)/i.exec(url || "");
    return org ? { owner: org[1], repo: null } : null;
  }
  return { owner: m[1], repo: m[2] ? m[2].replace(/\.git$/, "") : null };
}

export function median(values) {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

/** Turn a GitHub search item into the few fields we need. */
export function slim(item) {
  return {
    id: item.id,
    created: item.created_at,
    closed: item.closed_at,
    merged: item.pull_request?.merged_at ?? null,
    comments: item.comments,
    assoc: item.author_association,
    bot: item.user?.type === "Bot" || /\[bot\]$|-bot$/i.test(item.user?.login ?? ""),
    author: item.user?.login ?? "",
  };
}

/** Count what happened to pull requests from people outside the team. */
export function summarise(prs) {
  const unique = [...new Map(prs.map((p) => [p.id, p])).values()];
  const outside = unique.filter((p) => !p.bot && !INSIDER.has(p.assoc));
  const merged = outside.filter((p) => p.merged);
  const closed = outside.filter((p) => !p.merged && p.closed);
  const open = outside.filter((p) => !p.closed);
  const silent = open.filter((p) => p.comments === 0);
  const days = merged.map((p) => (Date.parse(p.merged) - Date.parse(p.created)) / DAY);
  const md = median(days);
  return {
    sampled: unique.length,
    outside: outside.length,
    people: new Set(outside.map((p) => p.author)).size,
    peopleMerged: new Set(merged.map((p) => p.author)).size,
    merged: merged.length,
    closed: closed.length,
    open: open.length,
    silent: silent.length,
    medianDaysToMerge: md === null ? null : Math.round(md * 10) / 10,
  };
}
