import { sanitize } from "../core/display.ts";
import { compareUnresolved } from "../graph/callGraph.ts";
import type { UnresolvedCall, UnresolvedReason } from "../graph/callGraph.ts";
import { UNRESOLVED_JSON_PATH } from "./reportMarkdown.ts";
import { writeNewFile } from "./runDirectory.ts";

/** `result/unresolved.json` の 1 件（BR2.2）。キーの順は reason・path・line・column・caller・expression。 */
export interface UnresolvedFileEntry {
  reason: UnresolvedReason;
  /** 対象ルートからの相対パス（/ 区切り、加工しない）。 */
  path: string;
  line: number;
  column: number;
  /** 呼び出し元の単位のシグネチャ（加工しない）。 */
  caller: string;
  /** sanitize の加工（200 コードポイントで切って …、制御文字を \uXXXX）だけをした式。Markdown 用の置き換えはしない。 */
  expression: string;
}

/**
 * `result/unresolved.json` の中身（BR2.2）。未解決の全件を JSON の配列にする。
 * 並べ方は相対パス・行・列・式（加工後）・理由・呼び出し元の全順序で、report.md の一覧と同じ。
 * 2 つの空白の字下げ、末尾に改行。0 件でも `[]` を書く。
 */
export function renderUnresolvedJson(unresolved: readonly UnresolvedCall[]): string {
  const entries: UnresolvedFileEntry[] = [...unresolved].sort(compareUnresolved).map((u) => ({
    reason: u.reason,
    path: u.relativePath,
    line: u.line,
    column: u.column,
    caller: u.callerSignature,
    expression: sanitize(u.expression),
  }));
  return JSON.stringify(entries, null, 2) + "\n";
}

/** 実行のディレクトリに `result/unresolved.json` を書く。書けなければ例外を投げる（呼び出し側で内部エラーにする）。 */
export function writeUnresolvedJson(runDir: string, unresolved: readonly UnresolvedCall[]): void {
  writeNewFile(runDir, UNRESOLVED_JSON_PATH, renderUnresolvedJson(unresolved));
}
