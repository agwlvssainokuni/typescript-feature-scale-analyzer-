// abstract のメソッドと子の上書き。
export abstract class Shape {
  abstract area(): number;

  describe(): string {
    return String(this.area());
  }
}

export class Square extends Shape {
  area(): number {
    return 4;
  }
}

export class Circle extends Shape {
  area(): number {
    return 3;
  }

  describe(): string {
    return "circle";
  }
}

export function describeAll(s: Shape): string {
  return s.describe();
}
