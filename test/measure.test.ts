import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { decodeSource, profileFile, readSource } from "../src/measure/lines.ts";
import type { LineClass } from "../src/measure/lines.ts";
import { measureFile } from "../src/measure/units.ts";

const enc = new TextEncoder();

function classesOf(relativePath: string, source: string): LineClass[] {
  return profileFile(relativePath, decodeSource(enc.encode(source))).lineClasses;
}

function measure(relativePath: string, source: string) {
  return measureFile(relativePath, decodeSource(enc.encode(source)));
}

test("文字列・テンプレート・正規表現・JSX のテキストの中の // はコメントでない（FR3.1）", () => {
  const src = [
    'const a = "// not comment";', // 1 CODE
    "const b = `", //                  2 CODE
    "", //                             3 BLANK（テンプレートの中の空行）
    "  // inside template", //         4 CODE
    "`;", //                           5 CODE
    "const r = /\\/\\/x/;", //         6 CODE
    "const x = 1; // 行末のコメント", // 7 CODE
    "// 行のコメント", //               8 COMMENT
    "/* ブロック", //                    9 COMMENT
    "", //                             10 BLANK（ブロックコメントの中の空行）
    "   続き */", //                   11 COMMENT
    "const j = <div>", //              12 CODE
    "  // jsx text", //                13 CODE
    "</div>;", //                      14 CODE
    "   ", //                          15 BLANK（空白だけ）
    "", //                             （改行で終わるので行を足さない）
  ].join("\n");
  assert.deepEqual(classesOf("a.tsx", src), [
    "CODE", "CODE", "BLANK", "CODE", "CODE", "CODE", "CODE", "COMMENT", "COMMENT", "BLANK", "COMMENT", "CODE", "CODE", "CODE", "BLANK",
  ]);
});

test("閉じていないブロックコメントの続きは COMMENT（FR3.1）", () => {
  assert.deepEqual(classesOf("u.ts", "const a = 1;\n/* 閉じない\nまだ中\n\n"), ["CODE", "COMMENT", "COMMENT", "BLANK"]);
});

test("改行は LF・CRLF・CR。最終行に改行がなくても合計は物理行数（FR3.2）", () => {
  assert.equal(classesOf("n.ts", "a;\nb;").length, 2);
  assert.equal(classesOf("n.ts", "a;\nb;\n").length, 2);
  assert.deepEqual(classesOf("n.ts", "a;\r\n\r\n// c\rb;"), ["CODE", "BLANK", "COMMENT", "CODE"]);
  assert.equal(classesOf("n.ts", "").length, 0);
});

test("BOM を読み飛ばし、読めないバイトを U+FFFD にして続ける（FR3.2）", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  try {
    const file = path.join(dir, "b.ts");
    fs.writeFileSync(file, new Uint8Array([0xef, 0xbb, 0xbf, 0x2f, 0x2f, 0x20, 0xff, 0x0a, 0x61, 0x3b, 0x0a]));
    const decoded = readSource(file);
    assert.equal(decoded.hasBom, true);
    assert.equal(decoded.hadInvalidBytes, true);
    assert.equal(decoded.text, "// �\na;\n");
    assert.deepEqual(profileFile("b.ts", decoded).lineClasses, ["COMMENT", "CODE"]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("memo・forwardRef・既定のエクスポート・クラスのメンバーの単位とシグネチャ（FR3.3・FR3.4）", () => {
  const src = [
    'import { memo, forwardRef as fr } from "react";',
    'import React from "react";',
    'import { withRouter } from "router";',
    "export const Row = memo(() => <tr />);",
    "const Input = memo(fr(function Inner() { return <input />; }));",
    "const Card = React.memo(function Card() { return <div />; });",
    "const Routed = withRouter(() => <div />);",
    "export function overloaded(a: string): void;",
    "export function overloaded(a: number): void;",
    "export function overloaded(a: unknown): void {",
    "  [1].map((x) => x + 1);",
    "}",
    "class Store {",
    "  constructor() {}",
    "  get size() { return 0; }",
    "  static create() { return new Store(); }",
    "  load = () => 1;",
    "}",
    "export default () => <main />;",
  ].join("\n");
  const m = measure("src/c.tsx", src);
  assert.equal(m.parseStatus, "PARSED");
  assert.deepEqual(
    m.units.map((u) => [u.signature, u.startLine, u.endLine]),
    [
      ["src/c.tsx#Card", 6, 6],
      ["src/c.tsx#Input", 5, 5],
      ["src/c.tsx#Row", 4, 4],
      ["src/c.tsx#Store.constructor", 14, 14],
      ["src/c.tsx#Store.get:size", 15, 15],
      ["src/c.tsx#Store.static:create", 16, 16],
      ["src/c.tsx#default", 19, 19],
      ["src/c.tsx#overloaded", 8, 12],
    ],
  );
  const named = measure("src/d.tsx", 'import { memo } from "react";\nexport default memo(function Foo() { return null; });\n');
  assert.deepEqual(named.units.map((u) => u.signature), ["src/d.tsx#Foo"]);
  // react 以外から取り込んだ memo は単位にしない
  const other = measure("src/e.ts", 'import { memo } from "other";\nconst X = memo(() => 1);\n');
  assert.deepEqual(other.units, []);
});

test("JSDoc は直後の単位に、ファイル末尾のコメントは未帰属に、合計は一致（FR3.5・FR3.6）", () => {
  const src = [
    "// ライセンス", //        1 COMMENT → 単位の外（import がコード）
    'import x from "x";', //   2 CODE 単位の外
    "", //                     3 BLANK → f
    "/** f の説明 */", //       4 COMMENT → f
    "export function f() {", // 5 CODE f
    "  // 中", //               6 COMMENT f
    "  return x;", //           7 CODE f
    "}", //                     8 CODE f
    "const a = 1, g = () => {", // 9 CODE（宣言子が複数なので g の範囲は g の宣言子）
    "  return a;", //           10 CODE g
    "};", //                    11 CODE g（宣言子の終わりの行）
    "", //                      12 BLANK 未帰属
    "// 末尾", //               13 COMMENT 未帰属
  ].join("\n");
  const m = measure("src/j.ts", src);
  const f = m.units.find((u) => u.name === "f")!;
  const g = m.units.find((u) => u.name === "g")!;
  assert.deepEqual(f.inUnit, { code: 3, comment: 2, blank: 1 });
  assert.deepEqual(g.inUnit, { code: 3, comment: 0, blank: 0 });
  assert.deepEqual(m.outside, { code: 1, comment: 1, blank: 0 });
  assert.deepEqual(m.unattributed, { code: 0, comment: 1, blank: 1 });
  assert.deepEqual(m.totals, { code: 7, comment: 4, blank: 2 });
});

test("構文エラーのファイルは解析不可、行の分類と合計は残る（FR3.7）", () => {
  const m = measure("src/bad.ts", "// c\nexport function f( {\n\n");
  assert.equal(m.parseStatus, "UNPARSED");
  assert.ok(m.parseFailureReason && m.parseFailureReason.length > 0);
  assert.deepEqual(m.units, []);
  assert.deepEqual(m.totals, { code: 1, comment: 1, blank: 1 });
  assert.deepEqual(m.outside, m.totals);
});
