---
種別: レポート（Issue）
ID: "iss-00005"
関連GitHub: ["#5"]
最終更新: "2026-12-16"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Result Summary

詳細: [Report Guide](../../../docs/authoring/report.md)

## Outcome

## Verification

## Residual Risks / Follow-ups

## レビュー記録

2026-12-16　Phase A の spec-review に第2回で合格。基点は `5a609e89e5512d7e1e2a858d7e4406736b0aab93`、合格時の canonical は `43361e20b8c29abf53b67e1875143b39f52ab243`。対象は次の3文書。説明資料も更新し、`spec-dock scope check iss-00005` の誤り・警告はともに0件、`git diff --check` は成功。実装・試験実行・実証・承認は含まない。

| 文書 | 合格版 SHA-256 |
|---|---|
| `requirement.cue` | `d4343adbcd9a3332ae48fd7c71abebf22745910f0ca00c92e8d05831535449f3` |
| `design.cue` | `3e355f1269985ae2735a72f4ab379ad542503220b2d6539fa625b561b08603bc` |
| `plan.cue` | `9c05decc799d357f6fd2d64d36f967d0dbbbb5799c776d061d229f56697e1430` |

審査記録は仕様担当の作業ツリー内の `.workbench/spec-review/iss-00005/`。入力は `packet-1.json` と `packet.json`、対応は `review-response.md` に記録した。

- 合否担当 Opus 5.5 / high は `round-1.json` と `round-2.json` で合格。各回 P0・P1・P3 は0件。同一の P2 が1件あり、回答取得後に再照合して started に戻る操作を特定していない。claim_task の再照会などで実現可能と判定された。
- 追加担当 GPT-6.3 Astra / high は `secondary/round-1.json` で P1 が1件。期待主体の取得または元会話の受領照合で到達とし、独立表示の確認を別に保つよう D-05・09 と T-08・10 を修正した。`secondary/round-2.json` で解消を確認し合格、指摘0件。
- Gemini 4 Neon は両回とも未取得。review-run 0.4.0 の gemini_web.py が worktree に絶対パスを要求するため、通常の clean と一致せず preview は exit 20（binding_mismatch）。入力を変えず未送信で予約を取り消した。出力は `gemini-preview-1.json` と `gemini-preview-2.json`。

## Phase B 実装記録

開始時点では package 未作成のため npm ci --ignore-scripts は1、npm run lint・npm run typecheck・npm test は254。git diff --check と spec-dock scope check iss-00005 は0。Node 26.15.0、npm 11.21.3。npm の公開版と lock のライセンスは MIT、Apache-2.0 または選択制。以下の focus は plan.cue の各手順の npm run focus -- test/対象.test.ts、lint と typecheck は npm run で実行。

- S-01 / T-01 ca0b009　start 既定で設定読込1→0、危険な権限を許可→拒否、作用9→1。リンク作成は試験権限で禁止のため O_NOFOLLOW はコード照合。lint・typecheck・対象 focus 成功。

- S-02 / T-02 2dfa39d　mcp 別側資格200→401、認可情報なし→メタデータ付き。jose 6.3.1 MIT。lint・typecheck・対象 focus 成功。

- S-03 / T-03 738d3bc　post 独立接続で別 ID→同一控え・予約1件、既定値の明示で競合→再現成功。同期取引は同一イベントループで直列化。lint・typecheck・対象 focus 成功。

- S-04 / T-04 47db8cd　context request 未対応→別枠差替え拒否、未取得親の返信を許可→拒否。post 同時実行4件成功。lint・typecheck・対象 focus 成功。

- S-05 / T-05 c6942a3　task 処理権2件→1件。再取得と2質問の全回答取得後の claim_task 再照合を確認。post・context 含め7件成功。lint・typecheck・対象 focus 成功。

- S-06 / T-06 de6664c　subscribe 署名空→公式値一致、不正候補を受理→拒否。MCP 回帰2件成功。実 DNS・TLS は未接続。lint・typecheck・対象 focus 成功。

- S-07 / T-07 fb69253　event 送信0→署名秒1・3・7・15、410・413等は1回。subscribe・post 5件成功。lint・typecheck・対象 focus 成功。

- S-08 / T-08 b6c1758　automation Home 代替の起動1→0、受付・取得・表示を個別照合。post 2件成功。lint・typecheck・対象 focus 成功。

- S-09 / T-09 335a6fc　reply 正式回答0→1、別親競合・切断後も1回。automation 2件成功。lint・typecheck・対象 focus 成功。

