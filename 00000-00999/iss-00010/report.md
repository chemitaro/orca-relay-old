---
種別: レポート（Issue）
ID: "iss-00010"
関連GitHub: ["#10"]
最終更新: "2026-12-17"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Result Summary

詳細: [Report Guide](../../../docs/authoring/report.md)

## Outcome

経路 b の承認後の実証に必要な入口・配送・読取・停止と手順を整備した。旧モードは自動削除を廃止し、残存一覧を基に所有者が撤収する。S-01〜23 の全差分を検証した。

## Verification

合格コミット `df292f6c07f2022a364dbfd4a697a4414e02d145`。Node v26.15.0、全232件成功。検査とレビューの詳細は末尾に記載。

## Residual Risks / Follow-ups

実機での接続・読取・送信、承認の取得、外部サービスの成立は未判定。PR の CI 確認は統括が引き継ぐ。

## レビュー記録

2026-12-17　Phase A の spec-review に第1回で合格。基点は 262e9b55073a8a7590f13784d1d8c880eeb27698。対象は t-4bsx の7行版を反映した次の3文書。説明資料も更新した。実装・実証・承認は含まない。

| 文書 | 合格版 SHA-256 |
|---|---|
| requirement.cue | e4185609564e1f2fef9daa85c9e0944b9dcf8d72b722c756d5a879cab774bd54 |
| design.cue | 68b1171df2826d12486cb6d5eec3003a047944e6618ac81c64363917d53af71a |
| plan.cue | fdd2feffd0e32ff008b1729f8a48548a3ea225b377ca60542917ddea6c44f200 |

審査記録は仕様担当の作業ツリー内の `.workbench/spec-review/iss-00010/`。入力は `packet.json`、照合は `review-response.md`。両結果とも validate-review.py で再検査し、同じ基点で valid=true。審査前後で対象の SHA-256 と作業ツリーの状態が一致した。

- 合否担当 Opus 5.5 / high は `round-1.json` で合格。P0・P1・P2 は0件、P3 が1件。D-06 の待機中の進捗と5分時点の進捗を別々に送る場合、見積例の11回に1回加わる。実際の予約と起動数を照合する。外部原本は仕様担当が確認し、この審査では出典記載を前提にした。
- 追加担当 GPT-6.3 Astra / high は `secondary/round-1.json` で合格。P0・P1・P3 は0件、P2 が1件。D-08 の控えだけでは意図的な返信留保と回答の投稿拒否を区別できない。模擬側の呼出し履歴で区別できる。情報提供の2件は未修正。
- Gemini 4 Neon は `packet-gemini.json`（出力先のみ別）で送信前の preview が worktree_changed、exit 20。未送信で予約取消済み、結果は未取得。入力を変更していない。

`spec-dock scope check iss-00010` は誤り・警告とも0件、`git diff --check` は成功。コード・設定・試験は未変更。次は Phase B の S-01〜13。実操作は本人の個別承認後の別 Issue に残る。

### 2026-12-17　P0-2 の読取条件の改訂

Phase A 改訂の strict spec-review は第1回で合格。対象実装は `8dd60fa9e1824599cfe0a41687975761e36b1332`。t-4bsx §2・4 に従い AC2・15、D-01・02・07・10、T-02 と説明資料を更新した。中継は読取の件数を集計し、本人と統括が手順書の非公開欄に各回の種類と見える共通枠を記録する。

| 文書 | 合格版 SHA-256 |
|---|---|
| requirement.cue | 2c79e6863e82724717b88b91e4d8958d9a4ac0c9129969b23adc68de31181f72 |
| design.cue | cdb4f7085ca7208b38b9d330109f1585cc673f3a01f040c8d984763c3bff0834 |
| plan.cue | 59f6ff890777c7909f082a93cab1c7841835cc85d27d5f81c9ceb5c6a3de435b |

審査記録は `.workbench/spec-review/iss-00010/revision-1/` の `packet.json` と `review-response.md`、以下の各結果。前回の記録は保持した。

合否担当 Opus 5.5 / high（`round-1.json`）と追加担当 GPT-6.3 Astra / high（`secondary/round-1.json`）はともに exit 0。validate-review.py で両方とも valid=true、pass を再確認。P0・P1 は全員0件で、修正・反論の対象なし。前後で HEAD、ブランチ、作業ツリーの digest、両入力、対象3文書と審査ディレクトリ外の作業ファイルが一致した。

- Opus の P3 が1件。D-02 の読取依頼と D-07 の各読取の単位が曖昧。T-15 では同じ元依頼の再読取も別の操作番号と行で照合する。
- GPT の P2 が1件。D-06 の起動見積例は11回だが、待機中の進捗も送る標準試行では手順書と試験どおり12回。20回の上限は変わらない。いずれも情報提供で合格版は未修正。
- Gemini 4 Neon は出力先のみを分けた `packet-gemini.json` で preview が worktree_changed（exit 20）。未送信、予約取消と gate で cancelled を確認。入力を変えず未取得とした。

`spec-dock scope check iss-00010` は誤り・警告とも0件、`git diff --check` は成功。起動値は仕様改訂を含め変更なし。S-01〜13 の担当と done を保ち、S-14（impl、GPT-6.3 Astra / medium）に旧上限の撤廃と集計・模擬記録の検証、S-15（guide、Opus 5.5 / medium）に仮制約の削除と記録欄の整備を追加した。実装・手順書の変更と実証は今回の対象外。

## Phase B 実装

