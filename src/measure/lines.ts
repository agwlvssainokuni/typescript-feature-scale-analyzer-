import fs from "node:fs";
import ts from "typescript";
import { InternalError } from "../core/errors.ts";

export type LineClass = "CODE" | "COMMENT" | "BLANK";

export interface LineCounts {
  code: number;
  comment: number;
  blank: number;
}

export function zeroCounts(): LineCounts {
  return { code: 0, comment: 0, blank: 0 };
}

export function addCounts(a: LineCounts, b: LineCounts): LineCounts {
  return { code: a.code + b.code, comment: a.comment + b.comment, blank: a.blank + b.blank };
}

export function countOf(cls: LineClass, counts: LineCounts): number {
  return cls === "CODE" ? counts.code : cls === "COMMENT" ? counts.comment : counts.blank;
}

export function increment(counts: LineCounts, cls: LineClass): void {
  if (cls === "CODE") counts.code += 1;
  else if (cls === "COMMENT") counts.comment += 1;
  else counts.blank += 1;
}

/** BOM を除き、読めないバイトを U+FFFD に置き換えた本文。 */
export interface DecodedSource {
  text: string;
  hasBom: boolean;
  /** UTF-8 として読めないバイトがあったか。 */
  hadInvalidBytes: boolean;
}

/** ソースをバイト列として UTF-8 で読む。OS の既定の文字コードには頼らない。 */
export function decodeSource(bytes: Uint8Array): DecodedSource {
  const hasBom = bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf;
  const body = hasBom ? bytes.subarray(3) : bytes;
  let hadInvalidBytes = false;
  try {
    new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(body);
  } catch {
    hadInvalidBytes = true;
  }
  const text = new TextDecoder("utf-8", { ignoreBOM: true }).decode(body);
  return { text, hasBom, hadInvalidBytes };
}

export function readSource(absolutePath: string): DecodedSource {
  return decodeSource(fs.readFileSync(absolutePath));
}

/** 物理行の区切り。LF・CRLF・単独の CR のどれも 1 行の終わり（U+2028 などは区切りにしない）。 */
export interface PhysicalLines {
  /** 各行の始まりの位置（UTF-16 の位置）。 */
  starts: number[];
  /** 各行の終わりの位置（改行を含まない）。 */
  ends: number[];
}

export function splitPhysicalLines(text: string): PhysicalLines {
  const starts: number[] = [];
  const ends: number[] = [];
  let lineStart = 0;
  let i = 0;
  while (i < text.length) {
    const c = text.charCodeAt(i);
    if (c === 0x0a || c === 0x0d) {
      starts.push(lineStart);
      ends.push(i);
      i += c === 0x0d && text.charCodeAt(i + 1) === 0x0a ? 2 : 1;
      lineStart = i;
    } else {
      i += 1;
    }
  }
  // 最後の改行の後に文字があればその行も 1 行。改行で終わるファイルに空の行を足さない。
  if (lineStart < text.length) {
    starts.push(lineStart);
    ends.push(text.length);
  }
  return { starts, ends };
}

/** 位置から 1 始まりの行の番号を求める（物理行の区切りによる）。 */
export function lineOfPosition(lines: PhysicalLines, pos: number): number {
  let lo = 0;
  let hi = lines.starts.length - 1;
  if (hi < 0) return 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (lines.starts[mid]! <= pos) lo = mid;
    else hi = mid - 1;
  }
  return lo + 1;
}

export function scriptKindOf(relativePath: string): ts.ScriptKind {
  return relativePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
}

export function createSourceFile(relativePath: string, text: string): ts.SourceFile {
  return ts.createSourceFile(relativePath, text, ts.ScriptTarget.Latest, true, scriptKindOf(relativePath));
}

function isJSDocKind(kind: ts.SyntaxKind): boolean {
  return kind >= ts.SyntaxKind.FirstJSDocNode && kind <= ts.SyntaxKind.LastJSDocNode;
}

/**
 * 構文木のすべての字句の前のコメントの範囲を集め、コメントの中の文字に印を付ける。
 * 字句の後ろのコメントは次の字句の前の空白類に入るので、前のコメントを集めればすべてを覆う。
 * JSX のテキストの字句は空白類を持たないので（中の `//` はコメントではない）、ここから探さない。
 */
export function commentMask(sf: ts.SourceFile): Uint8Array {
  const text = sf.text;
  const mask = new Uint8Array(text.length);
  const mark = (pos: number, end: number): void => {
    for (let i = pos; i < end && i < text.length; i++) mask[i] = 1;
  };
  const collectAt = (pos: number): void => {
    ts.forEachLeadingCommentRange(text, pos, (p, e) => {
      mark(p, e);
      return undefined;
    });
  };
  const walk = (node: ts.Node): void => {
    if (isJSDocKind(node.kind)) return;
    const children = node.getChildren(sf);
    if (children.length === 0) {
      if (node.kind !== ts.SyntaxKind.JsxText) collectAt(node.pos);
      return;
    }
    for (const child of children) walk(child);
  };
  walk(sf);
  return mask;
}

const WHITESPACE = /\s/u;

/** 物理行ごとに CODE・COMMENT・BLANK に分ける。 */
export function classifyLines(text: string, lines: PhysicalLines, mask: Uint8Array): LineClass[] {
  const result: LineClass[] = [];
  for (let n = 0; n < lines.starts.length; n++) {
    let hasCode = false;
    let hasComment = false;
    const end = lines.ends[n]!;
    for (let i = lines.starts[n]!; i < end; i++) {
      const ch = text[i]!;
      if (WHITESPACE.test(ch)) continue;
      if (mask[i] === 1) hasComment = true;
      else {
        hasCode = true;
        break;
      }
    }
    result.push(hasCode ? "CODE" : hasComment ? "COMMENT" : "BLANK");
  }
  return result;
}

export function totalsOf(classes: readonly LineClass[]): LineCounts {
  const t = zeroCounts();
  for (const c of classes) increment(t, c);
  return t;
}

/** ファイルの行の分類（①の前半）。 */
export interface FileLineProfile {
  relativePath: string;
  text: string;
  hasBom: boolean;
  hadInvalidBytes: boolean;
  lines: PhysicalLines;
  lineClasses: LineClass[];
  totals: LineCounts;
  sourceFile: ts.SourceFile;
}

export function profileFile(relativePath: string, decoded: DecodedSource): FileLineProfile {
  const sf = createSourceFile(relativePath, decoded.text);
  const lines = splitPhysicalLines(decoded.text);
  const lineClasses = classifyLines(decoded.text, lines, commentMask(sf));
  const totals = totalsOf(lineClasses);
  if (totals.code + totals.comment + totals.blank !== lines.starts.length) {
    throw new InternalError(`line count mismatch: ${relativePath}`);
  }
  return {
    relativePath,
    text: decoded.text,
    hasBom: decoded.hasBom,
    hadInvalidBytes: decoded.hadInvalidBytes,
    lines,
    lineClasses,
    totals,
    sourceFile: sf,
  };
}
