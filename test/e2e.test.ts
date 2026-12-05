import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { main } from "../src/cli.ts";
import type { CliEnvironment } from "../src/cli.ts";
import { Fraction } from "../src/core/fraction.ts";

const FIXTURE = path.join(import.meta.dirname, "fixtures", "react-app");
const ENTRYPOINTS = path.join(FIXTURE, "entrypoints.yaml");

interface Run {
  code: number;
  stdout: string;
  stderr: string;
  workDir: string;
  outDir: string;
}

function run(args: (outDir: string) => string[], overrides: Partial<CliEnvironment> = {}): Run {
  // 作業ディレクトリと出力先は一時ディレクトリにし、フィクスチャの中には書かない。
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  const outDir = path.join(workDir, "out");
  let stdout = "";
  let stderr = "";
  let seq = 0;
  const env: CliEnvironment = {
    stdout: (t) => {
      stdout += t;
    },
    stderr: (t) => {
      stderr += t;
    },
    cwd: workDir,
    now: () => new Date(Date.UTC(2026, 11, 5, 10, 0, 0)),
    randomBytes: () => new Uint8Array([0x1a, 0x2b, 0x3c, seq++]),
    postAllocate: (r) => r,
    ...overrides,
  };
  const code = main(args(outDir), env);
  return { code, stdout, stderr, workDir, outDir };
}

const analyzeArgs = (outDir: string): string[] => ["analyze", "--project-root", FIXTURE, "--entrypoints", ENTRYPOINTS, "--output-dir", outDir];

function runDirOf(r: Run): string {
  const entries = fs.readdirSync(r.outDir);
  assert.equal(entries.length, 1);
  return path.join(r.outDir, entries[0]!);
}

function snapshot(dir: string): Map<string, Uint8Array> {
  const result = new Map<string, Uint8Array>();
  const walk = (d: string): void => {
    for (const e of fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else result.set(path.relative(dir, p), fs.readFileSync(p));
    }
  };
  walk(dir);
  return result;
}

function cleanup(r: Run): void {
  fs.rmSync(r.workDir, { recursive: true, force: true });
}

test("フィクスチャで終了コード 0・総量の整合 OK・report.md の 5 つの節と内訳の和（FR6.4・FR7.2〜FR7.5・NFR2）", () => {
  const r = run(analyzeArgs);
  try {
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, "");
    const lines = r.stdout.trimEnd().split("\n");
    assert.match(lines[0]!, /^①規模計測が終わりました（ファイル 12 件、単位 14 件）$/);
    assert.match(lines[1]!, /^②到達解析が終わりました（機能 2 件、呼び出し箇所 \d+ 件）$/);
    assert.equal(lines[2], "③按分と出力が終わりました（総量の整合 OK）");
    assert.match(lines[3]!, /^要約：総量の整合 OK、未解決の呼び出し 1 件、解析不可のファイル 0 件、出力先 .+$/);

    const runDir = runDirOf(r);
    assert.match(path.basename(runDir), /^20261205T100000Z-1a2b3c00$/);
    const rec = JSON.parse(fs.readFileSync(path.join(runDir, "result", "reconciliation.json"), "utf8")) as {
      status: string;
      diff: Record<string, string>;
      grandTotals: Record<string, number>;
    };
    assert.equal(rec.status, "OK");
    assert.deepEqual(rec.diff, { code: "0", comment: "0", blank: "0" });

    const reportBytes = fs.readFileSync(path.join(runDir, "report.md"));
    assert.notEqual(reportBytes[0], 0xef); // BOM なし
    const report = new TextDecoder().decode(reportBytes);
    assert.ok(!report.includes("\r"));
    const sections = report.split("\n").filter((l) => l.startsWith("## "));
    assert.deepEqual(sections, ["## 1. 総量の整合", "## 2. 機能別の規模", "## 3. 未到達・未帰属・解析不可の枠", "## 4. 要確認", "## 5. 算出方法"]);

    // 内訳（正確な値）の各行で 直接到達 ＋ 按分 ＋ 暗黙 ＝ 規模
    const breakdown = report.split("### 内訳（正確な値）")[1]!.split("## 3.")[0]!;
    const rows = breakdown.split("\n").filter((l) => /^\| (ORDERS|CUSTOMERS) \|/.test(l));
    assert.equal(rows.length, 6);
    const parse = (s: string): Fraction => {
      const [n, d] = s.split("/");
      return Fraction.of(BigInt(n!), BigInt(d ?? "1"));
    };
    for (const row of rows) {
      const cells = row.split("|").map((c) => c.trim()).filter((c) => c !== "");
      const [, , total, direct, allocated, implicit] = cells;
      assert.ok(parse(direct!).add(parse(allocated!)).add(parse(implicit!)).equals(parse(total!)), row);
      assert.equal(implicit, "0");
    }
    // 画面 → 子のコンポーネント・ハンドラーの関数・共有のフックへの到達（ORDERS は 7 単位、CUSTOMERS は 5 単位）
    assert.match(report, /\| ORDERS \| 受注一覧 \|( [^|]+ \|){6} 7 \|/);
    assert.match(report, /\| CUSTOMERS \| 顧客一覧 \|( [^|]+ \|){6} 5 \|/);
    // 実装へ広げたことで変わった期待（NFR4）：OrderRow の props.format(...) は型のリテラルのメンバーの呼び出しで、
    // 前は NO_IMPLEMENTATION だった。今は値の流れで広げる対象になる。ただしフィクスチャには react の型がなく、
    // memo で包んだ OrderRow の props が any になって format={formatAmount} の流れ込みが結べないので、NO_VALUE_FLOW になる。
    assert.match(report, /NO_VALUE_FLOW（1 件）/);
    assert.doesNotMatch(report, /NO_IMPLEMENTATION（/);
  } finally {
    cleanup(r);
  }
});

