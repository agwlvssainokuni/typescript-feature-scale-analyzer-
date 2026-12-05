import path from "node:path";
import ts from "typescript";
import { sanitize } from "../core/display.ts";
import { InternalError } from "../core/errors.ts";
import { compareStrings } from "../scan/project.ts";
import type { ScannedProject } from "../scan/project.ts";
import { createSourceFile, lineOfPosition, scriptKindOf } from "../measure/lines.ts";
import { nodeKey } from "../measure/units.ts";
import type { ClassInfo, FileMeasurement, Unit } from "../measure/units.ts";
import { FLOW_MAX_CANDIDATES, FlowIndex } from "./flowIndex.ts";

export type UnresolvedReason =
  | "RECEIVER_UNKNOWN"
  | "AMBIGUOUS"
  | "NO_IMPLEMENTATION"
  | "DYNAMIC"
  | "RESOLVER_ERROR"
  | "NO_VALUE_FLOW"
  | "PARTIAL_FLOW"
  | "FLOW_LIMIT";

/** 理由の宣言の順（report.md の並びに使う）。 */
export const UNRESOLVED_REASONS: readonly UnresolvedReason[] = [
  "RECEIVER_UNKNOWN",
  "AMBIGUOUS",
  "NO_IMPLEMENTATION",
  "DYNAMIC",
  "RESOLVER_ERROR",
  "NO_VALUE_FLOW",
  "PARTIAL_FLOW",
  "FLOW_LIMIT",
];

/** 実装へ広げる対象の宣言の種類（rules.md の「宣言の種類と集め方」の表の行。BR1.1）。 */
export type ExpansionTargetKind = "INTERFACE_MEMBER" | "TYPE_MEMBER" | "VALUE_HOLDER" | "ABSTRACT_METHOD" | "OVERRIDDEN_METHOD";

export type CallKind = "CALL" | "NEW" | "JSX" | "REFERENCE";

/** 単位から単位への、ソース上の 1 つの呼び出し。 */
export interface CallSite {
  callerSignature: string;
  calleeSignature: string;
  relativePath: string;
  line: number;
  column: number;
  kind: CallKind;
}

export interface UnresolvedCall {
  callerSignature: string;
  /** 空白とコメントを 1 つの空白にまとめた式の文（表示の加工は出力のときに行う）。 */
  expression: string;
  reason: UnresolvedReason;
  relativePath: string;
  line: number;
  /** 呼び出しの式の始まりの列（呼び出し箇所と同じく、計測した本文の行の始まりからの UTF-16 のコード単位、1 から数える。BR2.1）。 */
  column: number;
}

export interface CallGraph {
  /** 相対パス・行・列・呼び出し先の順。 */
  callSites: CallSite[];
  /** 相対パス・行・列・式（sanitize の加工後）・理由・呼び出し元の順（BR2.1・BR2.2）。 */
  unresolved: UnresolvedCall[];
  externalCallCount: number;
}

/** 呼び出し先を決めた結果。 */
export type Resolution =
  | { kind: "UNIT"; unit: Unit }
  | { kind: "EXTERNAL" }
  | { kind: "UNRESOLVED"; reason: UnresolvedReason }
  /**
   * 実装へ広げた結果（BR1.5・BR1.6）。units の各単位へ同じ位置の辺を作り、external を外部の呼び出しに数え、
   * reason があれば未解決も 1 件記録する（PARTIAL_FLOW は辺を作ったうえで記録する）。
   */
  | { kind: "EXPANDED"; units: Unit[]; external: number; reason: UnresolvedReason | undefined };

