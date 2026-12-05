#!/usr/bin/env node
import path from "node:path";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { InputError, InternalError, formatInputIssues } from "./core/errors.ts";
import type { InputIssue } from "./core/errors.ts";
import { sanitize } from "./core/display.ts";
import { loadEntrypoints } from "./input/entrypoints.ts";
import { scanProject } from "./scan/project.ts";
import { parseExcludePatterns, unmatchedWarning } from "./scan/exclude.ts";
import type { ExcludePattern } from "./scan/exclude.ts";
import { readSource } from "./measure/lines.ts";
import { measureFile } from "./measure/units.ts";
import { buildCallGraph, createAnalysisContext } from "./graph/callGraph.ts";
import { readRoutes } from "./graph/routes.ts";
import { checkExcludedEntryPoints, computeReach } from "./reach/reach.ts";
import { allocate, reconcile } from "./allocation/allocate.ts";
import type { AllocationResult } from "./allocation/allocate.ts";
import { createRunDirectory } from "./output/runDirectory.ts";
import { writeReconciliation } from "./output/reconciliation.ts";
import { TOOL_VERSION, writeReport } from "./output/reportMarkdown.ts";
import { writeUnresolvedJson } from "./output/unresolvedJson.ts";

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
  "使い方：fsa analyze --project-root <対象ルート> --entrypoints <エントリポイント定義> [--output-dir <出力先>] [--exclude <glob>]...",
  "  --project-root  解析するプロジェクトのディレクトリ（直下に tsconfig.json があること）",
  "  --entrypoints   エントリポイント定義の YAML",
  "  --output-dir    出力先（既定は ./fsa-out）",
  "  --exclude       計測・到達・按分・合計から外すファイルの glob（何度でも書けます）。対象ルートからの相対パス（/ 区切り）の全体に当て、",
  "                  大文字と小文字を区別します。**：0 個以上のディレクトリ、*：/ を含まない 0 文字以上、?：/ 以外の 1 文字",
  "                  （例：--exclude 'e2e/**' --exclude 'src/**/testing/**' --exclude vite.config.ts）。",
  "                  外したファイルも型の解決には使います。どのファイルにも当たらないパターンは警告にして続けます。",
  "",
].join("\n");

const FIX_USAGE = "使い方を fsa analyze --help で確かめてください（サブコマンドは analyze だけです）。";

interface AnalyzeArgs {
  projectRoot: string;
  entrypoints: string;
  outputDir: string;
  /** --exclude のパターン（書いた順、確かめ済み）。 */
  excludes: ExcludePattern[];
}

type ParsedArgs = { kind: "help" } | { kind: "analyze"; args: AnalyzeArgs };

const OPTIONS = ["--project-root", "--entrypoints", "--output-dir", "--exclude"] as const;
/** くり返して書ける引数。 */
const REPEATABLE: ReadonlySet<OptionName> = new Set(["--exclude"]);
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
  const excludeTexts: string[] = [];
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
    // --exclude= の空の値は、値の欠けでなくパターンの誤り（空のパターン）として確かめる（BR2.1）。
    const emptyExcludeAllowed = name === "--exclude" && eq >= 0;
    if (value === undefined || (value === "" && !emptyExcludeAllowed) || (eq < 0 && value.startsWith("--"))) fail(`引数に値がありません：${name}`, name);
    if (REPEATABLE.has(name)) {
      excludeTexts.push(value!);
      continue;
    }
    if (values.has(name)) fail(`同じ引数がくり返されています：${name}`, name);
    values.set(name, value!);
  }
  for (const required of ["--project-root", "--entrypoints"] as const) {
    if (!values.has(required)) fail(`必須の引数がありません：${required}`, required);
  }
  // glob の書き方を確かめる（誤りはすべて集めて終了コード 1。BR2.1）。
  const excludes = parseExcludePatterns(excludeTexts);
  return {
    kind: "analyze",
    args: {
      projectRoot: values.get("--project-root")!,
      entrypoints: values.get("--entrypoints")!,
      outputDir: values.get("--output-dir") ?? "./fsa-out",
      excludes,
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
    const { projectRoot, entrypoints, outputDir, excludes } = parsed.args;

    // 入力の確かめ：引数 → エントリポイント定義 → 対象ルート。すべて通るまで出力先には何も作らない。
    const definition = loadEntrypoints(path.resolve(env.cwd, entrypoints), entrypoints);
    const scanned = scanProject(path.resolve(env.cwd, projectRoot), excludes);
    // どのファイルにも当たらないパターンは、綴りの誤りの疑いとして警告し、続ける（BR2.4）。
    for (const m of scanned.excludeMatches) {
      if (m.matchedFileCount === 0) env.stderr(`警告：${unmatchedWarning(m.pattern)}。\n`);
    }
    // 起点の units のシグネチャが除外したファイルにあれば、ここで入力の誤りにする（① の出力の前。BR2.5）。
    const excludedFiles = new Set(scanned.excludedFiles.map((f) => f.relativePath));
    checkExcludedEntryPoints(definition.features, [], excludedFiles);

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

    // 開始時刻はここで決め、実行のディレクトリは起点の確かめ（BR2.5）が通ってから作る（入力の誤りでは出力先に何も作らない）。
    const startedAt = env.now();
    // ルートの定義を読み、その element の部品が除外したファイルにあれば入力の誤りにする（① の出力の前。BR2.5）。
    // 入力の誤りでは標準出力に何も書かない（引数の誤りと同じ）。
    const ctx = createAnalysisContext(scanned, measurements);
    const routeTable = readRoutes(ctx);
    checkExcludedEntryPoints(definition.features, routeTable.routes, excludedFiles);

    const unitCount = measurements.reduce((n, m) => n + m.units.length, 0);
    // 除外を指定したときだけ、外したファイルの数を書き添える（指定のないときは前の版と同じ出力にする）。
    const excludedNote = excludes.length > 0 ? `、除外 ${scanned.excludedFiles.length} 件` : "";
    env.stdout(`①規模計測が終わりました（ファイル ${measurements.length} 件、単位 ${unitCount} 件${excludedNote}）\n`);

    // ② 到達解析
    const graph = buildCallGraph(ctx, routeTable.excludedNodeKeys);
    const unitSignatures = new Set(measurements.flatMap((m) => m.units.map((u) => u.signature)));
    const reach = computeReach(definition.features, routeTable.routes, graph.callSites, unitSignatures, excludedFiles);
    const runDir = createRunDirectory(path.resolve(env.cwd, outputDir), { now: () => startedAt, randomBytes: env.randomBytes });
    runDirPath = runDir.path;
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
      excludes: scanned.excludeMatches,
    });
    // 未解決の全件は reconciliation.json より前に書く（BR2.3）。書けなければ内部エラーにし、reconciliation.json は書かない。
    writeUnresolvedJson(runDir.path, graph.unresolved);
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
