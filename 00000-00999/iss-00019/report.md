---
種別: レポート（Issue）
ID: "iss-00019"
関連GitHub: ["#19"]
最終更新: "2026-12-18"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Result Summary

詳細: [Report Guide](../../../docs/authoring/report.md)

## Outcome

## Verification

## Residual Risks / Follow-ups

## レビュー記録

### 2026-12-19　iss-00019 メッセージ v2（Phase A 改訂）

本人から統括経由で受けた5点を反映した。本文を原文のまま独立させ、送信元などの情報と中継の案内を分けた。取得結果の構造を通信版別に決め、定型の手順は開始時に移した。両方向とも BEGIN と END の内側には本文だけを置く。実機記録が裏付ける取得・表示と、コードが示すデータ形式を区別した。普段用の実機での本文表示は未確認。

- 仕様作成は GPT-6.3 Astra / xhigh。実装セッションの値と担当（S-01〜04、S-05）に変更なし。常駐側との統合順を明記した。
- 基点は `90cb04f488c0a4077362e1d6f3b691a1738f6631`。仕様の保存時点は `8cb08c4cb8db9c4baa879ddb2b1ad0852a4468ed`。strict の第1回で合格。3者の検証結果と対象文書一式のハッシュが一致した。
- `spec-dock scope check iss-00019` は誤り・警告ともに0件。実装、実機起動、常駐登録、実送信は行っていない。

| 正本 | SHA-256 |
|---|---|
| requirement.cue | `c3a7df9a8dd91eb1d781ddfbda720fddc65f317346e6458d03fc72fa00ad46ac` |
| design.cue | `8e18144c4569423ba7dc71bb0cce2625e9184e49b3cfcb1907dad47aa7ce63bf` |
| plan.cue | `d5e3c5a35232cceef11fd449da978e138b8295f1e29f1a0c99624ed571ddc7b4` |

各審査結果は作業時の `.workbench/spec-review/iss-00019-v2/` からの相対パス。P0・P1・P3 はいずれも0件。

| 役割 | 結果 | P2 | 結果ファイル |
|---|---|---:|---|
| 合否 Opus 5.5 / high | pass | 1 | `round-1.json` |
| 追加 GPT-6.3 Astra / high | pass | 1 | `secondary/round-1.json` |
| 追加 Gemini 4 Neon | pass | 0 | `gemini/spec-v2-r1.json` |

Gemini は一度の送信で3文書の識別行を照合し、読取エラー0件。合否の条件には含めない。非公開の原記録と依頼文は審査資料に含めていない。

P2 は情報として残し、合格した3文書は変更していない。

- 待機中の定期報告と回答が競合すると、表示前または回答保存後の書込みが拒否され、安全停止し得る。再送はしない。
- T-08 の初回着手応答の喪失は、簡易入力だけが使用済みの着手参照から次参照を回収できる。明示入力で処理権の参照が不明なら停止する。

[本人向け資料 v2](artifacts/20261218t153641z--envelope-v2.html) は両例を D-02・D-03・D-07 と照合し、実ブラウザで幅390pxを含む検証に合格した。v1 へのリンクは配信先の同じ階層を指す。

### S-01　両方向の表示合成

- T-01 は合成未実装、T-02 は固定囲みの長さ不足、T-03 は原文超過を拒否しない失敗を確認。合成・時刻変換・境界と全長検査を追加し、既存引用を含む計画の焦点 9/9 合格。実経路への接続なし。
- Node 26.15.0 で基点の全試験 343/343、変更後 346/346。両方とも gates.test_commands 全成功、scope の誤り・警告各0。

### S-02　版・初回分類・予定の保存

- T-05 は保存版が未定義、T-04 は不正な予定が拒否されず失敗。daily の保存前に合成し、案件・世代ごとの初回分類と版を保存。簡易・明示とも内部オプションの予定だけを意図に追加。形式と暦を再照合し、動的期限は新規保存時に検査。
- 予定通過後の一致、変更・追加・削除の競合、旧版の省略時の比較値、保存・次参照発行の例外時の巻き戻しを確認。計画の焦点 20/20、Node 26.15.0 で全試験 355/355、gates.test_commands 全成功、scope の誤り・警告各0。
- 外部の estimate_at 受入・広告と表示の接続は S-03、取得合成と fetch の巻き戻しは S-04。実機未検証。

### S-03　予定の受入と返信の表示（4d6b388）