- S-10 / T-10 a305229　receipt 復旧後の通知0→到達・回答各1、更新3期限各1、4通りの証拠を照合。automation・task 4件成功。lint・typecheck・対象 focus 成功。

- S-11 / T-11 839b701　roundtrip 停止後 sending・queued→両方 held、認証中撤回200→503。模擬往復・撤収5件、関連12件成功。node src/main.ts 引数なし終了。lint・typecheck・対象 focus 成功。

- S-12 / T-12 01cff95　checks workflow 欠落→検査順・読み取り権限一致、周辺ファイル可読→拒否。全12ファイル30件成功。lint・typecheck・対象 focus 成功。

### S-12 後の再照合と引継ぎ

- 追加修正 `fc322f8`。T-05 で世代交替後も旧回答を取得できたため、案件の後続発言に処理世代を固定し、旧世代の取得と配送を拒否。T-10 で保留理由が undefined だったため理由と照合先を控えに追加。T-06 の検証応答再利用、T-07 の53件の欠番・逆順照合、T-09 の枠確保後の停止も追加。対象 focus（task・receipt・event・roundtrip の14件、reply・event・subscribe の9件）、lint、typecheck 成功。
- `fc322f8e23398e94a95e1223291e36f9734e977c` で npm ci --ignore-scripts、npm run lint（情報5件）、npm run typecheck、npm test、git diff --check、spec-dock scope check iss-00005 は全て exit 0。基点からの git diff --check も成功。仕様検査は誤り・警告0。要件と設計は合格時の SHA-256 に一致、計画は手順状態だけ変更。
- 実行した合成試験は T-01 3件、T-02 2件、T-03 2件、T-04 3件、T-05 3件、T-06 4件、T-07 3件、T-08 2件、T-09 2件、T-10 4件、T-11 5件、T-12 2件の計35件合格。省略・失敗0。署名は設計 D-07 が参照する公式 JS 固定値を2026-12-16に再照合。競合は独立したファイル DB 接続から単一プロセスの同期取引を呼び出した。別プロセス間の負荷試験は行っていない。一部の関連条件は一つの試験にまとめ、追加の回帰例は実装後に確認した。各例を個別に Red にした記録ではない。
- S-13 担当向け。テストは test/focus.sh で権限を限定し、test/guard.ts で環境を空にする。試験領域の DB は終了時に削除済み。実用入口は src/main.ts、所有者専用ディレクトリの trial.json と credentials、型と固定条件は src/runtime.ts。引数なしでは起動しない。管理は標準入力の JSON 行（command と data）。jobs、notices、bind、display、admission、reconcile、stop、withdraw。停止後、照合済みの場合だけ withdraw の data に true を指定する。撤収は専用資格ファイルと台帳一式が対象で、外部発行元側の無効化は別途確認が必要。停止済み台帳は再起動しない。
- 実物の接続・資格・CLI・表示・撤収は未判定。listen、DNS、TLS、子起動、管理の撤収先は模擬。実サービスの応答形式や運用適合を保証しない。S-13、最終品質ゲート、PR、CI は後続。実証の許可・候補判定を含まない。

### S-13 / T-13 対照（変更前、`fc322f8`）

T-13 の項目ごとに、`AGENTS.md`・`.github/workflows/checks.yml`・`docs/` の現状を照らした。手順書は未作成。

| # | 項目 | 変更前 | 判定 |
|---|---|---|---|
| 1 | 手元と CI で同じ npm 4コマンド（`npm ci --ignore-scripts`、`npm run lint`、`npm run typecheck`、`npm test`）を同じ順で | workflow は4コマンドを順に実行。`AGENTS.md` は「今はコードがないので文書の検査だけ」で4コマンドなし | 欠 |
| 2 | 手元で足す `git diff --check`・`spec-dock scope check <ID>` | `AGENTS.md` にあり | 有 |
| 3 | テストと CI が実物（Orca の CLI、外部のネットワーク、実際の資格）に触れない | `AGENTS.md` に記述なし（承認節に実機の禁止のみ） | 欠 |
| 4 | 停止（受付・新規送信を閉じ、未配送を隔離） | 文書なし（report の引継ぎに管理コマンドの列挙のみ） | 欠 |
| 5 | 未送信の確認（jobs の状態、held、absent を未送信の証明にしない） | 文書なし | 欠 |
| 6 | 撤収（試験購読・合成資格・台帳一式、外部発行元側は別途） | 文書なし（report の引継ぎのみ） | 欠 |
| 7 | 実証の禁止の条件（承認なしで実物に触れない、不合格・未判定なら接続候補にしない、経路・版を変えたら再検証） | `AGENTS.md` の承認節に前半のみ。後の2条件なし | 部分 |
| 8 | 版（Node、Orca、対象コミット） | `AGENTS.md` に Orca 1.4.311 のみ。Node は `.node-version` だけ | 部分 |
| 9 | 設定条件（明示スイッチ、所有者のみの専用ディレクトリ、設定・資格のファイル） | 文書なし | 欠 |
| 10 | 結果（全件の判定）の置き場 | report にあり。文書から参照なし | 部分 |
| 11 | 未確認事項 | report にあり。文書から参照なし | 部分 |
| 12 | 引渡し先（統括・CTO、後続の実証 Issue、運用担当） | 文書なし | 欠 |

