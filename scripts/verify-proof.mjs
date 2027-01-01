// For a pull request that adds notes: is the proof really that person's own work?
// Run: PR_AUTHOR=name node scripts/verify-proof.mjs data/notes/<org>/<name>.json ...
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { parseGitHub } from "./lib.mjs";

const same = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();

/** Returns { errors, warnings }. `getIssue(owner, repo, number)` gives GitHub's answer, or null if there is none. */
export async function verify(note, { prAuthor, owners, getIssue }) {
  const errors = [], warnings = [];
  if (prAuthor && !same(prAuthor, note.by)) errors.push(`the note is by ${note.by}, but ${prAuthor} sent it. People add their own notes`);
  const m = /^https:\/\/github\.com\/([\w.-]+)\/([\w.-]+)\/(?:pull|issues)\/(\d+)/.exec(note.proof);
  if (!m) { warnings.push("the proof isn't on GitHub, so a person has to check it"); return { errors, warnings }; }
  const issue = await getIssue(m[1], m[2], m[3]);
  if (!issue) errors.push(`${note.proof} doesn't exist`);
  else if (!same(issue.user?.login, note.by)) errors.push(`${note.proof} was opened by ${issue.user?.login}, not ${note.by}`);
  if (!owners.some((o) => same(o, m[1]))) warnings.push(`the proof is in ${m[1]}, which isn't the GitHub account we know for this organisation. A person has to check it`);
  return { errors, warnings };
}

async function getIssue(owner, repo, number) {
  const token = process.env.GITHUB_TOKEN;
  const r = await fetch(`https://api.github.com/repos/${owner}/${repo}/issues/${number}`, { headers: { "User-Agent": "orgs-that-reply", ...(token && { Authorization: `Bearer ${token}` }) } });
  if (r.status === 404 || r.status === 410) return null;
  if (!r.ok) throw new Error(`GitHub answered ${r.status}. Run the check again later`);
  return r.json();
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { orgs } = JSON.parse(await readFile(new URL("../data/orgs.json", import.meta.url), "utf8"));
  let failed = false;
  for (const file of process.argv.slice(2)) {
    const slug = /^data\/notes\/([^/]+)\/[^/]+\.json$/.exec(file)?.[1];
    const org = orgs.find((o) => o.slug === slug);
    if (!org) { console.log(`::error::${file}: unknown organisation`); failed = true; continue; }
    const owners = [parseGitHub(org.source)?.owner, org.prs?.scope.replace(/^\w+:/, "").split("/")[0]].filter(Boolean);
    const { errors, warnings } = await verify(JSON.parse(await readFile(file, "utf8")), { prAuthor: process.env.PR_AUTHOR, owners, getIssue });
    warnings.forEach((w) => console.log(`::warning::${file}: ${w}`));
    errors.forEach((e) => console.log(`::error::${file}: ${e}`));
    if (errors.length) failed = true; else console.log(`${file}: the proof matches`);
  }
  if (failed) process.exitCode = 1;
}
