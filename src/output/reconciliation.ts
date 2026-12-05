import type { Reconciliation } from "../allocation/allocate.ts";
import { writeNewFile } from "./runDirectory.ts";

/** 100 倍した整数を JSON の数（小数）にする。 */
function hundredthsToNumber(h: bigint): number {
  return Number(h) / 100;
}

/** `result/reconciliation.json` の中身（キーの順は固定、2 つの空白の字下げ、LF、末尾に改行）。 */
export function renderReconciliationJson(runId: string, rec: Reconciliation): string {
  const doc = {
    runId,
    status: rec.status,
    grandTotals: { code: rec.grandTotals.code, comment: rec.grandTotals.comment, blank: rec.grandTotals.blank },
    sumOfTargets: rec.sumOfTargets.map((t) => ({
      target: t.target,
      featureId: t.featureId,
      bucket: t.bucket,
      code: t.total.code.toString(),
      comment: t.total.comment.toString(),
      blank: t.total.blank.toString(),
    })),
    diff: { code: rec.diff.code.toString(), comment: rec.diff.comment.toString(), blank: rec.diff.blank.toString() },
    displayRoundingNotes: rec.displayRoundingNotes.map((n) => ({
      lineClass: n.lineClass,
      displayedSum: hundredthsToNumber(n.displayedSumHundredths),
      total: n.total,
      diff: hundredthsToNumber(n.diffHundredths),
    })),
  };
  return JSON.stringify(doc, null, 2) + "\n";
}

export function writeReconciliation(runDir: string, runId: string, rec: Reconciliation): void {
  writeNewFile(runDir, "result/reconciliation.json", renderReconciliationJson(runId, rec));
}
