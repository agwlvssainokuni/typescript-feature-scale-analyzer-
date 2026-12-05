import { InputError } from "../core/errors.ts";
import type { InputIssue } from "../core/errors.ts";
import { compareStrings } from "../scan/project.ts";
import type { FeatureSpec } from "../input/entrypoints.ts";
import type { CallSite } from "../graph/callGraph.ts";
import { normalizeRoutePath } from "../graph/routes.ts";
import type { RouteEntry } from "../graph/routes.ts";

export type ReachKind = "ENTRY_POINT" | "DIRECT";

export interface ReachRecord {
  featureId: string;
  signature: string;
  reachKind: ReachKind;
  distance: number;
}

export type EntryPointWarningReason = "NO_ROUTE" | "ELEMENT_NOT_UNIT" | "UNIT_NOT_FOUND";

/** 起点が見つからなかった機能とパス（FR5.3）。誤りにせず解析を続ける。 */
export interface EntryPointWarning {
  featureId: string;
  /** ルートのパス。reason が UNIT_NOT_FOUND のときは units に書いたシグネチャ。 */
  path: string;
  reason: EntryPointWarningReason;
}

/** 警告の理由の説明（標準エラーと report.md で同じ文を使う）。 */
export function describeWarning(reason: EntryPointWarningReason): string {
  switch (reason) {
    case "NO_ROUTE":
      return "パスに一致するルートがありません";
    case "ELEMENT_NOT_UNIT":
      return "ルートの element が単位に当たりません";
    case "UNIT_NOT_FOUND":
      return "シグネチャに一致する単位がありません";
  }
}

const FIX_EXCLUDED_ENTRY =
  "--exclude のパターンを見直して起点のファイルを外さないようにするか、エントリポイント定義からその起点を外してください。";

/**
 * 起点（units のシグネチャのファイル、ルートの element の宣言のファイル）が除外したファイルにあれば、
 * すべて集めて入力の誤り（終了コード 1）を投げる（BR2.5）。routes を空で渡せば units だけを確かめる。
 */
export function checkExcludedEntryPoints(
  features: readonly FeatureSpec[],
  routes: readonly RouteEntry[],
  excludedFiles: ReadonlySet<string>,
): void {
  const issues = excludedEntryPointIssues(features, routes, excludedFiles);
  if (issues.length > 0) throw new InputError(issues);
}

/** 起点が除外したファイルにある機能を、機能・定義の順に集める（BR2.5）。 */
function excludedEntryPointIssues(
  features: readonly FeatureSpec[],
  routes: readonly RouteEntry[],
  excludedFiles: ReadonlySet<string>,
): InputIssue[] {
  if (excludedFiles.size === 0) return [];
  const issues: InputIssue[] = [];
  for (const feature of features) {
    for (const r of feature.routes) {
      const p = normalizeRoutePath(r.path);
      for (const m of routes) {
        if (m.path !== p || m.elementExcludedFile === undefined) continue;
        issues.push({
          reason: `機能 ${feature.featureId} の起点のパス ${r.path} のルートの element が、除外したファイル ${m.elementExcludedFile} にあります`,
          line: r.line,
          item: `${feature.featureId}.routes`,
          fix: FIX_EXCLUDED_ENTRY,
        });
      }
    }
    for (const u of feature.units ?? []) {
      const file = u.signature.split("#")[0]!;
      if (!excludedFiles.has(file)) continue;
      issues.push({
        reason: `機能 ${feature.featureId} の起点のシグネチャ ${u.signature} が、除外したファイル ${file} にあります`,
        line: u.line,
        item: `${feature.featureId}.units`,
        fix: FIX_EXCLUDED_ENTRY,
      });
    }
  }
  return issues;
}

export interface ReachResult {
  /** featureId・シグネチャの順。 */
  reaches: ReachRecord[];
  warnings: EntryPointWarning[];
  /** シグネチャから、到達した機能の集合へ。 */
  featuresByUnit: Map<string, Set<string>>;
  /** 機能ごとの到達した単位の数。 */
  reachedCountByFeature: Map<string, number>;
}

