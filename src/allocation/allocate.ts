import { Fraction, addTriple, zeroTriple } from "../core/fraction.ts";
import type { FractionTriple } from "../core/fraction.ts";
import { roundHalfUpHundredths } from "../core/display.ts";
import { InternalError } from "../core/errors.ts";
import { compareStrings } from "../scan/project.ts";
import type { LineCounts } from "../measure/lines.ts";
import type { ParseStatus } from "../measure/units.ts";

export type Bucket = "UNREACHED" | "UNATTRIBUTED" | "UNPARSED";
export const BUCKETS: readonly Bucket[] = ["UNREACHED", "UNATTRIBUTED", "UNPARSED"];
export const ALLOCATION_MODE = "EQUAL_REACH";

/** 按分の入力。計測と到達の結果を値として受け取り、構文木などは使わない。 */
export interface AllocationInput {
  featureIds: readonly string[];
  files: readonly {
    relativePath: string;
    parseStatus: ParseStatus;
    totals: LineCounts;
    outside: LineCounts;
    unattributed: LineCounts;
  }[];
  units: readonly { signature: string; relativePath: string; inUnit: LineCounts }[];
  /** シグネチャから、到達した機能の集合へ。 */
  featuresByUnit: ReadonlyMap<string, ReadonlySet<string>>;
  reachedCountByFeature: ReadonlyMap<string, number>;
}

export interface FeatureTotals {
  featureId: string;
  total: FractionTriple;
  direct: FractionTriple;
  allocated: FractionTriple;
  /** 暗黙の紐づけ。この作業では作らず常に 0。 */
  implicit: FractionTriple;
  reachedUnitCount: number;
}

export interface AllocationResult {
  /** featureId の辞書順。 */
  features: FeatureTotals[];
  buckets: Record<Bucket, FractionTriple>;
  grandTotals: LineCounts;
}

const LINE_KEYS = ["code", "comment", "blank"] as const;
type LineKey = (typeof LINE_KEYS)[number];
const LINE_CLASS: Record<LineKey, "CODE" | "COMMENT" | "BLANK"> = { code: "CODE", comment: "COMMENT", blank: "BLANK" };

function tripleOf(c: LineCounts): FractionTriple {
  return { code: Fraction.of(c.code), comment: Fraction.of(c.comment), blank: Fraction.of(c.blank) };
}

function scale(t: FractionTriple, f: Fraction): FractionTriple {
  return { code: t.code.mul(f), comment: t.comment.mul(f), blank: t.blank.mul(f) };
}

function single(key: LineKey, v: Fraction): FractionTriple {
  const t = zeroTriple();
  t[key] = v;
  return t;
}

/**
 * EQUAL_REACH の按分（FR6.1〜FR6.3）。ファイルを相対パスの辞書順に、
 * 解析不可 → 単位 → 単位の外の比率 → 未帰属 の順で行き先を決め、正確な分数で足す。
 */