/** 型チェッカーと、宣言から単位を引く索引。 */
export interface AnalysisContext {
  program: ts.Program;
  /** プログラムのホスト。writeFile は呼ばれたら内部エラーにする（NFR4。出力しないことをテストで確かめるために公開する）。 */
  host: ts.CompilerHost;
  checker: ts.TypeChecker;
  /** 解析できたファイルの、プログラムの中の構文木（相対パスの辞書順）。 */
  sourceFiles: { relativePath: string; sourceFile: ts.SourceFile; measurement: FileMeasurement }[];
  unitByDeclaration: Map<string, Unit>;
  classByDeclaration: Map<string, ClassInfo>;
  /** 正規化した絶対パスから相対パスへ（対象のファイルだけ）。 */
  relativeByFileName: Map<string, string>;
  /** 正規化した絶対パスから相対パスへ（--exclude で外したファイルだけ。BR1.4・BR2.5）。 */
  excludedRelativeByFileName: Map<string, string>;
}

function normalizeFileName(fileName: string): string {
  return path.resolve(fileName).split(path.sep).join("/");
}

/**
 * 対象の tsconfig.json の設定でプログラムを組み立てる。出力（emit）はしない。
 * 対象のファイルは、計測で読んだ本文（BOM を除き U+FFFD に置き換えたもの）で構文解析し、位置を計測とそろえる。
 */
export function createAnalysisContext(scanned: ScannedProject, measurements: readonly FileMeasurement[]): AnalysisContext {
  const byFileName = new Map<string, FileMeasurement>();
  const relativeByFileName = new Map<string, string>();
  for (const file of scanned.files) {
    const m = measurements.find((x) => x.relativePath === file.relativePath);
    if (!m) throw new InternalError(`measurement missing: ${file.relativePath}`);
    const key = normalizeFileName(file.absolutePath);
    byFileName.set(key, m);
    relativeByFileName.set(key, file.relativePath);
  }
  const excludedRelativeByFileName = new Map<string, string>();
  for (const file of scanned.excludedFiles ?? []) excludedRelativeByFileName.set(normalizeFileName(file.absolutePath), file.relativePath);

  const options: ts.CompilerOptions = { ...scanned.compilerOptions, noEmit: true };
  const host = ts.createCompilerHost(options, true);
  const baseGetSourceFile = host.getSourceFile.bind(host);
  host.getSourceFile = (fileName, languageVersionOrOptions, onError, shouldCreateNewSourceFile) => {
    const m = byFileName.get(normalizeFileName(fileName));
    if (m) {
      return ts.createSourceFile(fileName, m.profile.text, languageVersionOrOptions, true, scriptKindOf(m.relativePath));
    }
    return baseGetSourceFile(fileName, languageVersionOrOptions, onError, shouldCreateNewSourceFile);
  };
  host.writeFile = () => {
    throw new InternalError("emit is not allowed");
  };

  const program = ts.createProgram({ rootNames: scanned.programFiles, options, host });
  const checker = program.getTypeChecker();

  const unitByDeclaration = new Map<string, Unit>();
  const classByDeclaration = new Map<string, ClassInfo>();
  const sourceFiles: AnalysisContext["sourceFiles"] = [];
  for (const m of measurements) {
    if (m.parseStatus !== "PARSED") continue;
    for (const u of m.units) for (const k of u.declarationKeys) unitByDeclaration.set(k, u);
    for (const c of m.classes) classByDeclaration.set(c.declarationKey, c);
    const abs = scanned.files.find((f) => f.relativePath === m.relativePath)!.absolutePath;
    let sf = program.getSourceFile(abs) ?? program.getSourceFile(normalizeFileName(abs));
    // tsconfig.json の対象でありながらプログラムに入らないことはないが、念のため構文木だけは作る。
    sf ??= createSourceFile(m.relativePath, m.profile.text);
    sourceFiles.push({ relativePath: m.relativePath, sourceFile: sf, measurement: m });
  }
  sourceFiles.sort((a, b) => compareStrings(a.relativePath, b.relativePath));
  return { program, host, checker, sourceFiles, unitByDeclaration, classByDeclaration, relativeByFileName, excludedRelativeByFileName };
}

function stripParens(e: ts.Expression): ts.Expression {
  let x = e;
  while (ts.isParenthesizedExpression(x) || ts.isNonNullExpression(x) || ts.isAsExpression(x) || ts.isSatisfiesExpression(x)) {
    x = x.expression;
  }
  return x;
}

