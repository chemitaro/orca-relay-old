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
