import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { main } from "../src/cli.ts";
import type { CliEnvironment } from "../src/cli.ts";
import { Fraction } from "../src/core/fraction.ts";
import { readSource } from "../src/measure/lines.ts";
import { measureFile } from "../src/measure/units.ts";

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
    // 未解決の全件のファイルは、実行 ID も時刻も含まないので、バイト列がそのまま一致する（外部から来た値の NFR1・FR2.1）。
    assert.equal(read(dirA, "result/unresolved.json"), read(dirB, "result/unresolved.json"));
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
    // 作業ディレクトリには出力先だけ、出力先には実行のディレクトリだけ、その中は 3 つのファイルだけ。
    // 期待を直した（未解決の全件のファイル、BR2.2）：前は report.md と reconciliation.json の 2 つだったが、
    // 今は未解決の全件の result/unresolved.json も必ず書く（0 件でも []）。
    assert.deepEqual(fs.readdirSync(r.workDir), ["out"]);
    assert.deepEqual(
      [...snapshot(runDirOf(r)).keys()].sort(),
      ["report.md", path.join("result", "reconciliation.json"), path.join("result", "unresolved.json")].sort(),
    );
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

/** reconciliation.json の全体総量。 */
function grandTotalsOf(r: Run): Record<"code" | "comment" | "blank", number> {
  const rec = JSON.parse(fs.readFileSync(path.join(runDirOf(r), "result", "reconciliation.json"), "utf8")) as {
    status: string;
    grandTotals: Record<"code" | "comment" | "blank", number>;
  };
  assert.equal(rec.status, "OK");
  return rec.grandTotals;
}

test("--exclude に当たったファイルは計測と全体総量から外れ、総量の整合は OK のまま（FR2.1・FR2.3・NFR5）", () => {
  const excluded = ["src/lib/legacy.ts", "src/components/Layout.tsx"];
  const base = run(analyzeArgs);
  const r = run((outDir) => [...analyzeArgs(outDir), "--exclude", excluded[0]!, `--exclude=${excluded[1]!}`]);
  try {
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, "");
    assert.match(r.stdout, /^①規模計測が終わりました（ファイル 10 件、単位 12 件、除外 2 件）$/m);
    // 全体総量は、除外の前の全体総量から、外した 2 つのファイルの行数を引いたもの
    const before = grandTotalsOf(base);
    const after = grandTotalsOf(r);
    const removed = excluded.map((rel) => measureFile(rel, readSource(path.join(FIXTURE, rel))).totals);
    for (const k of ["code", "comment", "blank"] as const) {
      assert.equal(after[k], before[k] - removed.reduce((n, t) => n + t[k], 0), k);
    }
    assert.ok(after.code < before.code);
  } finally {
    cleanup(base);
    cleanup(r);
  }
});

test("--exclude の書き方の誤りは終了コード 1 で、直し方を示し、出力先に何も作らない（FR2.2）", () => {
  const r = run((outDir) => [...analyzeArgs(outDir), "--exclude", "e2e/**", "--exclude", "src/[ab].ts", "--exclude", "./src/**"]);
  try {
    assert.equal(r.code, 1);
    assert.equal(r.stdout, "");
    assert.match(r.stderr, /入力の誤り：除外のパターンに使えない文字 \[ があります：src\/\[ab\]\.ts\n {2}項目：--exclude\n {2}直し方：/);
    assert.match(r.stderr, /入力の誤り：除外のパターンに \.\/ や \.\.\/ の段があります：\.\/src\/\*\*/);
    assert.equal(fs.existsSync(r.outDir), false);
  } finally {
    cleanup(r);
  }
});

test("起点（ルートの element の部品）が除外したファイルにあると終了コード 1 で、出力先に何も作らない（FR2.3・BR2.5）", () => {
  const r = run((outDir) => [...analyzeArgs(outDir), "--exclude", "src/pages/OrdersPage.tsx"]);
  try {
    assert.equal(r.code, 1);
    // 起点の確かめは ① の出力の前に行うので、入力の誤りでは標準出力に何も書かない（引数の誤りと同じ。指摘 R-03）
    assert.equal(r.stdout, "");
    assert.match(
      r.stderr,
      /入力の誤り：機能 ORDERS の起点のパス \/orders のルートの element が、除外したファイル src\/pages\/OrdersPage\.tsx にあります\n {2}行：6\n {2}項目：ORDERS\.routes\n {2}直し方：--exclude のパターンを見直して/,
    );
    assert.doesNotMatch(r.stderr, /CUSTOMERS/);
    assert.equal(fs.existsSync(r.outDir), false);
  } finally {
    cleanup(r);
  }
});

test("report.md の算出方法に除外のパターンと当たった数・当たらない警告を書き、要確認に新しい理由を出す（FR2.4・FR2.2・FR1.4）", () => {
  const r = run((outDir) => [...analyzeArgs(outDir), "--exclude", "src/lib/legacy.ts", "--exclude", "nope/**"]);
  try {
    assert.equal(r.code, 0, r.stderr);
    assert.equal(r.stderr, "警告：除外のパターン nope/** に当たるファイルがありません（綴りの誤りの疑いがあります。解析は続けます）。\n");
    const report = fs.readFileSync(path.join(runDirOf(r), "report.md"), "utf8");
    const method = report.split("## 5. 算出方法")[1]!;
    assert.match(method, /- 除外のパターン（--exclude、書いた順）：/);
    assert.match(method, /\n {2}- `src\/lib\/legacy\.ts`：1 件\n {2}- `nope\/\*\*`：0 件（警告：除外のパターン nope\/\*\* に当たるファイルがありません/);
    assert.match(method, /- 実装へ広げる：/);
    // 継承で除外したファイルの子を数えないことを書く（指摘 R-04）
    assert.match(method, /\n- 継承による広げでは、除外したファイルの中の子のクラスは候補にも外部にも数えない/);
    // 新しい理由（実装へ広げる対象で、流れ込みの結べない OrderRow の props.format(...)）が要確認に出る
    const review = report.split("## 4. 要確認")[1]!.split("## 5.")[0]!;
    assert.match(review, /\| NO_VALUE_FLOW \| 1 \|/);
    assert.match(review, /#### NO_VALUE_FLOW（1 件）\n\n呼び出し先（引数・変数・プロパティ・型のメンバーなど）へ関数の値が流れ込む場所/);
    assert.match(review, /\| src\/components\/OrderRow\.tsx \| 14 \| src\/components\/OrderRow\.tsx#OrderRow \| props\.format\(props\.order\.amount\) \|/);
  } finally {
    cleanup(r);
  }
});