function isBodilessFunctionLike(decl: ts.Declaration): boolean {
  if (
    ts.isMethodSignature(decl) ||
    ts.isCallSignatureDeclaration(decl) ||
    ts.isConstructSignatureDeclaration(decl) ||
    ts.isPropertySignature(decl)
  ) {
    return true;
  }
  if (ts.isFunctionDeclaration(decl) || ts.isMethodDeclaration(decl) || ts.isConstructorDeclaration(decl)) {
    return decl.body === undefined;
  }
  return false;
}

type DeclTarget = { kind: "UNIT"; unit: Unit } | { kind: "EXTERNAL" } | { kind: "NO_IMPLEMENTATION" };

/** 呼び出しの式の左端の識別子（`a.b.c` の `a`）。 */
function rootIdentifier(e: ts.Expression): ts.Identifier | undefined {
  let x = stripParens(e);
  while (ts.isPropertyAccessExpression(x) || ts.isElementAccessExpression(x) || ts.isCallExpression(x)) {
    x = stripParens(x.expression);
  }
  return ts.isIdentifier(x) ? x : undefined;
}

export class Resolver {
  private readonly ctx: AnalysisContext;
  /** 値の流れと継承の索引。ないとき（ルートの読み取り）は実装へ広げない。 */
  private readonly flow: FlowIndex | undefined;
  /** 相対パス → そのファイルの単位（候補を含むいちばん内側の単位を探すため）。 */
  private unitsByFile: Map<string, Unit[]> | undefined;

  constructor(ctx: AnalysisContext, flow?: FlowIndex) {
    this.ctx = ctx;
    this.flow = flow;
  }

  private isTargetSourceFile(sf: ts.SourceFile): boolean {
    return this.ctx.relativeByFileName.has(normalizeFileName(sf.fileName));
  }

  /** 取り込み先が見つからないモジュールから取り込んだ記号か。 */
  private isUnresolvedImport(symbol: ts.Symbol): boolean {
    if ((symbol.flags & ts.SymbolFlags.Alias) === 0) return false;
    const target = this.ctx.checker.getAliasedSymbol(symbol);
    return !target.declarations || target.declarations.length === 0;
  }

  private symbolAt(node: ts.Node): ts.Symbol | undefined {
    const s = this.ctx.checker.getSymbolAtLocation(node);
    if (!s) return undefined;
    return (s.flags & ts.SymbolFlags.Alias) !== 0 ? this.ctx.checker.getAliasedSymbol(s) : s;
  }

  private declTarget(decl: ts.Declaration, mode: "CALL" | "NEW" | "JSX"): DeclTarget {
    const sf = decl.getSourceFile();
    if (!this.isTargetSourceFile(sf)) return { kind: "EXTERNAL" };
    const rel = this.ctx.relativeByFileName.get(normalizeFileName(sf.fileName))!;
    const key = nodeKey(rel, decl);
    const unit = this.ctx.unitByDeclaration.get(key);
    if (unit) return { kind: "UNIT", unit };
    if (ts.isClassDeclaration(decl) || ts.isClassExpression(decl)) {
      const cls = this.ctx.classByDeclaration.get(key);
      const member = cls?.members.get(mode === "JSX" ? "render" : "constructor");
      if (member && mode !== "CALL") return { kind: "UNIT", unit: member };
      return { kind: "EXTERNAL" };
    }
    if (isBodilessFunctionLike(decl) || (ts.canHaveModifiers(decl) && (ts.getModifiers(decl) ?? []).some((m) => m.kind === ts.SyntaxKind.AbstractKeyword || m.kind === ts.SyntaxKind.DeclareKeyword))) {
      return { kind: "NO_IMPLEMENTATION" };
    }
    // ソースの中でも単位でないもの（引数・局所の関数・オブジェクトの中の関数など）は外部の呼び出しとする。
    return { kind: "EXTERNAL" };
  }

