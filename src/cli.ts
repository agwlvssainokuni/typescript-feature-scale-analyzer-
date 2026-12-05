#!/usr/bin/env node
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { InputError, InternalError, formatInputIssues } from "./core/errors.ts";
import type { InputIssue } from "./core/errors.ts";
import { sanitize } from "./core/display.ts";
import { loadEntrypoints } from "./input/entrypoints.ts";
import { scanProject } from "./scan/project.ts";
import { readSource } from "./measure/lines.ts";
import { measureFile } from "./measure/units.ts";
import { buildCallGraph, createAnalysisContext } from "./graph/callGraph.ts";
import { readRoutes } from "./graph/routes.ts";
import { computeReach } from "./reach/reach.ts";
import { allocate, reconcile } from "./allocation/allocate.ts";
import type { AllocationResult } from "./allocation/allocate.ts";
import { createRunDirectory } from "./output/runDirectory.ts";
import { writeReconciliation } from "./output/reconciliation.ts";
import { TOOL_VERSION, writeReport } from "./output/reportMarkdown.ts";

export const EXIT_OK = 0;
export const EXIT_INPUT_ERROR = 1;
export const EXIT_RECONCILIATION_NG = 2;
export const EXIT_INTERNAL_ERROR = 3;

/** テストのために外から差し替えられるもの。 */
export interface CliEnvironment {
  stdout: (text: string) => void;
  stderr: (text: string) => void;
  cwd: string;
  now: () => Date;
  randomBytes: () => Uint8Array;
  /** 按分の結果の後処理（テストで総量の整合を崩すため）。既定は何もしない。 */
  postAllocate: (result: AllocationResult) => AllocationResult;
}

export function defaultEnvironment(): CliEnvironment {
  return {
    stdout: (t) => process.stdout.write(t),
    stderr: (t) => process.stderr.write(t),
    cwd: process.cwd(),
    now: () => new Date(),
    randomBytes: () => randomBytes(4),
    postAllocate: (r) => r,
  };
}

const USAGE = [
  "使い方：fsa analyze --project-root <対象ルート> --entrypoints <エントリポイント定義> [--output-dir <出力先>]",
  "  --project-root  解析するプロジェクトのディレクトリ（直下に tsconfig.json があること）",
  "  --entrypoints   エントリポイント定義の YAML",
  "  --output-dir    出力先（既定は ./fsa-out）",
  "",
].join("\n");

const FIX_USAGE = "使い方を fsa analyze --help で確かめてください（サブコマンドは analyze だけです）。";

interface AnalyzeArgs {
  projectRoot: string;
  entrypoints: string;
  outputDir: string;
}

type ParsedArgs = { kind: "help" } | { kind: "analyze"; args: AnalyzeArgs };

const OPTIONS = ["--project-root", "--entrypoints", "--output-dir"] as const;
type OptionName = (typeof OPTIONS)[number];

function parseArgs(argv: readonly string[]): ParsedArgs {
  const fail = (reason: string, item?: string): never => {
    const issue: InputIssue = { reason, fix: FIX_USAGE };
    if (item !== undefined) issue.item = item;
    throw new InputError([issue]);
  };
  if (argv.length === 0) fail("サブコマンドがありません。使えるサブコマンドは analyze です（例：fsa analyze --project-root <対象ルート> --entrypoints <定義>）。");
  const [sub, ...rest] = argv;
  if (sub === "--help" || sub === "-h") return { kind: "help" };
  if (sub !== "analyze") fail(`知らないサブコマンドです：${sub}。使えるサブコマンドは analyze です。`);
  const values = new Map<OptionName, string>();
  for (let i = 0; i < rest.length; i++) {
    const arg = rest[i]!;
    if (arg === "--help" || arg === "-h") return { kind: "help" };
    const eq = arg.indexOf("=");
    const name = (eq >= 0 ? arg.slice(0, eq) : arg) as OptionName;
    if (!OPTIONS.includes(name)) fail(`知らない引数です：${arg}`, arg);
    let value: string | undefined;
    if (eq >= 0) value = arg.slice(eq + 1);
    else {
      value = rest[i + 1];
      i += 1;
    }
    if (value === undefined || value === "" || (eq < 0 && value.startsWith("--"))) fail(`引数に値がありません：${name}`, name);
    if (values.has(name)) fail(`同じ引数がくり返されています：${name}`, name);
    values.set(name, value!);
  }
  for (const required of ["--project-root", "--entrypoints"] as const) {
    if (!values.has(required)) fail(`必須の引数がありません：${required}`, required);
  }
  return {
    kind: "analyze",
    args: {
      projectRoot: values.get("--project-root")!,
      entrypoints: values.get("--entrypoints")!,
      outputDir: values.get("--output-dir") ?? "./fsa-out",
    },
  };
}

