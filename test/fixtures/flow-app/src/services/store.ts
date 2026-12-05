// インターフェースの実装：オブジェクトのリテラル（値の流れ）と implements（継承）。
export interface Store {
  load(): string;
}

export function createMemoryStore(): Store {
  return {
    load() {
      return "memory";
    },
  };
}

export function readAll(store: Store): string {
  return store.load();
}