  private fromDeclarations(decls: readonly ts.Declaration[], mode: "CALL" | "NEW" | "JSX"): Resolution {
    const targets = decls.map((d) => this.declTarget(d, mode));
    const units = new Set<Unit>();
    let external = 0;
    let noImpl = 0;
    for (const t of targets) {
      if (t.kind === "UNIT") units.add(t.unit);
      else if (t.kind === "EXTERNAL") external += 1;
      else noImpl += 1;
    }
    if (units.size === 1 && external === 0 && noImpl === 0) return { kind: "UNIT", unit: [...units][0]! };
    // オーバーロードのシグネチャは実装と同じ単位に入っているので、ここに来る組み合わせは候補が複数のとき。
    if (units.size + (external > 0 ? 1 : 0) + (noImpl > 0 ? 1 : 0) > 1) return { kind: "UNRESOLVED", reason: "AMBIGUOUS" };
    if (noImpl > 0) return { kind: "UNRESOLVED", reason: "NO_IMPLEMENTATION" };
    return { kind: "EXTERNAL" };
  }

  /** 呼び出し先の式（関数・`new` の対象・JSX のタグ）から呼び出し先を決める。 */
  resolveCallee(callee: ts.Expression | ts.JsxTagNameExpression, mode: "CALL" | "NEW" | "JSX"): Resolution {
    try {
      const e = ts.isJsxNamespacedName(callee as ts.Node) ? undefined : stripParens(callee as ts.Expression);
      if (!e) return { kind: "EXTERNAL" };
      if (ts.isFunctionExpression(e) || ts.isArrowFunction(e) || ts.isClassExpression(e)) return { kind: "EXTERNAL" };
      if (ts.isElementAccessExpression(e)) {
        const arg = stripParens(e.argumentExpression);
        if (!ts.isStringLiteralLike(arg) && !ts.isNumericLiteral(arg)) return { kind: "UNRESOLVED", reason: "DYNAMIC" };
      }
      const root = rootIdentifier(e);
      if (root) {
        const rs = this.ctx.checker.getSymbolAtLocation(root);
        if (rs && this.isUnresolvedImport(rs)) return { kind: "EXTERNAL" };
      }
      const nameNode = ts.isPropertyAccessExpression(e)
        ? e.name
        : ts.isElementAccessExpression(e)
          ? e.argumentExpression
          : e;
      const symbol = this.symbolAt(nameNode);
      const decls = symbol?.declarations ?? [];
      const byDecl = decls.length > 0 ? this.fromDeclarations(decls, mode) : undefined;
      // 実装へ広げる（BR1.1）：宣言が単位に当たるかの判定の後、型が any かの判定の前に置く。
      // 受け口の宣言があれば、値の型が any でも値の流れで集める。本体のある親のメソッドは、上書きする子があれば広げる。
      if (this.flow && decls.length > 0) {
        const expanded = this.expand(decls, mode);
        if (expanded) return expanded;
      }
      // 宣言が単位に当たれば、値の型によらずその単位（memo で包んだものは、取り込み先がなければ型が any になる）。
      if (byDecl?.kind === "UNIT") return byDecl;
      // any の値の呼び出しは、受け手や呼び出し先が決まらない。
      const type = this.ctx.checker.getTypeAtLocation(e);
      if ((type.flags & ts.TypeFlags.Any) !== 0) return { kind: "UNRESOLVED", reason: "RECEIVER_UNKNOWN" };
      return byDecl ?? { kind: "UNRESOLVED", reason: "RECEIVER_UNKNOWN" };
    } catch {
      return { kind: "UNRESOLVED", reason: "RESOLVER_ERROR" };
    }
  }

