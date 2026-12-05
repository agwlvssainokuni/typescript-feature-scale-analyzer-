import fs from "node:fs";
import path from "node:path";
import { InputError, InternalError } from "../core/errors.ts";

export const MAX_RUN_DIRECTORY_ATTEMPTS = 16;

/** 時刻と乱数は外から渡せる作りにする（テストでは固定の値を渡す）。 */
export interface RunIdSources {
  now: () => Date;
  /** 4 バイトの乱数（8 桁の 16 進になる）。 */
  randomBytes: () => Uint8Array;
}

export interface RunDirectory {
  runId: string;
  startedAt: Date;
  /** 実行のディレクトリの絶対パス。 */
  path: string;
}

function pad(n: number, width = 2): string {
  return n.toString().padStart(width, "0");
}

/** 開始時刻（UTC、秒の単位）の `yyyyMMddTHHmmssZ` の形。 */
export function formatRunTimestamp(d: Date): string {
  return (
    `${pad(d.getUTCFullYear(), 4)}${pad(d.getUTCMonth() + 1)}${pad(d.getUTCDate())}` +
    `T${pad(d.getUTCHours())}${pad(d.getUTCMinutes())}${pad(d.getUTCSeconds())}Z`
  );
}

/** 開始時刻の表示（UTC、秒の単位、ISO 8601）。 */
export function formatStartedAt(d: Date): string {
  return `${pad(d.getUTCFullYear(), 4)}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}T${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())}Z`;
}

function hex(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < 4; i++) s += (bytes[i] ?? 0).toString(16).padStart(2, "0");
  return s;
}

/**
 * 出力先の下に新しい実行のディレクトリ `<出力先>/<実行ID>/` を作る（FR7.1）。
 * 同じ名前が既にあれば別の乱数で作り直し（最大 16 回）、既にあるディレクトリには書かない。
 */
export function createRunDirectory(outputDir: string, sources: RunIdSources): RunDirectory {
  const base = path.resolve(outputDir);
  try {
    fs.mkdirSync(base, { recursive: true });
    if (!fs.statSync(base).isDirectory()) throw new Error("not a directory");
  } catch (e) {
    throw new InputError([
      {
        reason: `出力先を作れません（${(e as Error).name}）`,
        file: outputDir,
        item: "--output-dir",
        fix: "書き込みのできるディレクトリを --output-dir に指定してください。",
      },
    ]);
  }
  const startedAt = sources.now();
  const stamp = formatRunTimestamp(startedAt);
  for (let attempt = 0; attempt < MAX_RUN_DIRECTORY_ATTEMPTS; attempt++) {
    const runId = `${stamp}-${hex(sources.randomBytes())}`;
    const dir = path.join(base, runId);
    try {
      // recursive を付けないので、既にあれば EEXIST になる（上書きしない）。
      fs.mkdirSync(dir);
      return { runId, startedAt, path: dir };
    } catch (e) {
      if ((e as { code?: string }).code !== "EEXIST") throw e;
    }
  }
  throw new InternalError(`run directory collided ${MAX_RUN_DIRECTORY_ATTEMPTS} times`);
}

/** 実行のディレクトリの中に、固定の名前のファイルを新しく作って書く（UTF-8・BOM なし・LF）。 */
export function writeNewFile(runDir: string, relativeName: string, content: string): void {
  if (content.includes("\r")) throw new InternalError(`output contains CR: ${relativeName}`);
  const target = path.join(runDir, ...relativeName.split("/"));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, { encoding: "utf8", flag: "wx" });
}
