// テストのファイル。計測の対象にしない。
import { formatName } from "./format";

export const trimmed = formatName(" a ") === "a";