  /** 宣言が実装へ広げる対象なら、その種類（BR1.1 の表）。対象でなければ undefined。 */
  private targetKindOf(decl: ts.Declaration, mode: "CALL" | "NEW" | "JSX"): ExpansionTargetKind | undefined {
    const flow = this.flow!;
    // プロジェクトのソース（対象のファイルか除外したファイル）の宣言だけを広げる（外部の依存の中は範囲外）。
    if (flow.slotKey(decl) === undefined) return undefined;
    if (ts.isPropertySignature(decl) || ts.isMethodSignature(decl)) {
      if (ts.isInterfaceDeclaration(decl.parent)) return "INTERFACE_MEMBER";
      if (ts.isTypeLiteralNode(decl.parent)) return "TYPE_MEMBER";
      return undefined;
    }
    if (ts.isMethodDeclaration(decl) && (ts.isClassDeclaration(decl.parent) || ts.isClassExpression(decl.parent))) {
      const mods = ts.getModifiers(decl) ?? [];
      if (mods.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)) return undefined;
      const abstract = mods.some((m) => m.kind === ts.SyntaxKind.AbstractKeyword);
      const ambient = (ts.getModifiers(decl.parent) ?? []).some((m) => m.kind === ts.SyntaxKind.DeclareKeyword);
      if (decl.body === undefined) return abstract || ambient ? "ABSTRACT_METHOD" : undefined;
      // 本体のあるメソッド：ソースに上書きする子があるときだけ広げる。
      if (!flow.hasDescendants(decl.parent)) return undefined;
      return flow.implementationsOf(decl).some((impl) => impl !== decl) ? "OVERRIDDEN_METHOD" : undefined;
    }
    if (ts.isParameter(decl) || ts.isBindingElement(decl) || ts.isVariableDeclaration(decl) || ts.isPropertyDeclaration(decl)) {
      // 単位に当たる変数（`const f = () => {}`）は今までどおり。
      if (this.declTarget(decl, mode).kind === "UNIT") return undefined;
      if (!ts.isIdentifier(decl.name)) return undefined;
      // 外部の依存の型のメンバーだけを受け口に持つ分割代入の要素は、今までどおり外部とする（外部の中は範囲外）。
      if (ts.isBindingElement(decl)) {
        const { keys, external } = flow.slotKeysOf(decl);
        if (external && keys.length <= 1 && !decl.initializer) return undefined;
      }
      return "VALUE_HOLDER";
    }
    return undefined;
  }

  /** 候補の実装を含むいちばん内側の単位（BR1.4）。除外したファイルや単位の外なら undefined（外部として数える）。 */
  private unitOfCandidate(c: ts.Node, mode: "CALL" | "NEW" | "JSX"): Unit | undefined {
    const rel = this.ctx.relativeByFileName.get(normalizeFileName(c.getSourceFile().fileName));
    if (rel === undefined) return undefined;
    const key = nodeKey(rel, c);
    if (ts.isClassDeclaration(c) || ts.isClassExpression(c)) {
      // クラスが値として流れ込んだときは、new ならコンストラクタ、JSX なら render の単位。
      const member = this.ctx.classByDeclaration.get(key)?.members.get(mode === "JSX" ? "render" : "constructor");
      return mode === "CALL" ? undefined : member;
    }
    const direct = this.ctx.unitByDeclaration.get(key);
    if (direct) return direct;
    if (!this.unitsByFile) {
      this.unitsByFile = new Map(this.ctx.sourceFiles.map((s) => [s.relativePath, s.measurement.units]));
    }
    const pos = c.getStart();
    let best: Unit | undefined;
    for (const u of this.unitsByFile.get(rel) ?? []) {
      if (u.startPos <= pos && pos < u.endPos && (!best || u.startPos > best.startPos || (u.startPos === best.startPos && u.endPos < best.endPos))) best = u;
    }
    return best;
  }

  /**
   * 実装へ広げる（BR1.1〜BR1.6）。広げる対象の宣言が 1 つもなければ undefined（今までどおり）。
   * 宣言が複数なら、宣言ごとに集めた候補の和を取る。単位に当たる宣言は今までの辺として残す。
   */
  private expand(decls: readonly ts.Declaration[], mode: "CALL" | "NEW" | "JSX"): Resolution | undefined {
    const flow = this.flow!;
    const targets: { decl: ts.Declaration; kind: ExpansionTargetKind }[] = [];
    const baseline = new Set<Unit>();
    let unknown = false;
    // 外部の印（BR1.1・BR1.6）。前の版では不明として扱っていた出どころだけに付く。
    let external = false;
    for (const d of decls) {
      const kind = this.targetKindOf(d, mode);
      const t = this.declTarget(d, mode);
      if (kind) targets.push({ decl: d, kind });
      // 単位に当たる宣言（本体のある親のメソッドを含む）は今までの辺。それ以外の対象でない宣言は、
      // ソースの外の宣言なら外部の印、プロジェクトのソースの宣言なら今までどおり出どころが不明の分とする（BR1.1）。
      if (t.kind === "UNIT") baseline.add(t.unit);
      else if (!kind) {
        if (flow.isOutsideDeclaration(d)) external = true;
        else unknown = true;
      }
    }
    if (targets.length === 0) return undefined;

    const candidates = new Set<ts.Node>();
    let limit = false;
    let inheritanceOnly = true;
    for (const { decl, kind } of targets) {
      if (kind === "INTERFACE_MEMBER" || kind === "TYPE_MEMBER" || kind === "VALUE_HOLDER") {
        const { keys, external: outsideSlot } = flow.slotKeysOf(decl);
        if (outsideSlot) external = true;
        // 除外したファイルの変数・プロパティで流れ込みのないものは外部の印（R-11）。
        if (kind !== "INTERFACE_MEMBER" && flow.excludedWithoutFlows(decl, keys)) external = true;
        const r = flow.traceSlots(keys);
        for (const c of r.candidates) candidates.add(c);
        external ||= r.external;
        unknown ||= r.unknown;
        limit ||= r.limit;
      }
      if (kind === "INTERFACE_MEMBER" || kind === "ABSTRACT_METHOD" || kind === "OVERRIDDEN_METHOD") {
        for (const impl of flow.implementationsOf(decl)) candidates.add(impl);
      }
      if (kind === "TYPE_MEMBER" || kind === "VALUE_HOLDER") inheritanceOnly = false;
    }

    const units = new Set<Unit>(baseline);
    let externalCandidates = 0;
    for (const c of candidates) {
      const u = this.unitOfCandidate(c, mode);
      if (u) units.add(u);
      else externalCandidates += 1;
    }
    const sorted = (s: Iterable<Unit>): Unit[] => [...s].sort((a, b) => compareStrings(a.signature, b.signature));
    // 上限：広げた候補への辺は作らず、今までの辺だけを残す（BR1.6）。
    if (limit || units.size > FLOW_MAX_CANDIDATES) {
      return { kind: "EXPANDED", units: sorted(baseline), external: 0, reason: "FLOW_LIMIT" };
    }
    // 出どころの組み合わせと結果（rules.md の表。BR1.6・BR1.7）。外部の件数は「base ＋（外部の印があって未解決にならなければ 1）」。
    // 外部の印があって不明がなければ、前の版では未解決（PARTIAL_FLOW か NO_VALUE_FLOW）の 1 件だったので、
    // ＋1 はその置き換えで、未解決と外部の和は変わらない。辺の作り方は変えない。
    const partial = unknown ? "PARTIAL_FLOW" : undefined;
    const replaced = external && !unknown ? 1 : 0;
    if (units.size > 0) return { kind: "EXPANDED", units: sorted(units), external: externalCandidates + replaced, reason: partial };
    // 候補はあるが、すべてが除外したファイルか単位の外：外部の呼び出し 1 件（base）。
    if (candidates.size > 0) return { kind: "EXPANDED", units: [], external: 1 + replaced, reason: partial };
    // 候補が 0 で出どころがすべて外部：外部の呼び出し 1 件（前の版の NO_VALUE_FLOW の置き換え）。
    if (replaced === 1) return { kind: "EXPANDED", units: [], external: 1, reason: undefined };
    // 候補が 0：継承だけの対象か、実装も流れ込みもないインターフェースのメンバーなら NO_IMPLEMENTATION、それ以外は NO_VALUE_FLOW。
    return { kind: "EXPANDED", units: [], external: 0, reason: inheritanceOnly && !unknown ? "NO_IMPLEMENTATION" : "NO_VALUE_FLOW" };
  }

  /** 呼び出し先の式（JSX のタグなど）の宣言が --exclude で外したファイルにあれば、その相対パス（BR2.5）。 */
  excludedFileOf(callee: ts.Expression | ts.JsxTagNameExpression): string | undefined {
    try {
      if (ts.isJsxNamespacedName(callee as ts.Node)) return undefined;
      const e = stripParens(callee as ts.Expression);
      const symbol = this.symbolAt(ts.isPropertyAccessExpression(e) ? e.name : e);
      for (const d of symbol?.declarations ?? []) {
        const rel = this.ctx.excludedRelativeByFileName.get(normalizeFileName(d.getSourceFile().fileName));
        if (rel !== undefined) return rel;
      }
      return undefined;
    } catch {
      return undefined;
    }
  }

  /** 値として渡す参照（識別子かプロパティのアクセス）が単位を指せば、その単位。 */
  resolveReference(expr: ts.Expression): Unit | undefined {
    const e = stripParens(expr);
    if (!ts.isIdentifier(e) && !ts.isPropertyAccessExpression(e)) return undefined;
    try {
      const symbol = this.symbolAt(ts.isPropertyAccessExpression(e) ? e.name : e);
      if (!symbol?.declarations || symbol.declarations.length === 0) return undefined;
      const r = this.fromDeclarations(symbol.declarations, "CALL");
      return r.kind === "UNIT" ? r.unit : undefined;
    } catch {
      return undefined;
    }
  }
}

