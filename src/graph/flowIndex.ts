import path from "node:path";
import ts from "typescript";
import { nodeKey } from "../measure/units.ts";
import type { AnalysisContext } from "./callGraph.ts";

/**
 * 値の流れと継承の索引（BR1.8・BR1.9）。
 *
 * 除外していないソースのファイル（.d.ts と外部の依存は入れない）の全体を 1 度だけ走査し、
 * - 流れ込む場所の索引：受け口の鍵（宣言のノードの相対パスと位置。記号そのものは使わない）→ 流れ込む値の式の一覧
 * - 継承の索引：クラスかインターフェースの宣言の鍵 → それを祖先に持つソースのクラスの一覧（推移的）
 * を作る。受け口の宣言は、対象のファイルか除外したファイル（どちらもプロジェクトのソース）にあるものだけを鍵にする。
 */

/** 受け口へ流れ込む 1 つの値。 */
export interface FlowValue {
  /** 値の式（オブジェクトのリテラルのメソッド・省略記法のプロパティは、その節）。 */
  node: ts.Node;
  /** JSX の展開の属性・オブジェクトの展開から流れ込むときの、展開の値のメンバーの名前。 */
  memberName?: string;
  /** 値のある相対パスと位置（決まった順に並べるため。BR1.7）。 */
  relativePath: string;
  pos: number;
  /**
   * 配列の分割代入の要素へ流れ込む、分割される値（いちばん外側の初期値の式）であること（BR1.3）。
   * この値は外部の印が付くかどうかだけで評価し、ソースの候補へはたどらない（レビューの R-10 の案）。
   */
  arrayElement?: true;
}

/** 配列の分割代入の要素と、分割される値の式（索引を作り終えてから足すかを決める）。 */
interface PendingArrayElement {
  element: ts.BindingElement;
  source: ts.Expression;
  relativePath: string;
  sf: ts.SourceFile;
}

type ClassLike = ts.ClassDeclaration | ts.ClassExpression;

/** 値の流れのたどりの上限（BR1.6）。 */
export const FLOW_MAX_VIA = 5;
export const FLOW_MAX_RETURN = 3;
export const FLOW_MAX_CANDIDATES = 50;

/** 値をそのまま返す既知の包み（React. を付けたものを含む）。最初の引数の値をそのまま見る（BR1.2）。 */
export const KNOWN_WRAPPERS: ReadonlySet<string> = new Set(["useCallback", "memo", "forwardRef"]);

/** 値の流れのたどりの結果。 */
export interface FlowResult {
  /** 候補の実装（関数の式・アロー関数・本体のある関数やメソッドの宣言・クラス）。 */
  candidates: Set<ts.Node>;
  /**
   * 外部の出どころがあったか（BR1.1・BR1.2・BR1.5）。ソースの外で宣言された関数の呼び出しの結果、
   * ソースの外で宣言された値とそのプロパティ、除外したファイルの値。外部の出どころはそこで止まり、先へはたどらない。
   */
  external: boolean;
  /** 本当に不明な出どころがあったか（any・リテラル・宣言のない記号・型チェッカーの失敗など。外部の出どころは入れない）。 */
  unknown: boolean;
  /** 上限に当たったか。 */
  limit: boolean;
}

/** 受け口を指しうる宣言（値の参照から先へたどる）。 */
function isSlotDeclaration(d: ts.Node): boolean {
  return (
    ts.isParameter(d) ||
    ts.isBindingElement(d) ||
    ts.isVariableDeclaration(d) ||
    ts.isPropertyDeclaration(d) ||
    ts.isPropertySignature(d) ||
    ts.isMethodSignature(d) ||
    ts.isPropertyAssignment(d) ||
    ts.isShorthandPropertyAssignment(d)
  );
}

function normalizeFileName(fileName: string): string {
  return path.resolve(fileName).split(path.sep).join("/");
}

export function stripExpression(e: ts.Expression): ts.Expression {
  let x = e;
  while (ts.isParenthesizedExpression(x) || ts.isNonNullExpression(x) || ts.isAsExpression(x) || ts.isSatisfiesExpression(x) || ts.isTypeAssertionExpression(x)) {
    x = x.expression;
  }
  return x;
}

/** プロパティの名前の文（計算した名前は undefined）。 */
export function propertyNameText(name: ts.PropertyName | ts.BindingName | undefined): string | undefined {
  if (!name) return undefined;
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) {
    return name.text;
  }
  return undefined;
}

