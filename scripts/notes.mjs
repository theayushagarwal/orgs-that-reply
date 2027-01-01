// Reads and checks the notes written by people. Run: node scripts/notes.mjs
import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const SETUP = { easy: "Easy: under an hour", medium: "Medium: an afternoon", hard: "Hard: a day or more" };
export const AI = { allowed: "Allowed", disclose: "Allowed if you say so", banned: "Not allowed", "no-rule": "No written rule found" };
const KEYS = ["setup", "setupNote", "ai", "aiSource", "tip", "by", "proof", "checked"];

function realDate(text) {
  const d = new Date(`${text}T00:00:00Z`);
  // One day of slack, because "today" starts earlier in some countries.
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(text) && d.getTime() < Date.now() + 86400000;
}

export function problems(slug, note, slugs) {
  const p = [];
  if (!note || typeof note !== "object" || Array.isArray(note)) return ["the file must hold one { } object"];
  for (const [k, v] of Object.entries(note)) if (typeof v !== "string") p.push(`${k} must be text in quotes`);
  if (p.length) return p;
  if (!slugs.has(slug)) p.push(`"${slug}" is not an organisation in data/orgs.json`);
  for (const k of Object.keys(note)) if (!KEYS.includes(k)) p.push(`unknown field "${k}"`);
  if (note.setup && !Object.hasOwn(SETUP, note.setup)) p.push(`setup must be one of: ${Object.keys(SETUP).join(", ")}`);
  if (note.ai && !Object.hasOwn(AI, note.ai)) p.push(`ai must be one of: ${Object.keys(AI).join(", ")}`);
  if (note.ai && note.ai !== "no-rule" && !/^https:\/\/[^\s"<>]+$/.test(note.aiSource ?? "")) p.push("aiSource must be an https link to the written rule");
  if (!/^[A-Za-z0-9-]{1,39}$/.test(note.by ?? "")) p.push("by must be your GitHub username");
  if (!/^https:\/\/[^\s"<>]+\/(pull|issues|merge_requests|-\/merge_requests|-\/issues)\/\d+/.test(note.proof ?? "")) p.push("proof must link to your own pull request or issue in that project");
  if (note.by === "your-github-username" || /OWNER\/REPO|example\/project/i.test(`${note.proof} ${note.aiSource}`)) p.push("replace the example username and links with your own");
  if (!realDate(note.checked)) p.push("checked must be a real date like 2027-01-15, not in the future");
  for (const k of ["setupNote", "tip"]) if ((note[k] ?? "").length > 300) p.push(`${k} must be 300 characters or less`);
  if (!note.setup && !note.setupNote && !note.ai && !note.tip) p.push("add at least one of: setup, setupNote, ai, tip");
  return p;
}

/** Notes live in data/notes/<organisation>/<github username>.json, so each person has one note per organisation. */
export async function loadNotes(slugs) {
  const dir = new URL("../data/notes/", import.meta.url);
  const notes = {}, errors = [];
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    if (!entry.isDirectory()) { errors.push(`data/notes/${entry.name}: put it in a folder, like data/notes/accord-project/your-username.json`); continue; }
    const slug = entry.name;
    for (const file of await readdir(new URL(`${slug}/`, dir))) {
      const where = `data/notes/${slug}/${file}`;
      if (!file.endsWith(".json")) { errors.push(`${where}: only .json files belong here`); continue; }
      try {
        const note = JSON.parse(await readFile(new URL(`${slug}/${file}`, dir), "utf8"));
        const p = problems(slug, note, slugs);
        if (!p.length && file.toLowerCase() !== `${note.by}.json`.toLowerCase()) p.push(`name the file after you: ${note.by}.json`);
        if (p.length) errors.push(...p.map((x) => `${where}: ${x}`)); else (notes[slug] ??= []).push(note);
      } catch (e) { errors.push(`${where}: ${e.message}`); }
    }
  }
  for (const list of Object.values(notes)) list.sort((a, b) => b.checked.localeCompare(a.checked) || a.by.localeCompare(b.by));
  return { notes, errors };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { orgs } = JSON.parse(await readFile(new URL("../data/orgs.json", import.meta.url), "utf8"));
  const { notes, errors } = await loadNotes(new Set(orgs.map((o) => o.slug)));
  errors.forEach((e) => console.error(e));
  console.log(`${Object.values(notes).flat().length} notes are fine, ${errors.length} problems.`);
  if (errors.length) process.exit(1);
}