基点 262e9b5、Node 26.15.0、gates.test_commands の6検査成功、53件全件成功。
- S-01 / T-01 56df628446bb431832a465846799cb30dd67145e　正常設定が1、不正期限が0から修正、3件成功。所有者・リンクは privateRead の検査をコードでも確認。npm run lint、npm run typecheck、npm run focus -- test/preflight.test.ts は成功。
- S-02 / T-02 5f28e5bc56c0c763df22f8cdcf3b656bddf26f59　重複予約の例外なし、打切り時 active の失敗を修正、2件成功。npm run lint、npm run typecheck、npm run focus -- test/budget.test.ts は成功。
- S-03 / T-03 30c494867e31d8121bd7d9e686b88702b852dd63　正常転送401と初期化版欠落を修正、JWTを含む4件成功。npm run lint、npm run typecheck、npm run focus -- test/tunnel.test.ts test/mcp.test.ts は成功。
- S-04 / T-04 3ea1b55400192fc319d5edb622124253025b14b0　分割入力で失敗、異なるIDを受理した事象を修正、2件成功。npm run lint、npm run typecheck、npm run focus -- test/bridge.test.ts は成功。
- S-05 / T-05 4c297f476498c88795553fb33bbf9c005488874c　arm後も初回拒否、破損応答の解析例外を修正、8件成功。npm run lint、npm run typecheck、npm run focus -- test/subscription-b.test.ts test/subscribe.test.ts は成功。
- S-06 / T-06 f92e6d92f29c3eb817a21b3de31f1f6036cafb8b　4送出に対し計上0を修正、独立受信器と更新競合を含む11件成功。npm run lint、npm run typecheck、npm run focus -- test/delivery-b.test.ts test/event.test.ts は成功。
- S-07 / T-07 43b10ee2eb71f66e096e7df184cc1fde907dd901　購読前attachと未取得表示を拒否できない失敗を修正、5件成功。2026-12-17 に設計記載の v1.4.312 公開型 automation-bot-target.ts と automations/automation-definition.ts を再照合。npm run lint、npm run typecheck、npm run focus -- test/automation-b.test.ts test/automation.test.ts は成功。
- S-08 / T-08 397305b014bb72e8cec379aef4c1989c14adbcde　依頼前の単独発言が通る失敗を修正。別親・世代・未取得と再照合を含む8件成功。npm run lint、npm run typecheck、npm run focus -- test/case-b.test.ts test/task.test.ts test/context.test.ts は成功。
- S-09 / T-09 faaf673e7e5e56c12628c3d2f033db5c791dfd20　版数0、主体不足で合格する失敗を修正、独立展開・採点・新規保存の3件成功。npm run lint、npm run typecheck、npm run focus -- test/reading.test.ts は成功。
- S-10 / T-10 6e1e593724afa8bdf9d5f5d92a34511382eb2625　表示前の許可と対照が主試行を待機に戻す失敗を修正、期限前後を含む6件成功。npm run lint、npm run typecheck、npm run focus -- test/control.test.ts test/receipt.test.ts は成功。
- S-11 / T-11 537811b9062cf460ec0c4ff5b167716e05dccaf6　DNS中停止後1送出、元プロセス確認欠落、遅いrun完了でheldがacceptedに戻る失敗を修正、14件成功。npm run lint、npm run typecheck、npm run focus -- test/drain.test.ts test/roundtrip.test.ts は成功。
- S-12 / T-12 53b8e3ae8abec61a6cceb639f8af69413c5bba04　待受0、予約拒否、変更後も2口残存、更新中に送信件数2対3、旧購読の失効見逃しを修正。13件成功。npm run lint、npm run typecheck、npm run focus -- test/p0.test.ts は成功。

### 結合結果と引継ぎ

2026-12-17、iss-00010 の 53b8e3ae8abec61a6cceb639f8af69413c5bba04 で npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test、git diff --check、spec-dock scope check iss-00010 を順に実行、全て exit 0。90件成功、失敗・取消・省略・todo 各0。scope の誤り・警告とも0。基点からの git diff --check も成功。検証ログは .workbench/implement/iss-00010/base.log と final.log。作業ツリー clean。依存追加なし。既存 lock のライセンスは MIT、Apache-2.0 または両者の選択。権限ガードと CI は未変更。

要件と設計の SHA-256 は合格版に一致。plan.cue は S-01〜12 の status だけを done に更新し 4eeddb4b1945da6d3ae34e140641cc3c40479e5fa6c5c1c8348cbcb13c233481。12件を todo に置換して得たハッシュが合格版と一致。S-13 は todo。報告は review-execution §7 により作業用控えへ追記。最終品質ゲート後の正本反映は後続担当。

- T-01〜12 は合成・模擬の範囲で合格。T-12 の通常例は手動予約3、通知4、run 5（待機中と定期を分離）の合計12、検証1、読取1。手動補助例は13。読取不能例は読取0で採点は未判定、通信は継続。表示欠落なら対照を拒否。回答を意図的に送らないことは模擬呼出し列で確認。S-10 の自動生成件名の「延長」は不正確で、主試行の期限は不変、対照は別途保存から120秒。
- 手順書担当は src/trial.example.json、src/trial.ts、src/p0.ts、src/main.ts、src/bridge.ts、src/automation.ts、src/reading.ts と test/p0.test.ts を照合。attach.json の trial と display.trial は登録 id である context_ref を使う。管理入力は JSON 行。arm、reserve、usage、attach、display、control、jobs、notices、status、drain、stop。停止後は --inspect で jobs、notices、withdraw。withdraw の6確認項目は src/drain.ts。読み取り用 Git は新規ディレクトリに生成し、採点表は操作者に限定。
- 実物の起動・購読・外部送信・資格・課金・実データは未検証。権限で作成できないリンク等は実装の検査を照合。実際の隔離、担当の本人性、表示、自動起動、追加課金、撤収は承認後に担当者が別途確認。S-13、最終品質ゲート、PR、CI は未実施。

## S-13 / T-13（手順書）

### 対照表（記載前、2026-12-17、HEAD 53b8e3a）

照合元は t-4bsx §6 の7行・撤収の順・§9、design D-02・D-03・D-05〜D-10、R-06・R-07 の AC10・AC11、plan の verification・gates・rollback・exit、AGENTS.md と .github/workflows/checks.yml、実装（src/main.ts、trial.ts、trial.example.json、p0.ts、budget.ts、automation.ts、case.ts、drain.ts、reading.ts、bridge.ts、webhook.ts の arm）、test/p0.test.ts の操作順。記載前の文書は AGENTS.md と docs/runbook-ja.md（経路 a の `--enable`）だけ。