/** 関数のように本体を持てる節（戻り値の受け口の鍵になる）。 */
export function isFunctionLikeWithBody(n: ts.Node): n is ts.FunctionLikeDeclaration & { body: ts.Node } {
  return (
    (ts.isFunctionDeclaration(n) ||
      ts.isFunctionExpression(n) ||
      ts.isArrowFunction(n) ||
      ts.isMethodDeclaration(n) ||
      ts.isConstructorDeclaration(n) ||
      ts.isGetAccessorDeclaration(n) ||
      ts.isSetAccessorDeclaration(n)) &&
    n.body !== undefined
  );
}

const ASSIGNMENT_OPERATORS = new Set<ts.SyntaxKind>([
  ts.SyntaxKind.EqualsToken,
  ts.SyntaxKind.QuestionQuestionEqualsToken,
  ts.SyntaxKind.BarBarEqualsToken,
  ts.SyntaxKind.AmpersandAmpersandEqualsToken,
]);

export class FlowIndex {
  /** 受け口の鍵 → 流れ込む値（相対パス・位置の順）。 */
  readonly flowsBySlot = new Map<string, FlowValue[]>();
  /** 型の宣言の鍵 → それを祖先に持つソースのクラス（相対パス・位置の順）。 */
  readonly descendantsByType = new Map<string, ClassLike[]>();
  readonly ctx: AnalysisContext;
  /** 上限に当たらなかった受け口からのたどりの結果（残りの段数に依らないので使い回す。BR1.9）。 */
  private readonly traceCache = new Map<string, FlowResult>();
  /** 配列の分割代入の要素（すべてのファイルを走査してから、ほかの流れ込みがないものだけを足す）。 */
  private readonly pendingArrayElements: PendingArrayElement[] = [];

  private constructor(ctx: AnalysisContext) {
    this.ctx = ctx;
  }

  /** 索引を作る（呼び出しのグラフを作る前に 1 度だけ。BR1.9）。 */
  static build(ctx: AnalysisContext): FlowIndex {
    const index = new FlowIndex(ctx);
    for (const { relativePath, sourceFile } of ctx.sourceFiles) index.indexFile(relativePath, sourceFile);
    index.addArrayElements();
    for (const list of index.flowsBySlot.values()) {
      list.sort((a, b) => (a.relativePath < b.relativePath ? -1 : a.relativePath > b.relativePath ? 1 : a.pos - b.pos) || compareMember(a, b));
    }
    return index;
  }

  /** プロジェクトのソース（対象のファイルか除外したファイル）なら相対パス。 */
  projectRelativePath(sf: ts.SourceFile): string | undefined {
    const key = normalizeFileName(sf.fileName);
    return this.ctx.relativeByFileName.get(key) ?? this.ctx.excludedRelativeByFileName.get(key);
  }

  /** 対象のファイル（除外していないソース）の相対パス。 */
  targetRelativePath(sf: ts.SourceFile): string | undefined {
    return this.ctx.relativeByFileName.get(normalizeFileName(sf.fileName));
  }

  /** 宣言がソース（計測の対象の、.d.ts でないファイル）にあるか（BR1.1）。 */
  isSourceDeclaration(decl: ts.Node): boolean {
    const sf = decl.getSourceFile();
    return !sf.isDeclarationFile && this.targetRelativePath(sf) !== undefined;
  }

  /** 宣言が --exclude で外したファイル（.d.ts でないもの）にあるか。 */
  isExcludedDeclaration(decl: ts.Node): boolean {
    const sf = decl.getSourceFile();
    return !sf.isDeclarationFile && this.ctx.excludedRelativeByFileName.has(normalizeFileName(sf.fileName));
  }

  /** 宣言がプロジェクトのソースの外（外部の依存・.d.ts の型など）にあるか。 */
  isOutsideDeclaration(decl: ts.Node): boolean {
    return this.slotKey(decl) === undefined;
  }

  /**
   * 除外したファイルの変数・プロパティで、どの受け口にも流れ込みがないか（BR1.1、レビューの R-11 の案）。
   * 流れ込みがあれば今までどおりたどり、ないときだけ外部の印を付けるために使う。
   */
  excludedWithoutFlows(decl: ts.Node, keys: readonly string[]): boolean {
    return this.isExcludedDeclaration(decl) && keys.every((k) => (this.flowsBySlot.get(k)?.length ?? 0) === 0);
  }

  /**
   * 呼び出し先の式の宣言がすべてソースの外か除外したファイルにあるか（BR1.2）。
   * 呼び出し先の型が any か、宣言がなければ外部とはしない（不明）。
   */
  isExternalCallee(callee: ts.Expression): boolean {
    const nameNode = ts.isIdentifier(callee) ? callee : ts.isPropertyAccessExpression(callee) ? callee.name : undefined;
    if (!nameNode) return false;
    if ((this.ctx.checker.getTypeAtLocation(callee).flags & ts.TypeFlags.Any) !== 0) return false;
    let s = this.ctx.checker.getSymbolAtLocation(nameNode);
    if (s && (s.flags & ts.SymbolFlags.Alias) !== 0) s = this.ctx.checker.getAliasedSymbol(s);
    const decls = s?.declarations ?? [];
    return decls.length > 0 && decls.every((d) => !this.isSourceDeclaration(d));
  }

