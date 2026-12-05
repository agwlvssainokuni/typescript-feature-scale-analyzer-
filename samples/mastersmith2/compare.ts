#!/usr/bin/env node
/**
 * 前後の比べの補助スクリプト（外部から来た値の数え直しと未解決の全件 FR3.1〜FR3.4、BR3.1〜BR3.3）。
 *
 * 使い方：
 *   git worktree add .fsa-baseline b3a09f9        # 前の版（コード生成を始める前のコミット）を取り出す（.fsa-baseline/ は Git の対象外）
 *   node samples/mastersmith2/compare.ts <対象ルート> <エントリポイント定義> [--baseline-dir <前の版のディレクトリ>]
 *
 * - 前の版（既定は <repo>/.fsa-baseline の src）と後の版（<repo>/src）の部品を、動的な import で読み込み、同じ入力を解析する。
 *   前の版の依存（typescript）は上の階層の node_modules から見つかる。
 * - 前の版も --exclude を持つので、両方の版の scanProject に同じ除外のパターンを渡す（走査の段階で外す。BR3.1）。
 * - 前の版のコミットは引数で受けず、取り出した worktree の HEAD から読んで結果に書く（BR3.1）。
 * - 両方の版に同じ定義で、未解決の理由ごとの件数、外部の呼び出しの件数、未解決と外部の和、辺の集合、
 *   src の code の未到達、機能ごとの規模（code）を数える。値の持ち手の呼び出しの数（countValueHolderCalls）も参考に出す。
 * - 後の版の CLI（fsa analyze）を同じ除外で、出力先を <repo>/fsa-out/compare-after/ にして動かし、
 *   できた result/unresolved.json の件数と report.md の未解決の合計を読み比べる（合否の 5）。
 * - 5 つの合否（BR3.2）を判定し、結果は Markdown で標準出力に出す。前の版のコミットの ID と使った除外を書き、
 *   手元の絶対パスは書かない（BR3.3、NFR3）。対象ルートには何も書かない（読むだけ）。
 */
import { randomBytes } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { parseExcludePatterns } from "../../src/scan/exclude.ts";
import { loadEntrypoints } from "../../src/input/entrypoints.ts";
import type { FeatureSpec } from "../../src/input/entrypoints.ts";
import { InputError, formatInputIssues } from "../../src/core/errors.ts";
import { main as runCli } from "../../src/cli.ts";

/** 比べで使う除外（FR3.2）。両方の版に同じものを当てる。 */
export const COMPARISON_EXCLUDES: readonly string[] = [
  "e2e/**",
  "vite.config.ts",
  "vitest.config.ts",
  "vitest.setup.ts",
  "playwright.config.ts",
  "playwright-secret-check-reporter.ts",
  "src/**/testing/**",
];

const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
/** 合否の 5 で、後の版の CLI を動かす出力先（mastersmith2 の外。BR3.2）。 */
const CLI_OUTPUT_DIR = path.join(REPO_ROOT, "fsa-out", "compare-after");
const UNRESOLVED_ORDER = [
  "RECEIVER_UNKNOWN",
  "AMBIGUOUS",
  "NO_IMPLEMENTATION",
  "DYNAMIC",
  "RESOLVER_ERROR",
  "NO_VALUE_FLOW",
  "PARTIAL_FLOW",
  "FLOW_LIMIT",
];

// 2 つの版の部品は型が別のモジュールになるので、ここでは使う形だけを書く。
interface Counts {
  code: number;
  comment: number;
  blank: number;
}
interface Frac {
  num: bigint;
  den: bigint;
}
interface UnitLike {
  signature: string;
  relativePath: string;
  startPos: number;
  endPos: number;
  declarationKeys: string[];
}
interface MeasurementLike {
  relativePath: string;
  parseStatus: string;
  totals: Counts;
  units: UnitLike[];
}
interface CallSiteLike {
  callerSignature: string;
  calleeSignature: string;
  relativePath: string;
  line: number;
  column: number;
  kind: string;
}
interface GraphLike {
  callSites: CallSiteLike[];
  unresolved: { reason: string; relativePath: string }[];
  externalCallCount: number;
}
interface ContextLike {
  checker: ts.TypeChecker;
  sourceFiles: { relativePath: string; sourceFile: ts.SourceFile; measurement: MeasurementLike }[];
  unitByDeclaration: Map<string, UnitLike>;
}
interface FileEntry {
  relativePath: string;
  absolutePath: string;
}

