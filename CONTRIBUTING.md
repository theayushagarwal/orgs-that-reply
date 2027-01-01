# Add a note about an organisation

1. Find the organisation on the site and open its page. The last part of the address is its short name, for example `org/ankidroid/` is `ankidroid`.
2. Create `data/notes/<short name>.json`:

```json
{
  "setup": "medium",
  "setupNote": "Needs Docker and about 8 GB of free space. The Windows steps were missing one command.",
  "ai": "disclose",
  "aiSource": "https://github.com/example/project/blob/main/CONTRIBUTING.md",
  "tip": "Ask for the issue in a comment before you start.",
  "by": "your-github-username",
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

You need `by`, `checked` and at least one of `setup`, `ai` or `tip`.

**Two rules**

- Write only what you did or read yourself. Don't guess, and don't ask an AI to guess for you.
- Be fair. Describe the steps, not the people.

One organisation per pull request, please.

## Other ways to help

- **Wrong link:** some organisations point to a page that isn't their code. Add the right GitHub link to `data/overrides.json`, like `"short-name": { "source": "https://github.com/owner/repo" }`.
- **Code:** open an issue first, so we agree on the change. Run `npm run check` before you send it.
