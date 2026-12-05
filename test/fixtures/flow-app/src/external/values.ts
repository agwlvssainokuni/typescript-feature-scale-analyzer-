// 外部の値のメソッドを変数に入れて呼ぶ。
import { ext } from "ext-lib";

export function closeLater(): void {
  const close = ext.close;
  close();
}
