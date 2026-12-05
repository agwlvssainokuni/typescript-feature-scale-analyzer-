import ts from "typescript";
import { compareStrings } from "../scan/project.ts";
import { lineOfPosition } from "../measure/lines.ts";
import { nodeKey } from "../measure/units.ts";
import type { Unit } from "../measure/units.ts";
import { Resolver, expressionText, isIntrinsicTag } from "./callGraph.ts";
import type { AnalysisContext } from "./callGraph.ts";

/** 読み取ったルート（path のないレイアウトのルートは含めない）。 */
export interface RouteEntry {
  /** 親のパスとつないで正規化したパス。 */
  path: string;
  relativePath: string;
  line: number;
  /** element の要素のタグの文（表示用）。 */
  elementTag: string | undefined;
  /** element のタグが指す単位。当たらなければ undefined。 */
  elementUnit: Unit | undefined;
  /** element のタグの宣言が --exclude で外したファイルにあれば、その相対パス（起点の誤りに使う。BR2.5）。 */
  elementExcludedFile?: string;
}

export interface RouteTable {
  /** パス・相対パス・行の順。 */
  routes: RouteEntry[];
  /** ルートの定義の element の JSX の節の鍵。呼び出し箇所に数えない（FR4.6）。 */
  excludedNodeKeys: Set<string>;
}

const ROUTER_FACTORIES = new Set(["createBrowserRouter", "createHashRouter", "createMemoryRouter"]);

/** 先頭の `/` を 1 つにし、末尾の `/` を除く（ルートは `/`）。続いた `/` も 1 つにする。 */
export function normalizeRoutePath(p: string): string {
  const collapsed = ("/" + p).replace(/\/+/g, "/");
  return collapsed.length > 1 && collapsed.endsWith("/") ? collapsed.slice(0, -1) : collapsed;
}

export function joinRoutePath(parent: string, child: string): string {
  return normalizeRoutePath(`${parent}/${child}`);
}

function stripParens(e: ts.Expression): ts.Expression {
  let x = e;
  while (ts.isParenthesizedExpression(x)) x = x.expression;
  return x;
}

function propertyName(name: ts.PropertyName): string | undefined {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  return undefined;
}

function calleeName(e: ts.Expression): string | undefined {
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return undefined;
}

function jsxTagName(e: ts.JsxElement | ts.JsxSelfClosingElement): ts.JsxTagNameExpression {
  return ts.isJsxElement(e) ? e.openingElement.tagName : e.tagName;
}

function tagText(tag: ts.JsxTagNameExpression): string | undefined {
  if (ts.isIdentifier(tag)) return tag.text;
  if (ts.isPropertyAccessExpression(tag)) return tag.name.text;
  return undefined;
}