test("同じフィクスチャの 2 回の実行で、実行 ID と時刻の行を除いて同じ（NFR1）", () => {
  const a = run(analyzeArgs);
  const b = run(analyzeArgs, {
    now: () => new Date(Date.UTC(2027, 0, 2, 3, 4, 5)),
    randomBytes: () => new Uint8Array([0xde, 0xad, 0xbe, 0xef]),
  });
  try {
    assert.equal(a.code, 0);
    assert.equal(b.code, 0);
    const dirA = runDirOf(a);
    const dirB = runDirOf(b);
    assert.notEqual(path.basename(dirA), path.basename(dirB));
    const strip = (text: string, patterns: RegExp[]): string =>
      text
        .split("\n")
        .filter((l) => !patterns.some((p) => p.test(l)))
        .join("\n");
    const reportPatterns = [/^- 実行 ID：/, /^- 開始時刻（UTC）：/];
    const jsonPatterns = [/^ {2}"runId": /];
    const read = (dir: string, rel: string): string => fs.readFileSync(path.join(dir, rel), "utf8");
    assert.equal(strip(read(dirA, "report.md"), reportPatterns), strip(read(dirB, "report.md"), reportPatterns));
    assert.equal(
      strip(read(dirA, "result/reconciliation.json"), jsonPatterns),
      strip(read(dirB, "result/reconciliation.json"), jsonPatterns),
    );
  } finally {
    cleanup(a);
    cleanup(b);
  }
});

test("実行の後に対象ルートが変わらず、出力先の外にファイルが増えない（NFR3）", () => {
  const before = snapshot(FIXTURE);
  const r = run(analyzeArgs);
  try {
    assert.equal(r.code, 0);
    assert.deepEqual(snapshot(FIXTURE), before);
    // 作業ディレクトリには出力先だけ、出力先には実行のディレクトリだけ、その中は 2 つのファイルだけ
    assert.deepEqual(fs.readdirSync(r.workDir), ["out"]);
    assert.deepEqual([...snapshot(runDirOf(r)).keys()].sort(), ["report.md", path.join("result", "reconciliation.json")].sort());
  } finally {
    cleanup(r);
  }
});

