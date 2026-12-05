// 型の宣言のファイル（計測の対象にしない）。依存を入れずに react と外部の値の型を表す。
declare module "react" {
  export function useCallback<T>(fn: T, deps: readonly unknown[]): T;
  export function memo<T>(component: T): T;
  // 配列を返す外部のフック（配列の分割代入の要素が外部の出どころになる例）。
  export function useState<T>(initial?: T): [T, (value: T) => void];
}

// 関数を返す外部のフック（呼び出しの結果が外部の出どころになる例）。
declare module "react-router" {
  export function useNavigate(): (to: string) => void;
}

// 外部のライブラリの値（外部の値と、そのメソッドの例）。
declare module "ext-lib" {
  export const ext: { close(): void };
  // 入れ子の配列を返す外部の関数（入れ子の配列の分割代入の例）。
  export function useNested(): [[() => void]];
}

// ソースの宣言とまとまるインターフェース（同じ記号にソースの宣言と外の宣言が混ざる例）。
interface MixedHooks {
  fire(): void;
}

declare namespace JSX {
  interface Element {}
  interface IntrinsicElements {
    [name: string]: any;
  }
}
