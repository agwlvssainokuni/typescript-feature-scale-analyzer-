// 宣言が混ざる記号：型の宣言のファイルの MixedHooks に、ソースの宣言をまとめる。
import { saveOrder } from "../handlers";

declare global {
  interface MixedHooks {
    fire(): void;
  }
}

export function fireAll(h: MixedHooks): void {
  h.fire();
}

export function wireMixed(): void {
  fireAll({ fire: saveOrder });
}
