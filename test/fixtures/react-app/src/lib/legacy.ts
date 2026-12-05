/** どこからも呼ばれない古い集計。 */
export function legacyTotal(values: number[]): number {
  let sum = 0;
  for (const v of values) {
    sum += v;
  }
  return sum;
}

// 末尾のコメント：この行と上の空行は、どこにも属さない。
