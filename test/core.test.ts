import { test } from "node:test";
import assert from "node:assert/strict";
import { Fraction } from "../src/core/fraction.ts";
import { displayValue, formatHundredths, roundHalfUpHundredths, sanitize, tableCell } from "../src/core/display.ts";
import { InputError, InternalError, formatInputIssues } from "../src/core/errors.ts";

test("分数：既約にし、文字列は 分子/分母 か整数の形（FR6.3）", () => {
  assert.equal(Fraction.of(6, 4).toString(), "3/2");
  assert.equal(Fraction.of(10, 5).toString(), "2");
  assert.equal(Fraction.of(3, -9).toString(), "-1/3");
  assert.equal(Fraction.of(0, 7).toString(), "0");
  const third = Fraction.of(10, 3);
  assert.equal(third.add(third).add(third).toString(), "10");
  assert.equal(Fraction.of(6).mul(Fraction.of(3, 2)).div(Fraction.of(10)).toString(), "9/10");
  assert.ok(Fraction.of(1, 3).sub(Fraction.of(2, 6)).isZero());
  // 桁数の上限のない整数
  const big = Fraction.of(10n ** 30n, 3n);
  assert.equal(big.mul(Fraction.of(3)).toString(), (10n ** 30n).toString());
});

test("分数：分母 0 は内部エラー（FR6.3）", () => {
  assert.throws(() => Fraction.of(1, 0), InternalError);
  assert.throws(() => Fraction.ONE.div(Fraction.ZERO), InternalError);
});

test("表示の丸め：小数第 2 位の HALF_UP（FR6.5）", () => {
  assert.equal(displayValue(Fraction.of(10, 3)), "3.33");
  assert.equal(displayValue(Fraction.of(20, 3)), "6.67");
  assert.equal(displayValue(Fraction.of(1, 200)), "0.01"); // 0.005 は 0.01
  assert.equal(displayValue(Fraction.of(1, 201)), "0.00");
  assert.equal(displayValue(Fraction.of(-1, 200)), "-0.01");
  assert.equal(displayValue(Fraction.of(5)), "5.00");
  assert.equal(roundHalfUpHundredths(Fraction.of(2, 3)) * 3n, 201n);
  assert.equal(formatHundredths(-1n), "-0.01");
});

test("表示の加工：制御文字・双方向の制御と 200 コードポイント（NFR6）", () => {
  assert.equal(sanitize("a\nb‮c\u0000"), "a\\u000Ab\\u202Ec\\u0000");
  assert.equal(sanitize(null), "");
  assert.equal(sanitize("あ".repeat(200)), "あ".repeat(200));
  assert.equal(sanitize("😀".repeat(201)), "😀".repeat(200) + "…"); // サロゲートの対も 1 コードポイント
  assert.equal(tableCell("x|y"), "x\\|y");
  assert.equal(tableCell("x\ny"), "x\\u000Ay");
});

test("入力の誤り：最大 20 件を表示し、残りは件数を書く", () => {
  const issues = Array.from({ length: 22 }, (_, i) => ({ reason: `誤り${i}`, file: "e.yaml", line: i + 1, fix: "直す" }));
  const text = formatInputIssues(new InputError(issues).issues);
  assert.equal(text.match(/^入力の誤り：/gm)?.length, 20);
  assert.match(text, /ほかに 2 件の入力の誤りがあります/);
  assert.match(text, /  行：1\n/);
});