### S-13 / T-13 対照（変更後）

`AGENTS.md`「Git と検証」を更新し、手順書 `docs/runbook-ja.md` を追加した。同じ12項目を照らし直し、欠けは0。

| # | 項目 | 変更後の記載 | 判定 |
|---|---|---|---|
| 1 | npm 4コマンドの一致と順 | `AGENTS.md` 1〜4 と手順書 §2 が workflow と同じ順。Node は `.node-version` | 有 |
| 2 | `git diff --check`・`spec-dock scope check <ID>` | `AGENTS.md` 5・6、手順書 §2 | 有 |
| 3 | テスト・CI が実物に触れない | `AGENTS.md` の禁止と遮断の所在（`test/focus.sh`、`test/guard.ts`）、CI に秘密・配備・公開を足さない | 有 |
| 4 | 停止 | 手順書 §4（`stop`、シグナル、自動停止、`held` への隔離、購読の無効化） | 有 |
| 5 | 未送信の確認 | 手順書 §5（`jobs`、`held` の理由ごとの照合、absent を証明にしない、自動再送なし、`notices`） | 有 |
| 6 | 撤収 | 手順書 §6（`withdraw` の条件と対象、`trial.json`、外部発行元・相手側は別に確認、`.workbench/tests/`） | 有 |
| 7 | 実証の禁止の条件 | 手順書の前文・§3・§7（承認がなければ起動しない、不合格・未判定なら候補にしない、版・経路・設定の変更で再検証） | 有 |
| 8 | 版 | 手順書 §1（Node 26.15.0、lock、Orca 1.4.311、対象コミット） | 有 |
| 9 | 設定条件 | 手順書 §3（`--enable`、専用ディレクトリ、`trial.json`・`credentials`・台帳） | 有 |
| 10 | 結果の置き場 | 手順書 §8（`report.md` に試験 ID ごとの判定） | 有 |
| 11 | 未確認事項 | 手順書 §6-4・§7・§8（外部の無効化、実機の承認・成立は未判定） | 有 |
| 12 | 引渡し先 | 手順書 §8（統括を経て CTO、実証は `iss-00006`、通知はローカルの運用担当） | 有 |

コード・テスト・CI の設定は変えていない。対照の中で記述と実装の食い違いは見つからなかった。

## Phase C 最終品質ゲート（2026-12-16）

合格版は `f0af093f6fbcda9a221154e8f6406b6ea7c8765c`。基点 `5a609e89e5512d7e1e2a858d7e4406736b0aab93` からの全差分について、Opus 5.5 と GPT-6.3 Astra がともに全観点を確認し、P0・P1 各0件で合格。Gemini は3回とも待機期限切れで未取得。

- 初回は合否側 P1 が1件、追加側18件。送信上限の試験不足が重複。処理世代と親の照合、正式回答直前の管理記録の再読、停止・撤収、購読・通知・署名、期限通知と試験を `21e37a8` で修正した。
- 2回目は合否側合格。追加側の P1 が3件残った。収束分析は Claude を取得し、Gemini は期限超過後の回収が停滞して未取得。仕様と実装を照合し、通常通知のステータス確定と検証応答の本文制限を分離し、起動記録と復旧用購読表を同時に確定した。必須ヘッダーと鍵交替終了後の署名を検査し、回復審査に合格した。
- Node.js 26.15.0 で `npm ci --ignore-scripts`、`npm run lint`、`npm run typecheck`、`npm test`（53件）、`git diff --check`、`spec-dock scope check iss-00005` がすべて exit 0。
- 情報提供の指摘として、再検証中の通知漏れ、手順書の保留理由の不足、リンク拒否の自動試験不足、停止時の仕掛かりを初期化と切り分ける試験の不足、初回追加側の購読引数エラー分類がある。
- 判定対象は合成データと模擬先。実機での成立、正式質問の現況記録の同期、実証の承認は未判定。実機の導入、送信、購読は行っていない。
