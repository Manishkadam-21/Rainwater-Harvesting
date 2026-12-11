// awareness.test.js
// Checks that the awareness content is complete and its sources are real links.
// Run with:  npm test

import test from "node:test";
import assert from "node:assert/strict";
import { AWARENESS } from "./awareness.js";

const nonEmpty = (s) => typeof s === "string" && s.trim().length > 0;

test("awareness: text sections are filled in", () => {
  assert.ok(nonEmpty(AWARENESS.title));
  assert.ok(nonEmpty(AWARENESS.intro));
  for (const key of ["why", "steps", "dos", "donts"]) {
    assert.ok(Array.isArray(AWARENESS[key]) && AWARENESS[key].length > 0, key + " must not be empty");
    AWARENESS[key].forEach((line) => assert.ok(nonEmpty(line), key + " has an empty line"));
  }
});

test("awareness: every rule source has a title and an https link", () => {
  const { summary, verify, lastChecked, sources } = AWARENESS.rules;
  assert.ok(nonEmpty(summary) && nonEmpty(verify) && nonEmpty(lastChecked));
  assert.ok(sources.length > 0);
  sources.forEach((s) => {
    assert.ok(nonEmpty(s.title));
    assert.match(s.url, /^https:\/\//);
  });
});

test("awareness: every FAQ entry has a question and an answer", () => {
  assert.ok(AWARENESS.faq.length > 0);
  AWARENESS.faq.forEach((f) => assert.ok(nonEmpty(f.q) && nonEmpty(f.a)));
});
