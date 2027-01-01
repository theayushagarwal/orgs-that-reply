// Reads and checks the notes written by people. Run: node scripts/notes.mjs
import { readFile, readdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const SETUP = { easy: "Easy: under an hour", medium: "Medium: an afternoon", hard: "Hard: a day or more" };
export const AI = { allowed: "Allowed", disclose: "Allowed if you say so", banned: "Not allowed", "no-rule": "No written rule found" };
const KEYS = ["setup", "setupNote", "ai", "aiSource", "tip", "by", "proof", "checked"];

export function problems(slug, note, slugs) {
  const p = [];
  if (!slugs.has(slug)) p.push(`"${slug}" is not an organisation in data/orgs.json`);
  for (const k of Object.keys(note)) if (!KEYS.includes(k)) p.push(`unknown field "${k}"`);
  if (note.setup && !SETUP[note.setup]) p.push(`setup must be one of: ${Object.keys(SETUP).join(", ")}`);
  if (note.ai && !AI[note.ai]) p.push(`ai must be one of: ${Object.keys(AI).join(", ")}`);
  if (note.ai && note.ai !== "no-rule" && !/^https:\/\//.test(note.aiSource ?? "")) p.push("aiSource must be an https link to the written rule");
  if (!/^[A-Za-z0-9-]{1,39}$/.test(note.by ?? "")) p.push("by must be your GitHub username");
  if (!/^https:\/\/[^\s"<>]+\/(pull|issues|merge_requests|-\/merge_requests|-\/issues)\/\d+/.test(note.proof ?? "")) p.push("proof must link to your own pull request or issue in that project");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(note.checked ?? "") || Number.isNaN(Date.parse(note.checked))) p.push("checked must be a date like 2027-01-15");
  for (const k of ["setupNote", "tip"]) if ((note[k] ?? "").length > 300) p.push(`${k} must be 300 characters or less`);
  if (!note.setup && !note.ai && !note.tip) p.push("add at least one of: setup, ai, tip");
  return p;
}

export async function loadNotes(slugs) {
  const dir = new URL("../data/notes/", import.meta.url);
  const notes = {}, errors = [];
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".json"))) {
    const slug = file.slice(0, -5);
    try {
      const note = JSON.parse(await readFile(new URL(file, dir), "utf8"));
      const p = problems(slug, note, slugs);
      if (p.length) errors.push(...p.map((x) => `data/notes/${file}: ${x}`)); else notes[slug] = note;
    } catch (e) { errors.push(`data/notes/${file}: ${e.message}`); }
  }
  return { notes, errors };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const { orgs } = JSON.parse(await readFile(new URL("../data/orgs.json", import.meta.url), "utf8"));
  const { notes, errors } = await loadNotes(new Set(orgs.map((o) => o.slug)));
  errors.forEach((e) => console.error(e));
  console.log(`${Object.keys(notes).length} notes are fine, ${errors.length} problems.`);
  if (errors.length) process.exit(1);
}