| # | 項目 | 記載前 | 不足 |
|---|---|---|---|
| C-01 | 検証コマンド（CI 4つ＋手元2つ、順序） | AGENTS.md と workflow は一致。runbook-ja は scope が iss-00005 | 経路 b の版での再現手順なし |
| C-02 | テストと CI が実物に触れない | AGENTS.md にあり | なし |
| C-03 | 版（Node 26.15.0、Orca 1.4.312、承認 SHA） | runbook-ja は 1.4.311 | b の版、`version` 固定値、`sha` の照合なし |
| C-04 | 入口確認済みの事実 | なし | 欠落 |
| C-05 | 承認7行 × 担当・条件・入力・観測・費用・停止・撤収 | なし | 7行すべて欠落 |
| C-06 | §9 本人の手順（2〜8）と各段の一対一 | なし | 欠落 |
| C-07 | 実証の禁止の条件（承認前・料金表示・購読不成立・隔離不成立） | runbook-ja §3 の一般則のみ | b 固有の中止条件なし |
| C-08 | 上限（3時間、打切り10分前、20回、5回、20/30 USD、14日、Orca 0）と実装値（launches≤19、reads≤4、cents≤2000、cents+forecast≤3000） | なし | 欠落 |
| C-09 | 設定見本・資格3ファイル・preflight・起動（`--preflight`、`--enable-b`） | なし | 欠落 |
| C-10 | tunnel-client（--tunnel-id、--mcp-server-url、extra_headers の file: 参照、oauth_discovery disabled、doctor・run） | なし | 欠落 |
| C-11 | 管理入力（arm 5分、reserve、usage、attach、display、control 120秒、status、jobs、notices、drain、stop） | runbook-ja は a の command のみ | b の command 欠落 |
| C-12 | 指示例（Dot の監視指示、Automation 固定文、依頼・質問・補足・回答・進捗・成果の記入例） | なし | 欠落 |
| C-13 | 専用ユーザーと Computers、共通利用枠（5回） | なし | 欠落 |
| C-14 | 合成 Git（`src/reading.ts`、git fsck、採点表の隔離） | なし | 欠落 |
| C-15 | 時刻付き記録欄（D-10 の欄） | なし | 欠落 |
| C-16 | 停止と未送信の確認（drain→解除→stop、--inspect の jobs・notices） | a のみ | b 欠落 |
| C-17 | 撤収の順（§6）と withdraw の6項目、失効（Revoke access、API キー）、削除の担当 | a のみ | b 欠落 |
| C-18 | 失敗時の照合（held の理由、notices の last_kind・missing、F-01〜F-04） | a のみ | b 欠落 |
| C-19 | 判定表（合格・不合格・未判定）と実物の合否は未判定で渡す | a のみ | b 欠落 |
| C-20 | 結果・未確認事項・残存と引渡し先（iss-00006、統括→CTO） | a のみ | b 欠落 |
| C-21 | 模擬で同じ順（test/p0.test.ts） | なし | 欠落 |
| C-22 | 既存手順書と AGENTS.md からの案内 | なし | 欠落 |

### 対照表（記載後）

記載先は docs/runbook-b-ja.md（新規）、docs/runbook-ja.md（別冊への案内）、AGENTS.md「Git と検証」（別冊への案内）。test/p0.test.ts の操作順（発見→arm→reserve monitor→subscribe→reserve initial→attach→request→claim→reserve read→progress→question→message→progress→5分後 progress→answer→claim 再照会→result→reserve control→control→withhold 質問→notices→status→drain→unsubscribe 2回→stop）と、手順書の段 7〜10・6 を机上で突合し一致。実操作は0。

| # | 記載後 | 箇所 |
|---|---|---|
| C-01 | 6コマンドを順に。1〜4 は checks.yml と同順。scope は iss-00010。AGENTS.md の順と一致 | 1 |
| C-02 | AGENTS.md の既存記載で充足（変更不要） | AGENTS.md |
| C-03 | Node 26.15.0、Orca 1.4.312（schema の literal と一致）、`sha` と HEAD の一致 | 1 |
| C-04 | 入口確認済み（2026-12-17、t-4bsx §2） | 0 |
| C-05 | 7行 × 担当・条件・入力・観測・費用・停止・撤収・段 | 2 |
| C-06 | §9 の1〜8と段の対応表。段 8〜10 は §9 外で行6による | 4 |
| C-07 | 中止条件5つ（料金表示、撤回・不明、購読不成立、隔離不成立、不一致）と F-01・F-02 | 3、段 2・6・7 |
| C-08 | 上限表。launches≤19、reads≤4、cents≤2000、cents+forecast≤3000、end≤start+3h、end≤approved+14d、打切り10分前 drain、orca=0（trial.ts、budget.ts と一致） | 3、段 1 |
| C-09 | 乱数3ファイル（改行なし32バイト、相異）、0700/0600、.git なし、全項目の表、`--preflight` の exit 0/1 と表示、`--enable-b`、起動後の書換えで停止 | 段 1・5 |
| C-10 | --tunnel-id、--mcp-server-url（loopback:dotPort/mcp）、X-Relay-Forwarder の file: 参照、oauth_discovery disabled、CONTROL_PLANE_API_KEY は専用プロセスのみ、doctor・run・ready・polling | 段 5 |
| C-11 | arm（発見後、5分）、reserve（manual/read）、usage（7項目、不受理で停止）、attach（saved=true、show 照合）、display（10項目）、control（120秒）、status、jobs、notices、drain、stop。p0.ts・automation.ts・case.ts・webhook.ts と一致 | 段 7〜10、6 |
| C-12 | Dot の監視指示の1文、Automation 固定文（automation.ts の prompt と同文）、bot tools add・automations create、主試行11行の記入例、対照の質問例 | 段 7〜10 |
| C-13 | 標準ユーザー、隔離の先確認、Allow → Allow access、オンライン維持、共通の枠5回 | 段 4、2 行5 |
| C-14 | `node src/reading.ts <新ディレクトリ>`、north/south/request/answer、重複時の再生成、git fsck --full、読み取り専用コピー、採点表と税込条件を渡さない | 段 5 |
| C-15 | 記録欄（時刻、段、担当、操作、別名、観測、残枠、未測定、判定、次の照合先）と段 9 の14時刻、時計の基準、公開と非公開の分離 | 5 |
| C-16 | drain→監視解除→stop、緊急時の即停止、解除不能時に再起動しない、--inspect の jobs・notices、absent を未送信の証明にしない | 6 |
| C-17 | 撤収6段（§6 の順）と担当・証拠、Revoke access（Offline 不足）、キー失効、withdraw の6項目（drain.ts と一致）、removed/denied/remaining、trial.json の扱い | 7 |
| C-18 | held の理由ごとの照合、notices の last_kind・last_at・missing、F-03・F-04 | 6、10 |
| C-19 | 判定表12行、P0-1〜3・対照・停止・撤収、模擬と承認だけで適合と書かない | 8 |
| C-20 | 渡すもの、置き場（iss-00006 の report.md と非公開の記録）、渡す先（統括→CTO）、未確認8点 | 9 |
| C-21 | `npm run focus -- test/p0.test.ts` で同じ順を先に確認 | 1 |
| C-22 | runbook-ja 冒頭と AGENTS.md から案内 | — |

