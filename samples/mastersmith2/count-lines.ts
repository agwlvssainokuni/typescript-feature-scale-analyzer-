#!/usr/bin/env node
/**
 * 行数の補助スクリプト（実アプリでの確かめ FR3.2）。
 *
 * 使い方：node samples/mastersmith2/count-lines.ts <対象ルート>
 *
 * ツールの走査（src/scan/project.ts の scanProject）と同じ対象ファイルの一覧のそれぞれを、
 * ツールの行の分類（src/measure/lines.ts の profileFile）で code・comment・blank に数え、
 * `src`・`e2e`・設定のファイル・そのほかに分けて合計を出す。ツールの出力（reconciliation.json の grandTotals）
 * と独立に突き合わせるためのもので、ツールの按分や到達の部品は使わない。
 *
 * 読めないファイルは、ツール（src/cli.ts の measureUnreadable）と同じく行数 0 とし、件数を標準エラーに出す。
 * 対象ルートには何も書かない（読むだけ）。
 */
import path from "node:path";
import { scanProject } from "../../src/scan/project.ts";
import { addCounts, profileFile, readSource, zeroCounts } from "../../src/measure/lines.ts";
import type { LineCounts } from "../../src/measure/lines.ts";
import { InputError, formatInputIssues } from "../../src/core/errors.ts";

/** tsconfig.json の include にある、ルート直下の設定のファイル。 */
export const CONFIG_FILES: readonly string[] = [
  "vite.config.ts",
  "vitest.config.ts",
  "vitest.setup.ts",
  "playwright.config.ts",
  "playwright-secret-check-reporter.ts",
];

export type Group = "src" | "e2e" | "config" | "other";
export const GROUPS: readonly Group[] = ["src", "e2e", "config", "other"];

export function groupOf(relativePath: string): Group {
  if (relativePath.startsWith("src/")) return "src";
  if (relativePath.startsWith("e2e/")) return "e2e";
  if (CONFIG_FILES.includes(relativePath)) return "config";
  return "other";
}

export interface GroupTotals {
  files: number;
  counts: LineCounts;
}

export interface CountResult {
  groups: Record<Group, GroupTotals>;
  total: GroupTotals;
  /** 設定のファイルごとの行数（ファイルの一覧にあるものだけ）。 */
  configFiles: { relativePath: string; counts: LineCounts }[];
  unreadable: { relativePath: string; reason: string }[];
}

export function countLines(projectRoot: string): CountResult {
  const scanned = scanProject(projectRoot);
  const empty = (): GroupTotals => ({ files: 0, counts: zeroCounts() });
  const groups: Record<Group, GroupTotals> = { src: empty(), e2e: empty(), config: empty(), other: empty() };
  const total = empty();
  const configFiles: CountResult["configFiles"] = [];
  const unreadable: CountResult["unreadable"] = [];
  for (const f of scanned.files) {
    let counts: LineCounts;
    try {
      counts = profileFile(f.relativePath, readSource(f.absolutePath)).totals;
    } catch (e) {
      // ツールと同じく、読めないファイルは行数 0 にして続ける（件数は出力する）。
      unreadable.push({ relativePath: f.relativePath, reason: (e as Error).name });
      counts = zeroCounts();
    }
    const g = groups[groupOf(f.relativePath)];
    g.files += 1;
    g.counts = addCounts(g.counts, counts);
    total.files += 1;
    total.counts = addCounts(total.counts, counts);
    if (groupOf(f.relativePath) === "config") configFiles.push({ relativePath: f.relativePath, counts });
  }
  return { groups, total, configFiles, unreadable };
}

function render(r: CountResult): string {
  const row = (name: string, t: GroupTotals): string => `| ${name} | ${t.files} | ${t.counts.code} | ${t.counts.comment} | ${t.counts.blank} |`;
  const lines = ["| 区分 | ファイル | code | comment | blank |", "|---|---:|---:|---:|---:|"];
  for (const g of GROUPS) lines.push(row(g, r.groups[g]));
  lines.push(row("合計", r.total), "");
  lines.push("| 設定のファイル | code | comment | blank |", "|---|---:|---:|---:|");
  for (const c of r.configFiles) lines.push(`| ${c.relativePath} | ${c.counts.code} | ${c.counts.comment} | ${c.counts.blank} |`);
  lines.push("");
  return lines.join("\n");
}

function main(argv: readonly string[]): number {
  if (argv.length !== 1 || argv[0] === "") {
    process.stderr.write("使い方：node samples/mastersmith2/count-lines.ts <対象ルート（直下に tsconfig.json があること）>\n");
    return 1;
  }
  try {
    const result = countLines(path.resolve(argv[0]!));
    process.stdout.write(render(result));
    if (result.unreadable.length > 0) {
      process.stderr.write(`読めないファイル ${result.unreadable.length} 件（行数 0 として数えました）：\n`);
      for (const u of result.unreadable) process.stderr.write(`  ${u.relativePath}（${u.reason}）\n`);
    }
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
  process.exitCode = main(process.argv.slice(2));
}