  /**
   * 式が外部の出どころか（BR1.3・BR1.4 の分割される値に使う）。外部の関数の呼び出しの結果か、
   * 宣言がすべてソースの外か除外したファイルにある値（とそのプロパティ）なら true。
   * ソースの関数の呼び出し・既知の包み・any・リテラルなどは false（ソースの候補へはたどらない）。
   */
  isExternalOrigin(e0: ts.Expression): boolean {
    const checker = this.ctx.checker;
    const e = stripExpression(e0);
    if (ts.isCallExpression(e)) {
      const callee = stripExpression(e.expression);
      if (isKnownWrapperCallee(callee) || this.sourceFunctionOf(callee)) return false;
      return this.isExternalCallee(callee);
    }
    if (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e)) {
      if ((checker.getTypeAtLocation(e).flags & ts.TypeFlags.Any) !== 0) return false;
      let s = checker.getSymbolAtLocation(ts.isPropertyAccessExpression(e) ? e.name : e);
      if (s && (s.flags & ts.SymbolFlags.Alias) !== 0) s = checker.getAliasedSymbol(s);
      const decls = s?.declarations ?? [];
      return decls.length > 0 && decls.every((d) => !this.isSourceDeclaration(d));
    }
    return false;
  }

  /** 宣言のノードの鍵。プロジェクトのソースの外（外部の依存・.d.ts の型など）なら undefined。 */
  slotKey(decl: ts.Node): string | undefined {
    const sf = decl.getSourceFile();
    if (sf.isDeclarationFile) return undefined;
    const rel = this.projectRelativePath(sf);
    return rel === undefined ? undefined : nodeKey(rel, decl);
  }

  /** 型の、名前の同じメンバーの宣言（ユニオンは各型から集める）。 */
  memberDeclarations(type: ts.Type | undefined, name: string): ts.Declaration[] {
    if (!type) return [];
    const out: ts.Declaration[] = [];
    const types = type.isUnion() ? type.types : [type];
    for (const t of types) {
      const p = t.getProperty(name);
      for (const d of p?.declarations ?? []) if (!out.includes(d)) out.push(d);
    }
    return out;
  }

  /**
   * 宣言の受け口の鍵（BR1.8）。分割代入の要素は、分割される値の型の同じ名前のメンバーの宣言も受け口にする
   * （ジェネリクスや合成された型のメンバーも、もとの宣言を指すので同じ鍵にそろう）。
   * external は、受け口にプロジェクトの外の宣言（外部の依存の型のメンバーなど）が含まれること。
   */
  slotKeysOf(decl: ts.Node): { keys: string[]; external: boolean } {
    const keys: string[] = [];
    let external = false;
    const push = (d: ts.Node): void => {
      const k = this.slotKey(d);
      if (k === undefined) external = true;
      else if (!keys.includes(k)) keys.push(k);
    };
    push(decl);
    if (ts.isBindingElement(decl) && ts.isObjectBindingPattern(decl.parent)) {
      const name = propertyNameText(decl.propertyName ?? decl.name);
      if (name !== undefined) {
        const t = this.ctx.checker.getTypeAtLocation(decl.parent);
        const members = this.memberDeclarations(t, name);
        for (const m of members) push(m);
        // 外部の呼び出しの結果のメンバーで宣言が見つからないもの（`const { t } = useTranslation()` の t）は外部の印（BR1.4）。
        // ほかの流れ込み（既定値・代入）があるときは、今までどおりたどる。
        if (members.length === 0 && !external && keys.every((k) => (this.flowsBySlot.get(k)?.length ?? 0) === 0)) {
          const source = outermostInitializer(decl);
          if (source && this.isExternalOrigin(source)) external = true;
        }
      }
    }
    return { keys, external };
  }

  /**
   * 受け口の集合から値の流れをたどる（BR1.2）。受け口ごとに経由 0・戻り値 0 から幅優先でたどり、結果の和を取る。
   * 上限に当たらなかった受け口の結果は使い回す（BR1.9）。
   */
  traceSlots(keys: readonly string[]): FlowResult {
    const out: FlowResult = { candidates: new Set(), external: false, unknown: false, limit: false };
    for (const k of keys) {
      const r = this.traceOne(k);
      for (const c of r.candidates) out.candidates.add(c);
      out.external ||= r.external;
      out.unknown ||= r.unknown;
      out.limit ||= r.limit;
    }
    return out;
  }

  private traceOne(start: string): FlowResult {
    const cached = this.traceCache.get(start);
    if (cached) return cached;
    // 使い回す中身には external も含める（BR1.5）。
    const result: FlowResult = { candidates: new Set(), external: false, unknown: false, limit: false };
    // 受け口ごとに、見た段数の組（経由・戻り値）の一覧。どの組にも負ける組では見直さない。
    const seen = new Map<string, [number, number][]>();
    const queue: [string, number, number][] = [];
    const enqueue = (key: string, via: number, ret: number): void => {
      const list = seen.get(key) ?? [];
      if (list.some(([v, r]) => v <= via && r <= ret)) return;
      list.push([via, ret]);
      seen.set(key, list);
      queue.push([key, via, ret]);
    };
    enqueue(start, 0, 0);
    for (let head = 0; head < queue.length; head++) {
      const [key, via, ret] = queue[head]!;
      for (const v of this.flowsBySlot.get(key) ?? []) {
        try {
          this.evaluateValue(v, via, ret, result, enqueue);
        } catch {
          // 型チェッカーの例外は出どころ不明とする（推測で辺を作らない。FR1.6）。
          result.unknown = true;
        }
      }
    }
    if (!result.limit) this.traceCache.set(start, result);
    return result;
  }

  private evaluateValue(v: FlowValue, via: number, ret: number, res: FlowResult, enqueue: Enqueue): void {
    const checker = this.ctx.checker;
    if (v.arrayElement) {
      // 配列の分割代入の要素：分割される値が外部なら外部の印（BR1.3）。それ以外は候補へたどらず、何も足さない。
      // 前の版はこの要素に流れ込みを持たなかったので、何も足さなければ前の版と同じ結果（単独なら NO_VALUE_FLOW）になる。
      // 不明の印を足すと、ほかの候補と混ざったときに前の版になかった PARTIAL_FLOW が増え、未解決と外部の和が変わる。
      if (ts.isExpression(v.node) && this.isExternalOrigin(v.node)) res.external = true;
      return;
    }
    if (v.memberName !== undefined) {
      // 展開の値のメンバー：そのメンバーへのプロパティのアクセスとして見る。
      const t = checker.getTypeAtLocation(v.node);
      const decls = (t.flags & ts.TypeFlags.Any) !== 0 ? [] : this.memberDeclarations(t, v.memberName);
      if (decls.length === 0) res.unknown = true;
      else this.evaluateDeclarations(decls, via, ret, res, enqueue);
      return;
    }
    const n = v.node;
    if (ts.isShorthandPropertyAssignment(n)) {
      this.evaluateSymbol(checker.getShorthandAssignmentValueSymbol(n), via, ret, res, enqueue);
    } else if (ts.isMethodDeclaration(n)) {
      if (n.body) res.candidates.add(n);
      else res.unknown = true;
    } else if (ts.isSpreadElement(n)) {
      res.unknown = true;
    } else if (ts.isExpression(n)) {
      this.evaluateExpression(n, via, ret, res, enqueue);
    } else {
      res.unknown = true;
    }
  }

  private evaluateExpression(e0: ts.Expression, via: number, ret: number, res: FlowResult, enqueue: Enqueue): void {
    const checker = this.ctx.checker;
    const e = stripExpression(e0);
    if (ts.isArrowFunction(e) || ts.isFunctionExpression(e) || ts.isClassExpression(e)) {
      res.candidates.add(e);
    } else if (ts.isIdentifier(e) || ts.isPropertyAccessExpression(e)) {
      // 型が any の値は出どころ不明。
      if ((checker.getTypeAtLocation(e).flags & ts.TypeFlags.Any) !== 0) {
        res.unknown = true;
        return;
      }
      this.evaluateSymbol(checker.getSymbolAtLocation(ts.isPropertyAccessExpression(e) ? e.name : e), via, ret, res, enqueue);
    } else if (ts.isCallExpression(e)) {
      const callee = stripExpression(e.expression);
      if (isKnownWrapperCallee(callee)) {
        // 値をそのまま返す既知の包み：最初の引数の値をそのまま見る（段数は足さない）。
        const first = e.arguments[0];
        if (first && !ts.isSpreadElement(first)) this.evaluateExpression(first, via, ret, res, enqueue);
        else res.unknown = true;
        return;
      }
      const fn = this.sourceFunctionOf(callee);
      const key = fn ? this.slotKey(fn) : undefined;
      if (key === undefined) {
        // 呼び出し先の宣言がすべてソースの外か除外したファイルなら、戻り値は外部（BR1.2）。それ以外は不明。
        if (this.isExternalCallee(callee)) res.external = true;
        else res.unknown = true;
      } else if (ret + 1 > FLOW_MAX_RETURN) res.limit = true;
      else enqueue(key, via, ret + 1);
    } else if (ts.isConditionalExpression(e)) {
      this.evaluateExpression(e.whenTrue, via, ret, res, enqueue);
      this.evaluateExpression(e.whenFalse, via, ret, res, enqueue);
    } else if (
      ts.isBinaryExpression(e) &&
      (e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken ||
        e.operatorToken.kind === ts.SyntaxKind.BarBarToken ||
        e.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken)
    ) {
      this.evaluateExpression(e.left, via, ret, res, enqueue);
      this.evaluateExpression(e.right, via, ret, res, enqueue);
    } else {
      // リテラル・そのほかの式は出どころ不明（外部の値は識別子・プロパティのアクセスとして上で分ける）。
      res.unknown = true;
    }
  }

  private evaluateSymbol(symbol: ts.Symbol | undefined, via: number, ret: number, res: FlowResult, enqueue: Enqueue): void {
    let s = symbol;
    if (s && (s.flags & ts.SymbolFlags.Alias) !== 0) s = this.ctx.checker.getAliasedSymbol(s);
    const decls = s?.declarations ?? [];
    if (decls.length === 0) {
      res.unknown = true;
      return;
    }
    this.evaluateDeclarations(decls, via, ret, res, enqueue);
  }

  /**
   * 宣言から出どころの種類を決める（BR1.1）。ソースの宣言は今までどおりたどり、本体のある実装は候補にする。
   * 除外したファイルの本体のある実装も今までどおり候補にする（単位にならないので外部の候補として数える）。
   * ソースの外の宣言と、除外したファイルの本体のない宣言は、今までの「不明」に代えて外部の印を付ける。
   * 除外したファイルの変数・プロパティは、流れ込みがあれば今までどおりたどり、ないときだけ外部の印を付ける（R-11）。
   */
  private evaluateDeclarations(decls: readonly ts.Node[], via: number, ret: number, res: FlowResult, enqueue: Enqueue): void {
    const hasBody = decls.some((d) => isFunctionLikeWithBody(d));
    for (const d of decls) {
      const inProject = this.projectRelativePath(d.getSourceFile()) !== undefined && !d.getSourceFile().isDeclarationFile;
      // ソースの宣言で出どころが決まらないときは不明、ソースの外か除外したファイルの宣言なら外部。
      const notTraceable = (): void => {
        if (this.isSourceDeclaration(d)) res.unknown = true;
        else res.external = true;
      };
      if (isFunctionLikeWithBody(d)) {
        if (inProject) res.candidates.add(d);
        else res.external = true;
      } else if (ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d)) {
        // 本体のないオーバーロードのシグネチャは、同じ記号の実装に任せる。ソースの abstract などは出どころ不明。
        if (!hasBody) notTraceable();
      } else if (ts.isClassDeclaration(d)) {
        if (inProject) res.candidates.add(d);
        else res.external = true;
      } else if (isSlotDeclaration(d)) {
        const { keys, external } = this.slotKeysOf(d);
        // 受け口にソースの外の宣言（外部の依存の型のメンバーなど）が含まれれば外部の印。
        if (external) res.external = true;
        if (this.excludedWithoutFlows(d, keys)) res.external = true;
        for (const k of keys) {
          if (via + 1 > FLOW_MAX_VIA) res.limit = true;
          else enqueue(k, via + 1, ret);
        }
      } else {
        notTraceable();
      }
    }
  }

  /** 呼び出し先の式が指すソース（除外していないファイル）の関数。戻り値の受け口の鍵になる。 */
  private sourceFunctionOf(callee: ts.Expression): ts.Node | undefined {
    const nameNode = ts.isIdentifier(callee) ? callee : ts.isPropertyAccessExpression(callee) ? callee.name : undefined;
    if (!nameNode) return undefined;
    let s = this.ctx.checker.getSymbolAtLocation(nameNode);
    if (s && (s.flags & ts.SymbolFlags.Alias) !== 0) s = this.ctx.checker.getAliasedSymbol(s);
    for (const d of s?.declarations ?? []) {
      if (this.targetRelativePath(d.getSourceFile()) === undefined) continue;
      if ((ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d)) && d.body) return d;
      if (ts.isVariableDeclaration(d) && d.initializer) {
        let init = stripExpression(d.initializer);
        while (ts.isCallExpression(init) && isKnownWrapperCallee(stripExpression(init.expression)) && init.arguments[0]) {
          init = stripExpression(init.arguments[0]);
        }
        if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) return init;
      }
    }
    return undefined;
  }

  /**
   * 継承で集めた実装（BR1.3）。member を持つ型（クラスかインターフェース）を祖先に持つソースのクラスごとに、
   * 同じ名前のメンバーを型チェッカーで求め（受け継いだものを含む）、本体のある実装を返す。同じ実装は 1 つにまとめる。
   */
  implementationsOf(member: ts.Declaration): ts.Node[] {
    const parent = member.parent;
    if (!(ts.isClassDeclaration(parent) || ts.isClassExpression(parent) || ts.isInterfaceDeclaration(parent))) return [];
    const name = propertyNameText((member as ts.NamedDeclaration).name as ts.PropertyName | undefined);
    const key = this.slotKey(parent);
    if (name === undefined || key === undefined) return [];
    const out: ts.Node[] = [];
    for (const cls of this.descendantsByType.get(key) ?? []) {
      const type = this.instanceTypeOf(cls);
      for (const d of type?.getProperty(name)?.declarations ?? []) {
        let impl: ts.Node | undefined;
        if (ts.isMethodDeclaration(d) && d.body && !hasStatic(d)) impl = d;
        else if (ts.isPropertyDeclaration(d) && d.initializer && !hasStatic(d)) {
          const init = stripExpression(d.initializer);
          if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) impl = init;
        }
        if (impl && !out.includes(impl)) out.push(impl);
      }
    }
    return out;
  }

  /** ソースのクラスを祖先に持つクラスがあるか（上書きの確かめを省くため）。 */
  hasDescendants(typeDecl: ts.Node): boolean {
    const key = this.slotKey(typeDecl);
    return key !== undefined && (this.descendantsByType.get(key)?.length ?? 0) > 0;
  }

  private instanceTypeOf(cls: ClassLike): ts.Type | undefined {
    const checker = this.ctx.checker;
    if (cls.name) {
      const s = checker.getSymbolAtLocation(cls.name);
      if (s) return checker.getDeclaredTypeOfSymbol(s);
    }
    return checker.getTypeAtLocation(cls).getConstructSignatures()[0]?.getReturnType();
  }

  private add(slotDecl: ts.Node, value: ts.Node, relativePath: string, sf: ts.SourceFile, memberName?: string): void {
    const key = this.slotKey(slotDecl);
    if (key === undefined) return;
    let list = this.flowsBySlot.get(key);
    if (!list) this.flowsBySlot.set(key, (list = []));
    const v: FlowValue = { node: value, relativePath, pos: value.getStart(sf) };
    if (memberName !== undefined) v.memberName = memberName;
    list.push(v);
  }

  private addToSymbol(symbol: ts.Symbol | undefined, value: ts.Node, relativePath: string, sf: ts.SourceFile): void {
    for (const d of symbol?.declarations ?? []) this.add(d, value, relativePath, sf);
  }

  /** 展開（JSX の {...x}、オブジェクトの {...x}）の各メンバーを、受け側の型の同じ名前のメンバーへ流し込む。 */
  private addSpread(receiver: ts.Type | undefined, spread: ts.Expression, relativePath: string, sf: ts.SourceFile): void {
    if (!receiver) return;
    const checker = this.ctx.checker;
    const st = checker.getTypeAtLocation(spread);
    if ((st.flags & ts.TypeFlags.Any) !== 0) return;
    for (const p of st.getProperties()) {
      for (const d of this.memberDeclarations(receiver, p.name)) this.add(d, spread, relativePath, sf, p.name);
    }
  }

  private indexFile(relativePath: string, sf: ts.SourceFile): void {
    const checker = this.ctx.checker;
    const visit = (node: ts.Node): void => {
      try {
        this.indexNode(node, relativePath, sf, checker);
      } catch {
        // 型チェッカーの例外はその節の流れ込みだけをあきらめる（推測で流れを作らない。FR1.6）。
      }
      ts.forEachChild(node, visit);
    };
    ts.forEachChild(sf, visit);
  }

  private indexNode(node: ts.Node, rel: string, sf: ts.SourceFile, checker: ts.TypeChecker): void {
    // 実引数から仮引数へ（rest の仮引数には、その位置から後のすべて。展開の実引数は出どころ不明として流す）。
    if ((ts.isCallExpression(node) && node.expression.kind !== ts.SyntaxKind.ImportKeyword) || ts.isNewExpression(node)) {
      const args = node.arguments ?? ts.factory.createNodeArray<ts.Expression>();
      if (args.length > 0) {
        const sig = checker.getResolvedSignature(node);
        const decl = sig?.declaration;
        if (decl && !ts.isJSDocSignature(decl)) {
          for (const params of this.parameterLists(decl)) this.indexArguments(args, params, rel, sf);
        }
      }
      // 型の注釈のない分割代入の仮引数は受け口の型から結ぶので、ここでは数えない。
    } else if (ts.isJsxAttribute(node)) {
      // JSX の属性から props のメンバーへ。
      const init = node.initializer;
      const value = init === undefined ? undefined : ts.isJsxExpression(init) ? init.expression : init;
      const name = ts.isIdentifier(node.name) ? node.name.text : undefined;
      if (value && name !== undefined) {
        const props = checker.getContextualType(node.parent);
        for (const d of this.memberDeclarations(props, name)) this.add(d, value, rel, sf);
      }
    } else if (ts.isJsxSpreadAttribute(node)) {
      this.addSpread(checker.getContextualType(node.parent), node.expression, rel, sf);
    } else if (ts.isObjectLiteralExpression(node)) {
      // オブジェクトのリテラルのプロパティから、文脈の型の同じ名前のメンバーへ。
      const ctype = checker.getContextualType(node);
      for (const p of node.properties) {
        if (ts.isSpreadAssignment(p)) {
          this.addSpread(ctype, p.expression, rel, sf);
          continue;
        }
        const name = propertyNameText(p.name);
        if (name === undefined) continue;
        const value = ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) || ts.isMethodDeclaration(p) ? p : undefined;
        if (!value) continue;
        for (const d of this.memberDeclarations(ctype, name)) this.add(d, value, rel, sf);
        // `obj.name` の参照を、そのプロパティの値へたどれるようにする（プロパティの宣言そのものも受け口にする）。
        if (!ts.isMethodDeclaration(p)) this.add(p, value, rel, sf);
      }
    } else if (ts.isVariableDeclaration(node)) {
      // 変数の初期値。
      if (node.initializer && ts.isIdentifier(node.name)) this.add(node, node.initializer, rel, sf);
      // 配列の分割代入の要素（入れ子を含む）は、いちばん外側の初期値の式を流れ込む値の候補にする（BR1.3）。
      if (node.initializer && ts.isArrayBindingPattern(node.name)) this.collectArrayElements(node.name, node.initializer, rel, sf);
    } else if (ts.isBindingElement(node) || ts.isParameter(node)) {
      // 分割代入の要素・仮引数の既定の値。
      if (node.initializer && ts.isIdentifier(node.name)) this.add(node, node.initializer, rel, sf);
    } else if (ts.isPropertyDeclaration(node)) {
      // クラスのプロパティの初期値。
      if (node.initializer) this.add(node, node.initializer, rel, sf);
    } else if (ts.isBinaryExpression(node) && ASSIGNMENT_OPERATORS.has(node.operatorToken.kind)) {
      // 変数への代入、`this.x = v` などのプロパティへの代入。
      const left = stripExpression(node.left);
      if (ts.isIdentifier(left)) this.addToSymbol(checker.getSymbolAtLocation(left), node.right, rel, sf);
      else if (ts.isPropertyAccessExpression(left)) this.addToSymbol(checker.getSymbolAtLocation(left.name), node.right, rel, sf);
    } else if (ts.isReturnStatement(node)) {
      // return の値から、その関数の戻り値の受け口へ。
      if (node.expression) {
        const fn = ts.findAncestor(node.parent, (a) => ts.isFunctionLike(a));
        if (fn && isFunctionLikeWithBody(fn)) this.add(fn, node.expression, rel, sf);
      }
    } else if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) {
      // アロー関数の式の本体は、そのまま戻り値。
      this.add(node, node.body, rel, sf);
    }

    // 継承の索引：クラスの祖先（extends・implements・インターフェースの extends）を推移的にたどる。
    if (ts.isClassDeclaration(node) || ts.isClassExpression(node)) this.indexClass(node);
  }

  /** 配列の分割代入の要素を集める（入れ子の配列の要素を含む。残余要素とオブジェクトの分割代入の要素は集めない）。 */
  private collectArrayElements(pattern: ts.ArrayBindingPattern, source: ts.Expression, relativePath: string, sf: ts.SourceFile): void {
    for (const el of pattern.elements) {
      if (!ts.isBindingElement(el)) continue; // 穴（`[, b]` の空き）
      if (ts.isArrayBindingPattern(el.name)) {
        this.collectArrayElements(el.name, source, relativePath, sf);
      } else if (ts.isIdentifier(el.name) && !el.dotDotDotToken) {
        // 残余要素は今までどおり流れ込みを持たない（不明と同じく辺を作らない）。
        this.pendingArrayElements.push({ element: el, source, relativePath, sf });
      }
    }
  }

  /**
   * すべてのファイルを走査した後で、配列の分割代入の要素へ分割される値を足す（BR1.3）。
   * その要素にほかの流れ込み（既定値・代入）があれば足さず、今の扱いのままにする（レビューの R-09 の案）。
   * 前の版で候補だけから辺を作っていた呼び出しに外部の印が加わると、未解決と外部の和が変わるため。
   */
  private addArrayElements(): void {
    for (const p of this.pendingArrayElements) {
      const key = this.slotKey(p.element);
      if (key === undefined || (this.flowsBySlot.get(key)?.length ?? 0) > 0) continue;
      const v: FlowValue = { node: p.source, relativePath: p.relativePath, pos: p.source.getStart(p.sf), arrayElement: true };
      this.flowsBySlot.set(key, [v]);
    }
    this.pendingArrayElements.length = 0;
  }

  /** 呼び出し先の宣言の仮引数の並び。本体のないオーバーロードなら、本体のある実装の並びも加える。 */
  private parameterLists(decl: ts.SignatureDeclaration): ts.NodeArray<ts.ParameterDeclaration>[] {
    const lists = [decl.parameters];
    if ((ts.isFunctionDeclaration(decl) || ts.isMethodDeclaration(decl)) && decl.body === undefined && decl.name) {
      const sym = this.ctx.checker.getSymbolAtLocation(decl.name);
      for (const d of sym?.declarations ?? []) {
        if ((ts.isFunctionDeclaration(d) || ts.isMethodDeclaration(d)) && d.body !== undefined) lists.push(d.parameters);
      }
    }
    return lists;
  }

  private indexArguments(args: ts.NodeArray<ts.Expression>, params: ts.NodeArray<ts.ParameterDeclaration>, rel: string, sf: ts.SourceFile): void {
    if (params.length === 0) return;
    const last = params.length - 1;
    const restIndex = params[last]!.dotDotDotToken ? last : -1;
    args.forEach((arg, i) => {
      if (ts.isSpreadElement(arg)) {
        // 展開の実引数は、その位置から後のすべての仮引数へ、出どころ不明の値として流す。
        for (let j = Math.min(i, last); j <= last; j++) this.add(params[j]!, arg, rel, sf);
        return;
      }
      const target = i <= last ? params[i]! : restIndex >= 0 ? params[restIndex]! : undefined;
      if (target && ts.isIdentifier(target.name)) this.add(target, arg, rel, sf);
    });
  }

  private indexClass(cls: ClassLike): void {
    const checker = this.ctx.checker;
    const seen = new Set<ts.Node>();
    const walk = (decl: ClassLike | ts.InterfaceDeclaration): void => {
      for (const clause of decl.heritageClauses ?? []) {
        for (const t of clause.types) {
          let sym = checker.getSymbolAtLocation(t.expression);
          if (sym && (sym.flags & ts.SymbolFlags.Alias) !== 0) sym = checker.getAliasedSymbol(sym);
          for (const d of sym?.declarations ?? []) {
            if (!(ts.isClassDeclaration(d) || ts.isClassExpression(d) || ts.isInterfaceDeclaration(d)) || seen.has(d)) continue;
            const key = this.slotKey(d);
            // 外部の依存の型（React.Component など）からは先へたどらない。
            if (key === undefined) continue;
            seen.add(d);
            let list = this.descendantsByType.get(key);
            if (!list) this.descendantsByType.set(key, (list = []));
            list.push(cls);
            walk(d);
          }
        }
      }
    };
    walk(cls);
  }
}