欠落0。公開の検査：個人のパス・メール・アカウント名・秘密・本人の原文の混入なし（grep で確認）。ID・本文は非公開の記録にだけ書くと明記。

- S-13 / T-13 c94947b9233555154aebf4b4df21c9a551d8d96f　記載前の対照で22項目中 C-02 以外の不足を記録、記載後に欠落0。2026-12-17、npm run lint、npm run typecheck、npm test（90件成功、失敗・省略0）、npm run focus -- test/p0.test.ts（13件成功）、git diff --check、spec-dock scope check iss-00010（誤り・警告0）が exit 0。ログは .workbench/implement/iss-00010/s13.log。plan.cue は S-13 の status だけを done。コード・試験・CI は未変更。実操作0。AGENTS.md「Git と検証」の6コマンドと非接触の記載は既存のまま要件を満たし、別冊への案内だけを足した。
- S-13 追補 8dd60fa9e1824599cfe0a41687975761e36b1332　本人の決定（2026-12-17、CTO 経由、t-4bsx §4・行5・行7 を更新）により、手順書から読取のローカルタスクの5回の上限を外し、読取ごとのタスクの種類（ChatGPT・Codex・なし）と Settings → Usage の枠の前後の記録欄、記録欠落時の判定行、未確認の点を足した。3時間・20回・14日で 30 USD は維持。**不一致**：コード（src/budget.ts の reads<5 と5回目後の停止、src/trial.ts の reads≤4、usage の extraReads≤5）と仕様（requirement AC2、design D-02、t-4bsx 決定前の記述）はまだ5回を強制する。手順書には、現在の版では5回目までで読取を終える制約として明記した。コードと仕様は統括が別の仕様改訂で直す。npm test 90件成功、git diff --check 成功。

### S-14　2026-12-17　083bc339e51a40b40b23b7dcc7494115f0b3947b

改訂審査の合格版3点と開始時の 8dd60fa を照合。plan.cue は S-14 のみ todo → doing → done。初期値と追加読取を非負の安全整数とし、読取回数による停止を撤廃した。予約と利用報告は SQLite の更新前に合計を検査する。管理入力と status は既存のまま。依存・遮断・CI の変更なし。

- T-14 合格。npm run focus -- test/preflight.test.ts で初期値5が終了1、test/p0.test.ts で6件目が denied、追加6件で合計6のまま stop、test/budget.test.ts で加算後の読出しが ERR_OUT_OF_RANGE、予約のあふれが例外なし。各失敗を先に観測し、修正後の同じ選択はすべて成功。負数・小数・安全整数超過を拒否し、不正な利用報告は部分更新せず停止。予約のあふれは操作番号を消費しない。
- T-02 合格。期限、費用、失効、起動20回の停止を維持。T-15 への模擬例は test/p0.test.ts の元依頼 A、a-1〜a-6 の順に ChatGPT、Codex、両方、なし、不明、Codex。記帳は操作番号と種類のみ。初期5＋予約6＋追加6で reads=17、launches=0 のまま active。追加19と手動1で停止。手順書と各回の共通枠の照合は S-15 に残る。
- Node v26.15.0。npm run lint、npm run typecheck、npm run focus -- test/preflight.test.ts test/budget.test.ts test/p0.test.ts（22件成功）に続き、npm ci --ignore-scripts、npm run lint（情報12件）、npm run typecheck、npm test（94件成功、失敗・省略0）、git diff --check、spec-dock scope check iss-00010（誤り・警告0）、git diff --cached --check がすべて exit 0。ログは .workbench/implement/iss-00010/s14.log。実操作なし。逸脱なし。

## S-15 / T-15（手順書の読取の記録）

開始 2026-12-17。HEAD 083bc339e51a40b40b23b7dcc7494115f0b3947b、clean。要件・設計の SHA-256 は 2c79e686…・cdb4f708… で依頼と一致。plan.cue は S-15 を todo → doing。担当は guide（claude-opus-5-5 / medium）で計画と一致。

### 記載前の対照（docs/runbook-b-ja.md @ 083bc33）

| # | 項目（根拠） | 記載前 | 判定 |
|---|---|---|---|
| D-01 | 読取の回数の上限なし（AC2・D-02・t-4bsx §4） | 3 の表に「起動前は4以下、5回目の後に停止。5回目までで終える」 | 不足（旧制限） |
| D-02 | trial.json の reads は0以上の安全な整数（D-02） | 段1-4 に「現在の版は4以下」 | 不足（旧制限） |
| D-03 | 読取ごとに一意な操作番号で `reserve read` を記帳。重複は拒否（D-02・T-14） | 段9-3 は固定 id `reader` を1回 | 不足 |
| D-04 | 記帳は回数枠でも実行許可でもない。`reads` は未実行の記帳も含みタスク数を示さない（D-02） | なし | 不足 |
| D-05 | `extraReads` は他で計上していない追加読取の増分だけ、一度だけ（D-02） | 「中継の外の読取は extraReads で足す」、段9 の usage 例に「追加タスク数」 | 不足（意味の誤り） |
| D-06 | 読取は launches を消費しない。読取に伴う Dot・Bot の追加起動は予約か `extra`（AC2・D-02） | 3 の起動20回の行に一般論のみ | 不足 |
| D-07 | 元依頼の別名・読取の別名・操作番号を対応させ、再読取と失敗を別行、事後判明の読取も別名で別行（D-07・T-15） | 1行の表、元依頼・操作番号・別行の規則なし | 不足 |
| D-08 | タスクの種類 ChatGPT・Codex・なし・不明、複数生成は同じ読取に全件（AC15・D-07） | 「不明」と複数生成の扱いなし | 不足 |
| D-09 | 確認根拠（確認箇所）を記す。自己申告や表示の変化だけで断定しない（D-07） | 「確かめた場所」欄のみ、断定禁止なし | 不足 |
| D-10 | 前後の確認時刻を別々に（AC15） | 時刻欄が1つ | 不足 |
| D-11 | 表示値は単位・対象期間を含む（D-07） | なし | 不足 |
| D-12 | 片側だけ見えない側は「表示なし」、確認できなければ「未確認」。値・時刻を補わない（D-07・T-15） | 「表示なし」のみ。未確認・片側の区別なし | 不足 |
| D-13 | タスクの有無・枠の変化・指定担当による読取の成否を別々に判定（AC15） | 判定表は「記録が欠ける」1行のみ | 不足 |
| D-14 | 記録欠落・識別不能は該当の測定だけ未判定（D-07） | 欠落は「枠の測定は未判定」1行 | 一部 |
| D-15 | 共通枠の表示欠落だけでは停止しない。費用・残枠不明、枯渇・追加請求の疑いは停止（AC2・D-02・T-15） | 停止の列挙に区別なし | 不足 |
| D-16 | 画面の情報を中継（usage・MCP・控え）に持ち込まず、非公開の記録欄だけ。中継はタスク・枠を自動取得・制御しない（D-07・AC15） | なし | 不足 |
| D-17 | 承認表の行5・行7と段の観測欄（AC11・t-4bsx §6） | 行5 は種類と枠の前後のみ、行7 の観測は launches・reads・cents | 一部（reads の意味の注記なし） |
| D-18 | 撤収で非公開の読取記録を所有者が照合後に削除（D-10） | 7 の順6 に読取記録なし | 不足 |
| D-19 | 引渡しに読取記録の判定（種類・枠・成否）と未判定（D-10・exit） | 9 に「読取ごとのタスクの種類と枠の前後」 | 一部 |
| D-20 | 本人の手順 §9 と段の一対一、承認7行、撤収の順（t-4bsx §6・§9） | 4 の表と 2 の表で対応済み | 充足 |
| D-21 | AGENTS.md と CI のコマンド（npm ci --ignore-scripts、lint、typecheck、test、手元で git diff --check、spec-dock scope check） | 1 と AGENTS.md「Git と検証」が同じ順。workflow は 1〜4 | 充足 |
| D-22 | 停止と未送信の確認（drain・stop・--inspect の jobs・notices） | 6 にあり | 充足 |
| D-23 | 実証の禁止の条件（承認前は合成のみ、Orca・ネットワーク設定を変えない、公開・OAuth・プラン変更なし） | 冒頭にあり | 充足 |
| D-24 | 版・設定・結果・未確認事項と引渡し先 | 1 と 9 にあり。未確認に「読取の回数を数えない版」の言及なし | 充足（D-19 を除く） |
| D-25 | 回数による打切り・推定・自動取得・実操作ゼロ（T-15） | 回数の打切りあり（D-01） | 不足 |