/** 小文字で始まる組み込みの要素（`div` など）か。 */
export function isIntrinsicTag(tag: ts.JsxTagNameExpression): boolean {
  if (ts.isIdentifier(tag)) return /^[a-z]/.test(tag.text) || tag.text.includes("-");
  return ts.isJsxNamespacedName(tag);
}

/** 式の文：字句をつなぎ、間の空白とコメントを 1 つの空白にまとめる。 */
export function expressionText(node: ts.Node, sf: ts.SourceFile): string {
  const parts: string[] = [];
  let prevEnd = -1;
  const walk = (n: ts.Node): void => {
    if (n.kind >= ts.SyntaxKind.FirstJSDocNode && n.kind <= ts.SyntaxKind.LastJSDocNode) return;
    const children = n.getChildren(sf);
    if (children.length === 0) {
      const start = n.getStart(sf);
      if (n.end <= start) return;
      // 前の字句との間に空白類（空白・コメント）があれば 1 つの空白にする。
      if (prevEnd >= 0 && start > prevEnd) parts.push(" ");
      parts.push(sf.text.slice(start, n.end));
      prevEnd = n.end;
      return;
    }
    for (const c of children) walk(c);
  };
  walk(node);
  return parts.join("").replace(/\s+/g, " ").trim();
}

