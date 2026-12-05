// 候補の単位が 50 を超える呼び出し：受け口 Hook.go へ 51 個の関数が流れ込む。
export class Station {
  go(): void {}
}

type Hook = { go: () => void };

/** Station.go（本体のあるメソッド）への今までの辺は、上限に当たっても残る。 */
export function dispatch(x: Station | Hook): void {
  x.go();
}

export function h00(): void {}
export function h01(): void {}
export function h02(): void {}
export function h03(): void {}
export function h04(): void {}
export function h05(): void {}
export function h06(): void {}
export function h07(): void {}
export function h08(): void {}
export function h09(): void {}
export function h10(): void {}
export function h11(): void {}
export function h12(): void {}
export function h13(): void {}
export function h14(): void {}
export function h15(): void {}
export function h16(): void {}
export function h17(): void {}
export function h18(): void {}
export function h19(): void {}
export function h20(): void {}
export function h21(): void {}
export function h22(): void {}
export function h23(): void {}
export function h24(): void {}
export function h25(): void {}
export function h26(): void {}
export function h27(): void {}
export function h28(): void {}
export function h29(): void {}
export function h30(): void {}
export function h31(): void {}
export function h32(): void {}
export function h33(): void {}
export function h34(): void {}
export function h35(): void {}
export function h36(): void {}
export function h37(): void {}
export function h38(): void {}
export function h39(): void {}
export function h40(): void {}
export function h41(): void {}
export function h42(): void {}
export function h43(): void {}
export function h44(): void {}
export function h45(): void {}
export function h46(): void {}
export function h47(): void {}
export function h48(): void {}
export function h49(): void {}
export function h50(): void {}

export function fanOut(): void {
  dispatch({ go: h00 });
  dispatch({ go: h01 });
  dispatch({ go: h02 });
  dispatch({ go: h03 });
  dispatch({ go: h04 });
  dispatch({ go: h05 });
  dispatch({ go: h06 });
  dispatch({ go: h07 });
  dispatch({ go: h08 });
  dispatch({ go: h09 });
  dispatch({ go: h10 });
  dispatch({ go: h11 });
  dispatch({ go: h12 });
  dispatch({ go: h13 });
  dispatch({ go: h14 });
  dispatch({ go: h15 });
  dispatch({ go: h16 });
  dispatch({ go: h17 });
  dispatch({ go: h18 });
  dispatch({ go: h19 });
  dispatch({ go: h20 });
  dispatch({ go: h21 });
  dispatch({ go: h22 });
  dispatch({ go: h23 });
  dispatch({ go: h24 });
  dispatch({ go: h25 });
  dispatch({ go: h26 });
  dispatch({ go: h27 });
  dispatch({ go: h28 });
  dispatch({ go: h29 });
  dispatch({ go: h30 });
  dispatch({ go: h31 });
  dispatch({ go: h32 });
  dispatch({ go: h33 });
  dispatch({ go: h34 });
  dispatch({ go: h35 });
  dispatch({ go: h36 });
  dispatch({ go: h37 });
  dispatch({ go: h38 });
  dispatch({ go: h39 });
  dispatch({ go: h40 });
  dispatch({ go: h41 });
  dispatch({ go: h42 });
  dispatch({ go: h43 });
  dispatch({ go: h44 });
  dispatch({ go: h45 });
  dispatch({ go: h46 });
  dispatch({ go: h47 });
  dispatch({ go: h48 });
  dispatch({ go: h49 });
  dispatch({ go: h50 });
}
