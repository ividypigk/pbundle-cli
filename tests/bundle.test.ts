import test from "node:test";
import assert from "node:assert/strict";
import { BundleError, parseVars, resolveTemplate } from "../src/bundle.ts";
import { parseArgs } from "../src/cli.ts";

const partials = new Map<string, string>([
  ["tone", "Answer in a @var(style) voice."],
  ["rules", "Rules:\n@include(tone)"],
]);

test("expands nested includes in order", () => {
  const result = resolveTemplate("Intro\n@include(rules)\n", partials, { style: "calm" });
  assert.equal(result.text, "Intro\nRules:\nAnswer in a calm voice.\n");
  assert.deepEqual(result.used, ["rules", "tone"]);
});

test("keeps unknown variables and reports them once", () => {
  const result = resolveTemplate("@var(name) and @var(name) and @var(other)", partials, {});
  assert.equal(result.text, "@var(name) and @var(name) and @var(other)");
  assert.deepEqual(result.missingVars, ["name", "other"]);
});

test("rejects missing partials", () => {
  assert.throws(
    () => resolveTemplate("@include(nope)", partials, {}),
    (error: unknown) => error instanceof BundleError && error.code === "missing-partial",
  );
});

test("rejects include cycles", () => {
  const cyclic = new Map<string, string>([
    ["a", "@include(b)"],
    ["b", "@include(a)"],
  ]);
  assert.throws(
    () => resolveTemplate("@include(a)", cyclic, {}),
    (error: unknown) => error instanceof BundleError && error.code === "cycle",
  );
});

test("stops past the depth limit", () => {
  const chain = new Map<string, string>([
    ["a", "@include(b)"],
    ["b", "@include(c)"],
    ["c", "end"],
  ]);
  assert.throws(
    () => resolveTemplate("@include(a)", chain, {}, 1),
    (error: unknown) => error instanceof BundleError && error.code === "depth",
  );
});

test("parses key=value pairs", () => {
  assert.deepEqual(parseVars(["tone=brief", "audience=devs=ops"]), {
    tone: "brief",
    audience: "devs=ops",
  });
  assert.throws(() => parseVars(["novalue"]), BundleError);
});

test("parses cli defaults and flags", () => {
  const options = parseArgs(["main.md", "--var", "tone=brief", "--strict"]);
  assert.equal(options.main, "main.md");
  assert.equal(options.partials, "partials");
  assert.equal(options.vars.tone, "brief");
  assert.equal(options.strict, true);
  assert.equal(options.check, false);
  assert.throws(() => parseArgs(["--max-depth", "0"]), BundleError);
});