/**
 * 機能ごとに起点を決め、呼び出し箇所を幅優先でたどる（FR5.2〜FR5.5）。
 * 距離が同じものはシグネチャの辞書順に処理し、1 つの単位は 1 回だけ到達として数える。
 * 機能の units は、unitSignatures（計測したすべての単位のシグネチャ）に完全に一致するものだけを起点にし、
 * 一致しないものは UNIT_NOT_FOUND の警告にして続ける。
 * 起点（units のシグネチャのファイル、ルートの element の宣言のファイル）が excludedFiles（--exclude で外したファイル）に
 * あれば、すべて集めて入力の誤り（終了コード 1）にする（BR2.5）。
 */
export function computeReach(
  features: readonly FeatureSpec[],
  routes: readonly RouteEntry[],
  callSites: readonly CallSite[],
  unitSignatures: ReadonlySet<string> = new Set(),
  excludedFiles: ReadonlySet<string> = new Set(),
): ReachResult {
  // CLI は ① の出力の前に確かめるが、部品として呼ばれたときのためにここでも確かめる。
  checkExcludedEntryPoints(features, routes, excludedFiles);

  const edges = new Map<string, Set<string>>();
  for (const c of callSites) {
    let s = edges.get(c.callerSignature);
    if (!s) edges.set(c.callerSignature, (s = new Set()));
    s.add(c.calleeSignature);
  }

  const reaches: ReachRecord[] = [];
  const warnings: EntryPointWarning[] = [];
  const featuresByUnit = new Map<string, Set<string>>();
  const reachedCountByFeature = new Map<string, number>();
  const sortedFeatures = [...features].sort((a, b) => compareStrings(a.featureId, b.featureId));

  for (const feature of sortedFeatures) {
    const entries = new Set<string>();
    for (const r of feature.routes) {
      const p = normalizeRoutePath(r.path);
      const matched = routes.filter((x) => x.path === p);
      if (matched.length === 0) {
        warnings.push({ featureId: feature.featureId, path: r.path, reason: "NO_ROUTE" });
        continue;
      }
      let found = false;
      for (const m of matched) {
        if (m.elementUnit) {
          entries.add(m.elementUnit.signature);
          found = true;
        }
      }
      if (!found) warnings.push({ featureId: feature.featureId, path: r.path, reason: "ELEMENT_NOT_UNIT" });
    }
    for (const u of feature.units ?? []) {
      if (unitSignatures.has(u.signature)) entries.add(u.signature);
      else warnings.push({ featureId: feature.featureId, path: u.signature, reason: "UNIT_NOT_FOUND" });
    }

    const visited = new Map<string, ReachRecord>();
    let frontier = [...entries].sort(compareStrings);
    for (const sig of frontier) visited.set(sig, { featureId: feature.featureId, signature: sig, reachKind: "ENTRY_POINT", distance: 0 });
    let distance = 0;
    while (frontier.length > 0) {
      distance += 1;
      const next: string[] = [];
      for (const sig of frontier) {
        const callees = [...(edges.get(sig) ?? [])].sort(compareStrings);
        for (const callee of callees) {
          if (visited.has(callee)) continue;
          visited.set(callee, { featureId: feature.featureId, signature: callee, reachKind: "DIRECT", distance });
          next.push(callee);
        }
      }
      frontier = next.sort(compareStrings);
    }

    const records = [...visited.values()].sort((a, b) => compareStrings(a.signature, b.signature));
    reaches.push(...records);
    reachedCountByFeature.set(feature.featureId, records.length);
    for (const r of records) {
      let s = featuresByUnit.get(r.signature);
      if (!s) featuresByUnit.set(r.signature, (s = new Set()));
      s.add(feature.featureId);
    }
  }
  return { reaches, warnings, featuresByUnit, reachedCountByFeature };
}
