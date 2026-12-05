import { deepTarget } from "../handlers";

// 6 段の連鎖：受け口 Job.run から v5 → v4 → … → v0 と経由が 6 段になり、上限（5 段）に当たる。
export class Runner {
  run(): void {}
}

type Job = { run: () => void };

const v0 = deepTarget;
const v1 = v0;
const v2 = v1;
const v3 = v2;
const v4 = v3;
const v5 = v4;

/** Runner.run（本体のあるメソッド）への今までの辺は、上限に当たっても残る。 */
export function start(x: Runner | Job): void {
  x.run();
}

export function kick(): void {
  start({ run: v5 });
}
