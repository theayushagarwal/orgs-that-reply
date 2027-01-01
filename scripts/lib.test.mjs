import test from "node:test";
import assert from "node:assert/strict";
import { parseGitHub, median, summarise } from "./lib.mjs";
const pr = (o) => ({ id: Math.random(), created: "2026-10-01T00:00:00Z", closed: null, merged: null, comments: 0, assoc: "CONTRIBUTOR", bot: false, author: "a", ...o });
test("reads owner and repo from links", () => {
  assert.deepEqual(parseGitHub("https://github.com/JabRef/jabref"), { owner: "JabRef", repo: "jabref" });
  assert.deepEqual(parseGitHub("https://github.com/jenkinsci/"), { owner: "jenkinsci", repo: null });
  assert.deepEqual(parseGitHub("https://github.com/orgs/foo/repositories"), { owner: "foo", repo: null });
  assert.equal(parseGitHub("https://gitlab.com/a/b"), null);
});
test("median of odd, even and empty lists", () => { assert.equal(median([3, 1, 2]), 2); assert.equal(median([1, 2]), 1.5); assert.equal(median([]), null); });
test("bots and team members do not count as outside", () => {
  const s = summarise([pr({ bot: true }), pr({ assoc: "MEMBER" }), pr({ assoc: "OWNER" }), pr({})]);
  assert.equal(s.outside, 1); assert.equal(s.sampled, 4);
});
test("merged, closed, open and silent add up", () => {
  const s = summarise([pr({ merged: "2026-10-03T00:00:00Z", closed: "2026-10-03T00:00:00Z" }), pr({ closed: "2026-10-02T00:00:00Z" }), pr({ comments: 2 }), pr({})]);
  assert.deepEqual([s.merged, s.closed, s.open, s.silent, s.medianDaysToMerge], [1, 1, 2, 1, 2]);
});
test("one busy person counts once in the people numbers", () => {
  const m = { merged: "2026-10-03T00:00:00Z", closed: "2026-10-03T00:00:00Z" };
  const s = summarise([pr(m), pr(m), pr(m), pr({ author: "b" })]);
  assert.deepEqual([s.people, s.peopleMerged, s.merged], [2, 1, 3]);
});
test("the same pull request is counted once", () => { const p = pr({}); assert.equal(summarise([p, p]).outside, 1); });
