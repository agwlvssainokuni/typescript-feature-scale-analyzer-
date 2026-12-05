import ts from "typescript";
import { InternalError } from "../core/errors.ts";
import { compareStrings } from "../scan/project.ts";
import { addCounts, increment, lineOfPosition, profileFile, zeroCounts } from "./lines.ts";
import type { DecodedSource, FileLineProfile, LineCounts } from "./lines.ts";

/** 行の持ち主になり、到達と按分の単位になる関数。 */
export interface Unit {
  signature: string;
  relativePath: string;
  name: string;
  /** 範囲の始まりと終わりの位置（UTF-16 の位置。呼び出し元を決めるのに使う）。 */
  startPos: number;
  endPos: number;
  /** 範囲の始まりと終わりの行（1 始まり）。 */
  startLine: number;
  endLine: number;
  /** 呼び出し先の宣言をこの単位に結び付けるための、宣言の鍵（nodeKey）。 */
  declarationKeys: string[];
  /** 単位の中の行（code・comment・blank）。 */
  inUnit: LineCounts;
}

/** 最上位のクラス。`new C()` と `<C />` の呼び出し先を決めるのに使う。 */
export interface ClassInfo {
  relativePath: string;
  name: string;
  declarationKey: string;
  /** メンバーの名前（`constructor`・`render` など、static でも getter でもないもの）から単位へ。 */
  members: Map<string, Unit>;
}

export type ParseStatus = "PARSED" | "UNPARSED";

/** ファイルごとの計測（①）。 */
export interface FileMeasurement {
  relativePath: string;
  parseStatus: ParseStatus;
  parseFailureReason: string | undefined;
  totals: LineCounts;
  /** そのファイルの単位の中の行の和。 */
  inUnit: LineCounts;
  outside: LineCounts;
  unattributed: LineCounts;
  /** シグネチャの辞書順。 */
  units: Unit[];
  classes: ClassInfo[];
  profile: FileLineProfile;
}

/** 構文木の節を、同じ本文を別に構文解析した木の節と結び付けるための鍵。 */
export function nodeKey(relativePath: string, node: ts.Node): string {
  return `${relativePath}|${node.kind}|${node.pos}|${node.end}`;
}

/** `react` から取り込んだ memo・forwardRef を見分けるための、ファイルの取り込みの情報。 */
interface ReactImports {
  /** memo・forwardRef を指すローカルの名前。 */
  wrappers: Set<string>;
  /** `import React from "react"`・`import * as React from "react"` のローカルの名前。 */
  namespaces: Set<string>;
}

function collectReactImports(sf: ts.SourceFile): ReactImports {
  const wrappers = new Set<string>();
  const namespaces = new Set<string>();
  for (const st of sf.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier) || st.moduleSpecifier.text !== "react") continue;
    const clause = st.importClause;
    if (!clause) continue;
    if (clause.name) namespaces.add(clause.name.text);
    const bindings = clause.namedBindings;
    if (bindings && ts.isNamespaceImport(bindings)) namespaces.add(bindings.name.text);
    if (bindings && ts.isNamedImports(bindings)) {
      for (const el of bindings.elements) {
        const imported = (el.propertyName ?? el.name).text;
        if (imported === "memo" || imported === "forwardRef") wrappers.add(el.name.text);
      }
    }
  }
  return { wrappers, namespaces };
}

function isReactWrapperCall(expr: ts.Expression, react: ReactImports): expr is ts.CallExpression {
  if (!ts.isCallExpression(expr) || expr.arguments.length === 0) return false;
  const callee = expr.expression;
  if (ts.isIdentifier(callee)) return react.wrappers.has(callee.text);
  if (ts.isPropertyAccessExpression(callee) && ts.isIdentifier(callee.expression)) {
    const n = callee.name.text;
    return react.namespaces.has(callee.expression.text) && (n === "memo" || n === "forwardRef");
  }
  return false;
}

function stripWrappers(expr: ts.Expression): ts.Expression {
  let e = expr;
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e)) e = e.expression;
  return e;
}

/** 式が関数（そのまま、または react の memo・forwardRef で包んだもの）なら、その関数を返す。 */
export function unwrapUnitFunction(
  expr: ts.Expression,
  react: ReactImports,
): ts.FunctionExpression | ts.ArrowFunction | undefined {
  const e = stripWrappers(expr);
  if (ts.isFunctionExpression(e) || ts.isArrowFunction(e)) return e;
  if (isReactWrapperCall(e, react)) return unwrapUnitFunction(e.arguments[0]!, react);
  return undefined;
}

function memberName(name: ts.PropertyName, sf: ts.SourceFile): string {
  if (ts.isIdentifier(name) || ts.isPrivateIdentifier(name)) return name.text;
  if (ts.isStringLiteral(name) || ts.isNumericLiteral(name) || ts.isNoSubstitutionTemplateLiteral(name)) return name.text.replace(/\s+/g, "_");
  return name.getText(sf).replace(/\s+/g, "");
}