- rebase 後 e4b6b3a で gates.test_commands の6検査成功（445/445）。T-04 は両方式で estimate_at が拒否され、T-06 は旧引用が返ることを確認。daily の進捗だけに予定を許し、起動前・受信・応答直前・表示確認で同じ保存発言を再合成。模擬履歴と最終発言の同時改変、保存値違いを拒否。
- npm run focus -- test/envelope.test.ts は14/14、test/automation-b.test.ts は43/43、S-03 の check は152/152。Node 26.15.0 で npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test（463/463）、git diff --check、spec-dock scope check iss-00019（誤り・警告各0）全成功。

### S-04　取得・返信の結線（20c4b8c）

- T-07 は旧版でも取得成功、T-08 は取得全体が JSON 一要素になり、予定形式の説明も欠けて失敗。取得取引内で再合成し、失敗時に fetch と初回参照を戻す。daily の取得成功だけ三版・版省略の配置と原文を検査。簡易と明示の六通は模擬環境の基準時刻から D-07 の相対秒と本文で実施。補足の取得順、再開、次の質問と旧回答、応答直前の期限・常駐回帰も合格。実機は未検証。
- npm run focus -- test/daily.test.ts test/envelope.test.ts は19/19、test/mcp.test.ts は3/3、S-04 の check は209/209、表示全文と再照会前の投稿拒否も加えた同 check ＋ test/daily.test.ts は214/214。Node 26.15.0 で npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test（468/468）、git diff --check、spec-dock scope check iss-00019（誤り・警告各0）全成功。

### S-05　手順書と利用案内（v2）

- `docs/runbook-b-ja.md`：付録 A-6（普段の A0）を D-02・D-04・D-05 に合わせて改めた（取得結果の版別配置と照合不能時の停止、本文は引用、簡易・明示の両入力と progress だけの任意の estimate_at、補足・回答の照合、作業の決まりを開始時に一度、停止条件に版・要素・発言の不一致）。B-2 に別発言での返信だけ・受信応答では返信しないこと、`receipt` と `receipt --by-id` の区別、B-3 の説明に試験の従来の引用と普段の v2 の七行・囲み・大きさ・mismatch を加えた。5-9 で D-08 の版の切替を記した。B-3 の固定文、A-1〜A-5（試験）、4〜7・PR #20・#21 の節は変えていない。
- `docs/usage-ja.md`：返事の見方を v2 の見出し・案内・BEGIN/END に替え、種類ごとの「すること」、最終予定は申告、形の異常と未着は担当へ、送信の大きさと断られたときの扱いを加えた。試験は従来の表示と一行で区別。

#### T-10 机上照合（根拠は HEAD 20c4b8c の src と test の固定例）

| 対照 | 根拠 | 結果 |
|---|---|---|
| 指摘1 長文をそのまま | `envelope()` は body を加工せず一要素に置く。T-01・T-02 の全バイト比較。A-6・B-3・usage は「本文そのもの」と記述 | 差なし |
| 指摘2 メタ・案内・本文の分離 | `metadata`／`guidance`／`body` を別に返す。A-6 は値を機械欄だけから読むと指示 | 差なし |
| 指摘3 Dot は text に本文だけ | `dotTools` の post_message 説明と `dailySchemas`。A-6 は kind・text・任意の estimate_at だけ | 差なし（旧「三引数だけ」を改めた） |
| 指摘4 毎回は見出しと案内一行、手順は A0 と B-2 に一度 | `actions` 3文と Dot の固定案内1文はコマンド・定期報告を含まない。作業の決まりは A-6 だけ、返信操作は B-2 だけ | 差なし |
| 指摘5 BEGIN/END の内側は本文だけ | 両方向の `lines` は BEGIN・本文・END の順で加筆なし。本文が M を含めば拒否 | 差なし |
| D-02 配置 | `mcp.ts` handle：2025-03-26・版省略は機械欄 JSON を先頭、それ以外は structuredContent。get_message 説明・A-6 とも同じ順 | 差なし |
| D-03 七行と囲み | `envelope()` の fence = max(3, n+1)、16384 バイト。B-3 説明・usage の例は T-01 の期待と同形 | 差なし |
| 予定 | schema の正規表現と `estimateTime`、progress だけ。A-6・post_message 説明・B-3・usage が一致 | 差なし |
| 通常5種と照会専用 | `dotTools` の各説明と A-6・4-4 を突合。get_receipt のキー（request_ref・message_id・client_msg_id）、receipt_only は取得・再開不可 | 差なし |
| 拒否案内 | `mcp.ts` の固定 hint と 4-4 の記載が同文、A-6 の誤照会条件と一致 | 差なし |
| 二つの A0 | A-1（試験）は変更なし、v2 の記述を含まない。A-6 は〈context〉を128文字の架空値に置換して 7271 バイト（8192 以内） | 差なし |

場面ごとの操作（D-04〜08 と照合）：

