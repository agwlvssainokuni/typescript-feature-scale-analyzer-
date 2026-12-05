import { sanitize } from "./display.ts";

/** 入力の誤りの 1 件。何が（reason）・どこで（file・line・item）・どう直すか（fix）を持つ。 */
export interface InputIssue {
  reason: string;
  file?: string;
  line?: number;
  item?: string;
  fix: string;
}

/** 入力の誤り（終了コード 1）。1 件見つけても止めずに集めた一覧を持つ。 */
export class InputError extends Error {
  readonly issues: readonly InputIssue[];

  constructor(issues: readonly InputIssue[]) {
    super(issues.length > 0 ? issues[0]!.reason : "input error");
    this.name = "InputError";
    this.issues = issues;
  }
}

/** 予期しない内部エラー（終了コード 3）。内部の不変条件の破れに使う。 */
export class InternalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InternalError";
  }
}

export const MAX_DISPLAYED_ISSUES = 20;

/** 入力の誤りを標準エラー向けの文にする。最大 20 件を表示し、残りは件数だけを書く。 */
export function formatInputIssues(issues: readonly InputIssue[]): string {
  const lines: string[] = [];
  for (const issue of issues.slice(0, MAX_DISPLAYED_ISSUES)) {
    lines.push(`入力の誤り：${sanitize(issue.reason)}`);
    if (issue.file !== undefined) lines.push(`  ファイル：${sanitize(issue.file)}`);
    if (issue.line !== undefined) lines.push(`  行：${issue.line}`);
    if (issue.item !== undefined) lines.push(`  項目：${sanitize(issue.item)}`);
    lines.push(`  直し方：${sanitize(issue.fix)}`);
  }
  if (issues.length > MAX_DISPLAYED_ISSUES) {
    lines.push(
      `ほかに ${issues.length - MAX_DISPLAYED_ISSUES} 件の入力の誤りがあります（最初の ${MAX_DISPLAYED_ISSUES} 件を表示しました）。`,
    );
  }
  return lines.join("\n") + "\n";
}