function hasModifier(node: ts.Node, kind: ts.SyntaxKind): boolean {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node) ?? []).some((m) => m.kind === kind);
}

interface PendingUnit {
  name: string;
  rangeStart: number;
  rangeEnd: number;
  declarations: ts.Node[];
}

/** 本体のない宣言（オーバーロードのシグネチャ）を、すぐ後の本体のある実装とまとめる。本体がなければ単位にしない。 */
function groupOverloads<T extends ts.Node>(
  nodes: readonly T[],
  keyOf: (n: T) => string | undefined,
  hasBody: (n: T) => boolean,
  emit: (key: string, first: T, impl: T, all: T[]) => void,
): void {
  let pending: T[] = [];
  let pendingKey: string | undefined;
  for (const n of nodes) {
    const key = keyOf(n);
    if (key === undefined) {
      pending = [];
      pendingKey = undefined;
      continue;
    }
    if (pendingKey !== key) {
      pending = [];
      pendingKey = key;
    }
    pending.push(n);
    if (hasBody(n)) {
      emit(key, pending[0]!, n, pending);
      pending = [];
      pendingKey = undefined;
    }
  }
}

/** ファイルの最上位から単位を集める（FR3.3〜FR3.5）。 */
interface CollectedClass {
  name: string;
  node: ts.ClassDeclaration;
  members: Map<string, PendingUnit>;
}

function collectUnits(sf: ts.SourceFile): { pending: PendingUnit[]; classes: CollectedClass[] } {
  const react = collectReactImports(sf);
  const pending: PendingUnit[] = [];
  const classes: CollectedClass[] = [];
  const start = (n: ts.Node): number => n.getStart(sf);

  // 関数宣言（オーバーロードをまとめる）。関数宣言でない文はまとまりを切る。
  groupOverloads<ts.Statement>(
    sf.statements,
    (st) => (ts.isFunctionDeclaration(st) ? (st.name?.text ?? "default") : undefined),
    (st) => ts.isFunctionDeclaration(st) && st.body !== undefined,
    (name, first, impl, all) => {
      pending.push({ name, rangeStart: start(first), rangeEnd: impl.end, declarations: all });
    },
  );

  for (const st of sf.statements) {
    if (ts.isVariableStatement(st)) {
      const decls = st.declarationList.declarations;
      for (const d of decls) {
        if (!ts.isIdentifier(d.name) || !d.initializer) continue;
        const fn = unwrapUnitFunction(d.initializer, react);
        if (!fn) continue;
        const whole = decls.length === 1;
        pending.push({
          name: d.name.text,
          rangeStart: whole ? start(st) : start(d),
          rangeEnd: whole ? st.end : d.end,
          declarations: [d, fn],
        });
      }
    } else if (ts.isExportAssignment(st) && !st.isExportEquals) {
      const fn = unwrapUnitFunction(st.expression, react);
      if (fn) {
        const name = ts.isFunctionExpression(fn) && fn.name ? fn.name.text : "default";
        pending.push({ name, rangeStart: start(st), rangeEnd: st.end, declarations: [st, fn] });
      }
    } else if (ts.isClassDeclaration(st)) {
      const className = st.name?.text ?? "default";
      const members = new Map<string, PendingUnit>();
      const memberKey = (m: ts.ClassElement): string | undefined => {
        const isStatic = hasModifier(m, ts.SyntaxKind.StaticKeyword) ? "static:" : "";
        if (ts.isConstructorDeclaration(m)) return "constructor";
        if (ts.isMethodDeclaration(m)) return `${isStatic}${memberName(m.name, sf)}`;
        if (ts.isGetAccessorDeclaration(m)) return `${isStatic}get:${memberName(m.name, sf)}`;
        if (ts.isSetAccessorDeclaration(m)) return `${isStatic}set:${memberName(m.name, sf)}`;
        return undefined;
      };
      groupOverloads<ts.ClassElement>(
        st.members,
        memberKey,
        (m) =>
          (ts.isConstructorDeclaration(m) || ts.isMethodDeclaration(m) || ts.isGetAccessorDeclaration(m) || ts.isSetAccessorDeclaration(m)) &&
          m.body !== undefined,
        (key, first, impl, all) => {
          const unit: PendingUnit = { name: `${className}.${key}`, rangeStart: start(first), rangeEnd: impl.end, declarations: all };
          pending.push(unit);
          members.set(key, unit);
        },
      );
      classes.push({ name: className, node: st, members });
    }
  }
  return { pending, classes };
}