/** 単位の範囲から、位置を含む単位を探す。 */
function ownerOf(units: readonly Unit[], pos: number): Unit | undefined {
  for (const u of units) if (u.startPos <= pos && pos < u.endPos) return u;
  return undefined;
}

/**
 * 呼び出しのグラフを作る（FR4）。単位の中の呼び出し・`new`・JSX の要素と、
 * 呼び出しと `new` の引数・JSX の属性の値にある単位の参照を数える。
 * excludedNodeKeys の節（ルートの定義の element の JSX）の中は数えない。
 */
export function buildCallGraph(ctx: AnalysisContext, excludedNodeKeys: ReadonlySet<string>): CallGraph {
  // 流れ込む場所と継承の索引は、呼び出しのグラフを作る前に 1 度だけ作る（BR1.9）。
  const resolver = new Resolver(ctx, FlowIndex.build(ctx));
  const callSites: CallSite[] = [];
  const unresolved: UnresolvedCall[] = [];
  let externalCallCount = 0;

  for (const { relativePath, sourceFile: sf, measurement } of ctx.sourceFiles) {
    const units = measurement.units;
    if (units.length === 0) continue;
    const lines = measurement.profile.lines;

    const record = (caller: Unit, at: ts.Node, r: Resolution, kind: CallKind, exprNode: ts.Node): void => {
      const pos = at.getStart(sf);
      const line = lineOfPosition(lines, pos);
      // 呼び出し箇所と未解決で、同じ位置・同じ数え方の列を使う（BR2.1）。
      const column = pos - lines.starts[line - 1]! + 1;
      const edge = (unit: Unit): void => {
        callSites.push({
          callerSignature: caller.signature,
          calleeSignature: unit.signature,
          relativePath,
          line,
          column,
          kind,
        });
      };
      const unresolvedCall = (reason: UnresolvedReason): void => {
        unresolved.push({ callerSignature: caller.signature, expression: expressionText(exprNode, sf), reason, relativePath, line, column });
      };
      if (r.kind === "UNIT") {
        edge(r.unit);
      } else if (r.kind === "EXPANDED") {
        // 候補ごとに同じ位置の辺を作り（FR1.5）、単位にならない候補を外部に数え、理由があれば未解決も記録する（BR1.5）。
        for (const u of r.units) edge(u);
        externalCallCount += r.external;
        if (r.reason !== undefined) unresolvedCall(r.reason);
      } else if (r.kind === "EXTERNAL") {
        externalCallCount += 1;
      } else {
        unresolvedCall(r.reason);
      }
    };
    const reference = (caller: Unit, arg: ts.Expression): void => {
      const unit = resolver.resolveReference(arg);
      if (unit) record(caller, arg, { kind: "UNIT", unit }, "REFERENCE", arg);
    };

    const visit = (node: ts.Node): void => {
      if (excludedNodeKeys.has(nodeKey(relativePath, node))) return;
      const caller = ownerOf(units, node.getStart(sf));
      if (caller) {
        if (ts.isCallExpression(node) && node.expression.kind !== ts.SyntaxKind.ImportKeyword) {
          record(caller, node, resolver.resolveCallee(node.expression, "CALL"), "CALL", node);
          for (const a of node.arguments) reference(caller, a);
        } else if (ts.isNewExpression(node)) {
          record(caller, node, resolver.resolveCallee(node.expression, "NEW"), "NEW", node);
          for (const a of node.arguments ?? []) reference(caller, a);
        } else if (ts.isJsxOpeningElement(node) || ts.isJsxSelfClosingElement(node)) {
          if (!isIntrinsicTag(node.tagName)) {
            record(caller, node, resolver.resolveCallee(node.tagName, "JSX"), "JSX", node.tagName);
          }
        } else if (ts.isJsxAttribute(node) && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression) {
          reference(caller, node.initializer.expression);
        }
      }
      ts.forEachChild(node, visit);
    };
    ts.forEachChild(sf, visit);
  }

  callSites.sort(
    (a, b) =>
      compareStrings(a.relativePath, b.relativePath) ||
      a.line - b.line ||
      a.column - b.column ||
      compareStrings(a.calleeSignature, b.calleeSignature) ||
      compareStrings(a.callerSignature, b.callerSignature) ||
      compareStrings(a.kind, b.kind),
  );
  unresolved.sort(compareUnresolved);
  return { callSites, unresolved, externalCallCount };
}

/**
 * 未解決の並べ方（BR2.1・BR2.2）：相対パス・行・列・式・理由・呼び出し元の全順序。
 * 式は result/unresolved.json に書くのと同じ sanitize の加工をした文字列で比べる。report.md の一覧も同じ順になる。
 */
export function compareUnresolved(a: UnresolvedCall, b: UnresolvedCall): number {
  return (
    compareStrings(a.relativePath, b.relativePath) ||
    a.line - b.line ||
    a.column - b.column ||
    compareStrings(sanitize(a.expression), sanitize(b.expression)) ||
    compareStrings(a.reason, b.reason) ||
    compareStrings(a.callerSignature, b.callerSignature)
  );
}
