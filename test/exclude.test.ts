import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { applyExcludes, compileGlob, parseExcludePatterns } from "../src/scan/exclude.ts";
import { scanProject } from "../src/scan/project.ts";
import { InputError } from "../src/core/errors.ts";

/** パターンを確かめて、パスごとに当たるかを返す。 */
function matches(pattern: string, paths: readonly string[]): boolean[] {
  const [p] = parseExcludePatterns([pattern]);
  return paths.map((x) => p!.regex.test(x));
}

/** 入力の誤りの理由の一覧（誤りにならなければ失敗）。 */
function reasonsOf(texts: readonly string[]): string[] {
  try {
    parseExcludePatterns(texts);
  } catch (e) {
    assert.ok(e instanceof InputError);
    for (const i of e.issues) {
      assert.equal(i.item, "--exclude");
      assert.match(i.fix, /glob/);
    }
    return e.issues.map((i) => i.reason);
  }
  assert.fail(`誤りになりませんでした：${texts.join(", ")}`);
}

test("** は 0 個の段にも複数の段にも当たる（BR2.2・FR2.1）", () => {
  assert.deepEqual(matches("src/**/testing/**", ["src/testing/a.ts", "src/a/b/testing/c/d.ts", "src/testing.ts", "lib/testing/a.ts"]), [
    true,
    true,
    false,
    false,
  ]);
  assert.deepEqual(matches("**/testing/**", ["testing/a.ts", "src/x/testing/a.ts", "src/x/mytesting/a.ts"]), [true, true, false]);
  assert.deepEqual(matches("e2e/**", ["e2e/a.spec.ts", "e2e/x/y/z.ts", "src/e2e/a.ts"]), [true, true, false]);
});

test("* は / を含まない並び、? は / 以外の 1 文字で、パスの全体に当てる（BR2.2・FR2.1）", () => {
  assert.deepEqual(matches("*.config.ts", ["vite.config.ts", "vitest.config.ts", "src/vite.config.ts", "vite.config.tsx"]), [true, true, false, false]);
  assert.deepEqual(matches("src/?.ts", ["src/a.ts", "src/ab.ts", "src/.ts"]), [true, false, false]);
  // 正規表現の特別な文字はその文字として当てる
  assert.deepEqual(matches("vite.config.ts", ["vite.config.ts", "viteXconfigXts"]), [true, false]);
  assert.deepEqual(matches("src/a+(b).ts", ["src/a+(b).ts", "src/aa(b).ts"]), [true, false]);
});

test("大文字と小文字を区別する（BR2.2・FR2.1）", () => {
  assert.deepEqual(matches("E2E/**", ["e2e/a.ts", "E2E/a.ts"]), [false, true]);
  assert.deepEqual(matches("src/**/Testing/**", ["src/testing/a.ts", "src/Testing/a.ts"]), [false, true]);
});

test("空のパターンは入力の誤り（BR2.1・FR2.2）", () => {
  assert.deepEqual(reasonsOf([""]), ["除外のパターンが空です"]);
  // 正しいパターンがほかにあっても、誤りは誤り
  assert.equal(reasonsOf(["e2e/**", ""]).length, 1);
});

test("[ ] { } \\ を含むパターンは入力の誤りで、誤りはすべて集める（BR2.1・FR2.2）", () => {
  const reasons = reasonsOf(["src/[ab].ts", "src/{a,b}.ts", "src\\a.ts", "src/a].ts"]);
  assert.equal(reasons.length, 4);
  assert.match(reasons[0]!, /使えない文字 \[/);
  assert.match(reasons[1]!, /使えない文字 \{/);
  assert.match(reasons[2]!, /使えない文字 \\/);
  assert.match(reasons[3]!, /使えない文字 \]/);
});

test("先頭の /、./ や ../ の段、空の段は入力の誤り（BR2.1・FR2.2）", () => {
  const reasons = reasonsOf(["/src/**", "./src/**", "src/../e2e/**", "src//a.ts", "src/"]);
  assert.equal(reasons.length, 5);
  assert.match(reasons[0]!, /\/ で始まっています/);
  assert.match(reasons[1]!, /\.\/ や \.\.\/ の段/);
  assert.match(reasons[2]!, /\.\/ や \.\.\/ の段/);
  assert.match(reasons[3]!, /空の段/);
  assert.match(reasons[4]!, /空の段/);
});

test("段の一部としての ** は入力の誤り（BR2.1・FR2.2）", () => {
  const reasons = reasonsOf(["src/**.ts", "a**/b", "src/x**"]);
  assert.equal(reasons.length, 3);
  for (const r of reasons) assert.match(r, /\*\* が段の一部/);
  // 段の全体としての ** は誤りでない
  assert.equal(compileGlob("**/**").test("a/b.ts"), true);
});

test("当たらないパターンは誤りにせず数 0 として続け、当たったファイルを計測の一覧から外してプログラムの根には残す（BR2.3・BR2.4・FR2.3）", () => {
  const patterns = parseExcludePatterns(["e2e/**", "nope/**", "src/**/testing/**"]);
  const r = applyExcludes(["e2e/a.ts", "src/a.ts", "src/x/testing/m.ts", "src/b.ts"], patterns);
  assert.deepEqual([...r.excluded].sort(), ["e2e/a.ts", "src/x/testing/m.ts"]);
  assert.deepEqual(r.matches, [
    { pattern: "e2e/**", matchedFileCount: 1 },
    { pattern: "nope/**", matchedFileCount: 0 },
    { pattern: "src/**/testing/**", matchedFileCount: 1 },
  ]);

  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  try {
    for (const [rel, content] of Object.entries({
      "tsconfig.json": JSON.stringify({ compilerOptions: { strict: true }, include: ["src", "e2e"] }),
      "src/a.ts": "export const a = 1;\n",
      "src/x/testing/m.ts": "export const m = 1;\n",
      "e2e/a.ts": "export const e = 1;\n",
    })) {
      fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
      fs.writeFileSync(path.join(dir, rel), content);
    }
    const scanned = scanProject(dir, patterns);
    assert.deepEqual(scanned.files.map((f) => f.relativePath), ["src/a.ts"]);
    assert.deepEqual(scanned.excludedFiles.map((f) => f.relativePath), ["e2e/a.ts", "src/x/testing/m.ts"]);
    assert.equal(scanned.programFiles.length, 3);
    assert.deepEqual(scanned.excludeMatches.map((m) => m.matchedFileCount), [1, 0, 1]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
