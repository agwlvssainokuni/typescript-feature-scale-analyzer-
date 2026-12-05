import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { main } from "../src/cli.ts";
import type { CliEnvironment } from "../src/cli.ts";
import type { UnresolvedCall } from "../src/graph/callGraph.ts";
import { MAX_UNRESOLVED_PER_REASON } from "../src/output/reportMarkdown.ts";
import { renderUnresolvedJson } from "../src/output/unresolvedJson.ts";

const FLOW_FIXTURE = path.join(import.meta.dirname, "fixtures", "flow-app");

function call(partial: Partial<UnresolvedCall>): UnresolvedCall {
  return {
    callerSignature: "src/a.ts#f",
    expression: "x.run()",
    reason: "RECEIVER_UNKNOWN",
    relativePath: "src/a.ts",
    line: 1,
    column: 1,
    ...partial,
  };
}

interface Run {
  code: number;
  stdout: string;
  stderr: string;
  workDir: string;
  outDir: string;
}

/** CLI を同じプロセスで動かす。作業ディレクトリと出力先は OS の一時ディレクトリにする（e2e と同じ）。 */
function run(projectRoot: string, entrypoints: string, overrides: (outDir: string) => Partial<CliEnvironment> = () => ({})): Run {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  const outDir = path.join(workDir, "out");
  let stdout = "";
  let stderr = "";
  const env: CliEnvironment = {
    stdout: (t) => {
      stdout += t;
    },
    stderr: (t) => {
      stderr += t;
    },
    cwd: workDir,
    now: () => new Date(Date.UTC(2026, 11, 6, 10, 0, 0)),
    randomBytes: () => new Uint8Array([0x0a, 0x0b, 0x0c, 0x0d]),
    postAllocate: (r) => r,
    ...overrides(outDir),
  };
  const code = main(["analyze", "--project-root", projectRoot, "--entrypoints", entrypoints, "--output-dir", outDir], env);
  return { code, stdout, stderr, workDir, outDir };
}

function runDirOf(r: Run): string {
  const entries = fs.readdirSync(r.outDir);
  assert.equal(entries.length, 1);
  return path.join(r.outDir, entries[0]!);
}

/** 一時ディレクトリにエントリポイント定義を書く。 */
function writeEntrypoints(dir: string, unit: string): string {
  const p = path.join(dir, "entrypoints.yaml");
  fs.writeFileSync(p, ["features:", "  - featureId: F", "    units:", `      - ${unit}`, ""].join("\n"));
  return p;
}

/** report.md の要確認の、理由ごとの件数の表の合計。 */
function reportUnresolvedTotal(report: string): number {
  const review = report.split("### 未解決の呼び出し")[1]!.split("####")[0]!;
  return review
    .split("\n")
    .filter((l) => /^\| [A-Z_]+ \| \d+ \|$/.test(l))
    .reduce((n, l) => n + Number(l.split("|")[2]!.trim()), 0);
}

test("result/unresolved.json の 1 件は reason・path・line・column・caller・expression の順で、2 つの空白の字下げと末尾の改行（BR2.2、FR2.1）", () => {
  const text = renderUnresolvedJson([call({ reason: "NO_VALUE_FLOW", relativePath: "src/b.ts", line: 3, column: 5, callerSignature: "src/b.ts#g", expression: "props.onPing()" })]);
  assert.ok(text.endsWith("]\n"));
  assert.ok(!text.includes("\r"));
  const parsed = JSON.parse(text) as Record<string, unknown>[];
  assert.equal(parsed.length, 1);
  assert.deepEqual(Object.keys(parsed[0]!), ["reason", "path", "line", "column", "caller", "expression"]);
  assert.deepEqual(parsed[0], { reason: "NO_VALUE_FLOW", path: "src/b.ts", line: 3, column: 5, caller: "src/b.ts#g", expression: "props.onPing()" });
  assert.equal(text.split("\n")[1], "  {");
  assert.equal(text.split("\n")[2], '    "reason": "NO_VALUE_FLOW",');
});

