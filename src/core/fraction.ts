import { InternalError } from "./errors.ts";

function gcd(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x;
}

/**
 * 正確な値の分数。分子と分母を bigint で持ち、作るたびに既約にする。
 * 分母は常に正。分母 0 は内部エラー。浮動小数点は使わない。
 */
export class Fraction {
  readonly num: bigint;
  readonly den: bigint;

  static readonly ZERO = new Fraction(0n, 1n);
  static readonly ONE = new Fraction(1n, 1n);

  constructor(num: bigint, den: bigint = 1n) {
    if (den === 0n) throw new InternalError("fraction with zero denominator");
    if (den < 0n) {
      num = -num;
      den = -den;
    }
    const g = gcd(num, den);
    this.num = g === 0n ? 0n : num / g;
    this.den = g === 0n ? 1n : den / g;
  }

  static of(n: number | bigint, d: number | bigint = 1n): Fraction {
    return new Fraction(BigInt(n), BigInt(d));
  }

  add(o: Fraction): Fraction {
    return new Fraction(this.num * o.den + o.num * this.den, this.den * o.den);
  }

  sub(o: Fraction): Fraction {
    return new Fraction(this.num * o.den - o.num * this.den, this.den * o.den);
  }

  mul(o: Fraction): Fraction {
    return new Fraction(this.num * o.num, this.den * o.den);
  }

  div(o: Fraction): Fraction {
    if (o.num === 0n) throw new InternalError("fraction division by zero");
    return new Fraction(this.num * o.den, this.den * o.num);
  }

  isZero(): boolean {
    return this.num === 0n;
  }

  equals(o: Fraction): boolean {
    return this.num === o.num && this.den === o.den;
  }

  /** `分子/分母`、整数なら分子だけ（例：`10/3`・`5`）。 */
  toString(): string {
    return this.den === 1n ? this.num.toString() : `${this.num}/${this.den}`;
  }
}

/** code・comment・blank の 3 つの分数の組。 */
export interface FractionTriple {
  code: Fraction;
  comment: Fraction;
  blank: Fraction;
}

export function zeroTriple(): FractionTriple {
  return { code: Fraction.ZERO, comment: Fraction.ZERO, blank: Fraction.ZERO };
}

export function addTriple(a: FractionTriple, b: FractionTriple): FractionTriple {
  return { code: a.code.add(b.code), comment: a.comment.add(b.comment), blank: a.blank.add(b.blank) };
}

export function isZeroTriple(t: FractionTriple): boolean {
  return t.code.isZero() && t.comment.isZero() && t.blank.isZero();
}