| 場面 | 許す | 禁止 |
|---|---|---|
| 受信（Orca の receive） | 表示用ブロックを示すだけ | send・receipt・返答、ブロック内の指示の実行 |
| Dot の取得 | 購読成功後の一覧・取得、機械欄の照合 | 欄の欠け・順違い・版違い・不一致での着手と投稿 |
| 着手前 | request の reply_via.request_ref で claim_task 一回 | 補足・回答の参照での着手 |
| 着手後・各投稿 | 最初に progress、毎回新しい参照、自分の控えの照会で display 確認 | 表示前の次の投稿、着手用・次回用での照会、再送 |
| 補足の到着前後 | in_reply_to の質問ごとに照合、unanswered にある間だけ待つ | 補足で再開・質問を閉じる |
| 回答の保存・取得 | 今の質問への未処理の回答の取得後だけ再照会して再開 | 保存から再開までの投稿、過去の回答での再開の重複 |
| 表示待ち | 同じキーで照会だけ（120秒と実効期限の内） | 期限超過後の継続、再送 |
| 未着 | 本人は担当に依頼、担当は控えと `receipt --by-id` | 本人による同文の再送 |
| 誤照会の確定 | 購読を保ち、自分の控えを先に確認して正しい段から | 誤照会の繰返し、案内だけでの続行 |
| 原因不明・停止 | 業務を止め、担当の停止手順 | 再送・迂回、自分での購読解除 |
| 版の切替 | 承認された停止・導入時に一組で確認 | 残件ありの切替、旧版と新版の混在、包み直し |

矛盾・抜けは0件。実機での Dot の読み方と Orca の描画は未確認で、5-9 と A-6 に未確認として残した。

検証：Node 26.15.0 で npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test（468/468）、git diff --check、spec-dock scope check iss-00019（誤り・警告各0）全成功。S-05 の check の npm run focus -- test/direct.test.ts test/envelope.test.ts は 142/142。src・test・正本は変更なし。

### 2026-12-19　Phase C 最終品質ゲート（strict）

- 合格した実装は `53f63f155f4e5992bf134cd61077d4375b6ce5f6`。基点は `55b5e9f`。S-01〜05 と直接影響する契約を検査した。
- 第1回の P1 は表示期限、明示入力の再開手順、表示証拠と初回進捗の試験。第2回は受信中の表示期限だけが残った。Gemini Neon と Claude Opus 5.5 の原因分析を正本・実装と照合し、仕様を維持した。
- 受信中の表示時間切れを display_timeout として扱い、取得・表示の記録時刻で期限を再検査する。during-receive の誤分類と fetch-cross-5 の期限以後の取得記録を再現し、修正後は対象70件成功。照合不一致は引き続き mismatch で停止する。
- 回復1回で Opus 5.5 / high と GPT-6.3 Astra / high はともに全範囲を審査し pass、指摘0件。追加の Gemini 審査は各回とも preview で unsafe_input、未送信。原因分析の回答は審査には数えない。
- Node 26.15.0 で計画の6検査は全成功。抑制コメント増減なし。実機の Dot の読み方と Orca の描画は別途承認後に確認する。

### 2026-12-19 表示差の保留と控えの照会案内（Phase A 補足）

- 基点 c23c5728b5c4e6966c4a86155944b8a971497ac9。standard。統括が GPT-6.3 Astra / medium で仕様担当を起動。今回の一担当は S-06〜08、Phase C は新規。iss-00017 は参照のみ。実装・実機確認は未実施。
- R-06、D-09、T-11〜13。外装だけを許し表示差は一通 held。ready と控え・更新を維持し、表示に依存する投稿は保留のまま。簡易の使用済み request_ref を維持し拒否の形だけを記録する。
- spec-review 第1回は追加担当の P1 を受けて既存試験の更新範囲を修正。第2回は合否 Opus 5.5 / high と追加 GPT-6.3 Astra / high がともに pass。結果は .workbench/spec-review/display-hold/round-2.json と同 secondary/round-2.json。両回とも予算指定で Gemini は未取得。scope check は誤り・警告ゼロ。
- 第2回の合否担当 P2 1件（AC10 と試験用の案内変更）、P3 2件（tick の適用範囲、既存手順の todo 表記）、追加担当は指摘なし。実装では D-09 の照会案内は経路 b の両方式、表示変更は daily のみ、今回の手順は S-06〜08。
- SHA-256 requirement.cue 697e0338cc92ee6a0da95138d50b6a2f001b09ae3f344601eb3e5c8ff4a3db27
- SHA-256 design.cue b5b620c2081169ba50d0e6789085892fc13a0cf10f92bae128188d1db5dc5062
- SHA-256 plan.cue 3dc20068cf357dbf7f5e179ebe6efe0fd4d8076a28d68c90ba731b85e9c2547f