test("並べ方は path・line・column・expression・reason・caller の全順序で、同じ行の 2 件は列で分ける（BR2.1・BR2.2）", () => {
  // 同じ行で、式の辞書順（x.a() が先）と列の順（x.b() が先）が逆になる 2 件。列の順になる。
  const sameLineB = call({ line: 2, column: 3, expression: "x.b()" });
  const sameLineA = call({ line: 2, column: 11, expression: "x.a()" });
  // 位置も式も同じなら、理由、次に呼び出し元で分ける。
  const tieReason = call({ line: 5, column: 1, reason: "DYNAMIC" });
  const tieCallerB = call({ line: 5, column: 1, callerSignature: "src/a.ts#z" });
  const tieCallerA = call({ line: 5, column: 1, callerSignature: "src/a.ts#a" });
  const otherFile = call({ relativePath: "src/0.ts", line: 9 });
  const parsed = JSON.parse(renderUnresolvedJson([tieCallerB, sameLineA, tieReason, otherFile, tieCallerA, sameLineB])) as { path: string; line: number; column: number; expression: string; reason: string; caller: string }[];
  assert.deepEqual(
    parsed.map((e) => [e.path, e.line, e.column, e.expression, e.reason, e.caller]),
    [
      ["src/0.ts", 9, 1, "x.run()", "RECEIVER_UNKNOWN", "src/a.ts#f"],
      ["src/a.ts", 2, 3, "x.b()", "RECEIVER_UNKNOWN", "src/a.ts#f"],
      ["src/a.ts", 2, 11, "x.a()", "RECEIVER_UNKNOWN", "src/a.ts#f"],
      ["src/a.ts", 5, 1, "x.run()", "DYNAMIC", "src/a.ts#f"],
      ["src/a.ts", 5, 1, "x.run()", "RECEIVER_UNKNOWN", "src/a.ts#a"],
      ["src/a.ts", 5, 1, "x.run()", "RECEIVER_UNKNOWN", "src/a.ts#z"],
    ],
  );
});

test("未解決が 0 件でも [] を書く（BR2.2）", () => {
  assert.equal(renderUnresolvedJson([]), "[]\n");
});

test("式は sanitize の加工（制御文字を \\uXXXX、200 コードポイントで切って …）だけで、Markdown 用の置き換えはしない（BR2.2）", () => {
  const long = "a".repeat(250);
  const parsed = JSON.parse(
    renderUnresolvedJson([
      call({ line: 1, expression: "f(\u0007, a | b)" }),
      call({ line: 2, expression: long }),
    ]),
  ) as { expression: string; path: string }[];
  // 制御文字は \u0007 の 6 文字に、| はそのまま（report.md の表のような \| にはしない）
  assert.equal(parsed[0]!.expression, "f(\\u0007, a | b)");
  assert.equal(parsed[1]!.expression, "a".repeat(200) + "…");
  // path と caller は加工しない
  assert.equal(parsed[0]!.path, "src/a.ts");
});

