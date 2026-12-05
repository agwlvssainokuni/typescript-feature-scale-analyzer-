// 表示の書式をそろえる共通の関数。

const YEN = "円";

/** 金額を「1,000 円」の形にする。 */
export function formatAmount(amount: number): string {
  return `${amount.toLocaleString("ja-JP")} ${YEN}`;
}

/** 名前の前後の空白を除く。 */
export function formatName(name: string): string {
  return name.trim();
}

/** 名前の並べ替え。代入でだけ参照されるので、数えない。 */
export function compareName(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
