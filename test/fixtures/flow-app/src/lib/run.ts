import { cancelOrder, logClick, saveOrder } from "../handlers";

/** 引数の関数を呼ぶ。 */
export function runTwice(task: () => void): void {
  task();
}

export function useRun(): void {
  runTwice(logClick);
}

/** 変数の関数を呼ぶ（条件の式の両方の値が候補）。 */
export function pickHandler(flag: boolean): void {
  const handler = flag ? saveOrder : cancelOrder;
  handler();
}