test("CLI は unresolved.json を reconciliation.json より前に書き、件数は report.md の未解決の合計と一致する。書けなければ reconciliation.json を書かない（BR2.3、FR2.2・FR2.4）", () => {
  const defDir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  const entrypoints = writeEntrypoints(defDir, "src/pages/OrderPage.tsx#OrderPage");
  const ok = run(FLOW_FIXTURE, entrypoints);
  // 実行のディレクトリを作った後に呼ばれる postAllocate で、先に同じ名前のファイルを置き、unresolved.json を書けなくする。
  const blocked = run(FLOW_FIXTURE, entrypoints, (outDir) => ({
    postAllocate: (r) => {
      const runDir = path.join(outDir, fs.readdirSync(outDir)[0]!);
      fs.mkdirSync(path.join(runDir, "result"), { recursive: true });
      fs.writeFileSync(path.join(runDir, "result", "unresolved.json"), "blocked");
      return r;
    },
  }));
  try {
    assert.equal(ok.code, 0, ok.stderr);
    const dir = runDirOf(ok);
    assert.deepEqual(fs.readdirSync(path.join(dir, "result")).sort(), ["reconciliation.json", "unresolved.json"]);
    const entries = JSON.parse(fs.readFileSync(path.join(dir, "result", "unresolved.json"), "utf8")) as unknown[];
    const report = fs.readFileSync(path.join(dir, "report.md"), "utf8");
    assert.ok(entries.length > 0);
    assert.equal(entries.length, reportUnresolvedTotal(report));
    assert.match(report, new RegExp(`- 診断：未解決の呼び出し ${entries.length} 件`));
    assert.match(ok.stdout, new RegExp(`未解決の呼び出し ${entries.length} 件`));

    // 書けなければ内部エラーで、reconciliation.json は書かない（report.md は書いた後）
    assert.equal(blocked.code, 3);
    assert.match(blocked.stderr, /^内部エラー：/);
    const blockedDir = runDirOf(blocked);
    assert.equal(fs.existsSync(path.join(blockedDir, "report.md")), true);
    assert.equal(fs.existsSync(path.join(blockedDir, "result", "reconciliation.json")), false);
  } finally {
    for (const r of [ok, blocked]) fs.rmSync(r.workDir, { recursive: true, force: true });
    fs.rmSync(defDir, { recursive: true, force: true });
  }
});

test("report.md は理由ごとに 50 件で打ち切り、残りの件数と全件のファイルの場所を書く。一覧の並びは unresolved.json と同じ（BR2.4、FR2.3）", () => {
  const total = MAX_UNRESOLVED_PER_REASON + 5;
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  fs.writeFileSync(path.join(project, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "es2022", module: "esnext", moduleResolution: "bundler" }, include: ["src"] }));
  fs.mkdirSync(path.join(project, "src"));
  // any の値のメソッドの呼び出し（RECEIVER_UNKNOWN）を 55 件。1 行目に 2 件を置き、列で分かれることも見る。
  const body = ["  x.b(); x.a();", ...Array.from({ length: total - 2 }, (_, i) => `  x.m${String(i).padStart(2, "0")}();`)];
  fs.writeFileSync(path.join(project, "src", "a.ts"), ["export function f(x: any): void {", ...body, "}", ""].join("\n"));
  const entrypoints = writeEntrypoints(project, "src/a.ts#f");
  const r = run(project, entrypoints);
  try {
    assert.equal(r.code, 0, r.stderr);
    const dir = runDirOf(r);
    const report = fs.readFileSync(path.join(dir, "report.md"), "utf8");
    assert.match(report, new RegExp(`#### RECEIVER_UNKNOWN（${total} 件）`));
    assert.match(report, /\nほかに 5 件あります（全件は result\/unresolved\.json）。\n/);
    assert.doesNotMatch(report, /この版では一覧のファイルを出しません/);
    const entries = JSON.parse(fs.readFileSync(path.join(dir, "result", "unresolved.json"), "utf8")) as { line: number; column: number; expression: string }[];
    assert.equal(entries.length, total);
    assert.deepEqual(entries.slice(0, 2).map((e) => [e.line, e.column, e.expression]), [
      [2, 3, "x.b()"],
      [2, 10, "x.a()"],
    ]);
    // report.md の表の式の並びは、unresolved.json の先頭 50 件と同じ
    const rows = report
      .split("\n")
      .filter((l) => l.startsWith("| src/a.ts |"))
      .map((l) => l.split(" | ")[3]!.replace(/ \|$/, ""));
    assert.deepEqual(rows, entries.slice(0, MAX_UNRESOLVED_PER_REASON).map((e) => e.expression));
  } finally {
    fs.rmSync(r.workDir, { recursive: true, force: true });
    fs.rmSync(project, { recursive: true, force: true });
  }
});
