import { useState } from "react";

/** 2 つの画面が共有するフック。読み込む関数を受け取り、一覧を返す。 */
export function useList<T>(load: () => T[]): T[] {
  const [items] = useState(load);
  return items;
}
