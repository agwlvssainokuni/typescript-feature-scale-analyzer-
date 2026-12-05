import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { InputError } from "../core/errors.ts";
import type { InputIssue } from "../core/errors.ts";
import { applyExcludes } from "./exclude.ts";
import type { ExcludeMatch, ExcludePattern } from "./exclude.ts";

export interface SourceFileEntry {
  /** 対象ルートからの相対パス（`/` 区切り）。 */
  relativePath: string;
  absolutePath: string;
}

export interface ScannedProject {
  /** 対象ルートの絶対パス（実体のパス）。 */
  rootDir: string;
  /** 相対パスの辞書順。 */
  files: SourceFileEntry[];
  /** プログラムを組み立てるための、tsconfig.json のコンパイラの設定。 */
  compilerOptions: ts.CompilerOptions;
  /** プログラムの根になるファイル（tsconfig.json が含むすべて。型の宣言のファイルも含む。除外したファイルも残す）。 */
  programFiles: string[];
  /** --exclude に当たって files から外したファイル（相対パスの辞書順）。型の解決にだけ使う（BR2.3）。 */
  excludedFiles: SourceFileEntry[];
  /** パターンごとの当たったファイルの数（書いた順。BR2.4・BR2.6）。 */
  excludeMatches: ExcludeMatch[];
}

const TEST_FILE_SUFFIXES = [".test.ts", ".test.tsx", ".spec.ts", ".spec.tsx"];

/** 相対パス（`/` 区切り）が計測の対象か。`.d.ts`・`node_modules`・テストのファイルを除く。 */
export function isTargetRelativePath(relativePath: string): boolean {
  if (!(relativePath.endsWith(".ts") || relativePath.endsWith(".tsx"))) return false;
  if (relativePath.endsWith(".d.ts")) return false;
  const segments = relativePath.split("/");
  if (segments.includes("node_modules") || segments.includes("__tests__")) return false;
  const name = segments[segments.length - 1]!;
  if (TEST_FILE_SUFFIXES.some((s) => name.endsWith(s))) return false;
  return true;
}

/** 文字列の辞書順（UTF-16 の符号の単位の順。ロケールによらない）。 */
export function compareStrings(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * 対象ルート直下の tsconfig.json を読み、対象ルートの配下の `.ts`・`.tsx` を列挙する。
 * 言語サービスのプラグインは読み込まない（設定の値として読むだけ）。
 * excludes に当たったファイルは files から外して excludedFiles に置く。プログラムの根（programFiles）には残す（BR2.3）。
 */
export function scanProject(projectRoot: string, excludes: readonly ExcludePattern[] = []): ScannedProject {
  let rootDir: string;
  try {
    rootDir = fs.realpathSync(path.resolve(projectRoot));
    if (!fs.statSync(rootDir).isDirectory()) throw new Error("not a directory");
  } catch {
    throw new InputError([
      {
        reason: "対象ルートがないか、ディレクトリではありません",
        item: "--project-root",
        file: projectRoot,
        fix: "tsconfig.json のあるディレクトリを --project-root に指定してください。",
      },
    ]);
  }

  const configPath = path.join(rootDir, "tsconfig.json");
  if (!fs.existsSync(configPath)) {
    throw new InputError([
      {
        reason: "対象ルートの直下に tsconfig.json がありません",
        file: "tsconfig.json",
        item: "--project-root",
        fix: "tsconfig.json のあるディレクトリを --project-root に指定してください。",
      },
    ]);
  }

  const read = ts.readConfigFile(configPath, ts.sys.readFile);
  if (read.error) {
    throw new InputError([diagnosticToIssue(read.error)]);
  }
  const parsed = ts.parseJsonConfigFileContent(read.config, ts.sys, rootDir, undefined, configPath);
  // 18003：対象のファイルが 1 つもない。誤りにせず、0 件として続ける。
  const errors = parsed.errors.filter((d) => d.code !== 18003);
  if (errors.length > 0) {
    throw new InputError(errors.map(diagnosticToIssue));
  }

  const files: SourceFileEntry[] = [];
  const seen = new Set<string>();
  for (const fileName of parsed.fileNames) {
    const abs = path.resolve(fileName);
    const rel = path.relative(rootDir, abs);
    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) continue;
    const relativePath = rel.split(path.sep).join("/");
    if (!isTargetRelativePath(relativePath) || seen.has(relativePath)) continue;
    seen.add(relativePath);
    files.push({ relativePath, absolutePath: abs });
  }
  files.sort((a, b) => compareStrings(a.relativePath, b.relativePath));

  // 除外を当てる（BR2.2）。当たったファイルは計測の対象から外すが、型の解決のためプログラムの根には残す（BR2.3）。
  const { excluded, matches } = applyExcludes(
    files.map((f) => f.relativePath),
    excludes,
  );
  const excludedFiles = files.filter((f) => excluded.has(f.relativePath));
  const keptFiles = files.filter((f) => !excluded.has(f.relativePath));

  // 出力（emit）はしないので、出力に関わる設定はプログラムを組み立てる前に消しておく。
  const compilerOptions: ts.CompilerOptions = { ...parsed.options, noEmit: true };
  delete compilerOptions.plugins;
  return { rootDir, files: keptFiles, compilerOptions, programFiles: [...parsed.fileNames], excludedFiles, excludeMatches: matches };
}

function diagnosticToIssue(d: ts.Diagnostic): InputIssue {
  const issue: InputIssue = {
    reason: `tsconfig.json を読めません：${ts.flattenDiagnosticMessageText(d.messageText, " ")}`,
    file: "tsconfig.json",
    fix: "tsconfig.json の書き方を直してください。",
  };
  if (d.file && d.start !== undefined) {
    issue.line = d.file.getLineAndCharacterOfPosition(d.start).line + 1;
  }
  return issue;
}
