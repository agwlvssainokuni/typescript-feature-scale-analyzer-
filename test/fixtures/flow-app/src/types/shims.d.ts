// 型の宣言のファイル（計測の対象にしない）。依存を入れずに react と外部の値の型を表す。
declare module "react" {
  export function useCallback<T>(fn: T, deps: readonly unknown[]): T;
  export function memo<T>(component: T): T;
}

// 外部のライブラリの値（出どころ不明の例）。
declare module "ext-lib" {
  export const ext: { close(): void };
}

declare namespace JSX {
  interface Element {}
  interface IntrinsicElements {
    [name: string]: any;
  }
}
