import type { Store } from "./store";

/** Store を implements するクラス。 */
export class FileStore implements Store {
  load(): string {
    return "file";
  }
}
