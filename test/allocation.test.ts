import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, reconcile } from "../src/allocation/allocate.ts";
import type { AllocationInput } from "../src/allocation/allocate.ts";
import { Fraction } from "../src/core/fraction.ts";
import type { FractionTriple } from "../src/core/fraction.ts";
import { displayValue } from "../src/core/display.ts";

const c = (code: number, comment: number, blank: number) => ({ code, comment, blank });
const s = (t: FractionTriple): string[] => [t.code.toString(), t.comment.toString(), t.blank.toString()];

function reachMap(entries: Record<string, string[]>): Map<string, Set<string>> {
  return new Map(Object.entries(entries).map(([k, v]) => [k, new Set(v)]));
}

test("10 行を 3 機能で分けると正確な値の合計は 10、表示は 3.33 が 3 つで差 0.01 の注記（FR6.3〜FR6.5）", () => {
  const input: AllocationInput = {
    featureIds: ["C", "A", "B"],
    files: [{ relativePath: "src/s.ts", parseStatus: "PARSED", totals: c(10, 0, 0), outside: c(0, 0, 0), unattributed: c(0, 0, 0) }],
    units: [{ signature: "src/s.ts#shared", relativePath: "src/s.ts", inUnit: c(10, 0, 0) }],
    featuresByUnit: reachMap({ "src/s.ts#shared": ["A", "B", "C"] }),
    reachedCountByFeature: new Map([["A", 1], ["B", 1], ["C", 1]]),
  };
  const result = allocate(input);
  assert.deepEqual(result.features.map((f) => f.featureId), ["A", "B", "C"]);
  for (const f of result.features) {
    assert.equal(f.total.code.toString(), "10/3");
    assert.equal(f.allocated.code.toString(), "10/3");
    assert.ok(f.direct.code.isZero() && f.implicit.code.isZero());
    assert.equal(displayValue(f.total.code), "3.33");
  }
  const rec = reconcile(result);
  assert.equal(rec.status, "OK");
  assert.equal(rec.targetsTotal.code.toString(), "10");
  assert.deepEqual(rec.displayRoundingNotes, [{ lineClass: "CODE", displayedSumHundredths: 999n, total: 10, diffHundredths: 1n }]);
});

test("単位の外の行は単位の行の比率で分ける（Java 版 11.6 の Calc.java の例を TypeScript の単位に置き換えたもの）（FR6.1・FR6.2）", () => {
  const input: AllocationInput = {
    featureIds: ["A", "B", "X"],
    files: [
      { relativePath: "src/calc.ts", parseStatus: "PARSED", totals: c(16, 4, 4), outside: c(6, 1, 2), unattributed: c(0, 1, 0) },
      { relativePath: "src/only.ts", parseStatus: "PARSED", totals: c(2, 0, 1), outside: c(2, 0, 1), unattributed: c(0, 0, 0) },
      { relativePath: "src/x.ts", parseStatus: "PARSED", totals: c(3, 1, 0), outside: c(1, 1, 0), unattributed: c(0, 0, 0) },
      { relativePath: "src/bad.ts", parseStatus: "UNPARSED", totals: c(5, 2, 1), outside: c(5, 2, 1), unattributed: c(0, 0, 0) },
    ],
    units: [
      { signature: "src/calc.ts#Calc.add", relativePath: "src/calc.ts", inUnit: c(3, 1, 1) },
      { signature: "src/calc.ts#Calc.legacySum", relativePath: "src/calc.ts", inUnit: c(7, 1, 1) },
      { signature: "src/x.ts#onlyX", relativePath: "src/x.ts", inUnit: c(2, 0, 0) },
    ],
    featuresByUnit: reachMap({ "src/calc.ts#Calc.add": ["A", "B"], "src/x.ts#onlyX": ["X"] }),
    reachedCountByFeature: new Map([["A", 1], ["B", 1], ["X", 1]]),
  };
  const result = allocate(input);
  const [a, b, x] = result.features;
  assert.deepEqual(s(a!.total), ["12/5", "3/4", "1"]);
  assert.deepEqual(s(b!.total), ["12/5", "3/4", "1"]);
  assert.deepEqual(s(a!.allocated), ["12/5", "3/4", "1"]);
  // x.ts：単位の行は X だけ（DIRECT）、単位の外の comment 1 行は code の比率で X へ（ALLOCATED）
  assert.deepEqual(s(x!.direct), ["2", "0", "0"]);
  assert.deepEqual(s(x!.allocated), ["1", "1", "0"]);
  // UNREACHED：calc.ts の 56/5・3/2・2 と、単位のない only.ts の 2・0・1
  assert.deepEqual(s(result.buckets.UNREACHED), ["66/5", "3/2", "3"]);
  assert.deepEqual(s(result.buckets.UNATTRIBUTED), ["0", "1", "0"]);
  assert.deepEqual(s(result.buckets.UNPARSED), ["5", "2", "1"]);
  const rec = reconcile(result);
  assert.equal(rec.status, "OK");
  assert.deepEqual(rec.grandTotals, c(26, 7, 6));
  assert.deepEqual(s(rec.diff), ["0", "0", "0"]);
});

test("按分の結果から 1 行を落とすと NG（FR6.4）", () => {
  const input: AllocationInput = {
    featureIds: ["A"],
    files: [{ relativePath: "src/a.ts", parseStatus: "PARSED", totals: c(3, 1, 0), outside: c(1, 0, 0), unattributed: c(0, 1, 0) }],
    units: [{ signature: "src/a.ts#f", relativePath: "src/a.ts", inUnit: c(2, 0, 0) }],
    featuresByUnit: reachMap({ "src/a.ts#f": ["A"] }),
    reachedCountByFeature: new Map([["A", 1]]),
  };
  const result = allocate(input);
  assert.equal(reconcile(result).status, "OK");
  const a = result.features[0]!;
  a.total = { ...a.total, code: a.total.code.sub(Fraction.ONE) };
  const rec = reconcile(result);
  assert.equal(rec.status, "NG");
  assert.deepEqual(s(rec.diff), ["1", "0", "0"]);
});

test("知らない機能を指す到達は内部エラー", () => {
  assert.throws(() =>
    allocate({
      featureIds: [],
      files: [{ relativePath: "a.ts", parseStatus: "PARSED", totals: c(1, 0, 0), outside: c(0, 0, 0), unattributed: c(0, 0, 0) }],
      units: [{ signature: "a.ts#f", relativePath: "a.ts", inUnit: c(1, 0, 0) }],
      featuresByUnit: reachMap({ "a.ts#f": ["Z"] }),
      reachedCountByFeature: new Map(),
    }),
  );
});