/** 対象のファイルから React Router のルート定義を読み取る（FR5.1）。 */
export function readRoutes(ctx: AnalysisContext): RouteTable {
  const resolver = new Resolver(ctx);
  const routes: RouteEntry[] = [];
  const excludedNodeKeys = new Set<string>();

  for (const { relativePath, sourceFile: sf, measurement } of ctx.sourceFiles) {
    const lines = measurement.profile.lines;

    const addRoute = (routePath: string, at: ts.Node, element: ts.Expression | undefined): void => {
      let elementTag: string | undefined;
      let elementUnit: Unit | undefined;
      let elementExcludedFile: string | undefined;
      if (element && (ts.isJsxElement(element) || ts.isJsxSelfClosingElement(element))) {
        const tag = jsxTagName(element);
        elementTag = expressionText(tag, sf);
        if (!isIntrinsicTag(tag)) {
          const r = resolver.resolveCallee(tag, "JSX");
          if (r.kind === "UNIT") elementUnit = r.unit;
          else elementExcludedFile = resolver.excludedFileOf(tag);
        }
      }
      const entry: RouteEntry = { path: routePath, relativePath, line: lineOfPosition(lines, at.getStart(sf)), elementTag, elementUnit };
      if (elementExcludedFile !== undefined) entry.elementExcludedFile = elementExcludedFile;
      routes.push(entry);
    };

    const excludeElement = (element: ts.Expression | undefined): ts.Expression | undefined => {
      if (!element) return undefined;
      const e = stripParens(element);
      excludedNodeKeys.add(nodeKey(relativePath, e));
      return e;
    };

    // オブジェクトの配列の書き方。
    const readObjectRoutes = (array: ts.ArrayLiteralExpression, parent: string): void => {
      for (const item of array.elements) {
        const obj = stripParens(item);
        if (!ts.isObjectLiteralExpression(obj)) continue;
        let routePath: string | undefined;
        let index = false;
        let element: ts.Expression | undefined;
        let children: ts.ArrayLiteralExpression | undefined;
        for (const prop of obj.properties) {
          if (!ts.isPropertyAssignment(prop)) continue;
          const name = propertyName(prop.name);
          const value = stripParens(prop.initializer);
          if (name === "path" && ts.isStringLiteralLike(value)) routePath = value.text;
          else if (name === "index" && value.kind === ts.SyntaxKind.TrueKeyword) index = true;
          else if (name === "element") element = excludeElement(prop.initializer);
          else if (name === "children" && ts.isArrayLiteralExpression(value)) children = value;
        }
        // index のルートは親のパスを受け継ぐ。根（親が ""）でも "/" になるよう正規化する（指摘 R-01）。
        const own = index ? normalizeRoutePath(parent) : routePath !== undefined ? joinRoutePath(parent, routePath) : undefined;
        if (own !== undefined) addRoute(own, obj, element);
        if (children) readObjectRoutes(children, own ?? parent);
      }
    };

    // JSX の書き方：<Routes> の中の <Route>。
    const attr = (e: ts.JsxElement | ts.JsxSelfClosingElement, name: string): ts.JsxAttribute | undefined => {
      const attrs = ts.isJsxElement(e) ? e.openingElement.attributes : e.attributes;
      for (const a of attrs.properties) {
        if (ts.isJsxAttribute(a) && ts.isIdentifier(a.name) && a.name.text === name) return a;
      }
      return undefined;
    };
    const readJsxRoutes = (children: ts.NodeArray<ts.JsxChild>, parent: string): void => {
      for (const child of children) {
        if (!ts.isJsxElement(child) && !ts.isJsxSelfClosingElement(child)) continue;
        if (tagText(jsxTagName(child)) !== "Route") continue;
        let routePath: string | undefined;
        const pathAttr = attr(child, "path");
        const init = pathAttr?.initializer;
        if (init && ts.isStringLiteral(init)) routePath = init.text;
        else if (init && ts.isJsxExpression(init) && init.expression && ts.isStringLiteralLike(init.expression)) routePath = init.expression.text;
        const indexAttr = attr(child, "index");
        const index =
          indexAttr !== undefined &&
          (indexAttr.initializer === undefined ||
            (ts.isJsxExpression(indexAttr.initializer) && indexAttr.initializer.expression?.kind === ts.SyntaxKind.TrueKeyword));
        const elInit = attr(child, "element")?.initializer;
        const element = elInit && ts.isJsxExpression(elInit) && elInit.expression ? excludeElement(elInit.expression) : undefined;
        // index のルートは親のパスを受け継ぐ。根（親が ""）でも "/" になるよう正規化する（指摘 R-01）。
        const own = index ? normalizeRoutePath(parent) : routePath !== undefined ? joinRoutePath(parent, routePath) : undefined;
        if (own !== undefined) addRoute(own, child, element);
        if (ts.isJsxElement(child)) readJsxRoutes(child.children, own ?? parent);
      }
    };

    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node)) {
        const name = calleeName(node.expression);
        const first = node.arguments[0] ? stripParens(node.arguments[0]) : undefined;
        if (name && ROUTER_FACTORIES.has(name) && first && ts.isArrayLiteralExpression(first)) readObjectRoutes(first, "");
      } else if (ts.isJsxElement(node) && tagText(node.openingElement.tagName) === "Routes") {
        readJsxRoutes(node.children, "");
      }
      ts.forEachChild(node, visit);
    };
    ts.forEachChild(sf, visit);
  }

  routes.sort((a, b) => compareStrings(a.path, b.path) || compareStrings(a.relativePath, b.relativePath) || a.line - b.line);
  return { routes, excludedNodeKeys };
}