/** 1 つの版の部品（動的な import で読み込む）。 */
interface Version {
  scanProject: (root: string, excludes?: unknown) => { files: FileEntry[]; excludedFiles?: FileEntry[] } & Record<string, unknown>;
  readSource: (abs: string) => unknown;
  measureFile: (rel: string, decoded: unknown) => MeasurementLike & Record<string, unknown>;
  createAnalysisContext: (scanned: unknown, measurements: unknown[]) => ContextLike;
  readRoutes: (ctx: ContextLike) => { routes: unknown[]; excludedNodeKeys: Set<string> };
  buildCallGraph: (ctx: ContextLike, excluded: Set<string>) => GraphLike;
  computeReach: (
    features: readonly FeatureSpec[],
    routes: unknown[],
    callSites: CallSiteLike[],
    unitSignatures: Set<string>,
    excludedFiles?: Set<string>,
  ) => { featuresByUnit: Map<string, Set<string>>; reachedCountByFeature: Map<string, number>; warnings: unknown[] };
  allocate: (input: unknown) => {
    features: { featureId: string; total: { code: Frac }; reachedUnitCount: number }[];
    buckets: Record<string, { code: Frac }>;
    grandTotals: Counts;
  };
  reconcile: (r: unknown) => { status: string };
}

async function loadVersion(dir: string): Promise<Version> {
  const imp = (rel: string): Promise<Record<string, unknown>> => import(pathToFileURL(path.join(dir, "src", rel)).href);
  const [scan, lines, units, graph, routes, reach, alloc] = await Promise.all([
    imp("scan/project.ts"),
    imp("measure/lines.ts"),
    imp("measure/units.ts"),
    imp("graph/callGraph.ts"),
    imp("graph/routes.ts"),
    imp("reach/reach.ts"),
    imp("allocation/allocate.ts"),
  ]);
  return {
    scanProject: scan.scanProject as Version["scanProject"],
    readSource: lines.readSource as Version["readSource"],
    measureFile: units.measureFile as Version["measureFile"],
    createAnalysisContext: graph.createAnalysisContext as Version["createAnalysisContext"],
    readRoutes: routes.readRoutes as Version["readRoutes"],
    buildCallGraph: graph.buildCallGraph as Version["buildCallGraph"],
    computeReach: reach.computeReach as Version["computeReach"],
    allocate: alloc.allocate as Version["allocate"],
    reconcile: alloc.reconcile as Version["reconcile"],
  };
}

/**
 * 値の持ち手の呼び出しで、単位への辺がないものを数える（BR3.5）。両方の版に同じこの関数を当てる。
 * 単位の中の呼び出しの式のうち、呼び出し先の宣言が引数・分割代入の要素・変数（単位でないもの）・クラスのプロパティのものを見分け、
 * その版の呼び出しのグラフに、同じ位置の CALL の呼び出し箇所があるかを確かめる。
 */
export function countValueHolderCalls(ctx: ContextLike, graph: GraphLike): { total: number; withoutEdge: number } {
  const edgeAt = new Set(graph.callSites.filter((c) => c.kind === "CALL").map((c) => `${c.relativePath}:${c.line}:${c.column}`));
  let total = 0;
  let withoutEdge = 0;
  for (const { relativePath, sourceFile: sf, measurement } of ctx.sourceFiles) {
    const units = measurement.units;
    if (units.length === 0) continue;
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && node.expression.kind !== ts.SyntaxKind.ImportKeyword) {
        const pos = node.getStart(sf);
        if (units.some((u) => u.startPos <= pos && pos < u.endPos) && isValueHolderCall(ctx, relativePath, node)) {
          total += 1;
          const lc = sf.getLineAndCharacterOfPosition(pos);
          if (!edgeAt.has(`${relativePath}:${lc.line + 1}:${lc.character + 1}`)) withoutEdge += 1;
        }
      }
      ts.forEachChild(node, visit);
    };
    ts.forEachChild(sf, visit);
  }
  return { total, withoutEdge };
}

