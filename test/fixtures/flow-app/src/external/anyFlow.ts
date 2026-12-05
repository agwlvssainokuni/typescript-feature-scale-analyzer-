// any が出どころの値を呼ぶ。
export function callAny(x: any): void {
  const fn = x;
  fn();
}
