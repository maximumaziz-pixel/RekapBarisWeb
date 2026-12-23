import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import postcss from "postcss";

const stylesheet = postcss.parse(
  readFileSync(new URL("../src/styles.css", import.meta.url), "utf8")
);

function declarations(selector) {
  const rule = stylesheet.nodes.find((node) => node.type === "rule" && node.selector === selector);
  assert.ok(rule, `Expected CSS rule "${selector}"`);
  return Object.fromEntries(
    rule.nodes
      .filter((node) => node.type === "decl")
      .map(({ prop, value }) => [prop, value])
  );
}

test("event row actions can wrap without breaking CTA labels", () => {
  const actions = declarations(".event-row-actions");
  assert.equal(actions.display, "flex");
  assert.equal(actions["flex-wrap"], "wrap");

  const cta = declarations(".event-row-cta");
  assert.equal(cta["min-width"], "fit-content");
  assert.equal(cta["flex-shrink"], "0");
  assert.equal(cta["white-space"], "nowrap");
  assert.equal(cta["overflow-wrap"], "normal");
  assert.equal(cta["word-break"], "normal");
});
