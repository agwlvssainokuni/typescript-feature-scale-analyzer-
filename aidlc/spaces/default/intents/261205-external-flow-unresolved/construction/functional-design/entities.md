# エンティティ（Entities）

この作業で足すもの・変えるものだけを書きます。土台は、要求 `inception/requirements-analysis/requirements.md` と、前回の設計（`aidlc/spaces/default/intents/261205-precision-exclude/construction/functional-design/entities.md`）のエンティティ（`FlowIndex`・`ExpandedCall`・`UnresolvedCall` など）です。

```yaml
entities:
  - name: FlowResult
    description: 受け口から値の流れをたどった結果（既存）。出どころの種類を分けて持つようにする
    attributes:
      - { name: candidates, type: set, required: true, description: "ソースの候補の実装（既存）" }
      - { name: external, type: boolean, required: true, default: false, description: "外部の出どころがあったか（新規。FR1.2 の 3 種類のどれか）" }
      - { name: unknown, type: boolean, required: true, default: false, description: "本当に不明な出どころがあったか（既存。any・リテラル・残余要素・宣言のない記号・失敗など。外部の出どころはここに入れない）" }
      - { name: limit, type: boolean, required: true, default: false, description: "上限に当たったか（既存）" }
    constraints:
      - "上限に当たらなかった結果だけを、受け口ごとに使い回す（既存の約束）。external も使い回す中身に含める"

  - name: OriginKind
    description: 出どころの種類の呼び名。説明とテストの名前のためだけに使い、実装には持たない（FlowResult は candidates と external・unknown の真偽値だけ）
    attributes:
      - { name: kind, type: enum, required: true, allowed: [SOURCE_CANDIDATE, EXTERNAL_CALL_RESULT, EXTERNAL_VALUE, EXCLUDED_FILE, UNKNOWN] }

  - name: ArrayElementSlot
    description: 配列の分割代入の要素の受け口（新規）。実装では新しい型を作らず、既存の索引（受け口の鍵 → FlowValue の一覧）に「要素の宣言の鍵 → 分割される値の式」を 1 つ足すだけで表す。位置の列は持たない
    attributes:
      - { name: element, type: reference, required: true, description: "分割代入の要素の宣言。受け口の鍵は既存と同じく宣言の位置" }
      - { name: source, type: reference, required: true, description: "いちばん外側の初期値の式。FlowValue の node に入れる。外部なら外部の印、それ以外は不明（ソースの候補へはたどらない）" }

  - name: UnresolvedCall
    description: 未解決の呼び出し（既存）。列を足す
    attributes:
      - { name: column, type: integer, required: true, min: 1, description: "新規。呼び出しの式の始まりの列（1 から数える）" }

  - name: UnresolvedFileEntry
    description: result/unresolved.json の 1 件（新規）
    attributes:
      - { name: reason, type: enum, required: true, allowed: [RECEIVER_UNKNOWN, AMBIGUOUS, NO_IMPLEMENTATION, DYNAMIC, RESOLVER_ERROR, NO_VALUE_FLOW, PARTIAL_FLOW, FLOW_LIMIT] }
      - { name: path, type: string, required: true, description: "対象ルートからの相対パス（/ 区切り）" }
      - { name: line, type: integer, required: true, min: 1 }
      - { name: column, type: integer, required: true, min: 1 }
      - { name: caller, type: string, required: true, description: "呼び出し元の単位のシグネチャ" }
      - { name: expression, type: string, required: true, description: "既存の sanitize と同じ加工（200 コードポイントで切って …、制御文字を \\uXXXX）だけをした式。Markdown 用の置き換えはしない" }
    constraints:
      - "項目の順は reason・path・line・column・caller・expression"
      - "ファイル全体の並べ方は path・line・column・expression・reason・caller の全順序"

  - name: ComparisonResult
    description: 前後の比べの結果（既存）。今回の合否に要る数を足す
    attributes:
      - { name: baselineCommit, type: string, required: true, description: "前の版のコミットのハッシュ（取り出した worktree の HEAD から読む）" }
      - { name: externalCallCount, type: integer, required: true, description: "外部の呼び出しの件数（前・後）" }
      - { name: unresolvedPlusExternal, type: integer, required: true, description: "未解決と外部の呼び出しの和（前・後）" }
      - { name: edgesIdentical, type: boolean, required: true }
      - { name: reachAndSizeIdentical, type: boolean, required: true, description: "src の未到達の割合と機能ごとの規模が、分数として完全に一致するか" }
      - { name: unresolvedFileCount, type: integer, required: true, description: "後の版の CLI を fsa-out/ の下に動かしてできた result/unresolved.json の件数" }
```

## まとめ

- `FlowResult` に `external` を足し、外部の出どころと、本当に不明な出どころ（`unknown`）を分けて持つ。
- 配列の分割代入の要素を受け口として索引に足す（`ArrayElementSlot`）。分割される値が外部なら外部の印、それ以外は不明で、辺は増えない。
- 未解決に列を足し、`result/unresolved.json` の 1 件 `UnresolvedFileEntry` を定める。
- 比べの結果に、今回の合否に要る数（外部の件数、未解決と外部の和、一致の判定）を足す。
