import { deepTarget, logClick } from "../handlers";

// 使い回しの区別。受け口 t2 は、遠い呼び出し（p から 4 段目で届き、その先の 2 段で上限を超える）と、
// 近い呼び出し（t2 から直に始まり、2 段で候補に届く）の両方から届く。

// 組 1：遠い呼び出しが先（ファイルの中の位置の順に解析する）。
const t0 = deepTarget;
const t1 = t0;
const t2 = t1;
const q1 = t2;
const q2 = q1;
const q3 = q2;
const p = q3;

export function callFar(): void {
  p();
}

export function callNear(): void {
  t2();
}

// 組 2：近い呼び出しが先。
const w0 = logClick;
const w1 = w0;
const w2 = w1;
const z1 = w2;
const z2 = z1;
const z3 = z2;
const y = z3;

export function callNear2(): void {
  w2();
}

export function callFar2(): void {
  y();
}
