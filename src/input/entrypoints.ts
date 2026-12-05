import fs from "node:fs";
import { LineCounter, Parser, isMap, isScalar, isSeq, parseDocument } from "yaml";
import type { Node as YamlNode, Pair, YAMLMap } from "yaml";
import { InputError } from "../core/errors.ts";
import type { InputIssue } from "../core/errors.ts";

export interface RouteSpec {
  path: string;
  line: number | undefined;
}

/** 起点の単位のシグネチャ（`<対象ルートからの相対パス>#<名前>`）。 */
export interface UnitSpec {
  signature: string;
  line: number | undefined;
}

export interface FeatureSpec {
  featureId: string;
  description: string | undefined;
  /** routes を書かず units だけの機能では空。 */
  routes: RouteSpec[];
  /**
   * 関数を起点に書く units（任意）。相対パスは --project-root からの相対（`/` 区切り）で、定義のファイルの置き場所には左右されない。
   * 書かなかった機能と、units を知らない呼び出し側（前の版の定義）では undefined か空。
   */
  units?: UnitSpec[];
}

export interface EntrypointDefinition {
  schemaVersion: string | undefined;
  /** 定義に書いた順。出力の並びは呼び出し側で featureId の辞書順にする。 */
  features: FeatureSpec[];
}

const FEATURE_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const SCHEMA_VERSION_PATTERN = /^1\.[0-9]+$/;
const TOP_KEYS = ["schemaVersion", "features"];
const FEATURE_KEYS = ["featureId", "description", "routes", "units"];
/** `<相対パス>#<名前>`。どちらの側も空でなく、空白を含まない。 */
const UNIT_SIGNATURE_PATTERN = /^[^#\s]+#[^#\s]+$/u;
const UNIT_FIX = "units には <対象ルートからの相対パス>#<名前>（例：src/features/orders/OrdersPage.tsx#OrdersPage）を、空白を含めずに書いてください。";
const ROUTE_KEYS = ["path"];

/**
 * エントリポイント定義の YAML を読む。信頼できない入力として扱い、
 * まず字句の段階でタグ・アンカー・別名・2 つめ以降の文書を誤りにし、そのうえで決まった項目の形にだけ読む。
 * 誤りは止めずに集め、行の順（行のないものが先）に並べて InputError で投げる。
 */
export function loadEntrypoints(filePath: string, displayPath: string): EntrypointDefinition {
  let bytes: Uint8Array;
  try {
    bytes = fs.readFileSync(filePath);
  } catch (e) {
    throw new InputError([
      {
        reason: `エントリポイント定義を読めません（${(e as Error).name}）`,
        file: displayPath,
        item: "--entrypoints",
        fix: "読めるエントリポイント定義の YAML のファイルを指定してください。",
      },
    ]);
  }
  let text = new TextDecoder("utf-8").decode(bytes);
  if (text.startsWith("﻿")) text = text.slice(1);
  return parseEntrypoints(text, displayPath);
}

export function parseEntrypoints(text: string, displayPath: string): EntrypointDefinition {
  const issues: InputIssue[] = [];
  const lexIssues = checkLexical(text, displayPath);
  if (lexIssues.length > 0) throw new InputError(sortIssues(lexIssues));

  const lineCounter = new LineCounter();
  const doc = parseDocument(text, { lineCounter, uniqueKeys: true, prettyErrors: true });
  if (doc.errors.length > 0) {
    for (const err of doc.errors) {
      issues.push({
        reason: `YAML として読めません：${firstLine(err.message)}`,
        file: displayPath,
        line: err.linePos?.[0]?.line,
        fix: "YAML の書き方を直してください。",
      });
    }
    throw new InputError(sortIssues(issues));
  }

  const lineOf = (node: YamlNode | null | undefined): number | undefined =>
    node && node.range ? lineCounter.linePos(node.range[0]).line : undefined;
  const add = (reason: string, item: string, node: YamlNode | null | undefined, fix: string): void => {
    issues.push({ reason, file: displayPath, line: lineOf(node), item, fix });
  };

  const root = doc.contents;
  if (!isMap(root)) {
    add("最上位が対応表（マップ）ではありません", "(最上位)", root, "最上位に schemaVersion と features を書いてください。");
    throw new InputError(sortIssues(issues));
  }

  checkUnknownKeys(root, TOP_KEYS, "", add);

  let schemaVersion: string | undefined;
  const svPair = findPair(root, "schemaVersion");
  if (svPair) {
    const v = svPair.value as YamlNode | null;
    if (!isScalar(v) || typeof v.value !== "string" || !SCHEMA_VERSION_PATTERN.test(v.value)) {
      add("schemaVersion が 1.x の文字列ではありません", "schemaVersion", v ?? (svPair.key as YamlNode), '"1.0" のように引用符で囲んで書いてください。');
    } else {
      schemaVersion = v.value;
    }
  }

  const features: FeatureSpec[] = [];
  const featuresPair = findPair(root, "features");
  if (!featuresPair) {
    add("必須の項目 features がありません", "features", root, "features に機能を 1 件以上書いてください。");
  } else {
    const seq = featuresPair.value as YamlNode | null;
    if (!isSeq(seq) || seq.items.length === 0) {
      add("features が 1 件以上の並びではありません", "features", seq ?? (featuresPair.key as YamlNode), "features に機能を 1 件以上書いてください。");
    } else {
      const seen = new Map<string, number | undefined>();
      seq.items.forEach((itemNode, i) => {
        const base = `features[${i}]`;
        const item = itemNode as YamlNode;
        if (!isMap(item)) {
          add("機能が対応表（マップ）ではありません", base, item, "featureId と routes を持つ対応表で書いてください。");
          return;
        }
        checkUnknownKeys(item, FEATURE_KEYS, `${base}.`, add);
        let featureId: string | undefined;
        const idPair = findPair(item, "featureId");
        if (!idPair) {
          add("必須の項目 featureId がありません", `${base}.featureId`, item, "featureId に [A-Za-z0-9_-] の 1〜64 文字を書いてください。");
        } else {
          const v = idPair.value as YamlNode | null;
          if (!isScalar(v) || typeof v.value !== "string" || !FEATURE_ID_PATTERN.test(v.value)) {
            add("featureId の形が正しくありません", `${base}.featureId`, v ?? (idPair.key as YamlNode), "featureId は [A-Za-z0-9_-] の 1〜64 文字で書いてください。");
          } else if (seen.has(v.value)) {
            add(`featureId ${v.value} が重なっています`, `${base}.featureId`, v, "featureId をファイルの中で一意にしてください。");
          } else {
            seen.set(v.value, lineOf(v));
            featureId = v.value;
          }
        }
        let description: string | undefined;
        const descPair = findPair(item, "description");
        if (descPair) {
          const v = descPair.value as YamlNode | null;
          if (!isScalar(v) || typeof v.value !== "string") {
            add("description が文字列ではありません", `${base}.description`, v ?? (descPair.key as YamlNode), "description は文字列で書いてください。");
          } else {
            description = v.value;
          }
        }
        const routes: RouteSpec[] = [];
        const routesPair = findPair(item, "routes");
        const unitsPair = findPair(item, "units");
        if (!routesPair && !unitsPair) {
          add(
            "routes と units のどちらもありません",
            `${base}.routes`,
            item,
            "routes にルートのパスを、または units に起点の関数のシグネチャを、1 件以上書いてください。",
          );
        } else if (routesPair) {
          const rs = routesPair.value as YamlNode | null;
          if (!isSeq(rs) || rs.items.length === 0) {
            add("routes が 1 件以上の並びではありません", `${base}.routes`, rs ?? (routesPair.key as YamlNode), "routes にルートのパスを 1 件以上書いてください。");
          } else {
            rs.items.forEach((rNode, j) => {
              const rBase = `${base}.routes[${j}]`;
              const r = rNode as YamlNode;
              if (!isMap(r)) {
                add("ルートが対応表（マップ）ではありません", rBase, r, "- path: /orders のように書いてください。");
                return;
              }
              checkUnknownKeys(r, ROUTE_KEYS, `${rBase}.`, add);
              const pPair = findPair(r, "path");
              if (!pPair) {
                add("必須の項目 path がありません", `${rBase}.path`, r, "path にルートのパス（例：/orders）を書いてください。");
                return;
              }
              const v = pPair.value as YamlNode | null;
              if (!isScalar(v) || typeof v.value !== "string" || v.value.trim() === "") {
                add("path が空でない文字列ではありません", `${rBase}.path`, v ?? (pPair.key as YamlNode), "path にルートのパス（例：/orders）を書いてください。");
                return;
              }
              routes.push({ path: v.value, line: lineOf(v) });
            });
          }
        }
        const units: UnitSpec[] = [];
        if (unitsPair) {
          const us = unitsPair.value as YamlNode | null;
          if (!isSeq(us) || us.items.length === 0) {
            add("units が 1 件以上の並びではありません", `${base}.units`, us ?? (unitsPair.key as YamlNode), UNIT_FIX);
          } else {
            const seenUnits = new Set<string>();
            us.items.forEach((uNode, j) => {
              const uItem = `${base}.units[${j}]`;
              const u = uNode as YamlNode;
              if (!isScalar(u) || typeof u.value !== "string" || u.value === "") {
                add("units の値が空でない文字列ではありません", uItem, u, UNIT_FIX);
                return;
              }
              if (!UNIT_SIGNATURE_PATTERN.test(u.value)) {
                const why = /\s/u.test(u.value) ? "空白を含んでいます" : "<相対パス>#<名前> の形ではありません";
                add(`units の値 ${u.value} が${why}`, uItem, u, UNIT_FIX);
                return;
              }
              if (seenUnits.has(u.value)) {
                add(`units の値 ${u.value} が同じ機能の中で重なっています`, uItem, u, "同じシグネチャは機能の中で 1 度だけ書いてください。");
                return;
              }
              seenUnits.add(u.value);
              units.push({ signature: u.value, line: lineOf(u) });
            });
          }
        }
        if (featureId !== undefined) features.push({ featureId, description, routes, units });
      });
    }
  }

  if (issues.length > 0) throw new InputError(sortIssues(issues));
  return { schemaVersion, features };
}

/** 字句の段階の確かめ：タグ・アンカー・別名・%TAG の指示・2 つめ以降の文書を、行つきの誤りにする。 */
function checkLexical(text: string, displayPath: string): InputIssue[] {
  const lineCounter = new LineCounter();
  const parser = new Parser(lineCounter.addNewLine);
  const issues: InputIssue[] = [];
  let documents = 0;
  const lineAt = (offset: number): number => lineCounter.linePos(offset).line;

  const visit = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const v of value) visit(v);
      return;
    }
    if (value === null || typeof value !== "object") return;
    const tok = value as { type?: unknown; offset?: unknown; source?: unknown };
    if (typeof tok.type === "string" && typeof tok.offset === "number") {
      const line = lineAt(tok.offset);
      if (tok.type === "anchor") {
        issues.push({ reason: "アンカー（&）は使えません", file: displayPath, line, fix: "アンカーを除き、値をそのまま書いてください。" });
      } else if (tok.type === "alias") {
        issues.push({ reason: "別名（*）は使えません", file: displayPath, line, fix: "別名を除き、値をそのまま書いてください。" });
      } else if (tok.type === "tag") {
        issues.push({ reason: "タグ（!）は使えません", file: displayPath, line, fix: "タグを除いてください。" });
      } else if (tok.type === "directive" && typeof tok.source === "string" && tok.source.startsWith("%TAG")) {
        issues.push({ reason: "%TAG の指示は使えません", file: displayPath, line, fix: "%TAG の行を除いてください。" });
      }
    }
    for (const [k, v] of Object.entries(value)) {
      if (k !== "source" && typeof v === "object") visit(v);
    }
  };

  // lineCounter は parse の進みに合わせて行の始まりを覚えるので、すべての字句を読み終えてから位置を求める。
  const tokens = Array.from(parser.parse(text));
  for (const token of tokens) {
    if (token.type === "document") {
      documents += 1;
      if (documents >= 2) {
        issues.push({
          reason: "2 つめ以降の文書は使えません",
          file: displayPath,
          line: lineAt(token.offset),
          fix: "--- で区切った 2 つめ以降の文書を除き、1 つの文書にしてください。",
        });
      }
    }
    visit(token);
  }
  return issues;
}