function isValueHolderCall(ctx: ContextLike, relativePath: string, call: ts.CallExpression): boolean {
  let e: ts.Expression = call.expression;
  while (ts.isParenthesizedExpression(e) || ts.isNonNullExpression(e) || ts.isAsExpression(e)) e = e.expression;
  const nameNode = ts.isPropertyAccessExpression(e) ? e.name : ts.isIdentifier(e) ? e : undefined;
  if (!nameNode) return false;
  try {
    let s = ctx.checker.getSymbolAtLocation(nameNode);
    if (s && (s.flags & ts.SymbolFlags.Alias) !== 0) s = ctx.checker.getAliasedSymbol(s);
    const decls = s?.declarations ?? [];
    if (decls.length === 0) return false;
    return decls.every((d) => {
      if (ts.isParameter(d) || ts.isBindingElement(d) || ts.isPropertyDeclaration(d)) return true;
      // 単位に当たる変数（`const f = () => {}`）は値の持ち手でない。
      if (ts.isVariableDeclaration(d)) return !isUnitDeclaration(ctx, relativePath, call.getSourceFile(), d);
      return false;
    });
  } catch {
    return false;
  }
}

/** 宣言が単位に当たるか。宣言の鍵は計測と同じ形（相対パス|種類|位置|終わり。どの版でも同じ）で作る。 */
function isUnitDeclaration(ctx: ContextLike, callRelativePath: string, callFile: ts.SourceFile, d: ts.Node): boolean {
  const sf = d.getSourceFile();
  const rel = sf === callFile ? callRelativePath : ctx.sourceFiles.find((x) => x.sourceFile === sf)?.relativePath;
  return rel !== undefined && ctx.unitByDeclaration.has(`${rel}|${d.kind}|${d.pos}|${d.end}`);
}

interface VersionResult {
  files: string[];
  grandTotals: Counts;
  srcCode: number;
  srcUnreachedCode: Frac;
  unresolvedByReason: Map<string, number>;
  unresolvedCount: number;
  valueHolder: { total: number; withoutEdge: number };
  edges: Set<string>;
  callSiteCount: number;
  externalCallCount: number;
  features: { featureId: string; code: Frac; reachedUnitCount: number }[];
  reconciliation: string;
  elapsedSeconds: number;
}

function runVersion(v: Version, root: string, features: readonly FeatureSpec[]): VersionResult {
  const started = Date.now();
  // 両方の版に、--exclude と同じ段階（走査）で同じ除外を渡す（BR3.1）。
  const scanned = v.scanProject(root, parseExcludePatterns(COMPARISON_EXCLUDES));
  const measurements = scanned.files.map((f) => {
    try {
      return v.measureFile(f.relativePath, v.readSource(f.absolutePath));
    } catch (e) {
      // ツール（src/cli.ts の measureUnreadable）と同じく、読めないファイルは行数 0 の解析不可にする。
      const zero = { code: 0, comment: 0, blank: 0 };
      const m = v.measureFile(f.relativePath, { text: "", hasBom: false, hadInvalidBytes: false });
      return { ...m, parseStatus: "UNPARSED", parseFailureReason: `cannot read file: ${(e as Error).name}`, totals: zero, outside: zero };
    }
  });
  const ctx = v.createAnalysisContext(scanned, measurements);
  const routeTable = v.readRoutes(ctx);
  const graph = v.buildCallGraph(ctx, routeTable.excludedNodeKeys);
  const allUnits = measurements.flatMap((m) => m.units);
  const reach = v.computeReach(features, routeTable.routes, graph.callSites, new Set(allUnits.map((u) => u.signature)), new Set());
  const featureIds = features.map((f) => f.featureId);
  const allocation = v.allocate({ featureIds, files: measurements, units: allUnits, featuresByUnit: reach.featuresByUnit, reachedCountByFeature: reach.reachedCountByFeature });
  const reconciliation = v.reconcile(allocation).status;
  // src の分の未到達：按分はファイルごとに閉じているので、src のファイルだけで按分し直した未到達の枠が src の分になる。
  const srcFiles = measurements.filter((m) => m.relativePath.startsWith("src/"));
  const srcAllocation = v.allocate({
    featureIds,
    files: srcFiles,
    units: srcFiles.flatMap((m) => m.units),
    featuresByUnit: reach.featuresByUnit,
    reachedCountByFeature: reach.reachedCountByFeature,
  });
  const elapsedSeconds = (Date.now() - started) / 1000;

  const unresolvedByReason = new Map<string, number>();
  for (const u of graph.unresolved) unresolvedByReason.set(u.reason, (unresolvedByReason.get(u.reason) ?? 0) + 1);
  return {
    files: scanned.files.map((f) => f.relativePath),
    grandTotals: allocation.grandTotals,
    srcCode: srcFiles.reduce((n, m) => n + m.totals.code, 0),
    srcUnreachedCode: srcAllocation.buckets.UNREACHED!.code,
    unresolvedByReason,
    unresolvedCount: graph.unresolved.length,
    valueHolder: countValueHolderCalls(ctx, graph),
    edges: new Set(graph.callSites.map((c) => `${c.callerSignature} -> ${c.calleeSignature}`)),
    callSiteCount: graph.callSites.length,
    externalCallCount: graph.externalCallCount,
    features: allocation.features.map((f) => ({ featureId: f.featureId, code: f.total.code, reachedUnitCount: f.reachedUnitCount })),
    reconciliation,
    elapsedSeconds,
  };
}

