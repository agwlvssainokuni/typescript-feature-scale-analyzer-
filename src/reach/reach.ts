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

export type EntryPointWarningReason = "NO_ROUTE" | "ELEMENT_NOT_UNIT";

/** 起点が見つからなかった機能とパス（FR5.3）。誤りにせず解析を続ける。 */
export interface EntryPointWarning {
  featureId: string;
  path: string;
  reason: EntryPointWarningReason;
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
 */
export function computeReach(features: readonly FeatureSpec[], routes: readonly RouteEntry[], callSites: readonly CallSite[]): ReachResult {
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
