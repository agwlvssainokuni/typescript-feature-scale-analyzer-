import type { Fraction } from "./fraction.ts";

export const MAX_DISPLAY_CODE_POINTS = 200;

// 見える形（\uXXXX）にする文字：制御文字、行と段落の区切り、双方向の文字の制御。
function needsEscape(cp: number): boolean {
  return (
    cp <= 0x1f ||
    (cp >= 0x7f && cp <= 0x9f) ||
    cp === 0x2028 ||
    cp === 0x2029 ||
    cp === 0x061c ||
    cp === 0x200e ||
    cp === 0x200f ||
    (cp >= 0x202a && cp <= 0x202e) ||
    (cp >= 0x2066 && cp <= 0x2069)
  );
}

/**
 * 信頼できない入力から来た値を表示のために加工する。
 * 200 コードポイントを超えれば切って `…` を付け、そのうえで危ない文字を `\uXXXX` にする。
 */
export function sanitize(value: string | null | undefined): string {
  if (value === null || value === undefined) return "";
  let cps = Array.from(value);
  let truncated = false;
  if (cps.length > MAX_DISPLAY_CODE_POINTS) {
    cps = cps.slice(0, MAX_DISPLAY_CODE_POINTS);
    truncated = true;
  }
  let out = "";
  for (const ch of cps) {
    const cp = ch.codePointAt(0)!;
    out += needsEscape(cp) ? "\\u" + cp.toString(16).toUpperCase().padStart(4, "0") : ch;
  }
  return truncated ? out + "…" : out;
}

/** report.md の表のセルに入れる値。加工したうえで `|` を `\|` に、改行を空白にする。 */
export function tableCell(value: string | null | undefined): string {
  return sanitize(value).replace(/\|/g, "\\|").replace(/\r\n|\r|\n/g, " ");
}

/** 分数を小数第 2 位で HALF_UP に丸め、100 倍した整数で返す（表示の値の和を正確に求めるため）。 */
export function roundHalfUpHundredths(f: Fraction): bigint {
  const negative = f.num < 0n;
  const scaled = (negative ? -f.num : f.num) * 100n;
  let q = scaled / f.den;
  const r = scaled % f.den;
  if (r * 2n >= f.den) q += 1n;
  return negative ? -q : q;
}

/** 100 倍した整数を小数 2 桁の文字列にする（例：333n → "3.33"、-1n → "-0.01"）。 */
export function formatHundredths(h: bigint): string {
  const negative = h < 0n;
  const a = negative ? -h : h;
  const intPart = a / 100n;
  const frac = (a % 100n).toString().padStart(2, "0");
  return `${negative ? "-" : ""}${intPart}.${frac}`;
}

/** 分数を表示の値（小数 2 桁の文字列）にする。 */
export function displayValue(f: Fraction): string {
  return formatHundredths(roundHalfUpHundredths(f));
}
