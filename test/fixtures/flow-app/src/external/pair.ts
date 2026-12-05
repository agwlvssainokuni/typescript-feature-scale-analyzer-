// ソースのフックの配列の戻り値と、既定値のある配列の要素。
import { useState } from "react";
import { cancelOrder, logClick, saveOrder } from "../handlers";

export function usePair(): [() => void, () => void] {
  return [saveOrder, cancelOrder];
}

export function usePairFirst(): void {
  const [first] = usePair();
  first();
}

export function useWithDefault(): void {
  const [cb = logClick] = useState<(() => void) | undefined>();
  cb();
}