/** 分数を小数第 2 位の文字列にする（HALF_UP）。 */
function decimal(f: Frac): string {
  const scaled = f.num * 100n;
  let q = scaled / f.den;
  if ((scaled % f.den) * 2n >= f.den) q += 1n;
  return `${q / 100n}.${(q % 100n).toString().padStart(2, "0")}`;
}

/** 未到達の割合（%、小数第 1 位）。 */
function ratio(f: Frac, total: number): string {
  if (total === 0) return "0.0";
  const permille = (f.num * 1000n * 10n) / (f.den * BigInt(total));
  const rounded = (permille + 5n) / 10n;
  return `${rounded / 10n}.${rounded % 10n}`;
}

/** 分数として完全に一致するか（約分の有無によらない）。 */
function fracEqual(a: Frac, b: Frac): boolean {
  return a.num * b.den === b.num * a.den;
}

/** 合否の 5 のために、後の版の CLI を動かした結果。 */
interface CliCheck {
  exitCode: number;
  /** リポジトリの直下からの、実行のディレクトリの相対パス（手元の絶対パスは書かない）。 */
  runDir: string | undefined;
  unresolvedFileCount: number | undefined;
  reportUnresolvedTotal: number | undefined;
  /** 読めなかったときの理由。 */
  problem: string | undefined;
  elapsedSeconds: number;
}

/** report.md の要確認の、理由ごとの件数の表の合計（未解決がなければ 0）。 */
function reportUnresolvedTotal(report: string): number {
  const section = report.split("### 未解決の呼び出し")[1];
  if (section === undefined) throw new Error("report.md に未解決の呼び出しの節がありません");
  return section
    .split("####")[0]!
    .split("### ")[0]!
    .split("\n")
    .filter((l) => /^\| [A-Z_]+ \| \d+ \|$/.test(l))
    .reduce((n, l) => n + Number(l.split("|")[2]!.trim()), 0);
}

/**
 * 後の版の CLI（fsa analyze）を同じ除外で、出力先を fsa-out/compare-after/ にして同じプロセスで動かし、
 * できた result/unresolved.json の件数と report.md の未解決の合計を読む（合否の 5。BR3.2）。
 */