test("入力の誤り（featureId の欠け・引数の誤り）で終了コード 1 と出力先に何もできない（FR1.1・FR1.2・FR7.1）", () => {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  const badYaml = path.join(workDir, "bad.yaml");
  fs.writeFileSync(badYaml, "features:\n  - routes:\n      - path: /orders\n");
  const r = run((outDir) => ["analyze", "--project-root", FIXTURE, "--entrypoints", badYaml, "--output-dir", outDir]);
  const unknown = run(() => ["report"]);
  const missing = run(() => ["analyze", "--entrypoints", ENTRYPOINTS]);
  try {
    assert.equal(r.code, 1);
    assert.match(r.stderr, /入力の誤り：必須の項目 featureId がありません\n {2}ファイル：.*bad\.yaml\n {2}行：2\n {2}項目：features\[0\]\.featureId\n {2}直し方：/);
    assert.equal(r.stdout, "");
    assert.equal(fs.existsSync(r.outDir), false);
    assert.equal(unknown.code, 1);
    assert.match(unknown.stderr, /知らないサブコマンドです：report/);
    assert.equal(missing.code, 1);
    assert.match(missing.stderr, /必須の引数がありません：--project-root/);
    assert.equal(fs.existsSync(path.join(missing.workDir, "fsa-out")), false);
  } finally {
    fs.rmSync(workDir, { recursive: true, force: true });
    cleanup(r);
    cleanup(unknown);
    cleanup(missing);
  }
});

test("細工した按分で 1 行を落とすと、結果をすべて書いたうえで終了コード 2（FR6.4・FR7.5）", () => {
  const r = run(analyzeArgs, {
    postAllocate: (result) => {
      const f = result.features[0]!;
      f.total = { ...f.total, comment: f.total.comment.sub(Fraction.ONE) };
      return result;
    },
  });
  try {
    assert.equal(r.code, 2);
    assert.match(r.stdout, /③按分と出力が終わりました（総量の整合 NG）/);
    assert.match(r.stdout, /要約：総量の整合 NG（差 code 0、comment 1、blank 0）/);
    const runDir = runDirOf(r);
    const rec = JSON.parse(fs.readFileSync(path.join(runDir, "result", "reconciliation.json"), "utf8")) as { status: string; diff: Record<string, string> };
    assert.equal(rec.status, "NG");
    assert.deepEqual(rec.diff, { code: "0", comment: "1", blank: "0" });
    const report = fs.readFileSync(path.join(runDir, "report.md"), "utf8");
    assert.match(report, /総合の判定：NG/);
    assert.match(report, /### 行き先ごとの合計（正確な値）/);
  } finally {
    cleanup(r);
  }
});

test("units の一致しないシグネチャは標準エラーと report.md の要確認に出し、終了コード 0 のまま（実アプリ FR1.2）", () => {
  const defDir = fs.mkdtempSync(path.join(os.tmpdir(), "fsa-"));
  const defPath = path.join(defDir, "entrypoints.yaml");
  fs.writeFileSync(
    defPath,
    ["features:", "  - featureId: ORDERS", "    units:", "      - src/pages/OrdersPage.tsx#OrdersPage", "      - src/pages/Nope.tsx#Nope", ""].join("\n"),
  );
  const r = run((outDir) => ["analyze", "--project-root", FIXTURE, "--entrypoints", defPath, "--output-dir", outDir]);
  try {
    assert.equal(r.code, 0, r.stderr);
    assert.match(r.stderr, /警告：機能 ORDERS の起点のシグネチャ src\/pages\/Nope\.tsx#Nope に一致する単位がありません/);
    assert.doesNotMatch(r.stderr, /OrdersPage/);
    const report = fs.readFileSync(path.join(runDirOf(r), "report.md"), "utf8");
    assert.match(report, /\| ORDERS \| src\/pages\/Nope\.tsx#Nope \| シグネチャに一致する単位がありません \|/);
    // 一致した起点からたどれているので、ORDERS の到達した単位は 1 件より多い。
    const row = report.split("\n").find((l) => l.startsWith("| ORDERS |"))!;
    assert.ok(Number(row.split("|").at(-2)!.trim()) > 1, row);
  } finally {
    cleanup(r);
    fs.rmSync(defDir, { recursive: true, force: true });
  }
});
