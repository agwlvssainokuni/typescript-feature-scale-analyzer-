import { ALLOCATION_MODE, BUCKETS } from "../allocation/allocate.ts";
import type { AllocationResult, Bucket, Reconciliation } from "../allocation/allocate.ts";
import { displayValue, formatHundredths, sanitize, tableCell } from "../core/display.ts";
import type { FractionTriple } from "../core/fraction.ts";
import { UNRESOLVED_REASONS } from "../graph/callGraph.ts";
import type { UnresolvedCall, UnresolvedReason } from "../graph/callGraph.ts";
import { FLOW_MAX_CANDIDATES, FLOW_MAX_RETURN, FLOW_MAX_VIA } from "../graph/flowIndex.ts";
import { describeWarning } from "../reach/reach.ts";
import type { EntryPointWarning } from "../reach/reach.ts";
import { formatStartedAt, writeNewFile } from "./runDirectory.ts";
import { unmatchedWarning } from "../scan/exclude.ts";
import type { ExcludeMatch } from "../scan/exclude.ts";

export const TOOL_VERSION = "0.1.0";
export const MAX_UNRESOLVED_PER_REASON = 50;
/** 未解決の全件のファイルの、実行のディレクトリからの相対パス（BR2.2）。 */
export const UNRESOLVED_JSON_PATH = "result/unresolved.json";

export interface ReportModel {
  runId: string;
  startedAt: Date;
  /** featureId から説明へ。 */
  descriptions: ReadonlyMap<string, string | undefined>;
  allocation: AllocationResult;
  reconciliation: Reconciliation;
  unresolved: readonly UnresolvedCall[];
  /** 相対パスの辞書順。 */
  unparsedFiles: readonly { relativePath: string; reason: string }[];
  warnings: readonly EntryPointWarning[];
  externalCallCount: number;
  /** --exclude のパターンと当たったファイルの数（書いた順）。指定がなければ空（BR2.6）。 */
  excludes?: readonly ExcludeMatch[];
}

const BUCKET_LABEL: Record<Bucket, string> = {
  UNREACHED: "未到達（UNREACHED）",
  UNATTRIBUTED: "未帰属（UNATTRIBUTED）",
  UNPARSED: "解析不可（UNPARSED）",
};

/** 実装へ広げたことで加わった理由の説明（要確認の節で、理由の見出しの下に書く）。 */
const REASON_NOTES: Partial<Record<UnresolvedReason, string>> = {
  NO_VALUE_FLOW: "呼び出し先（引数・変数・プロパティ・型のメンバーなど）へ関数の値が流れ込む場所が、ソースの中に見つからないか、出どころがすべてたどれなかった呼び出しです。辺は作っていません。",
  PARTIAL_FLOW: "見つかった候補の単位への辺は作りました（到達に入っています）。ただし流れ込む値の一部の出どころがたどれなかったので、ほかの呼び出し先がある可能性があります。",
  FLOW_LIMIT: `値の流れのたどりが上限（経由 ${FLOW_MAX_VIA} 段・戻り値 ${FLOW_MAX_RETURN} 段・候補 ${FLOW_MAX_CANDIDATES} 件）に当たった呼び出しです。広げた候補への辺は作らず、今までの辺だけを残しました。`,
};

const LINE_ROWS = [
  ["code", "code"],
  ["comment", "comment"],
  ["blank", "blank"],
] as const;

