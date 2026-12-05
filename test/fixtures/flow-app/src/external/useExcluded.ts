// 除外したファイルにある値を呼ぶ。
import { onExcluded } from "./excluded/extHandlers";

export function runExcluded(): void {
  onExcluded();
}