/** 構文解析の誤り（parseDiagnostics）の最初の文。なければ undefined。 */
function firstParseError(sf: ts.SourceFile): string | undefined {
  const diags = (sf as unknown as { parseDiagnostics?: readonly ts.Diagnostic[] }).parseDiagnostics ?? [];
  if (diags.length === 0) return undefined;
  const text = ts.flattenDiagnosticMessageText(diags[0]!.messageText, " ");
  return text.split(/\r\n|\r|\n/)[0];
}

/** ファイルを計測する（①）：行の分類、単位、行の帰属。 */
export function measureFile(relativePath: string, decoded: DecodedSource): FileMeasurement {
  const profile = profileFile(relativePath, decoded);
  const totals = profile.totals;
  const parseError = firstParseError(profile.sourceFile);
  if (parseError !== undefined) {
    // 解析不可：すべての行を単位の外とし、単位を記録しない（FR3.7）。
    return {
      relativePath,
      parseStatus: "UNPARSED",
      parseFailureReason: parseError,
      totals,
      inUnit: zeroCounts(),
      outside: { ...totals },
      unattributed: zeroCounts(),
      units: [],
      classes: [],
      profile,
    };
  }

  const sf = profile.sourceFile;
  const collected = collectUnits(sf);
  const toUnit = new Map<PendingUnit, Unit>();
  const units: Unit[] = [];
  const seen = new Set<string>();
  for (const p of collected.pending) {
    const signature = `${relativePath}#${p.name}`;
    if (/\s/.test(signature)) throw new InternalError(`signature contains whitespace: ${signature}`);
    if (seen.has(signature)) throw new InternalError(`duplicate signature: ${signature}`);
    seen.add(signature);
    const unit: Unit = {
      signature,
      relativePath,
      name: p.name,
      startPos: p.rangeStart,
      endPos: p.rangeEnd,
      startLine: lineOfPosition(profile.lines, p.rangeStart),
      endLine: lineOfPosition(profile.lines, Math.max(p.rangeStart, p.rangeEnd - 1)),
      declarationKeys: p.declarations.map((d) => nodeKey(relativePath, d)),
      inUnit: zeroCounts(),
    };
    toUnit.set(p, unit);
    units.push(unit);
  }
  const classes: ClassInfo[] = collected.classes.map((c) => {
    const members = new Map<string, Unit>();
    for (const [k, p] of c.members) members.set(k, toUnit.get(p)!);
    return { relativePath, name: c.name, declarationKey: nodeKey(relativePath, c.node), members };
  });

  const { outside, unattributed } = attributeLines(profile, units);
  units.sort((a, b) => compareStrings(a.signature, b.signature));
  let inUnit = zeroCounts();
  for (const u of units) inUnit = addCounts(inUnit, u.inUnit);

  for (const key of ["code", "comment", "blank"] as const) {
    if (inUnit[key] + outside[key] + unattributed[key] !== totals[key]) {
      throw new InternalError(`line attribution mismatch (${key}): ${relativePath}`);
    }
  }
  return { relativePath, parseStatus: "PARSED", parseFailureReason: undefined, totals, inUnit, outside, unattributed, units, classes, profile };
}

/**
 * 行の帰属（FR3.6）。持ち主は、その行を範囲に含む単位のうち最も前に始まるもの。
 * 持ち主のないコメント行・空行は、後ろで最初に出てくる「持ち主のある行」か「持ち主のない CODE の行」と同じ帰属先にする。
 */
function attributeLines(profile: FileLineProfile, units: Unit[]): { outside: LineCounts; unattributed: LineCounts } {
  const lineCount = profile.lineClasses.length;
  const ordered = [...units].sort((a, b) => a.startPos - b.startPos);
  const owner: (Unit | undefined)[] = new Array(lineCount).fill(undefined);
  for (const u of ordered) {
    if (u.endLine > lineCount) throw new InternalError(`unit range exceeds file: ${u.signature}`);
    for (let line = u.startLine; line <= u.endLine; line++) {
      if (owner[line - 1] === undefined) owner[line - 1] = u;
    }
  }
  const outside = zeroCounts();
  const unattributed = zeroCounts();
  // 後ろから前へ。next は「後ろで最初に出てくる帰属先」（undefined は未帰属、"OUTSIDE" は単位の外）。
  let next: Unit | "OUTSIDE" | undefined = undefined;
  for (let i = lineCount - 1; i >= 0; i--) {
    const cls = profile.lineClasses[i]!;
    const o = owner[i];
    let target: Unit | "OUTSIDE" | undefined;
    if (o !== undefined) {
      target = o;
      next = o;
    } else if (cls === "CODE") {
      target = "OUTSIDE";
      next = "OUTSIDE";
    } else {
      target = next;
    }
    if (target === undefined) increment(unattributed, cls);
    else if (target === "OUTSIDE") increment(outside, cls);
    else increment(target.inUnit, cls);
  }
  return { outside, unattributed };
}