export function allocate(input: AllocationInput): AllocationResult {
  const featureIds = [...input.featureIds].sort(compareStrings);
  const features = new Map<string, FeatureTotals>();
  for (const id of featureIds) {
    features.set(id, {
      featureId: id,
      total: zeroTriple(),
      direct: zeroTriple(),
      allocated: zeroTriple(),
      implicit: zeroTriple(),
      reachedUnitCount: input.reachedCountByFeature.get(id) ?? 0,
    });
  }
  const buckets: Record<Bucket, FractionTriple> = { UNREACHED: zeroTriple(), UNATTRIBUTED: zeroTriple(), UNPARSED: zeroTriple() };
  const grandTotals: LineCounts = { code: 0, comment: 0, blank: 0 };

  const featureOf = (id: string): FeatureTotals => {
    const f = features.get(id);
    if (!f) throw new InternalError(`reach refers to unknown feature: ${id}`);
    return f;
  };
  const toFeature = (id: string, t: FractionTriple, kind: "DIRECT" | "ALLOCATED"): void => {
    const f = featureOf(id);
    f.total = addTriple(f.total, t);
    if (kind === "DIRECT") f.direct = addTriple(f.direct, t);
    else f.allocated = addTriple(f.allocated, t);
  };

  const unitsByFile = new Map<string, AllocationInput["units"][number][]>();
  for (const u of input.units) {
    let list = unitsByFile.get(u.relativePath);
    if (!list) unitsByFile.set(u.relativePath, (list = []));
    list.push(u);
  }

  const files = [...input.files].sort((a, b) => compareStrings(a.relativePath, b.relativePath));
  for (const file of files) {
    for (const k of LINE_KEYS) grandTotals[k] += file.totals[k];
    if (file.parseStatus === "UNPARSED") {
      buckets.UNPARSED = addTriple(buckets.UNPARSED, tripleOf(file.totals));
      continue;
    }

    // 単位の行。行き先ごとの合計 S_k を単位の外の比率の元として覚える（鍵は "F:<featureId>" か "B:UNREACHED"）。
    const s = new Map<string, FractionTriple>();
    const addS = (k: string, t: FractionTriple): void => {
      s.set(k, addTriple(s.get(k) ?? zeroTriple(), t));
    };
    const m = { code: 0, comment: 0, blank: 0 };
    const units = [...(unitsByFile.get(file.relativePath) ?? [])].sort((a, b) => compareStrings(a.signature, b.signature));
    for (const u of units) {
      for (const k of LINE_KEYS) m[k] += u.inUnit[k];
      const inUnit = tripleOf(u.inUnit);
      const reached = [...(input.featuresByUnit.get(u.signature) ?? [])].sort(compareStrings);
      if (reached.length === 0) {
        buckets.UNREACHED = addTriple(buckets.UNREACHED, inUnit);
        addS("B:UNREACHED", inUnit);
        continue;
      }
      const share = scale(inUnit, Fraction.of(1, reached.length));
      for (const id of reached) {
        toFeature(id, share, reached.length === 1 ? "DIRECT" : "ALLOCATED");
        addS(`F:${id}`, share);
      }
    }

    // 単位の外の行：行の種類ごとに、単位の行が各行き先に入った比率で分ける。
    for (const key of LINE_KEYS) {
      const n = file.outside[key];
      if (n === 0) continue;
      const base: LineKey | undefined = m[key] > 0 ? key : m.code > 0 ? "code" : undefined;
      if (base === undefined) {
        buckets.UNREACHED = addTriple(buckets.UNREACHED, single(key, Fraction.of(n)));
        continue;
      }
      const mb = Fraction.of(m[base]);
      for (const [target, sk] of [...s.entries()].sort((a, b) => compareStrings(a[0], b[0]))) {
        const skb = sk[base];
        if (skb.isZero()) continue;
        const part = single(key, Fraction.of(n).mul(skb).div(mb));
        if (target === "B:UNREACHED") buckets.UNREACHED = addTriple(buckets.UNREACHED, part);
        else toFeature(target.slice(2), part, "ALLOCATED");
      }
    }

    buckets.UNATTRIBUTED = addTriple(buckets.UNATTRIBUTED, tripleOf(file.unattributed));
  }

  for (const f of features.values()) {
    const sum = addTriple(addTriple(f.direct, f.allocated), f.implicit);
    for (const k of LINE_KEYS) {
      if (!sum[k].equals(f.total[k])) throw new InternalError(`breakdown mismatch: ${f.featureId}`);
    }
  }
  return { features: featureIds.map((id) => features.get(id)!), buckets, grandTotals };
}

export interface TargetSum {
  target: "FEATURE" | "BUCKET";
  featureId: string | null;
  bucket: Bucket | null;
  total: FractionTriple;
}

export interface DisplayRoundingNote {
  lineClass: "CODE" | "COMMENT" | "BLANK";
  /** 表示上の合計（100 倍した整数）。 */
  displayedSumHundredths: bigint;
  total: number;
  /** 全体総量 − 表示上の合計（100 倍した整数、符号つき）。 */
  diffHundredths: bigint;
}

export interface Reconciliation {
  status: "OK" | "NG";
  grandTotals: LineCounts;
  /** 機能（featureId の順）、続いて 3 つの枠。 */
  sumOfTargets: TargetSum[];
  /** 行き先の合計（すべての行き先の和）。 */
  targetsTotal: FractionTriple;
  /** 全体総量 − 行き先の合計。 */
  diff: FractionTriple;
  displayRoundingNotes: DisplayRoundingNote[];
}

/** 総量の整合（FR6.4）と表示の丸めの注記（FR6.5）。許容誤差は設けない。 */
export function reconcile(result: AllocationResult): Reconciliation {
  const sumOfTargets: TargetSum[] = [
    ...result.features.map((f) => ({ target: "FEATURE" as const, featureId: f.featureId, bucket: null, total: f.total })),
    ...BUCKETS.map((b) => ({ target: "BUCKET" as const, featureId: null, bucket: b, total: result.buckets[b] })),
  ];
  let targetsTotal = zeroTriple();
  for (const t of sumOfTargets) targetsTotal = addTriple(targetsTotal, t.total);
  const g = result.grandTotals;
  const diff: FractionTriple = {
    code: Fraction.of(g.code).sub(targetsTotal.code),
    comment: Fraction.of(g.comment).sub(targetsTotal.comment),
    blank: Fraction.of(g.blank).sub(targetsTotal.blank),
  };
  const status = diff.code.isZero() && diff.comment.isZero() && diff.blank.isZero() ? "OK" : "NG";

  const displayRoundingNotes: DisplayRoundingNote[] = [];
  for (const key of LINE_KEYS) {
    let displayed = 0n;
    for (const t of sumOfTargets) displayed += roundHalfUpHundredths(t.total[key]);
    const totalH = BigInt(g[key]) * 100n;
    if (displayed !== totalH) {
      displayRoundingNotes.push({ lineClass: LINE_CLASS[key], displayedSumHundredths: displayed, total: g[key], diffHundredths: totalH - displayed });
    }
  }
  return { status, grandTotals: { ...g }, sumOfTargets, targetsTotal, diff, displayRoundingNotes };
}