T-14 の模擬例（test/p0.test.ts、元依頼 A、a-1〜a-6 = ChatGPT・Codex・両方・なし・不明・Codex）を記入例の元にする。

### 記載後の対照（docs/runbook-b-ja.md @ 971c223）

| # | 記載後の箇所 | 判定 |
|---|---|---|
| D-01・D-25 | 3「読取のタスク」行：回数の上限なし、`reads` は開始・継続・予約を止めない。「5回」「4以下」「reader」の文字列は0件（grep） | 充足 |
| D-02 | 段1-4 の `reads`：0以上の整数、上限なし | 充足 |
| D-03 | 段9 順3：`read-a-1` 形式の読取ごとの操作番号、manual の予約名と重ねない（src/p0.ts は両種を同じ名前空間に記帳） | 充足 |
| D-04 | 3「読取のタスク」行：記帳は枠の確保でも実行許可でもない、`reads` は未実行を含みタスク数でない | 充足 |
| D-05 | 3 と段9 の usage 例：`extraReads` は記帳していない読取の増分を一度だけ | 充足 |
| D-06 | 3「起動20回」行：読取は launches を使わず、追加起動は `reserve manual` か `extra`、二重に足さない | 充足 |
| D-07〜D-12 | 段9「読取の記録」：元依頼・読取・操作番号の対応、再読取・失敗・事後判明を別行、前後の時刻、値・単位・期間、表示なし・未確認、種類4値と複数、確認根拠、断定禁止。記入例6行で ChatGPT・Codex・複数・なし・不明、両側表示・片側・両側なし・確認漏れを網羅 | 充足 |
| D-13・D-14 | 段9 の3判定の規則と 8 の判定表の6行（種類確定、不明、両側表示、片側・表示なし・未確認、枯渇・費用不明、件数） | 充足 |
| D-15 | 3 の中止の列挙・「共通の枠」行・8 の判定表：表示欠落は止めず、残枠・費用不明と枯渇・追加請求の疑いは中止 | 充足 |
| D-16 | 3「共通の枠」行、段9 の記録の規則と usage の注記：中継に画面情報を入れず、自動取得・制御しない | 充足 |
| D-17 | 2 の行5（担当・条件・観測・停止・撤収）と行7（`reads` は判定に使わない） | 充足 |
| D-18 | 7 の順6：非公開の読取の記録を引渡しの後に照合して削除 | 充足 |
| D-19・D-24 | 9：読取ごとの3判定と未判定の理由、公開は別名と判定のみ | 充足 |
| D-20〜D-23 | 変更なし（§9 対応、1 の6コマンドと AGENTS.md・checks.yml の順、6 の停止と未送信、冒頭の禁止条件） | 充足 |

欠落0。AGENTS.md「Git と検証」は1〜6 のコマンドと非接触の記載を既に持ち、変更不要。T-13 の承認7行の対照は行5・行7 の記載だけが変わり、ほかは S-13 の結果のまま。

- S-15 / T-15 971c223f3e5e5dbf76d3c11820bd69505ce8df33　Node v26.15.0。npm run lint、npm run typecheck、npm run focus -- test/p0.test.ts（14件成功）、npm test（94件成功、失敗・省略0）、git diff --check、spec-dock scope check iss-00010（誤り・警告0）がすべて exit 0。ログは .workbench/implement/iss-00010/s15.log。plan.cue は S-15 の status だけを done。コード・試験・CI・AGENTS.md は未変更。実操作0、逸脱なし。

- S-16 / T-16 97213cb 合格。show 中の drain で stop になった（FQG-013、npm run focus -- test/p0.test.ts）。修正後は show・listen の成功・例外、管理・時計・解除の交差で通常解除2回と異常時全閉鎖を確認。npm run lint、npm run typecheck、npm run focus -- test/p0.test.ts test/drain.test.ts test/admin.test.ts（48件）、git diff --check は exit 0。

- S-17 / T-17 d6cbbf9 合格。npm run focus -- test/drain.test.ts で別台帳の WAL・SHM 消失（FQG-015）と複数所有行の受理を確認。隔離複製の導入後に npm run lint、npm run typecheck、npm run focus -- test/drain.test.ts test/roundtrip.test.ts test/preflight.test.ts（37件）、npm run focus -- test/p0.test.ts（41件）、git diff --check は exit 0。清掃失敗を注入した場合だけ残存を明示し、試験終了時に削除。