function runAfterCli(rootArg: string, entrypointsArg: string): CliCheck {
  const started = Date.now();
  let stdout = "";
  let stderr = "";
  const argv = ["analyze", "--project-root", rootArg, "--entrypoints", entrypointsArg, "--output-dir", CLI_OUTPUT_DIR];
  for (const p of COMPARISON_EXCLUDES) argv.push("--exclude", p);
  const exitCode = runCli(argv, {
    stdout: (t) => {
      stdout += t;
    },
    stderr: (t) => {
      stderr += t;
    },
    cwd: process.cwd(),
    now: () => new Date(),
    randomBytes: () => randomBytes(4),
    postAllocate: (r) => r,
  });
  const elapsedSeconds = (Date.now() - started) / 1000;
  const absRunDir = /出力先 (.+)$/m.exec(stdout)?.[1];
  const result: CliCheck = { exitCode, runDir: undefined, unresolvedFileCount: undefined, reportUnresolvedTotal: undefined, problem: undefined, elapsedSeconds };
  if (absRunDir === undefined) {
    // 標準エラーには手元のパスが入りうるので、結果には 1 行目の見出しだけを書く。
    result.problem = `CLI が最後まで動きませんでした（終了コード ${exitCode}、${stderr.split("\n")[0]!.split("：")[0] ?? ""}）`;
    return result;
  }
  result.runDir = path.relative(REPO_ROOT, absRunDir).split(path.sep).join("/");
  try {
    const entries = JSON.parse(fs.readFileSync(path.join(absRunDir, "result", "unresolved.json"), "utf8")) as unknown;
    if (!Array.isArray(entries)) throw new Error("result/unresolved.json が配列ではありません");
    result.unresolvedFileCount = entries.length;
    result.reportUnresolvedTotal = reportUnresolvedTotal(fs.readFileSync(path.join(absRunDir, "report.md"), "utf8"));
  } catch (e) {
    result.problem = `結果のファイルを読めませんでした（${(e as Error).name}: ${(e as Error).message.split(REPO_ROOT).join("<repo>")}）`;
  }
  return result;
}

function readBaselineCommit(dir: string): string {
  // worktree の .git はファイルで、gitdir の HEAD に取り出したコミットの ID がある（detached HEAD）。
  const dotGit = path.join(dir, ".git");
  let gitDir = dotGit;
  if (fs.existsSync(dotGit) && !fs.statSync(dotGit).isDirectory()) {
    const m = /^gitdir:\s*(.+)$/m.exec(fs.readFileSync(dotGit, "utf8"));
    if (m) gitDir = path.resolve(dir, m[1]!.trim());
  }
  const headPath = path.join(gitDir, "HEAD");
  if (!fs.existsSync(headPath)) return "不明";
  const head = fs.readFileSync(headPath, "utf8").trim();
  if (/^[0-9a-f]{40}$/.test(head)) return head;
  // ブランチを取り出しているときは、その参照（worktree なら共通のディレクトリにある）をたどる。
  const ref = /^ref:\s*(\S+)$/.exec(head)?.[1];
  if (ref !== undefined) {
    const commonFile = path.join(gitDir, "commondir");
    const common = fs.existsSync(commonFile) ? path.resolve(gitDir, fs.readFileSync(commonFile, "utf8").trim()) : gitDir;
    for (const base of [gitDir, common]) {
      const p = path.join(base, ...ref.split("/"));
      if (fs.existsSync(p)) return `${fs.readFileSync(p, "utf8").trim()}（${ref}）`;
    }
  }
  return `不明（HEAD が ${head}）`;
}

