import test from "node:test";
import assert from "node:assert/strict";
import { problems } from "./notes.mjs";
import { verify } from "./verify-proof.mjs";
const slugs = new Set(["boa"]);
const good = { setup: "easy", by: "someone", proof: "https://github.com/a/b/pull/1", checked: "2027-01-01" };
const bad = (change) => problems("boa", { ...good, ...change }, slugs).length > 0;
test("a good note passes", () => assert.deepEqual(problems("boa", good, slugs), []));
test("unknown organisation, field or value is refused", () => {
  assert.ok(problems("nope", good, slugs).length);
  assert.ok(bad({ extra: "x" })); assert.ok(bad({ setup: "constructor" })); assert.ok(bad({ ai: "toString", aiSource: "https://x.y" }));
});
test("proof must be a pull request or issue link", () => {
  for (const proof of ["", "https://github.com/a/b", "javascript:alert(1)//a/pull/1", 'https://x.y/"><b>/pull/1']) assert.ok(bad({ proof }), proof);
});
test("a note with the example values left in is refused", () => {
  assert.ok(bad({ by: "your-github-username" })); assert.ok(bad({ proof: "https://github.com/OWNER/REPO/pull/123" }));
});
test("the proof must be the writer's own work, sent by the writer", async () => {
  const check = (opener, more = {}) => verify(good, { prAuthor: "Someone", owners: ["a"], getIssue: async () => opener && { user: { login: opener } }, ...more });
  assert.deepEqual(await check("SomeOne"), { errors: [], warnings: [] });
  assert.equal((await check("other")).errors.length, 1);
  assert.equal((await check(null)).errors.length, 1);
  assert.equal((await check("someone", { prAuthor: "faker" })).errors.length, 1);
  assert.equal((await check("someone", { owners: ["z"] })).warnings.length, 1);
});
test("dates must be real and not in the future", () => { for (const checked of ["2027-02-31", "2999-01-01", "soon"]) assert.ok(bad({ checked }), checked); });
test("only text in an object is accepted", () => { assert.ok(bad({ tip: 5 })); for (const n of [null, [1], "x"]) assert.ok(problems("boa", n, slugs).length); });
