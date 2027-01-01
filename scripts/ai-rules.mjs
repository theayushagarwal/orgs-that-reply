// Looks for a mention of AI tools in each organisation's contributor guide.
// It only finds the sentence. It does not decide what the rule means: people do that in data/notes.
import { readFile, writeFile } from "node:fs/promises";
import { parseGitHub } from "./lib.mjs";

const { orgs } = JSON.parse(await readFile(new URL("../data/orgs.json", import.meta.url), "utf8"));
const overrides = JSON.parse(await readFile(new URL("../data/overrides.json", import.meta.url), "utf8"));
const FILES = ["AI_POLICY.md", "CONTRIBUTING.md", ".github/CONTRIBUTING.md", "docs/CONTRIBUTING.md", "CONTRIBUTING.rst", "AGENTS.md"];
const WORDS = /\b(AI[- ](?:generated|assisted|tools?|policy|agents?|contributions?|assistants?)|generative AI|LLMs?|large language models?|ChatGPT|Copilot|Claude)\b/i;
const out = {};

async function check(org) {
  const gh = parseGitHub(overrides[org.slug]?.source ?? org.source);
  if (!gh) return;
  const repos = [...new Set([gh.repo, ".github", gh.owner].filter(Boolean))];
  for (const repo of repos) for (const file of FILES) {
    const r = await fetch(`https://raw.githubusercontent.com/${gh.owner}/${repo}/HEAD/${file}`).catch(() => null);
    if (!r?.ok) continue;
    const text = await r.text();
    if (file === "AI_POLICY.md" || (file !== "AGENTS.md" && WORDS.test(text))) {
      out[org.slug] = { url: `https://github.com/${gh.owner}/${repo}/blob/HEAD/${file}`, file };
      return;
    }
  }
}
const queue = [...orgs];
await Promise.all(Array.from({ length: 12 }, async () => { while (queue.length) await check(queue.shift()); }));
const sorted = Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(new URL("../data/ai-mentions.json", import.meta.url), JSON.stringify(sorted, null, 1) + "\n");
console.log(`${Object.keys(sorted).length} organisations mention AI in their contributor guide.`);