type Enqueue = (key: string, via: number, ret: number) => void;

function hasStatic(n: ts.Node): boolean {
  return ts.canHaveModifiers(n) && (ts.getModifiers(n) ?? []).some((m) => m.kind === ts.SyntaxKind.StaticKeyword);
}

/** 既知の包み（useCallback・memo・forwardRef、React. を付けたもの）の呼び出し先か。 */
export function isKnownWrapperCallee(callee: ts.Expression): boolean {
  if (ts.isIdentifier(callee)) return KNOWN_WRAPPERS.has(callee.text);
  return (
    ts.isPropertyAccessExpression(callee) &&
    ts.isIdentifier(callee.expression) &&
    callee.expression.text === "React" &&
    KNOWN_WRAPPERS.has(callee.name.text)
  );
}

/** 分割代入の要素の、いちばん外側の初期値の式（変数の宣言のもの。仮引数などは undefined）。 */
function outermostInitializer(element: ts.BindingElement): ts.Expression | undefined {
  let pattern: ts.Node = element.parent;
  while (ts.isBindingElement(pattern.parent)) pattern = pattern.parent.parent;
  const owner = pattern.parent;
  return ts.isVariableDeclaration(owner) ? owner.initializer : undefined;
}

function compareMember(a: FlowValue, b: FlowValue): number {
  const x = a.memberName ?? "";
  const y = b.memberName ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
}