function render(before: VersionResult, after: VersionResult, baselineCommit: string, cli: CliCheck): string {
  const out: string[] = [];
  const lost = [...before.edges].filter((e) => !after.edges.has(e)).sort();
  const gained = [...after.edges].filter((e) => !before.edges.has(e)).sort();
  out.push("# 前後の比べ（compare.ts の出力）", "");
  out.push(`- 前の版：コミット ${baselineCommit}（前の版のディレクトリ、既定は .fsa-baseline の src）`);
  out.push("- 後の版：作業ツリーの src");
  out.push("- 対象ルート：<対象ルート>");
  out.push(`- 除外（両方の版に同じ段階で当てた）：${COMPARISON_EXCLUDES.map((p) => `\`${p}\``).join("、")}`);
  out.push(`- 対象のファイル：前 ${before.files.length} 件・後 ${after.files.length} 件（一覧の一致：${before.files.join("\n") === after.files.join("\n") ? "一致" : "不一致"}）`, "");

  out.push("| 項目 | 前の版 | 後の版 |", "|---|---:|---:|");
  out.push(`| src の code | ${before.srcCode} | ${after.srcCode} |`);
  out.push(`| src の code の未到達 | ${decimal(before.srcUnreachedCode)} | ${decimal(after.srcUnreachedCode)} |`);
  out.push(`| src の code の未到達の割合（%） | ${ratio(before.srcUnreachedCode, before.srcCode)} | ${ratio(after.srcUnreachedCode, after.srcCode)} |`);
  out.push(`| 全体総量（code・comment・blank） | ${before.grandTotals.code}・${before.grandTotals.comment}・${before.grandTotals.blank} | ${after.grandTotals.code}・${after.grandTotals.comment}・${after.grandTotals.blank} |`);
  out.push(`| 総量の整合 | ${before.reconciliation} | ${after.reconciliation} |`);
  out.push(`| 呼び出し箇所 | ${before.callSiteCount} | ${after.callSiteCount} |`);
  out.push(`| 辺（呼び出し元と呼び出し先の組） | ${before.edges.size} | ${after.edges.size} |`);
  out.push(`| 外部の呼び出し | ${before.externalCallCount} | ${after.externalCallCount} |`);
  out.push(`| 未解決の呼び出し | ${before.unresolvedCount} | ${after.unresolvedCount} |`);
  out.push(`| 未解決と外部の和 | ${before.unresolvedCount + before.externalCallCount} | ${after.unresolvedCount + after.externalCallCount} |`);
  out.push(`| 値の持ち手の呼び出し | ${before.valueHolder.total} | ${after.valueHolder.total} |`);
  out.push(`| 値の持ち手の呼び出しで単位への辺がないもの | ${before.valueHolder.withoutEdge} | ${after.valueHolder.withoutEdge} |`);
  out.push(`| 経過時間（秒） | ${before.elapsedSeconds.toFixed(2)} | ${after.elapsedSeconds.toFixed(2)} |`, "");

  out.push("## 未解決の理由ごとの件数", "", "| 理由 | 前の版 | 後の版 |", "|---|---:|---:|");
  const reasons = [...new Set([...UNRESOLVED_ORDER, ...before.unresolvedByReason.keys(), ...after.unresolvedByReason.keys()])];
  let sumB = 0;
  let sumA = 0;
  for (const r of reasons) {
    const b = before.unresolvedByReason.get(r) ?? 0;
    const a = after.unresolvedByReason.get(r) ?? 0;
    sumB += b;
    sumA += a;
    out.push(`| ${r} | ${b} | ${a} |`);
  }
  out.push(`| 合計 | ${sumB} | ${sumA} |`, "");

  out.push("## 機能ごとの規模（code）", "", "| 機能 | 前の版 | 後の版 | 到達した単位（前） | 到達した単位（後） |", "|---|---:|---:|---:|---:|");
  for (const f of after.features) {
    const b = before.features.find((x) => x.featureId === f.featureId);
    out.push(`| ${f.featureId} | ${b ? decimal(b.code) : "-"} | ${decimal(f.code)} | ${b?.reachedUnitCount ?? "-"} | ${f.reachedUnitCount} |`);
  }
  out.push("");

  out.push(`## 辺の違い：前の版にだけある辺 ${lost.length} 件、後の版にだけある辺 ${gained.length} 件`, "");
  for (const e of lost) out.push(`- 前だけ：${e}`);
  for (const e of gained) out.push(`- 後だけ：${e}`);
  if (lost.length + gained.length > 0) out.push("");

  // 5 つの合否（BR3.2）。
  const noValueBefore = before.unresolvedByReason.get("NO_VALUE_FLOW") ?? 0;
  const noValueAfter = after.unresolvedByReason.get("NO_VALUE_FLOW") ?? 0;
  const sameFeatures =
    before.features.length === after.features.length &&
    after.features.every((f) => {
      const b = before.features.find((x) => x.featureId === f.featureId);
      return b !== undefined && fracEqual(b.code, f.code);
    });
  const reachAndSize = before.srcCode === after.srcCode && fracEqual(before.srcUnreachedCode, after.srcUnreachedCode) && sameFeatures;
  const sumBefore = before.unresolvedCount + before.externalCallCount;
  const sumAfter = after.unresolvedCount + after.externalCallCount;
  const fileMatches = cli.problem === undefined && cli.unresolvedFileCount !== undefined && cli.unresolvedFileCount === cli.reportUnresolvedTotal;
  const checks: [string, boolean, string][] = [
    ["1. NO_VALUE_FLOW の件数が前の版より少ない", noValueAfter < noValueBefore, `前 ${noValueBefore} 件・後 ${noValueAfter} 件`],
    ["2. 辺の集合が一致する", lost.length === 0 && gained.length === 0, `前 ${before.edges.size} 件・後 ${after.edges.size} 件、前だけ ${lost.length} 件・後だけ ${gained.length} 件`],
    ["3. src の code の未到達と機能ごとの規模（code）が分数として完全に一致する", reachAndSize, `未到達 前 ${before.srcUnreachedCode.num}/${before.srcUnreachedCode.den}・後 ${after.srcUnreachedCode.num}/${after.srcUnreachedCode.den}、機能ごとの規模 ${sameFeatures ? "一致" : "不一致"}`],
    ["4. 未解決の件数と外部の呼び出しの件数の和が一致する", sumBefore === sumAfter, `前 ${before.unresolvedCount}＋${before.externalCallCount}＝${sumBefore}・後 ${after.unresolvedCount}＋${after.externalCallCount}＝${sumAfter}`],
    [
      "5. 後の版の CLI の result/unresolved.json の件数が report.md の未解決の合計と一致する",
      fileMatches,
      cli.problem ?? `unresolved.json ${cli.unresolvedFileCount} 件・report.md ${cli.reportUnresolvedTotal} 件（実行のディレクトリ ${cli.runDir}、終了コード ${cli.exitCode}、${cli.elapsedSeconds.toFixed(2)} 秒）`,
    ],
  ];
  out.push("## 合否（BR3.2）", "", "| 基準 | 判定 | 値 |", "|---|---|---|");
  for (const [label, ok, detail] of checks) out.push(`| ${label} | ${ok ? "合格" : "不合格"} | ${detail} |`);
  const all = checks.every(([, ok]) => ok);
  out.push("", `総合：${all ? "合格（5 つすべてを満たす）" : "基準を満たさないものがある（原因を結果に記録し、依頼者が判断する）"}`, "");
  return out.join("\n");
}