- S-18 / T-18 b3f319f 合格。npm run focus -- test/automation-b.test.ts test/budget.test.ts で購読失効（FQG-017）、処理期限、取消、世代、固定先、停止、確定成果、sending 解除で各 run 1回、再入受理を再現。修正後は各0回、20件目の正規 run・POST は各1回。npm run lint、npm run typecheck、npm run focus -- test/automation-b.test.ts test/budget.test.ts test/delivery-b.test.ts test/p0.test.ts（66件）、git diff --check は exit 0。

### S-19 / T-19　停止と所有確認の経路別照合

f44761e 合格。先行試験で隔離失敗後の drain 残留、EOF 時点の停止0回、打切り後の run 受付が accepted、応答読取後の送出が200、旧形式の置換ファイル削除、期限をまたいだ初回待受の閉鎖2回を観測。npm run focus -- test/p0.test.ts test/drain.test.ts、同 test/admin.test.ts test/p0.test.ts と各単独実行で再現後、同じ試験を通した。管理中の EOF は実用の b 起動時に即時停止する。旧形式と inspect の管理入力は従来の直列処理を維持。

| D-11 の経路 | 試験名の識別部分と結果 |
|---|---|
| main.manage、p0.startB・admin・track・close | T-19 EOF stops live management、first Dot listen crossing deadline 合格。閉鎖は1回。track の finally が最後の処理で DB を閉じる。同期の管理処理には await がなく、tick と管理復帰で再判定。シグナルは EOF と同じ stop を呼ぶ。 |
| p0.admin、automation.attach・show・command、drain.claimAttachment | T-16 attach during show / listen 全22件合格。通常停止で Dot だけ維持、異常停止で全閉鎖。保存・指紋確定の直前は同期検査。 |
| main.listen、mcp.handle、p0.http、service.invokeTool | T-19 pending request body、outgoing HTTP response、T-03 negotiation 合格。受信中は業務なし。本文後に admit、応答複製後と送出直前に再判定。既送出分は回収しない。 |
| bridge.bridge・local | T-04 split input、T-19 a closed Bot port 合格。別プロセスは停止通知を受けず、閉鎖先への失敗で終了。出力済みの再送なし。 |
| webhook.TrialSubscriptions.subscribe・Subscriptions.subscribe・send・network.send・readResponse | T-19 challenge、prevents challenge write の初回・更新、DNS・TLS・遅延成功失敗、T-05 failures 合格。書込直前と有効化前に許可と版を照合。 |
| p0.tick、event.deliver、webhook.send、budget.reserve | T-19 notification reply、prevents later writes、T-06 expiry during launch reservation 合格。遅延応答・再送待ちで held を維持。 |
| automation.dispatch・show・command・localCli、orca.run | T-11 drain during show、T-18 reservation rechecks、T-19 run returns across cutoff 合格。CLI は execute の同期呼出しで開始。復帰時の受付履歴から held を復活させない。 |
| drain.lifecycle・quarantine、webhook.unsubscribe、p0.sync | T-19 quarantine failure、T-16 の同一解除反復・別解除拒否合格。隔離不能なら全閉鎖。旧形式は drain なし、inspect に業務口なし。 |

| D-12 の経路 | 試験名の識別部分と結果 |
|---|---|
| main 引数・trialMain、trial.privateFiles・prepare・preflight | T-01 valid offline trial、T-19 fresh launch rejects every sidecar 合格。preflight は読取と存在検査だけ。 |
| main.trialMain → startB、main.main → launch | T-17 legacy launch、T-19 legacy inspect cannot adopt、fresh launch 合格。共通の openStorage は4名不在・排他作成・同一性再確認後にだけ新規接続。 |
| 両 inspect、verifyOwner・recover、runtime.inspect | T-17 accepts owned WAL、rejects 各種、T-19 WAL without SHM、T-11 inspect interrupted initialization 合格。複製の検査・清掃と再走査・PID 再確認の後に原本を開く。 |
| Ledger.constructor・close・tx | T-17 foreign WAL rejection、T-19 failure on accepted connection 合格。拒否前に SQLite が扱うのは複製だけ。原本受理後の再照合失敗は閉鎖して残存を通知。 |
| lifecycle・quarantine・recover、budget、ensureSubscriptions、runtime.inspect、main の削除 | T-11 crash recovery、T-17 accepts owned、T-19 legacy withdrawal、b removal 合格。SQL は確保・検証済み接続に限定。削除前に全件と各削除直前の識別子を確認。 |

npm run lint、npm run typecheck、npm run focus -- test/p0.test.ts test/bridge.test.ts test/tunnel.test.ts test/subscription-b.test.ts test/delivery-b.test.ts test/drain.test.ts test/roundtrip.test.ts test/admin.test.ts（130件）、git diff --check は exit 0。

S-16〜19 の最終確認は Node v26.15.0。npm ci --ignore-scripts、npm run lint（情報23件）、npm run typecheck、npm test（201件成功、失敗・省略0、T-16〜19 は順に22・16・12・43件）、git diff --check、spec-dock scope check iss-00010（誤り・警告0）を順に実行し全て exit 0。記録は .workbench/implement/iss-00010/s16-19-final.log。開始時の3点は追補の審査入力と一致、plan.cue は4手順の status だけ変更。要件・設計、依存、遮断、CI、運用文書は変更なし。改名・移動なし。合成ファイルと模擬先だけで確認し、最終検査後の外部差替えを防ぐ保証はない。専用領域の排他が前提。S-20 と後続の品質ゲート・実証は未判定。

## S-20 / T-20（手順書の停止競合・台帳拒否・予約内の再検査）

開始時の確認：HEAD f44761e90993dbeb870d030b87edc8665f5186bf、作業ツリー clean。requirement.cue e64cdb38…、design.cue f53c8fdb… は依頼書の追補版と一致。担当 guide は Opus 5.5 / medium で計画の値と一致。照合の原本は src/main.ts（manage、trialMain、closed）、src/storage.ts（openStorage）、src/p0.ts admin、src/automation.ts dispatch、test/p0.test.ts（T-16・18・19）、test/drain.test.ts（T-17・19）、test/automation-b.test.ts（T-18）、AGENTS.md、.github/workflows/checks.yml、t-4bsx §6・§9。

### 記載前の対照（docs/runbook-b-ja.md @ f44761e）