type AddIssue = (reason: string, item: string, node: YamlNode | null | undefined, fix: string) => void;

function checkUnknownKeys(map: YAMLMap, allowed: readonly string[], prefix: string, add: AddIssue): void {
  for (const pair of map.items) {
    const keyNode = pair.key as YamlNode | null;
    const key = isScalar(keyNode) ? String(keyNode.value) : "(キー)";
    if (!isScalar(keyNode) || typeof keyNode.value !== "string" || !allowed.includes(keyNode.value)) {
      add(`知らないキー ${key} があります`, `${prefix}${key}`, keyNode, `使えるキーは ${allowed.join("・")} です。`);
    }
  }
}

function findPair(map: YAMLMap, key: string): Pair | undefined {
  return map.items.find((p) => isScalar(p.key) && p.key.value === key);
}

function firstLine(s: string): string {
  return s.split(/\r\n|\r|\n/)[0] ?? "";
}

function sortIssues(issues: InputIssue[]): InputIssue[] {
  // 行の決まらないものを先に、そのあと行の順。同じ行は見つけた順（安定な並べ替え）。
  return issues
    .map((issue, index) => ({ issue, index }))
    .sort((a, b) => {
      const la = a.issue.line ?? -1;
      const lb = b.issue.line ?? -1;
      return la !== lb ? la - lb : a.index - b.index;
    })
    .map((x) => x.issue);
}
