import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { isTargetRelativePath, scanProject } from "../src/scan/project.ts";
import { InputError } from "../src/core/errors.ts";

function makeProject(files: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content);
  }
  return dir;
}

test("tsconfig.json の対象のうち、.d.ts とテストのファイルを除き、相対パスの辞書順に並べる（FR2.1・FR2.2）", () => {
  const dir = makeProject({
    "tsconfig.json": JSON.stringify({ compilerOptions: { jsx: "preserve" }, include: ["src"] }),
    "src/b.ts": "export const b = 1;\n",
    "src/a/Z.tsx": "export const z = 1;\n",
    "src/a/a.ts": "export const a = 1;\n",
    // 大文字と小文字を区別しないファイルシステムでも重ならない名前にする
    "src/C.ts": "export const C = 1;\n",
    "src/types.d.ts": "declare const x: number;\n",
    "src/a.test.ts": "export {};\n",
    "src/c.spec.tsx": "export {};\n",
    "src/__tests__/d.ts": "export {};\n",
    "src/e.js": "export {};\n",
    "other/outside.ts": "export {};\n",
  });
  try {
    const scanned = scanProject(dir);
    assert.deepEqual(
      scanned.files.map((f) => f.relativePath),
      ["src/C.ts", "src/a/Z.tsx", "src/a/a.ts", "src/b.ts"],
    );
    assert.equal(scanned.compilerOptions.noEmit, true);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("tsconfig.json がない・読めないときは入力の誤り（FR2.1）", () => {
  const none = makeProject({ "src/a.ts": "export {};\n" });
  const broken = makeProject({ "tsconfig.json": "{ \"compilerOptions\": { \"strict\": } }" });
  try {
    assert.throws(() => scanProject(none), InputError);
    assert.throws(() => scanProject(broken), InputError);
    assert.throws(() => scanProject(path.join(none, "missing")), InputError);
  } finally {
    fs.rmSync(none, { recursive: true, force: true });
    fs.rmSync(broken, { recursive: true, force: true });
  }
});

test("対象のファイルの判定", () => {
  assert.equal(isTargetRelativePath("src/node_modules/x.ts"), false);
  assert.equal(isTargetRelativePath("src/x.tsx"), true);
  assert.equal(isTargetRelativePath("src/x.d.ts"), false);
});
