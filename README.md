# Find the GSoC door that opens

[![Seven doors, from wide open to almost shut](site/share.png)](https://orgs-that-reply.pages.dev)

**[Open the site](https://orgs-that-reply.pages.dev)**

Students pick a Google Summer of Code organisation by its name and technology, then wait weeks for an answer that never comes. This site shows each organisation as a door, opened as far as the share of outside people who got a pull request merged. Outside means not on the team, so some of them had contributed before. For each organisation you can see:

- how many people got one merged, and how fast
- how many pull requests are still open with no comment
- where the organisation writes its rules about AI tools
- how hard the project is to set up (written by people who tried it)

It covers the GSoC 2026 organisations. The 2027 list isn't out yet, and some of these may not return.

## Add what you know

The numbers come from GitHub. The setup and AI notes come from people. If you have set up one of these projects, [add a short note](CONTRIBUTING.md). Open the organisation's page on the site and choose "Add a note": GitHub opens with the file ready to fill in, and saving it makes your pull request. You don't need to write code.

## For programs and AI agents

The site also serves `data.json` (every number, date and link) and `llms.txt` (a short guide and one table). Please give the sample size and dates when you quote a number.

## Run it

You need Node 22 or newer. There is nothing to install.

```
npm start        # build, then open http://localhost:4311
npm run check    # tests, and a check of every note
npm run collect  # measure again (30 to 45 minutes without a GitHub token)
```

## How it is measured

Pull requests opened between 2 and 15 weeks ago, without bots and team members. Busy projects are sampled at three points, up to 300 pull requests. The doors count people, not pull requests. The list starts from A to Z; ordering by "Most open" is careful with small samples. With fewer than 10 outside people, we don't judge.

**Limits:**

- GitHub hides some team members, so a few count as outsiders.
- Projects that merge outside GitHub look like they close everything.
- Projects that aren't on GitHub aren't measured.
- A low number can mean many poor pull requests, or a small or quiet project. It doesn't mean the team is unfriendly.

## License

Code: [MIT](LICENSE). Fonts: [Familjen Grotesk](site/fonts/familjen-LICENSE.txt) and [Dela Gothic One](site/fonts/dela-LICENSE.txt), both OFL. Organisation details come from Google's public GSoC list. This project isn't connected to Google.

Built with help from an AI coding assistant.
