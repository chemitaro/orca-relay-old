---
種別: レポート（Issue）
ID: "iss-00011"
関連GitHub: ["#11"]
最終更新: "2026-12-17"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Result Summary

## Outcome

**総合判定は「方式は動く。対象環境で未確認の条件を実証の冒頭で確かめる」**。2026-12-17 照合。個人 Pro の登録・起動例があり、Pro で Tunnel から購読、通知後の Dot の読取までを一続きに観測した例もある。全 Pro への提供、毎回の起動、無人での書込みは保証できない。実機操作の許可や、この中継の合格を意味しない。

|実証前の判定項目|判定|根拠と限界|
|---|---|---|
|1 個人 Pro でカスタム MCP を登録|動く（事例あり）|[10/3 #50714](https://github.com/openai/codex/issues/50714) は個人 Pro と明記し、OAuth で追加し購読まで実施。[10/8 Community](https://community.openai.com/t/1404198) でも個人 Pro で手動読取成功。追加画面だけでは判定していない。|
|2 Secure MCP Tunnel 経由のツール呼出し|動く（事例あり）|[12/7 #33 実測](https://github.com/djosh34/simple-imap-mcp/issues/33#issuecomment-7498530616) は Web の Pro と明記。模擬メールの検索・読取と書込みを確認。個人ワークスペースの区分は明記なし。|
|3 Tunnel 経由の `events/subscribe`|動く（事例あり）|同じ #33 で Work と Dot とも要求着信、検証、署名配送、解除まで成功。[#64586](https://github.com/openai/codex/issues/64586) では未着もあり、読み取り成功だけでは進めない。|
|4 MCP Event で Dot が起動|動く（事例あり）|#33 は webhook から Dot の読取まで14秒。13・16・37秒は Work の値。#50714 では個人 Pro の Dot も起動したが、本文欠落。|
|5 Dot の書込み確認|動く（承認後の実行例あり）|#33 の Dot は模擬送信に確認を求め、本人の承認後に実行。読取から約90秒で、承認後の処理時間ではない。通常チャットでは確認なし。イベント起点の無人書込み、毎回の確認有無は未確認。|

**#64586 の経過**（[本文と追記](https://github.com/openai/codex/issues/64586)・[公開状態](https://api.github.com/repos/openai/codex/issues/64586)）。11/29 UTC、公開 URL 方式ではなく Secure MCP Tunnel の背後に stdio の中継を置いた構成。イベント表示と通常読取は成功し、Dot と別の Work Web ではタスク作成エラー。観測窓で中継に subscribe の記録がなく、該当の保存もゼロ。要求がどこで止まったかは不明。Tunnel の応答側の 404 警告との因果は不明。12/6 追記は完了済み対象で登録・有効の確認が1回、別の未完了対象で2回失敗。追記では着信も配送も未検証。12/17 時点で **open（Backlog）、閉鎖なし、修正確認なし**。初報は discover 非対応で initialize（2025-06-18）に移行、#33 は discover（2026-07-28）。版の違いが原因とは判定できない。

## Verification

### 事例と道具の比較

日付は2026年の投稿日または観測日。リポジトリは公開履歴の最終 push 日を「更新」とした。全リンクの確認日は12/17。「—」は原文から不明。「確かめた」は公式にも仕組みの記載があることを示す。実測値や個別障害は報告者の観測で、独自の追試は行っていない。Work は会話の種類であり契約プランの証拠にしていない。

|原本・日付|Pro 明記|登録・Tunnel|Events・時間・順序・再送|Dot 書込み確認|一覧の更新|公式との照合|
|---|---|---|---|---|---|---|
|[simple-imap-mcp #33](https://github.com/djosh34/simple-imap-mcp/issues/33) 12/7|Pro|Plugins で Tunnel 選択、MCP 認証なし、Tunnel は制限鍵。4ツールと1イベント|7配送とも初回200。Dot 14秒。1秒差の2通知を1実行で両方読取との報告。順序保証なし|模擬送信は承認あり|追加時に両一覧取得、再起動だけでは再取得なし|確かめた。Pro 別の保証・実測時間は原本にない|
|[#50714](https://github.com/openai/codex/issues/50714)・[関連投稿](https://github.com/openai/codex/issues/49665) 10/3|個人 Pro|開発者モード、OAuth（CIMD）、経路 —|購読検証・配送200。Work は本文取得、Dot は起動しても本文なし。読取ツールで補完|—|—|期待する本文取得と食い違う|
|[Community 1404198](https://community.openai.com/t/1404198) 10/8、10/14、11/15|初報・別返信は個人 Pro|Cloudflare Worker、手動読取、Dot に監視を依頼。Tunnel —|検証・保存成功、複数200でも自発応答も読取もなし。別の Pro は遅れて成功。別端末例（プラン不詳）は送信操作から表示まで270・303秒|—|—|非同期受付は確かめた。サポートは復旧済み障害との関連を推測、個別解消は原本にない|
|[#64586](https://github.com/openai/codex/issues/64586) 11/29、12/6|—|Tunnel、通常読取成功|初報は subscribe 未着。追記の登録成功は配送未検証|—|発見成功|障害原因・修正は原本にない|
|[#50911 追記](https://github.com/openai/codex/issues/50911) 10/16|—|Tunnel、MCP 2.0、読取成功|初回は subscribe 着信後に受信側が通知先を拒否。設定修正後は新たな着信なし|—|4イベント表示|検証の必要性を確かめた。エラー表示から段階は分からない|
|[Things 通知](https://note.com/unco3/n/nb5426444e496) 10/4|—|公式 Tunnel クライアントからローカル HTTP へ。合成1件で確認後に監視|検知から通知37.6秒（受付後29.3秒）と3分38秒。期限延長1回。上限8試行、410・413再送なし、重複の可能性|—|—|確かめた。8回は実装の選択|
|[dot-mcp-hub](https://github.com/dwgx/dot-mcp-hub) 10/22 更新|—|公開 HTTPS で接続、[手順](https://github.com/dwgx/dot-mcp-hub/blob/master/docs/PITFALLS.md)|[仕様メモ](https://github.com/dwgx/dot-mcp-hub/blob/master/docs/PROTOCOL.md) は実際の callback で未検証|—|README は作成時に固定、Refresh で再取得なし。一方、手順 §7 は変更後に Refresh を要求|公式の更新手順と食い違い、資料内も不一致。恒久固定とは断定不可|
|[mcp-webhook-events](https://community.openai.com/t/mcp-events-for-the-official-python-mcp-sdk-tested-end-to-end-with-chatgpt/1402999) 10/2、11/30|—|Python SDK 拡張、Work に監視を依頼。経路 —|検証・200の数秒後に投稿。バックオフ、410・413除外。別報告では実行履歴だけに応答|—|Refresh 後にイベント表示。ツール変更の証明にはならない|確かめた。表示場所の保証は原本にない|
|[WhatsApp MCP](https://www.reddit.com/r/codex/comments/1xmhzff/whatsapp_mcp_for_dot/) 12/17 閲覧（約1か月前と表示）|—|Android 用 Tunnel と AuthKit、独自アダプター|受信で起動・取得、双方向利用の報告。独自部分の公開コードは投稿で確認できず|—|—|方式を確かめた。正確な投稿日・遅延は未確認|
|[dots_stackchan](https://github.com/aieo-product/dots_stackchan) 10/2 更新|—|公開 URL と OAuth、Funnel。Secure MCP Tunnel の実例に数えない|発話通知と発話ツール。[配送設計](https://github.com/aieo-product/dots_stackchan/blob/main/docs/events.md) は再試行あり、過去イベントの再生なし。起動実測 —|—|—|方式を確かめた。Pro 実績は原本にない|
|[codex-chatgpt-bridge](https://github.com/Dalomeve/codex-chatgpt-bridge) 6/27 更新|—|開発者モードで接続。利用可能なら Secure MCP Tunnel を推奨、実測 —|Events の実証 —|Dot は —。Web の破壊的操作が到着前に拒否され得るとの注意|—|具体的エラー `blocked_by_openai_safety_check` の Dot での再現は原本にない|

[mcp_agent_mail の LICENSE](https://github.com/dicklesworthstone/mcp_agent_mail/blob/main/LICENSE) も照合した。OpenAI・Anthropic 等を対象に利用や提供を制限する追加条項があり、無条件の MIT として流用しない。今回の調査では取り込んでいない。

### 公式資料で確かめた範囲（12/17）

- [カスタム MCP のヘルプ](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) は Business・Enterprise/Edu を列挙。[開発者ガイド](https://developers.openai.com/api/docs/guides/custom-mcp-server) は個人の Plugins に触れ、Web の Plugins → ＋ → Add custom MCP server → 名前・Server URL または Tunnel → 認証 → リスク確認 → Create as a plugin → インストールと案内する。OAuth、認証なし、混在に対応。OAuth が常に既定とは確認できない。[Dot ヘルプ](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) は提供地域・年齢条件つきで Pro を含む。[MCP Events](https://developers.openai.com/plugins/build/mcp-events) は対象のクラウド会話と Dot を挙げる。Pro のカスタム MCP と Events を一括保証する記述は見当たらず、ヘルプの更新遅れとは断定しない。
- [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) は個人用 Platform 組織にも言及。対象の ChatGPT ワークスペースと組織の関連付け、作成・編集には Read + Manage、選択・稼働には Read + Use が必要。ChatGPT 側の追加権限は別。クライアントが外向きに接続し、内部の HTTP または stdio に転送。毎分600要求は Tunnel と呼出しアプリの組合せ（アプリ不明時はユーザー単位）、直列化後の要求・応答は各10 MiB、待ち時間込み120秒、未取得の待ち行列は Tunnel ごとに1,000件。120秒は Dot の起動期限ではない。
- [Events の配送・更新・試験](https://developers.openai.com/plugins/build/mcp-events) では利用者が監視対象と動作を会話で指定する。購読時に渡された通知先へ、サーバーから外向き HTTPS で署名して送る。1要求1件、本文最大256 KiB。2xx は非同期の受付。まとめて実行されることがあり、到着順は保証されない。一時障害だけ同じ eventId で時刻と署名を作り直し、上限付き指数バックオフで再送。410・413 は再送しない。期限付き購読は ChatGPT が refreshBefore より前に同じ購読の識別条件と最終 cursor で再度 subscribe する。既存分を更新し、失効時は配送停止。再生非対応なら中断分は自動復元されない。
- [ツール管理と確認](https://developers.openai.com/api/docs/guides/custom-mcp-server) は更新操作、組織向けの動的な一覧、書込みの既定確認と会話単位の選択を説明する。[Dot の指示と承認](https://help.openai.com/en/articles/20001530-getting-started-with-your-dot) では自動で許す範囲を指定できる。個別操作の承認省略を前提にできない。[連絡経路](https://learn.chatgpt.com/docs/dots/channels) は ChatGPT、Slack、メール、対応地域のテキスト等。[メール](https://help.openai.com/en/articles/20001732-set-up-and-use-your-dots-email) で仕事を指示できるのは本人だけ。これら全てが機械連携に使えないという一律の結論は出せない。

## Residual Risks / Follow-ups

### iss-00006 の最初に確かめること

以下は実証案。本人が承認した対象、データ、操作、費用、期限の範囲でのみ行う。合成データと模擬宛先を使い、鍵・通知先・購読識別子・個人情報を報告に残さない。

1. **登録と読取**。対象の個人 Pro で Tunnel が選べるか、認証方式と権限を確認する。作成前に最小のツール名・入力・読取／書込み区分・イベント名を確定。作成後に両一覧と照合し、指定ツールで合成1件を読み、サーバーの着信と戻り値を確認する。変更時は Refresh 前後の一覧要求と表示を比較する。古いままなら停止し、再作成や公開 URL への切替を勝手に行わない。
2. **購読**。本人が対象 Dot の会話で監視条件と読取・応答内容を指定する。要求到着、署名付き challenge の照合、保存、タスク有効化を順に確認。未着なら発見方式と時刻、着信後の失敗なら検証・保存のどこまで進んだかを記録。保存状態が曖昧なら重複登録を避け、通知を送らない。
3. **起動**。購読後に新しい合成1件だけを送り、同じ試験番号で送信、2xx、実行履歴、Dot の読取、応答の時刻を記録。受付後1分で中間確認、**受付後10分で打切り**を提案する。14秒の読取例と303秒の表示例を踏まえた観測枠で、製品の保証ではない。2xx 後は再送しない。手動介入前に履歴と会話の両方を見る。履歴だけなら起動まで、本文欠落なら読取で補えたかを別記。自発的な対象読取と期待した応答までそろって自動処理合格。期限内に起動を観測できなければ不合格とし、永久不達とは判定しない。
4. **代替と書込み**。未着・不発では自動試験を終了し、承認内なら手動で未読一覧を照会する。手動取得は自動起動の合格に含めない。遅着と重複に備えて処理済み番号を照合する。書込みは別の承認済み模擬操作で確認表示、本人判断、サーバー到着、反映件数を分ける。拒否・保留・安全チェック遮断時は再実行せず止める。承認必須なら有人運用として扱う。
5. **継続と撤収**。順序逆転、まとめ実行、再送でも同じ変更は一度だけにする。自身の書込みを再通知して循環しないか確認する。会話への蓄積とコンテキスト消費の程度、長期更新の成功率は未確認。実証は件数を限定し、通知停止、監視解除、unsubscribe の受信と配送停止、残タスク・未送信の確認、試験用接続・鍵の撤収まで記録する。Dot の一時停止だけでは別タスクが残り得る。
