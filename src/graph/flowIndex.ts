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
}

type ClassLike = ts.ClassDeclaration | ts.ClassExpression;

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

  private constructor(ctx: AnalysisContext) {
    this.ctx = ctx;
  }

  /** 索引を作る（呼び出しのグラフを作る前に 1 度だけ。BR1.9）。 */
  static build(ctx: AnalysisContext): FlowIndex {
    const index = new FlowIndex(ctx);
    for (const { relativePath, sourceFile } of ctx.sourceFiles) index.indexFile(relativePath, sourceFile);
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

function compareMember(a: FlowValue, b: FlowValue): number {
  const x = a.memberName ?? "";
  const y = b.memberName ?? "";
  return x < y ? -1 : x > y ? 1 : 0;
}