async function main(argv: readonly string[]): Promise<number> {
  const args = [...argv];
  let baselineDir = path.join(REPO_ROOT, ".fsa-baseline");
  const i = args.indexOf("--baseline-dir");
  if (i >= 0) {
    baselineDir = path.resolve(args[i + 1] ?? "");
    args.splice(i, 2);
  }
  if (args.length !== 2 || args.some((a) => a === "")) {
    process.stderr.write("使い方：node samples/mastersmith2/compare.ts <対象ルート> <エントリポイント定義> [--baseline-dir <前の版のディレクトリ>]\n");
    return 1;
  }
  if (!fs.existsSync(path.join(baselineDir, "src", "cli.ts"))) {
    process.stderr.write(
      "前の版が見つかりません。リポジトリの直下で git worktree add .fsa-baseline b3a09f9 を実行して取り出すか、--baseline-dir で前の版のディレクトリを指定してください。\n",
    );
    return 1;
  }
  try {
    const root = path.resolve(args[0]!);
    const definition = loadEntrypoints(path.resolve(args[1]!), args[1]!);
    const before = runVersion(await loadVersion(baselineDir), root, definition.features);
    const after = runVersion(await loadVersion(REPO_ROOT), root, definition.features);
    const cli = runAfterCli(root, path.resolve(args[1]!));
    process.stdout.write(render(before, after, readBaselineCommit(baselineDir), cli));
    return 0;
  } catch (e) {
    if (e instanceof InputError) {
      process.stderr.write(formatInputIssues(e.issues));
      return 1;
    }
    process.stderr.write(`内部エラー：${(e as Error).name}: ${(e as Error).message}\n`);
    return 3;
  }
}

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