| # | 照合項目（模擬の入力 → 実装の結果） | 手順書の該当 | 判定 |
|---|---|---|---|
| A-1 | AGENTS.md の検証1〜6と checks.yml の4つ（npm ci --ignore-scripts、lint、typecheck、test）の順 | 1 の6コマンド、「1〜4 は CI と同じ順」 | 充足 |
| A-2 | AGENTS.md：テストと CI は実物（Orca の CLI、外部ネットワーク、実際の資格、実データ）に触れない | AGENTS.md「Git と検証」に記載済み | 充足 |
| A-3 | 実証の禁止の条件（承認前は合成だけ、Orca・ネットワーク設定を変えない、公開・OAuth・プラン変更は別承認） | 冒頭の4項目 | 充足 |
| A-4 | 承認7行・撤収の順・§9 の対応 | 2 の表、撤収の順、4 の対応表 | 充足（7行の文言は t-4bsx §6 と一致） |
| A-5 | 版・設定・結果・未確認事項と引渡し先 | 1 の版の表、9 | 一部不足。冒頭が「設計 D-01〜D-10」のまま。9 の未確認点に台帳の所有判定（実ファイル系での複製・識別子）と、最終検査後の差替えを原子的に防がない前提がない |
| T20-1 | 通常停止（drain・作業打切り・認証済み解除）が show / Bot listen 中の attach と交差 → attach は denied、phase は drain、Dot 口だけ残る、同じ解除は2回とも {}、別解除と業務は拒否、run 0（T-16） | 段8 の6「合わなければ停止し、run は0」、6 の通常停止 | 不足。attach の失敗を一律「停止」と書き、通常停止中の拒否（drain のまま解除へ進む）と稼働中の照合失敗（stop）を区別していない |
| T20-2 | 緊急停止（最終期限・明示 stop・撤回・上限・時計・シグナル・EOF・隔離不能）が交差 → phase stop、全口閉鎖、解除も不可、復活なし（T-16・19） | 6「中継が直ちに停止」「解除できない場合は外部で監視解除と登録削除を確かめ」 | 一部不足。緊急停止後は中継経由の解除が効かないこと、外部照合の担当・記録先、通常停止との見分け方（status の phase）がない |
| T20-3 | 予約内の再検査：購読失効・処理期限・claim 取消・世代・固定先・drain・確定成果 → run 0、job は held、再試行なし、予約した枠は戻らない（T-18） | 3「起動20回」行 | 不足。予約後の失効で run せず枠を消費したまま held になること、再送しないことがない |
| T20-4 | 20件目：正当な run は1回だけ始まり、応答の前に Bot 口が閉じ（ports 0）、job は held、21件目（通知を含む）0（T-12・18） | 3「20件目の後に停止。21件目は並行でも0」 | 一部不足。20件目の後の held と、その照合先（Automation の実行履歴）がない |
| T20-5 | inspect の排他：元プロセスの生存・不明 PID は拒否、専用ディレクトリをほかが触らない前提（T-17 alive・unknown・revived） | 6「元のプロセスが終わったことを確かめ」 | 一部不足。同時に別の中継・inspect を動かさない、専用ディレクトリに手を入れない条件がない |
| T20-6 | 複製：既存台帳は専用ディレクトリ内の `inspect-` で始まる一時ディレクトリ（0700）に本体と WAL を複製して検査し、片付けてから原本を開く（T-17 accepts owned WAL） | なし | 不足 |
| T20-7 | 所有拒否：別台帳・副ファイル単独・journal・設定違い・指紋違い・照会失敗・差替え → `check remaining ledger files`、`closed`、exit 1、原本4名の内容・識別子・有無が不変（T-17 rejects、foreign WAL） | なし（段5 の起動失敗の「段 11 の手順で片付けて」だけ） | 不足。拒否時に原本を消さず保全する処置がない。段 11 という見出しも存在しない |
| T20-8 | 一時物残存：複製の片付け失敗 → `remaining: inspection copy`、`inspect-*` が残る（T-17 cleanup） | なし | 不足 |
| T20-9 | 自動削除禁止：異常終了や片付け失敗の一時物、置換・未登録のファイルは withdraw も中継も消さない（T-19 legacy withdrawal、D-12 の3・4） | 7-1「手で消さず原因を調べる」 | 一部不足。`inspect-*` と未登録ファイルを withdraw が消さないこと、所有者の照合後に消す担当がない |
| T20-10 | 受理後の障害：原本を開いた後の再照合失敗 → 閉じて `check remaining ledger files`、削除・再開なし（T-19 failure on accepted connection） | なし | 不足 |
| T20-11 | 正規の撤収：所有を受理 → jobs・notices → withdraw の6確認 → removed、途中失敗は `remaining: <名前> and subsequent files`（T-11・17・19） | 6・7-1 | 一部不足。stderr の `remaining:` の表示名が 7-1 の記述（`remaining:` だけ）とずれる |
| T20-12 | 残存欄：残存の物・場所・担当・期限・処置を記録する欄 | 5 の記録欄（残存の列なし）、7「残りの範囲・担当・期限を書き」 | 不足。書く場所がない |
| T20-13 | 段 11 への参照（2 の表の段列、4 の §9-8、段5） | 見出しは 6・7 だけ | 不足。段 11 の見出しがなく参照先が曖昧 |

欠落・一部不足は14件（A-5 と T20-1〜13）。AGENTS.md は A-1・A-2 を満たし変更不要。

### 記載後の対照（docs/runbook-b-ja.md、S-20 の作業ツリー）