/** Markdown のコードの範囲。中のバッククォートより長い並びで囲む（中では \ のエスケープが効かないため）。 */
function codeSpan(text: string): string {
  const longest = Math.max(0, ...(text.match(/`+/g) ?? []).map((s) => s.length));
  const fence = "`".repeat(longest + 1);
  return longest === 0 ? `${fence}${text}${fence}` : `${fence} ${text} ${fence}`;
}

function row(cells: readonly (string | number)[]): string {
  return `| ${cells.join(" | ")} |`;
}

function header(cells: readonly string[], align: readonly ("l" | "r")[]): string[] {
  return [row(cells), row(align.map((a) => (a === "r" ? "---:" : "---")))];
}

/** `report.md` の中身（日本語、UTF-8、LF）。実行 ID と開始時刻の行だけが実行ごとに変わる。 */
export function renderReport(m: ReportModel): string {
  const out: string[] = [];
  const rec = m.reconciliation;
  const push = (...lines: string[]): void => {
    out.push(...lines);
  };

  push("# 機能別のコード規模", "");
  push(`- 実行 ID：${m.runId}`);
  push(`- ツールの版：${TOOL_VERSION}`);
  push(`- 開始時刻（UTC）：${formatStartedAt(m.startedAt)}`);
  push(`- 按分方式：${ALLOCATION_MODE}`);
  push(`- 診断：未解決の呼び出し ${m.unresolved.length} 件、解析不可のファイル ${m.unparsedFiles.length} 件`, "");

  // 1. 総量の整合
  push("## 1. 総量の整合", "");
  push("code・comment・blank のそれぞれで「各機能の合計 ＋ 未到達・未帰属・解析不可の枠 ＝ 全体総量」を、丸める前の正確な分数で確かめます。差がすべて 0 なら OK です。", "");
  push(...header(["行の種類", "全体総量", "行き先の合計", "差", "判定"], ["l", "r", "r", "r", "l"]));
  for (const [key, label] of LINE_ROWS) {
    const d = rec.diff[key];
    push(row([label, rec.grandTotals[key], displayValue(rec.targetsTotal[key]), d.toString(), d.isZero() ? "OK" : "NG"]));
  }
  push("", `総合の判定：${rec.status}`, "");
  if (rec.status === "NG") {
    push("### 行き先ごとの合計（正確な値）", "");
    push(...header(["行き先", "code", "comment", "blank"], ["l", "r", "r", "r"]));
    for (const t of rec.sumOfTargets) {
      const name = t.target === "FEATURE" ? tableCell(t.featureId) : t.bucket!;
      push(row([name, t.total.code.toString(), t.total.comment.toString(), t.total.blank.toString()]));
    }
    push("");
  }
  if (rec.displayRoundingNotes.length > 0) {
    push("表示の値は小数第 2 位で四捨五入しているため、表示の値の和が全体総量と違う行の種類があります（整合の判定には正確な値を使っています）。", "");
    push(...header(["行の種類", "表示上の合計", "全体総量", "差"], ["l", "r", "r", "r"]));
    for (const n of rec.displayRoundingNotes) {
      push(row([n.lineClass, formatHundredths(n.displayedSumHundredths), n.total, formatHundredths(n.diffHundredths)]));
    }
    push("");
  }

  // 2. 機能別の規模
  push("## 2. 機能別の規模", "");
  push(
    "機能ごとの規模と内訳です。直接到達はその機能だけが到達した単位の行、按分で受け取った分は複数の機能が到達した単位の行の等分と単位の外の行の比率の分、暗黙の紐づけはこの版では常に 0 です。表の値は小数第 2 位で四捨五入した表示の値です。",
    "",
  );
  if (m.allocation.features.length === 0) {
    push("機能はありません。", "");
  } else {
    push(
      ...header(
        ["機能", "説明", "code", "comment", "blank", "直接到達（code）", "按分で受け取った分（code）", "暗黙の紐づけ（code）", "到達した単位"],
        ["l", "l", "r", "r", "r", "r", "r", "r", "r"],
      ),
    );
    for (const f of m.allocation.features) {
      push(
        row([
          tableCell(f.featureId),
          tableCell(m.descriptions.get(f.featureId) ?? ""),
          displayValue(f.total.code),
          displayValue(f.total.comment),
          displayValue(f.total.blank),
          displayValue(f.direct.code),
          displayValue(f.allocated.code),
          displayValue(f.implicit.code),
          f.reachedUnitCount,
        ]),
      );
    }
    push("", "### 内訳（正確な値）", "");
    push("各行で「直接到達 ＋ 按分で受け取った分 ＋ 暗黙の紐づけ ＝ 規模」が成り立ちます。", "");
    push(...header(["機能", "行の種類", "規模", "直接到達", "按分で受け取った分", "暗黙の紐づけ"], ["l", "l", "r", "r", "r", "r"]));
    for (const f of m.allocation.features) {
      for (const [key, label] of LINE_ROWS) {
        push(row([tableCell(f.featureId), label, f.total[key].toString(), f.direct[key].toString(), f.allocated[key].toString(), f.implicit[key].toString()]));
      }
    }
    push("");
  }

  // 3. 未到達・未帰属・解析不可の枠
  push("## 3. 未到達・未帰属・解析不可の枠", "");
  push("未到達はどの機能も到達しない単位の行とその比率の分の単位の外の行、未帰属はファイル末尾のコメント・空行などどの単位にも単位の外のコードにも属さない行、解析不可は構文解析できなかったファイルのすべての行です。", "");
  push(...header(["枠", "code", "comment", "blank", "code（正確な値）", "comment（正確な値）", "blank（正確な値）"], ["l", "r", "r", "r", "r", "r", "r"]));
  for (const b of BUCKETS) {
    const t: FractionTriple = m.allocation.buckets[b];
    push(row([BUCKET_LABEL[b], displayValue(t.code), displayValue(t.comment), displayValue(t.blank), t.code.toString(), t.comment.toString(), t.blank.toString()]));
  }
  push("");

  // 4. 要確認
  push("## 4. 要確認", "");
  push("### 未解決の呼び出し", "");
  if (m.unresolved.length === 0) {
    push("未解決の呼び出しはありません。", "");
  } else {
    push(...header(["理由", "件数"], ["l", "r"]));
    for (const reason of UNRESOLVED_REASONS) {
      const n = m.unresolved.filter((u) => u.reason === reason).length;
      if (n > 0) push(row([reason, n]));
    }
    push("");
    for (const reason of UNRESOLVED_REASONS) {
      const list = m.unresolved.filter((u) => u.reason === reason);
      if (list.length === 0) continue;
      push(`#### ${reason}（${list.length} 件）`, "");
      const note = REASON_NOTES[reason];
      if (note !== undefined) push(note, "");
      push(...header(["ファイル", "行", "呼び出し元", "式"], ["l", "r", "l", "l"]));
      for (const u of list.slice(0, MAX_UNRESOLVED_PER_REASON)) {
        push(row([tableCell(u.relativePath), u.line, tableCell(u.callerSignature), tableCell(u.expression)]));
      }
      push("");
      if (list.length > MAX_UNRESOLVED_PER_REASON) {
        // 全件は result/unresolved.json に、同じ並び（相対パス・行・列・式・理由・呼び出し元）で書く（BR2.4）。
        push(`ほかに ${list.length - MAX_UNRESOLVED_PER_REASON} 件あります（全件は ${UNRESOLVED_JSON_PATH}）。`, "");
      }
    }
  }
  push("### 解析できなかったファイル", "");
  if (m.unparsedFiles.length === 0) {
    push("解析できなかったファイルはありません。", "");
  } else {
    push(...header(["ファイル", "理由"], ["l", "l"]));
    for (const f of m.unparsedFiles) push(row([tableCell(f.relativePath), tableCell(f.reason)]));
    push("");
  }
  push("### 起点が見つからなかった機能", "");
  if (m.warnings.length === 0) {
    push("起点が見つからなかった機能はありません。", "");
  } else {
    // units の警告があるときだけ列の名前を変える（routes だけの定義では前の版と同じ出力にする。FR1.3）。
    const hasUnitWarning = m.warnings.some((w) => w.reason === "UNIT_NOT_FOUND");
    push(...header(["機能", hasUnitWarning ? "パス・シグネチャ" : "パス", "理由"], ["l", "l", "l"]));
    for (const w of m.warnings) {
      push(row([tableCell(w.featureId), tableCell(w.path), describeWarning(w.reason)]));
    }
    push("");
  }

  // 5. 算出方法
  push("## 5. 算出方法", "");
  push(
    "- 行の分類：各物理行（LF・CRLF・CR で区切る）を、コメントの外に空白でない文字があれば code、コメントの中にだけあれば comment、どちらもなければ blank とします。文字列・テンプレートリテラル・正規表現・JSX のテキストの中の `//` はコメントとみなしません。",
    "- 行の帰属：各行を、単位（名前のある最上位の関数・クラスのメンバー・memo と forwardRef で包んだ関数・既定のエクスポート）の中、単位の外、未帰属のどれか 1 つに振り分けます。コメント行と空行は直後のコードに属し、ファイル末尾のものは未帰属です。",
    "- 呼び出しのグラフ：TypeScript のコンパイラ API の型チェッカーで呼び出し先を決めます（呼び出し・new・JSX の要素・呼び出しの引数と JSX の属性の値にある単位の参照）。ルートの定義の element の JSX は呼び出し箇所に数えず、起点の決定にだけ使います。",
    `- 実装へ広げる：呼び出し先がインターフェース・型のメンバー、引数・分割代入の要素・変数・クラスのプロパティ、abstract のメソッド、子のクラスに上書きのあるメソッドのときは、ソースの中でその場所へ実際に流れ込む関数の値（代入・引数・JSX の属性・戻り値）と、implements・extends の子のクラスの実装を候補にし、それを含む単位へ辺を作ります（上限は経由 ${FLOW_MAX_VIA} 段・戻り値 ${FLOW_MAX_RETURN} 段・候補 ${FLOW_MAX_CANDIDATES} 件）。`,
    "- 継承による広げでは、除外したファイルの中の子のクラスは候補にも外部にも数えない（継承の索引は除外していないファイルのクラスだけから作ります）。",
    `- 按分の方式：${ALLOCATION_MODE}。単位の行は到達した機能の数で等分し、単位の外の行はそのファイルの単位の行が各行き先に入った比率で、行の種類ごとに分けます。値は正確な分数で計算し、表示のときだけ小数第 2 位で四捨五入（HALF_UP）します。`,
    `- 外部の呼び出し（対象のファイルの外の宣言・単位でないもの）：${m.externalCallCount} 件（到達にも未解決にも使いません）`,
  );
  // 除外のパターン（BR2.6）。書いた順に、当たったファイルの数と、当たらないパターンの警告（BR2.4）を並べる。
  const excludes = m.excludes ?? [];
  if (excludes.length === 0) {
    push("- 除外のパターン（--exclude）：なし");
  } else {
    push("- 除外のパターン（--exclude、書いた順）：当たったファイルは計測・到達・按分・全体総量のどれにも入れず、型の解決にだけ使いました。");
    for (const e of excludes) {
      const warn = e.matchedFileCount === 0 ? `（警告：${unmatchedWarning(e.pattern)}）` : "";
      push(`  - ${codeSpan(sanitize(e.pattern))}：${e.matchedFileCount} 件${warn}`);
    }
  }
  push(`- ツールの版：${sanitize(TOOL_VERSION)}`, "");

  return out.join("\n");
}

export function writeReport(runDir: string, model: ReportModel): void {
  writeNewFile(runDir, "report.md", renderReport(model));
}
