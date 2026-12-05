# エンティティ（Entities）

要求 `inception/requirements-analysis/requirements.md` と、ツールのコードの知識（`aidlc/spaces/default/codekb/typescript-feature-scale-analyzer-/`）の既存のエンティティ（単位・呼び出し箇所・未解決の呼び出し）を土台にした、この作業で足す・変えるもの。

```yaml
entities:
  - name: ExcludePattern
    description: 利用者が --exclude で指定した除外の glob の 1 つ
    attributes:
      - { name: text, type: string, required: true, constraints: "空でない。[ ] { } \\ を含まない。先頭の / と ./ ../ の段を含まない。空の段を含まない。** は段の全体としてだけ書ける" }
      - { name: matchedFileCount, type: integer, required: true, min: 0, description: "当たったファイルの数。0 なら警告を出す" }
    relationships:
      - { to: SourceFile, cardinality: "0..*", direction: "ExcludePattern -> SourceFile（当たったもの。1 つのファイルに複数のパターンが当たることもある）" }

  - name: SourceFile
    description: tsconfig.json から読んだファイル（既存）。除外の印を足す
    attributes:
      - { name: relativePath, type: string, required: true, unique: true }
      - { name: excluded, type: boolean, required: true, default: false, description: "除外に当たったか。true なら計測・到達・按分・合計に入れないが、型の解決には残す" }

  - name: FlowSite
    description: 関数の値がある型の場所へ流れ込む、ソースの中の 1 か所（代入・引数・JSX の属性・戻り値）
    attributes:
      - { name: kind, type: enum, required: true, allowed: [ASSIGNMENT, ARGUMENT, JSX_ATTRIBUTE, RETURN] }
      - { name: targetSymbol, type: reference, required: true, description: "流れ込む先の記号（プロパティ・引数・変数・props のメンバー）" }
      - { name: sourceExpression, type: reference, required: true, description: "流れ込む値の式" }

  - name: ImplementationCandidate
    description: 呼び出し先の候補になった実装
    attributes:
      - { name: implementationNode, type: reference, required: true, description: "関数・メソッド・アロー関数の宣言" }
      - { name: owningUnit, type: reference, required: false, description: "実装を含む単位（実装そのものが単位ならそれ）。除外したファイルにあれば空" }
      - { name: via, type: enum, required: true, allowed: [VALUE_FLOW, INHERITANCE] }

  - name: ExpandedCall
    description: 実装へ広げる対象の呼び出しの式 1 つと、その結果
    attributes:
      - { name: callSiteId, type: string, required: true, description: "<相対パス>:<行>:<列>" }
      - { name: callerUnit, type: reference, required: true }
      - { name: targetKind, type: enum, required: true, allowed: [INTERFACE_MEMBER, TYPE_MEMBER, VALUE_HOLDER, ABSTRACT_METHOD, OVERRIDDEN_METHOD], description: "rules.md の「宣言の種類と集め方」の表の行に対応" }
      - { name: outcome, type: enum, required: true, allowed: [RESOLVED, PARTIAL_FLOW, NO_VALUE_FLOW, NO_IMPLEMENTATION, FLOW_LIMIT, EXTERNAL], description: "RESOLVED と EXTERNAL は未解決を作らない。ほかは同じ名前の未解決の理由を 1 件作る（rules.md の「結果と未解決の理由の対応」）" }
    relationships:
      - { to: ImplementationCandidate, cardinality: "0..50", direction: "ExpandedCall -> ImplementationCandidate" }
      - { to: UnresolvedCall, cardinality: "0..1", direction: "ExpandedCall -> UnresolvedCall" }

  - name: FlowIndex
    description: 解析の前に 1 度だけ作る索引（除外していないソースのファイルの全体から）
    attributes:
      - { name: flowsBySlot, type: map, required: true, description: "受け口の鍵（宣言のノードの相対パスと位置）→ 流れ込む値の式の一覧（相対パス・行・列の順）" }
      - { name: descendantsByType, type: map, required: true, description: "クラスかインターフェースの宣言の鍵 → それを祖先に持つソースのクラスの一覧（推移的）" }

  - name: UnresolvedCall
    description: 未解決の呼び出し（既存）。理由に 3 つを足す
    attributes:
      - { name: reason, type: enum, required: true, allowed: [RECEIVER_UNKNOWN, AMBIGUOUS, NO_IMPLEMENTATION, DYNAMIC, RESOLVER_ERROR, NO_VALUE_FLOW, PARTIAL_FLOW, FLOW_LIMIT] }

  - name: ComparisonResult
    description: 改善の前の版と後の版を mastersmith2 で同じ定義で数えた結果
    attributes:
      - { name: srcUnreachedCodeRatio, type: decimal, required: true, description: "前・後それぞれ。除外の後の src の code の未到達 ÷ src の code" }
      - { name: unresolvedByReason, type: map, required: true }
      - { name: baselineCommit, type: string, required: true, description: "前の版のコミットの ID" }
      - { name: valueHolderCallsWithoutEdge, type: integer, required: true, description: "宣言が引数・分割代入・変数・プロパティにある関数の呼び出しで、ソースの単位への辺がないもの。両方の版に同じ関数で数える" }
      - { name: lostEdges, type: list, required: true, description: "前の版にあって後の版にない辺。両方の版で除外を同じ段階で当てたうえで比べる。空であること" }
      - { name: elapsedSeconds, type: decimal, required: true }
```

## まとめ

- 除外は `ExcludePattern` と `SourceFile.excluded` で表し、型の解決には残す。
- 広げる呼び出しは `ExpandedCall` で、候補は `ImplementationCandidate`。値の流れの場所は `FlowSite`。候補の上限は 50 件。
- 流れ込む場所と継承は、解析の前に `FlowIndex` として 1 度だけ作る。
- 未解決の理由に `NO_VALUE_FLOW`・`PARTIAL_FLOW`・`FLOW_LIMIT` を足す。
- 比べの結果は `ComparisonResult` にまとめる。