| # | 記載後の箇所 | 判定 |
|---|---|---|
| A-1・A-2 | 変更なし。1 の6コマンドは AGENTS.md「Git と検証」1〜6・checks.yml の4ステップと同じ順。AGENTS.md は非接触を記載済み | 充足 |
| A-3・A-4 | 変更なし。冒頭の禁止4項目、2 の承認7行は t-4bsx §6 の7行・撤収の順と一致、4 の §9 対応 | 充足 |
| A-5 | 冒頭を「設計 D-01〜D-13」。9 の未確認点に、実証の端末での台帳の複製と所有判定、最終検査後の差替えを防がない前提（専用ディレクトリの専有）を追加。版の表と引渡し先（統括 → CTO、iss-00006 の report.md）は従来どおり | 充足 |
| T20-1 | 段8 の6：失敗は denied、`phase` が drain なら通常停止（attach を再送しない）、stop なら緊急停止。6 の冒頭表と「通常の停止」で同一解除 `{}`、別解除と業務の拒否。8 に2行 | 充足 |
| T20-2 | 6 の冒頭表（緊急のきっかけ、全口閉鎖、中継で解除を受けない）と「緊急の停止」（再起動しない、本人が外部で解除・登録削除、統括が待受の閉鎖を確認、未確認は 7-2）。7 の順2 に緊急後は画面だけで確認 | 充足 |
| T20-3 | 3「起動20回」行：予約内の再検査、run・再試行0、枠は戻らず held。6 の inspect の jobs で実行履歴と照合。8 に1行 | 充足 |
| T20-4 | 3「起動20回」行：20件目は1回だけ、応答を待たず全停止、21件目は通知を含め0。8 に1行（実行履歴で照合） | 充足 |
| T20-5 | 6「停止のあとの照合」：inspect は一つだけ、その間に中継を起動しない、専用ディレクトリに手を入れない。元プロセスの生存・不明は拒否 | 充足 |
| T20-6 | 6「停止のあとの照合」：`inspect-` の一時ディレクトリ（0700）に複製して確かめ、片付けてから原本を開く。所有確認まで原本4名を SQLite で開かない | 充足 |
| T20-7 | 6「台帳の所有を拒否されたとき」の表の1行目：`check remaining ledger files`、拒否の原因の列挙、原本不変、手で消さない・改名して再実行しない、残存の欄と照合。段5 の起動失敗も inspect → withdraw か拒否時の処置へ | 充足 |
| T20-8 | 同表の2行目：`remaining: inspection copy`、原本は未オープン、一時ディレクトリが残る | 充足 |
| T20-9 | 6 の表の後と 7-1：異常終了の一時物・未登録・置換ファイルを中継も withdraw も消さない。所有者が照合後に扱う | 充足 |
| T20-10 | 6 の表の1行目：原本を開いた後の照合失敗は接続をすぐ閉じ、同じ処置 | 充足 |
| T20-11 | 7-1：失敗時の `remaining: <名前> and subsequent files`（src/main.ts removal の表示と一致）、登録名だけを直前の同一性確認後に消す | 充足 |
| T20-12 | 7-2 の残存の欄（時刻・物・場所・原因・保全・担当・期限・処置）。5 に停止の種類・inspect の結果と 7-2 への導線 | 充足 |
| T20-13 | 4 の注記「段 11 は 6 と 7」、見出しを「6（段 11 の前半）」「7（段 11 の後半）」 | 充足 |

欠落0。模擬の入力と結果（T-16 の drain・cutoff・unsubscribe → drain、stop・deadline・active 失敗 → stop、T-18 の9種の失効 → run 0・held、T-12・18 の20件目 → run 1・ports 0、T-17 の拒否11種と foreign WAL・複数所有行 → 原本不変・cleanup だけ `inspect-` 残存、T-19 の受理後失敗・legacy withdrawal の拒否）を、担当・判定・処置の欄まで机上で照合し全行一致。T-13 の承認7行の対照は変わらない（2 の表は未変更）。実操作0。

- S-20 / T-20 34d817149fd9456ac63444dca5a8c02f3ebf8e2e　Node v26.15.0。npm run focus -- test/p0.test.ts test/drain.test.ts（103件成功）、npm run lint（情報23件、exit 0）、npm run typecheck、npm test（201件成功、失敗・取消・省略・todo 0）、git diff --check、spec-dock scope check iss-00010（誤り・警告0）がすべて exit 0。ログは .workbench/implement/iss-00010/s20.log。plan.cue は S-20 の status だけを done（SpecDock の正本、sha256 77e59a7f…）。コード・試験・CI・AGENTS.md は未変更。逸脱なし。

## Phase C　最終品質ゲート

基点 `262e9b55073a8a7590f13784d1d8c880eeb27698`。先行キャンペーンの未解決3件は S-16〜20 で対応した。続く `.workbench/final-quality-gate/iss-00010-b/` の経過を記す。

- 第1回（34d8171）は合否担当合格、追加担当の P1 が7件。6e627a2 で購読更新と起動、拒否応答、送出前の固定先、通常停止中の緊急報告、正式回答用ファイルの事前準備、担当・隔離確認、読取の事前記帳と別名の照合を修正した。
- 第2回（6e627a2）は前回7件の対処を確認。追加担当が通常打切りと旧モードの再検査に P1 を2件指摘した。外部分析を経て、旧モードの自動削除を廃止する R-11・D-14 が仕様審査に合格した。仕様の合否担当は P2 が1件、P3 が3件、追加担当は指摘なし。Gemini は未取得。
- 回復1回（df292f6）で両担当が全範囲に合格。P0・P1 は0件。合否担当 Opus 5.5 / high の P3 が1件。経路 b の手順書には、所有確認後に原本を開いてからの障害でも原本が変わらないと読める記述が残る。受理後は SQLite の閉鎖で副ファイルが変わり得るため保全して照合する。追加担当 GPT-6.3 Astra / high は指摘なし。Gemini は第1回が待ち時間切れ、第2回が送信後の停止で回収も未取得、回復時は前回の未確定依頼を保持して未送信。
- 証跡は同キャンペーンの `attempts/03/review.check.json`、`review-secondary.check.json`、`tests/manifest.json`、`closure.md`。改訂後の固定入力は `recovery-campaign.json`。

### S-21〜23 の照合

| 手順 | 先行確認 | 修正後の結果 |
|---|---|---|
| S-21 / T-21 | 同期・予約前・予約内の壁時計と単調時計で6件が通常打切りでも全停止 | 許可終了と添付不一致を区別。書込0、保留、解除2回成功、別解除・業務拒否。関連100件成功 |
| S-22 / T-22 | 異常終了後の初回検査と通常停止で管理者のファイルへの削除呼出しを検出 | 旧モードの削除呼出し0。管理入力、停止・再検査、拒否・例外、残存と現物、原本の属性・全バイト一致を確認。経路 b の削除の正例も維持。リンク作成は遮断下のため属性だけを模擬 |
| S-23 / T-23 | 旧手順書の自動消去・後発時の拒否と改訂契約が不一致 | 準備、停止、照合、手動撤収、保全・失効・完了条件を模擬出力と照合。S-22 と同じ関連59件成功。実操作0 |

Node v26.15.0 で `npm ci --ignore-scripts`、`npm run lint`、`npm run typecheck`、`npm test`、`git diff --check`、`spec-dock scope check iss-00010` が順に exit 0。全232件成功、失敗・取消・省略・todo は0件。
