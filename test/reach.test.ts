import { test } from "node:test";
import assert from "node:assert/strict";
import { computeReach } from "../src/reach/reach.ts";
import type { RouteEntry } from "../src/graph/routes.ts";
import type { CallSite } from "../src/graph/callGraph.ts";
import type { Unit } from "../src/measure/units.ts";

function unit(signature: string): Unit {
  return {
    signature,
    relativePath: signature.split("#")[0]!,
    name: signature.split("#")[1]!,
    startPos: 0,
    endPos: 1,
    startLine: 1,
    endLine: 1,
    declarationKeys: [],
    inUnit: { code: 0, comment: 0, blank: 0 },
  };
}

function route(path: string, elementSig: string | undefined): RouteEntry {
  return { path, relativePath: "src/router.tsx", line: 1, elementTag: elementSig, elementUnit: elementSig ? unit(elementSig) : undefined };
}

function call(caller: string, callee: string): CallSite {
  return { callerSignature: caller, calleeSignature: callee, relativePath: caller.split("#")[0]!, line: 1, column: 1, kind: "CALL" };
}

test("起点から幅優先でたどり、循環でも 1 回だけ到達する（FR5.2・FR5.4・FR5.5）", () => {
  const result = computeReach(
    [
      { featureId: "ORDERS", description: undefined, routes: [{ path: "/orders/", line: 1 }] },
      { featureId: "CUSTOMERS", description: undefined, routes: [{ path: "customers", line: 2 }] },
    ],
    [route("/orders", "p#Orders"), route("/customers", "p#Customers")],
    [
      call("p#Orders", "l#a"),
      call("l#a", "l#b"),
      call("l#b", "l#a"), // 循環
      call("l#b", "l#b"), // 再帰
      call("p#Customers", "l#b"),
      call("l#unused", "l#a"),
    ],
  );
  assert.deepEqual(
    result.reaches.map((r) => [r.featureId, r.signature, r.reachKind, r.distance]),
    [
      ["CUSTOMERS", "l#a", "DIRECT", 2],
      ["CUSTOMERS", "l#b", "DIRECT", 1],
      ["CUSTOMERS", "p#Customers", "ENTRY_POINT", 0],
      ["ORDERS", "l#a", "DIRECT", 1],
      ["ORDERS", "l#b", "DIRECT", 2],
      ["ORDERS", "p#Orders", "ENTRY_POINT", 0],
    ],
  );
  assert.deepEqual([...result.featuresByUnit.get("l#a")!].sort(), ["CUSTOMERS", "ORDERS"]);
  assert.equal(result.featuresByUnit.has("l#unused"), false);
  assert.equal(result.reachedCountByFeature.get("ORDERS"), 3);
  assert.deepEqual(result.warnings, []);
});

test("起点が見つからない機能は警告を集めて続ける（FR5.3）", () => {
  const result = computeReach(
    [
      { featureId: "A", description: undefined, routes: [{ path: "/missing", line: 1 }, { path: "/a", line: 2 }] },
      { featureId: "B", description: undefined, routes: [{ path: "/div", line: 3 }] },
    ],
    [route("/a", "p#A"), route("/div", undefined)],
    [],
  );
  assert.deepEqual(result.warnings, [
    { featureId: "A", path: "/missing", reason: "NO_ROUTE" },
    { featureId: "B", path: "/div", reason: "ELEMENT_NOT_UNIT" },
  ]);
  assert.deepEqual(result.reaches.map((r) => r.signature), ["p#A"]);
  assert.equal(result.reachedCountByFeature.get("B"), 0);
});

test("units のシグネチャに完全に一致する単位が起点になり、一致しないものは警告にして続ける（実アプリ FR1.2）", () => {
  const result = computeReach(
    [
      {
        featureId: "U",
        description: undefined,
        routes: [],
        units: [
          { signature: "src/p.tsx#Page", line: 1 },
          { signature: "src/p.tsx#page", line: 2 }, // 大文字と小文字が違うので一致しない
        ],
      },
      { featureId: "V", description: undefined, routes: [], units: [{ signature: "src/missing.tsx#Gone", line: 3 }] },
      { featureId: "W", description: undefined, routes: [{ path: "/w", line: 4 }], units: [{ signature: "l#b", line: 5 }] },
    ],
    [route("/w", "p#W")],
    [call("src/p.tsx#Page", "l#a"), call("l#a", "l#b")],
    new Set(["src/p.tsx#Page", "l#a", "l#b", "p#W"]),
  );
  assert.deepEqual(
    result.reaches.map((r) => [r.featureId, r.signature, r.reachKind, r.distance]),
    [
      ["U", "l#a", "DIRECT", 1],
      ["U", "l#b", "DIRECT", 2],
      ["U", "src/p.tsx#Page", "ENTRY_POINT", 0],
      ["W", "l#b", "ENTRY_POINT", 0],
      ["W", "p#W", "ENTRY_POINT", 0],
    ],
  );
  assert.deepEqual(result.warnings, [
    { featureId: "U", path: "src/p.tsx#page", reason: "UNIT_NOT_FOUND" },
    { featureId: "V", path: "src/missing.tsx#Gone", reason: "UNIT_NOT_FOUND" },
  ]);
  assert.equal(result.reachedCountByFeature.get("V"), 0);
});
