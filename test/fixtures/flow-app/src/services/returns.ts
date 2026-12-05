import { deepTarget } from "../handlers";

// 戻り値の 4 段の連鎖：受け口 Task.run へ流れ込む値 r4() から r3() → r2() → r1() と戻り値を 4 段たどり、上限（3 段）に当たる。
export class Worker {
  run(): void {}
}

type Task = { run: () => void };

function r1() {
  return deepTarget;
}

function r2() {
  return r1();
}

function r3() {
  return r2();
}

function r4() {
  return r3();
}

/** Worker.run（本体のあるメソッド）への今までの辺は、上限に当たっても残る。 */
export function launch(x: Worker | Task): void {
  x.run();
}

export function fire(): void {
  launch({ run: r4() });
}