/** fsa を関数として動かし、終了コードを返す。 */
export function main(argv: readonly string[], env: CliEnvironment = defaultEnvironment()): number {
  let runDirPath: string | undefined;
  try {
    const parsed = parseArgs(argv);
    if (parsed.kind === "help") {
      env.stdout(USAGE);
      return EXIT_OK;
    }
    const { projectRoot, entrypoints, outputDir } = parsed.args;

    // 入力の確かめ：引数 → エントリポイント定義 → 対象ルート。すべて通るまで出力先には何も作らない。
    const definition = loadEntrypoints(path.resolve(env.cwd, entrypoints), entrypoints);
    const scanned = scanProject(path.resolve(env.cwd, projectRoot));

    // ① 規模計測
    const measurements = scanned.files.map((f) => {
      try {
        return measureFile(f.relativePath, readSource(f.absolutePath));
      } catch (e) {
        if (e instanceof InternalError) throw e;
        // 読めないファイルは行数 0 の解析不可とする（ほかのファイルの解析は続ける）。
        return measureUnreadable(f.relativePath, e as Error);
      }
    });

    const runDir = createRunDirectory(path.resolve(env.cwd, outputDir), { now: env.now, randomBytes: env.randomBytes });
    runDirPath = runDir.path;
    const unitCount = measurements.reduce((n, m) => n + m.units.length, 0);
    env.stdout(`①規模計測が終わりました（ファイル ${measurements.length} 件、単位 ${unitCount} 件）\n`);

    // ② 到達解析
    const ctx = createAnalysisContext(scanned, measurements);
    const routeTable = readRoutes(ctx);
    const graph = buildCallGraph(ctx, routeTable.excludedNodeKeys);
    const unitSignatures = new Set(measurements.flatMap((m) => m.units.map((u) => u.signature)));
    const reach = computeReach(definition.features, routeTable.routes, graph.callSites, unitSignatures);
    for (const w of reach.warnings) {
      if (w.reason === "UNIT_NOT_FOUND") {
        env.stderr(`警告：機能 ${sanitize(w.featureId)} の起点のシグネチャ ${sanitize(w.path)} に一致する単位がありません（ほかの起点の解析は続けます）。\n`);
        continue;
      }
      const why = w.reason === "NO_ROUTE" ? "に一致するルートがありません" : "のルートの element が単位に当たりません";
      env.stderr(`警告：機能 ${sanitize(w.featureId)} の起点のパス ${sanitize(w.path)} ${why}（ほかの起点の解析は続けます）。\n`);
    }
    env.stdout(`②到達解析が終わりました（機能 ${definition.features.length} 件、呼び出し箇所 ${graph.callSites.length} 件）\n`);

    // ③ 按分と出力
    const allUnits = measurements.flatMap((m) => m.units);
    const allocation = env.postAllocate(
      allocate({
        featureIds: definition.features.map((f) => f.featureId),
        files: measurements,
        units: allUnits,
        featuresByUnit: reach.featuresByUnit,
        reachedCountByFeature: reach.reachedCountByFeature,
      }),
    );
    const rec = reconcile(allocation);
    const unparsedFiles = measurements
      .filter((m) => m.parseStatus === "UNPARSED")
      .map((m) => ({ relativePath: m.relativePath, reason: m.parseFailureReason ?? "" }));
    writeReport(runDir.path, {
      runId: runDir.runId,
      startedAt: runDir.startedAt,
      descriptions: new Map(definition.features.map((f) => [f.featureId, f.description])),
      allocation,
      reconciliation: rec,
      unresolved: graph.unresolved,
      unparsedFiles,
      warnings: reach.warnings,
      externalCallCount: graph.externalCallCount,
    });
    // reconciliation.json は結果の最後に書く（あれば結果が最後まで書けている）。
    writeReconciliation(runDir.path, runDir.runId, rec);
    env.stdout(`③按分と出力が終わりました（総量の整合 ${rec.status}）\n`);

    const status =
      rec.status === "OK" ? "OK" : `NG（差 code ${rec.diff.code}、comment ${rec.diff.comment}、blank ${rec.diff.blank}）`;
    env.stdout(
      `要約：総量の整合 ${status}、未解決の呼び出し ${graph.unresolved.length} 件、解析不可のファイル ${unparsedFiles.length} 件、出力先 ${runDir.path}\n`,
    );
    return rec.status === "OK" ? EXIT_OK : EXIT_RECONCILIATION_NG;
  } catch (e) {
    if (e instanceof InputError) {
      env.stderr(formatInputIssues(e.issues));
      return EXIT_INPUT_ERROR;
    }
    const err = e instanceof Error ? e : new Error(String(e));
    env.stderr(`内部エラー：${sanitize(err.name)}: ${sanitize(err.message)}\n`);
    if (runDirPath !== undefined) env.stderr(`途中まで書いた実行のディレクトリを残しました：${sanitize(runDirPath)}\n`);
    return EXIT_INTERNAL_ERROR;
  }
}

function measureUnreadable(relativePath: string, e: Error) {
  const zero = { code: 0, comment: 0, blank: 0 };
  const m = measureFile(relativePath, { text: "", hasBom: false, hadInvalidBytes: false });
  return { ...m, parseStatus: "UNPARSED" as const, parseFailureReason: `cannot read file: ${e.name}`, totals: zero, outside: zero };
}

export { TOOL_VERSION };

const isMain = import.meta.main ?? (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url));
if (isMain) {
  process.exitCode = main(process.argv.slice(2));
}
