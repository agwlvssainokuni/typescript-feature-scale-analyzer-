import { InputError } from "../core/errors.ts";
import type { InputIssue } from "../core/errors.ts";
import { sanitize } from "../core/display.ts";

/** --exclude で指定した除外の glob の 1 つ（確かめ済み）。 */
export interface ExcludePattern {
  /** 利用者が書いたままのパターン。 */
  text: string;
  /** パスの全体に当てる正規表現（大文字と小文字を区別する）。 */
  regex: RegExp;
}

/** パターンごとの、当たったファイルの数（書いた順）。 */
export interface ExcludeMatch {
  pattern: string;
  matchedFileCount: number;
}

export interface ExcludeResult {
  /** 除外に当たった相対パス。 */
  excluded: Set<string>;
  /** 書いた順。 */
  matches: ExcludeMatch[];
}

const FIX_GLOB =
  "対象ルートからの相対パス（/ 区切り）の glob を書いてください。使えるのは **（0 個以上のディレクトリ。段の全体として書く）・*（/ を含まない 0 文字以上）・?（/ 以外の 1 文字）です（例：e2e/**、src/**/testing/**、vite.config.ts）。";

/** パターンの書き方の誤り（BR2.1）。誤りがなければ undefined。 */
function validateGlob(text: string): string | undefined {
  if (text === "") return "除外のパターンが空です";
  const bad = [...text].find((c) => "[]{}\\".includes(c));
  if (bad !== undefined) return `除外のパターンに使えない文字 ${bad} があります：${text}`;
  if (text.startsWith("/")) return `除外のパターンが / で始まっています（対象ルートからの相対パスで書きます）：${text}`;
  const segments = text.split("/");
  if (segments.some((s) => s === "")) return `除外のパターンに空の段があります（// や末尾の / は書けません）：${text}`;
  if (segments.some((s) => s === "." || s === "..")) return `除外のパターンに ./ や ../ の段があります：${text}`;
  if (segments.some((s) => s !== "**" && s.includes("**"))) return `除外のパターンで ** が段の一部になっています（** は段の全体として書きます）：${text}`;
  return undefined;
}

function escapeRegex(ch: string): string {
  return /[.*+?^${}()|[\]\\/]/.test(ch) ? `\\${ch}` : ch;
}

/** 1 つの段（** でないもの）の正規表現。 */
function segmentRegex(segment: string): string {
  let out = "";
  for (const ch of segment) {
    if (ch === "*") out += "[^/]*";
    else if (ch === "?") out += "[^/]";
    else out += escapeRegex(ch);
  }
  return out;
}

/**
 * glob を正規表現にする（BR2.2）。** は 0 個以上の段、* は / を含まない 0 文字以上、? は / 以外の 1 文字、
 * ほかはその文字。パスの全体に当て、大文字と小文字を区別する。書き方は確かめ済みであること。
 */
export function compileGlob(pattern: string): RegExp {
  const segments = pattern.split("/");
  const last = segments.length - 1;
  let re = "";
  let prevGlobstar = false;
  segments.forEach((seg, i) => {
    if (seg === "**") {
      if (i === last) {
        // 末尾の **：前の段の後に 0 個以上の段（先頭か、前も ** ならどんな並びでもよい）。
        re += i === 0 || prevGlobstar ? ".*" : "(?:/.*)?";
      } else {
        // 先頭か途中の **：次の段の前に 0 個以上の「段 /」。
        re += i === 0 || prevGlobstar ? "(?:.*/)?" : "/(?:.*/)?";
      }
      prevGlobstar = true;
      return;
    }
    if (i > 0 && !prevGlobstar) re += "/";
    re += segmentRegex(seg);
    prevGlobstar = false;
  });
  return new RegExp(`^${re}$`, "s");
}

/** --exclude の値を確かめて正規表現にする。誤りはすべて集めて入力の誤り（終了コード 1）にする（BR2.1）。 */
export function parseExcludePatterns(texts: readonly string[]): ExcludePattern[] {
  const issues: InputIssue[] = [];
  const patterns: ExcludePattern[] = [];
  for (const text of texts) {
    const reason = validateGlob(text);
    if (reason !== undefined) {
      issues.push({ reason, item: "--exclude", fix: FIX_GLOB });
      continue;
    }
    patterns.push({ text, regex: compileGlob(text) });
  }
  if (issues.length > 0) throw new InputError(issues);
  return patterns;
}

/** 相対パスの一覧に除外を当てる。どれかのパターンに当たれば除外（BR2.2）。パターンごとの当たった数も返す（BR2.4）。 */
export function applyExcludes(relativePaths: readonly string[], patterns: readonly ExcludePattern[]): ExcludeResult {
  const excluded = new Set<string>();
  const matches: ExcludeMatch[] = patterns.map((p) => ({ pattern: p.text, matchedFileCount: 0 }));
  for (const rel of relativePaths) {
    patterns.forEach((p, i) => {
      if (p.regex.test(rel)) {
        matches[i]!.matchedFileCount += 1;
        excluded.add(rel);
      }
    });
  }
  return { excluded, matches };
}

/** 当たらなかったパターンの警告の文（標準エラーと report.md で同じ文を使う）。 */
export function unmatchedWarning(pattern: string): string {
  return `除外のパターン ${sanitize(pattern)} に当たるファイルがありません（綴りの誤りの疑いがあります。解析は続けます）`;
}
