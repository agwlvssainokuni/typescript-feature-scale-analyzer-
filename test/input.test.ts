import { test } from "node:test";
import assert from "node:assert/strict";
import { parseEntrypoints } from "../src/input/entrypoints.ts";
import { InputError } from "../src/core/errors.ts";
import type { InputIssue } from "../src/core/errors.ts";

function issuesOf(text: string): InputIssue[] {
  try {
    parseEntrypoints(text, "entrypoints.yaml");
  } catch (e) {
    assert.ok(e instanceof InputError);
    return [...e.issues];
  }
  assert.fail("InputError が投げられませんでした");
}

test("正しい定義を読める（FR1.2）", () => {
  const def = parseEntrypoints(
    [
      'schemaVersion: "1.0"',
      "features:",
      "  - featureId: ORDERS",
      "    description: 受注一覧",
      "    routes:",
      "      - path: /orders",
      "      - path: /orders/:id",
      "  - featureId: CUSTOMERS",
      "    routes:",
      "      - path: /customers",
      "",
    ].join("\n"),
    "entrypoints.yaml",
  );
  assert.equal(def.schemaVersion, "1.0");
  assert.deepEqual(
    def.features.map((f) => [f.featureId, f.description, f.routes.map((r) => r.path)]),
    [
      ["ORDERS", "受注一覧", ["/orders", "/orders/:id"]],
      ["CUSTOMERS", undefined, ["/customers"]],
    ],
  );
});

test("featureId の欠けと重複・知らないキー・空の routes を、止めずに行の順で集める（FR1.2）", () => {
  const issues = issuesOf(
    [
      "features:",
      "  - description: x",
      "    routes:",
      "      - path: /a",
      "  - featureId: A",
      "    routes: []",
      "  - featureId: A",
      "    colour: red",
      "    routes:",
      "      - path: /b",
      "",
    ].join("\n"),
  );
  assert.deepEqual(
    issues.map((i) => [i.line, i.item]),
    [
      [2, "features[0].featureId"],
      [6, "features[1].routes"],
      [7, "features[2].featureId"],
      [8, "features[2].colour"],
    ],
  );
  assert.ok(issues.every((i) => i.file === "entrypoints.yaml" && i.fix.length > 0));
});

test("空の features と featureId の形の誤り（FR1.2）", () => {
  assert.deepEqual(issuesOf("features: []\n").map((i) => i.item), ["features"]);
  assert.deepEqual(
    issuesOf("features:\n  - featureId: 'a b'\n    routes:\n      - path: /x\n").map((i) => i.item),
    ["features[0].featureId"],
  );
});

test("アンカー・別名・タグ・2 つめの文書は行つきの誤り（FR1.3）", () => {
  const anchor = issuesOf(
    ["features:", "  - &f featureId: A", "    routes:", "      - path: /a", "  - *f", ""].join("\n"),
  );
  assert.deepEqual(
    anchor.map((i) => [i.line, i.reason]),
    [
      [2, "アンカー（&）は使えません"],
      [5, "別名（*）は使えません"],
    ],
  );
  const tag = issuesOf("features: !!seq\n  - featureId: A\n    routes:\n      - path: /a\n");
  assert.deepEqual(tag.map((i) => [i.line, i.reason]), [[1, "タグ（!）は使えません"]]);
  const docs = issuesOf("features:\n  - featureId: A\n    routes:\n      - path: /a\n---\nfeatures: []\n");
  assert.deepEqual(docs.map((i) => [i.line, i.reason]), [[5, "2 つめ以降の文書は使えません"]]);
});
