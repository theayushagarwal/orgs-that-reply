# Which GSoC organisations reply to newcomers?

Students pick a Google Summer of Code organisation by its name and technology, then wait weeks for an answer that never comes. This site shows what happened when other outsiders sent each organisation a pull request:

- how many people got one merged, and how fast
- how many pull requests are still open with no comment
- where the organisation writes its rules about AI tools
- how hard the project is to set up (written by people who tried it)

It covers the GSoC 2026 organisations. The 2027 list isn't out yet.

## Add what you know

The numbers come from GitHub. The setup and AI notes come from people. If you have set up one of these projects, [add a short note](CONTRIBUTING.md). It is one small file, and you don't need to write code.

## Run it

You need Node 22 or newer. There is nothing to install.

```
npm start        # build, then open http://localhost:4311
npm run check    # tests, and a check of every note
npm run collect  # measure again (30 to 45 minutes without a GitHub token)
```

## How it is measured

Pull requests opened between 2 and 15 weeks ago, without bots and team members. Busy projects are sampled at three points, up to 300 pull requests. The order counts people, not pull requests, and is careful with small samples. With fewer than 10 outside people, we don't judge.

**Limits:**

- GitHub hides some team members, so a few count as outsiders.
- Projects that merge outside GitHub look like they close everything.
- Projects that aren't on GitHub aren't measured.
- A low number can mean many poor pull requests, not an unfriendly team.

## License

Code: [MIT](LICENSE). Font: Familjen Grotesk, [OFL](site/fonts/LICENSE.txt). Organisation details come from Google's public GSoC list. This project isn't connected to Google.

Built with help from an AI coding assistant.
