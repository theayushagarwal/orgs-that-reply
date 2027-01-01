# Add a note about an organisation

**The quick way:** open the organisation's page on [the site](https://orgs-that-reply.pages.dev), choose "Add a note", change the file name to your GitHub username, fill in the file and save. GitHub makes the pull request for you. Delete the lines you don't use.

**By hand:**

1. Find the organisation on the site and open its page. The last part of the address is its short name, for example `org/ankidroid/` is `ankidroid`.
2. Create `data/notes/<short name>/<your GitHub username>.json`. Other people may have a note there already, and that's good:

```json
{
  "setup": "medium",
  "setupNote": "Needs Docker and about 8 GB of free space. The Windows steps were missing one command.",
  "ai": "disclose",
  "aiSource": "https://github.com/example/project/blob/main/CONTRIBUTING.md",
  "tip": "Ask for the issue in a comment before you start.",
  "by": "your-github-username",
  "proof": "https://github.com/example/project/pull/123",
  "checked": "2027-01-15"
}
```

3. Open a pull request. A check tells you if something is missing.

| Field | What to write |
|---|---|
| `setup` | `easy` (under an hour), `medium` (an afternoon) or `hard` (a day or more) |
| `setupNote`, `tip` | Up to 300 characters |
| `ai` | `allowed`, `disclose` (allowed if you say so), `banned` or `no-rule` |
| `aiSource` | Link to the written rule. Needed unless `ai` is `no-rule` |
| `by`, `checked` | Your GitHub username and the day you checked |
| `proof` | Link to **your own** pull request or issue in that project. It can be open, closed or merged |

You need `by`, `proof`, `checked` and at least one of `setup`, `setupNote`, `ai` or `tip`. If you don't know how long the setup took, leave `setup` out.

Notes without proof, or copied from the project's README, will be closed.

**Two rules**

- Write only what you did or read yourself. Don't guess, and don't ask an AI to guess for you.
- Be fair. Describe the steps, not the people.

One organisation per pull request, please.

**How we keep notes real:** a check looks up your `proof` on GitHub. It must be opened by you, and you must be the one sending the note. Good and bad experiences are both welcome.

## Other ways to help

- **Dead or wrong link:** add the right one to `data/overrides.json`, like `"short-name": { "ideas": "https://example.org/ideas" }`. You can set `ideas` (project ideas), `guide` (contributor guide) and `source` (code on GitHub). If a project takes code by email or another system, add `"elsewhere"` with one short sentence that says so.
- **Code:** open an issue first, so we agree on the change. Run `npm run check` before you send it.
