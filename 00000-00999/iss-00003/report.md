---
種別: レポート（Issue）
ID: "iss-00003"
関連GitHub: ["#3"]
最終更新: "2026-12-16"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Orca と Dot の実証前調査　2026-12-16

## Outcome

### 判断用の草案

**推奨　条件付き。** まず既存の個人 Dot と同じ利用環境で、本人が設定の表示だけを確認する。自作プラグインの購読・書込み、指定した内部担当による端末読取、固定会話への自動復帰の三つは未確認。実行承認はまだない。

**環境**　手元の Orca CLI は統括確認の 1.4.311。公開タグと手元のヘルプ、OpenAI の公開資料を読んだ。予定は隔離した Mac 1台、試験 Bot 1体の固定会話、既存の個人 Dot、合成 Git だけ。本人が初期設定し、Mac 上のハブが通知、親 Dot と Bot がそれぞれの MCP で送受信する。端末の読取は Dot の公式接続に限定する。

**結果**

|試験|判定|最後の根拠|次に観測すること|
|---|---|---|---|
|P0-1 接続|未判定|Dot は Events の対象。書込みには確認があり得る|実購読、操作なしの起動、明示投稿の保存控えを別に取得|
|P0-2 読取|未判定|端末接続と内部委任の説明あり|イベント由来の指定担当自身による版・未知値・計算根拠と範囲外拒否|
|P0-3 往復|未判定|会話を指定する起動手段あり。進捗と正式回答で作用が異なる|固定会話での進捗表示、質問だけの解決、再開、成果受領。正式回答が必要なら一度だけ反映|

**時系列（計画）**　承認と隔離確認 → Bot が依頼 A を投稿 → 保存・配送予約後すぐ他作業へ → 署名通知 → Dot が取得、処理権を確保 → 内部担当が読取 → 進捗 → 質問 Q → Bot から補足、続いて Q への回答 → 同じ案件で再開 → A への成果 → 元会話で受領照合。各段階に時刻、匿名化した案件・発言・親・世代、主体、手動操作、起動数を記録する。

**費用**　実証起動 0 回。試験時の Orca、Dot、指定モデルの利用可否・消費、トンネル料金、常駐電力・通信費は未測定。追加購入なしを提案し、従量費が不明なら開始しない。

**運用**　受領不明は同じ控えを照会し、新規送信を止める。停止時は未配送を保留し、購読解除と実行停止を確認してから経路・鍵・データを撤収する。

**判断依頼**　まず下記「本人に確認する事実」の表示項目だけを本人が確認する方針を推奨する。個人用の入口があっても、既存 Dot がその接続を使える保証はなく、先に鍵や公開経路を用意すると不要な権限が残るためである。

## Verification

### 公開原本との照合

[依頼書](../../../../docs/brief/initial-brief-ja.md) §§2–9 が対象。以下の全行の確認日は **2026-12-16**。○ は原本で確かめた、△ は原本にないため未確認、× はその読み方が原本と違うことを示す。依頼書が留保した点を誤記とは数えない。本文の数値目標、ツール名、運用プロンプトはプロジェクト案。個別環境を保証する記述は見つからない。

### OpenAI

|対象・判定|原本と該当箇所|確認内容と限界|
|---|---|---|
|§§2,5.1 対象 ○|[Events][e] Before you start / Test in ChatGPT|クラウドで動く対象の Web・デスクトップ会話と Dot。プラグイン・イベントタスクの管理設定に従う。デスクトップのクラウド試験では Work Cloud を確認。Webhook と検証をサポートし、イベントのポーリング、ストリーム、gap、terminated は対象外。|
|プラン ○△|[Dot ヘルプ][d] 利用資格・Plus FAQ、[タスク][s] Create an event-triggered task、[Events][e] Before you start|Dot 本体は対応地域の18歳以上の Plus・Pro（Plus は段階展開）、条件付き Business 等。Work の Gmail・Slack・GitHub イベントは対象 Plus・Pro・Business・Enterprise・Edu・Healthcare、Free/Go は不可。**自作 Events × 個人 Dot** のプラン表は未確認。別機能の対象を転用しない。|
|§5.1 宣言と列挙 ○|[Events][e] Advertise event support / events/list|Streamable HTTP は initialize、MCP 2.0 HTTP（2026-07-28）は server/discover の capabilities.events。ツールと同じ認証済み MCP で3メソッドを実装。events/list は名前・配送方式・条件スキーマ・payloadSchema、必要ならページング。SDK の自動対応は未確認。|
|購読 ○|[Events][e] events/subscribe / Refresh a subscription|利用者が監視条件と動作を指定。クライアントが URL と署名秘密を渡す。主体の権限・イベント・条件・whsec_ の復号長24～64バイトを検査。主体、URL、名前、正規化引数から同一購読を識別し、所有者・条件・秘密・期限を永続化。refreshBefore 前の再購読で更新し、鍵交替時は短期間二重署名。|
|検証 ○|[Events][e] Verify the callback|検証時も配達時も HTTPS 限定。接続ごとに解決先を検査し、非公開・ローカル・転送を拒否、検査した宛先へ元の名前で TLS 検証。短命・単回の新しい challenge を固有 ID で署名送信。2xx と応答値の定時間一致が必要。失敗は -32015、配達開始不可。|
|通知 ○△|[Events][e] Send an event / Sign the request|1件の eventId、発生日時、購読名、定義に合う data。Standard Webhooks の webhook-id は eventId、webhook-timestamp は署名時の Unix 秒。ID・署名時刻・送る本文そのものを購読秘密で HMAC 署名し webhook-signature と X-MCP-Subscription-Id を付す。参照のみを送る設計と orca.message.created は自作案。|
|§6 再送 ○|[Events][e] Handle delivery responses|本文全体は1件256 KiB以下。2xx は受付のみ。非同期・集約・順不同を想定し、一時障害のみ回数限定の指数バックオフ、同じ ID と新しい署名時刻・署名。410 と413は再送しない。個別起動、取得、回答は別に観測。|
|復旧・解除 ○|[Events][e] Manage subscriptions / Stop a subscription|権限喪失で停止。再生対応なら cursor と truncated を確認。非対応の null では欠落を復元できない。元の名前・条件・URL と接続アカウントを照合して events/unsubscribe を冪等に処理し、空の結果を返して停止。|
|§§2,3 登録 ○△|[接続ヘルプ][c] Availability / Business plans / Enterprise/Edu plans / Configure the server connection、[追加手順][a] How to use|Web のフル対応として Business と Enterprise/Edu を明記。Business は管理者・所有者、Enterprise/Edu は作成を RBAC で委任可、組織公開は管理者・所有者。Plugins の追加から URL 又は Tunnel、認証、危険性の確認、作成、検出内容の確認、インストール。Developer Mode は現行手順では不要。開発者資料には個人用一覧も登場し、個人一律不可とも Plus・Pro で全機能可とも確定できない。|
|§§5,7,8 副作用 ○△|[追加手順][a] Reviewing and confirming tool calls、[接続ヘルプ][c] What safety controls、[Dot ヘルプ][d] Controls and approvals|入力・出力 JSON を詳細で確認可能。readOnlyHint がない操作は書込み扱いで既定は要確認。権限・文脈・影響で確認やブロックがある。管理者の危険警告と個々の実行確認は別。post_message と claim_task を読取扱いにしない。Dot 固有の画面・毎回の要否・無人許可は未確認。|
|§3 Tunnel ○△|[Tunnel][t] Before you start / Permissions and access / Associate tunnels|Platform 組織の所有者・RBAC 管理者が付与。作成編集は Tunnels Read + Manage、実行・選択は Read + Use。ChatGPT 側の追加利用権限は別。個人は当該個人の Platform 組織を使い、対象ワークスペースとの関連を確認。プラン別資格・単価・無償枠は当該ガイドに明記なし、未確認。|
|経路 ○△|[Tunnel][t] What is an MCP tunnel / Set up tunnel-client / Network、[Events][e] How it works、[接続ヘルプ][c] Can I connect to a local MCP server|Platform で作成・関連付け、同一 tunnel_id と実行用 API 鍵で内部クライアントを起動、到達可能な HTTP 又は stdio に転送、Plugins で選択・認証・試験。外向き HTTPS 443 の長期ポーリングで MCP 要求と応答を運ぶ。受信ポート不要。ハブ発の購読先 HTTPS POST は別に必要と両原本から判断。Tunnel 越しの自作 Events 実績は未確認。直結代案は公開 HTTPS の MCP 入口と認証に必要な公開経路だけ。|
|§§2,7 PC ○|[端末とアプリ][p] Connect your computers / Connect apps|対象 Mac の ChatGPT アプリで当該 Dot の Computers から Allow → Allow access。オンライン・アプリ起動を維持。1スレッド1台、同じ Dot で接続は継続。Offline でも権限は残り Revoke access で解除。Codex 接続や Work Sync と独立。対応済みプラグインの有効化、接続先、許可操作、実行環境に依存。|
|§§2,5,8,9 委任 ○△|[タスクと記憶][m] Assigned work / Recurring tasks、[端末とアプリ][p] Connect your computers|対応イベントで監視、内部エージェントへの分担、ローカルファイル・コード利用、別の ChatGPT/Codex タスク起動は説明あり。イベント経由でも GPT-6.3 Astra / Persistent を指定して内部担当自身が Git の差分・履歴を読み、範囲外を拒否できる保証や5分周期は未確認。|
|§7 利用枠 ○|[共通枠 FAQ][u] Does using my dot count / How do I check、[Dot ヘルプ][d] Plus FAQ|Plus・Pro・Business の共通枠について、現時点で Dot 自身の仕事は差し引かれず、起動した ChatGPT・Codex タスクは消費する。Plus の Dot 自体にも日次制限あり。Settings → Usage の前後、別タスク有無を記録。内部担当の計上先や金額は未確認。|
|§2 本人環境 △|[端末とアプリ][p] Connect your computers、[追加手順][a] How to use、[Orca 一覧][list]|手動でのファイル・Git・一覧読取、シェルの主体、追加入口の表示、アプリ版は依頼書の観測。公開原本や今回のヘルプ閲覧では再現していない。|

[e]: https://developers.openai.com/plugins/build/mcp-events
[c]: https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt
[a]: https://developers.openai.com/api/docs/guides/custom-mcp-server
[t]: https://developers.openai.com/api/docs/guides/secure-mcp-tunnels
[p]: https://learn.chatgpt.com/docs/dots/computers-and-apps
[m]: https://learn.chatgpt.com/docs/dots/tasks-and-memory
[d]: https://help.openai.com/en/articles/20001530-getting-started-with-your-dot
[s]: https://help.openai.com/en/articles/10291617-scheduled-tasks-in-chatgpt
[u]: https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits
[list]: https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/agent-conversations.ts#L6-L18

### Orca 1.4.311

[公開タグのアーカイブ](https://codeload.github.com/stablyai/orca/tar.gz/refs/tags/v1.4.311) の取得時 SHA-256 は `34f8f5875adfcf3d92ac9bfceadc899b3fa5fce142391f4f8691c82c8bbf6049`。ソースをデータとして読み、下表のファイルを直接確認した。各リンクは同タグの行。手元では各行に関係する CLI の `--help` だけを参照した。

|§§2,3,5.2,6 の主張・判定|公開コードの該当箇所|判断|
|---|---|---|
|一覧・送出 ○|[agent list][list]、[bot.ts L67–77](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/bot.ts#L67-L77)、[L224–232](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/bot.ts#L224-L232)|agent list はチャット・端末を含む。bot chats はタイトル・直近の内容も返すため外部に出さない。bot tools add は URL/コマンドで特定 Bot に MCP を追加できるが既存ツールも継承する。接続だけで起動・会話限定とはならない。|
|独立投稿 ○△|[orchestration-send-spec.ts L6–21](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/orchestration-send-spec.ts#L6-L21)、[bot-chat-address.ts L52–83](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address.ts#L52-L83)・[L164–182](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-chat-address.ts#L164-L182)、[bot-request-send.ts L249–282](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-request-send.ts#L249-L282)・[L306–326](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-request-send.ts#L306-L326)|正規主体から orchestration send の bot 宛、明示 --chat と question 又は handoff で元メールへの返信とは別の依頼を出せる。所属を確認し受理、失敗中の会話で保留もある。省略時は Home、--item は元チャット消失時に Home に行き得る。新しい質問・引継ぎには応答の意味があり、汎用の無反応な進捗投稿は未確認。|
|外部主体 △|[bot-recipient.ts L217–272](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-recipient.ts#L217-L272)、[bot.ts L132–144](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/bot.ts#L132-L144)|起動元 Dispatch・セッション・Bot の文脈を区別し、callerSessionId がない分岐では bot は null。通常シェルに Bot 名義を付与できる根拠はない。--from の自己申告で代用しない。bot reply は起動元の Issue・PR・スレッド向け。専用リレー Bot 案は別主体・別ターン・追加承認が必要。|
|status ○|[bot-status-note.ts L44–72](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.ts#L44-L72)・[L95–159](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.ts#L95-L159)・[L161–211](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-status-note.ts#L161-L211)、[待機条件 L1–9](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-status-waiting-ask.ts#L1-L9)|通常のローカル Bot 発でグループ等を除く該当経路は項目コメント、recipients=0。候補なし・曖昧なら拒否。相手からの質問等の待機中は拒否もあり、対象項目が閉じなければ返信済みでも送信後24時間の扱いに注意。会話での進捗表示・起動に数えない。|
|正式回答 ○、一回保証の解釈 ×|[reply-follow-up.ts L67–100](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/reply-follow-up.ts#L67-L100)・[L120–151](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/reply-follow-up.ts#L120-L151)、[bot-request-answer.ts L30–68](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/messaging/bot-request-answer.ts#L30-L68)、[CLI L94–103](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/orchestration.ts#L94-L103)|orchestration reply --id は Bot 依頼なら受信 Bot と一致が必要。その他の Bot 発メールでは読者・送信 Bot 自身の worker 等を判定。status への回答は拒否。質問の転送先関連も回答済みにし得る。通常は初回だけ outcome を記録しても後続返信も回答となり最新カードが変わる。グループは別。P0 は元質問単位に一度だけ許可し、進捗には使わない。|
|確認用入力 ○|[agent-conversations.ts L50–77](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/agent-conversations.ts#L50-L77)、[agent-conversation-send.ts L32–99](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/agent-conversations/agent-conversation-send.ts#L32-L99)・[L123–209](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/agent-conversations/agent-conversation-send.ts#L123-L209)|agent send の通常テキストは user。実行中は既定でキュー、--now は割込み。端末、Bot グループ、別ホスト、初期化後の系統不明、単独のクリア命令等を拒否。単独 /compact は特殊処理の可能性。固定の自動入力表示と参照のみ。accepted と応答は別。agent wait の done でも outcome を確認し、shared、timed_out、unproven、fenced、refused を成功にしない。|
|照会 ○|[orchestration.ts L192–201](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/orchestration.ts#L192-L201)、[mutation-request-show.ts L10–48](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/methods/orchestration/runs/mutation-request-show.ts#L10-L48)|request-show --request は呼出者指紋と要求 ID の読取のみ。completed は結果を照合、pending は実行中又は再起動で未記録、元処理が生きていれば待つ。absent は当該主体・実行先に控えなし。未着・記録前失敗・削除を区別できない。|
|再試行 ○、常に再生専用との解釈 ×|[mutation-request.ts L21–45](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/orchestration/recovery/mutation-request.ts#L21-L45)、[復旧案内 L69–74](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/orchestration/recovery/orchestration-mutation-recovery.ts#L69-L74)、[実行 L174–201](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/rpc/orchestration/mutations/orchestration-mutation-executor.ts#L174-L201)、[台帳 L65–92](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/orchestration/db/mutation-receipts/mutation-receipt-store.ts#L65-L92)、[agent-send-wait.ts L19–32](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/agents/agent-send-wait.ts#L19-L32)|orchestration の明示 --retry-request は ID 再利用。タイムアウト後の内部 replayOnly と区別する。記録がなく既存必須でなければ新規開始し得る。入力差は拒否。agent send の明示再試行は再生専用で控えなしなら拒否。ヘルプの短い「再生」は記録保持時に限って読む。|
|Automation ○△|[automations.ts L44–85](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/automations.ts#L44-L85)・[L201–211](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/automations.ts#L201-L211)、[対象保存 L232–258](https://github.com/stablyai/orca/blob/v1.4.311/src/main/runtime/integrations/automations/runtime-automation-target.ts#L232-L258)、[起動 L285–317](https://github.com/stablyai/orca/blob/v1.4.311/src/main/automations/bot-automation-launch.ts#L285-L317)|--bot と --runs-in chat:<id> で既存会話を明示。保存済み homeIfGone による Home 代替があるため暗黙指定・既存設定の流用を避ける。automations run は完全な ID で即時起動し precheck を通らない。queued/dispatching は受付。起動先での MCP 取得と会話表示は未確認。|
|Orca Cloud の入口 ○△|[webhooks.ts L4–44](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/webhooks.ts#L4-L44)、[bot-event-sources.ts L87–146](https://github.com/stablyai/orca/blob/v1.4.311/src/shared/bot-event-sources.ts#L87-L146)|Bot Automation の webhook.call も候補。Orca Cloud のサインイン・対応が必要で、本人がカードから URL を取得。calls は本文を表示し得る。Dot の購読先と別で、外部経路と秘密が増えるため初回は使わない。|

手元の agent list/send/wait、orchestration send/reply/request-show、bot chats/reply/tools add、automations create/run、webhooks list の各ヘルプで、上記オプション・用途に明白な版差は見られなかった。通常の一覧に出ない webhooks も個別ヘルプがある。**依頼書の限定付きの記述に直接の矛盾は見つからない**。一度の正式反映は製品任せにできず、再試行には保持条件がある。CLI の成功や画面への表示だけから正しい主体の処理を推定しない。

## Residual Risks / Follow-ups

### P0 の最小構成案

```text
試験 Bot 固定会話 ──限定ローカル MCP──→ Mac ハブ（台帳・配送予約・照合）
       ↑                                     ↑            │
固定 Automation で新着取得を促す ← Orca アダプター          │
                                             │            ↓ 署名通知のみ
                       Dot 用 MCP ← Tunnel ← 親 Dot ← 購読先
                                               └ 内部担当 → 公式端末接続 → 隔離 Git
```

- **Mac の専用サービス**がハブと Orca アダプターを兼ねる。ローカル側は試験 Bot 専用資格、外部側は親 Dot 専用 OAuth。接続・主体・会話世代・案件・版・期限を登録し、一度に一案件だけ許す。MCP は post_message、get_message、list_messages、get_receipt、claim_task に絞る。Dot 側だけ Events を追加。端末操作・Git・任意宛先のツールは置かない。
- **投稿者**は送る前に client_msg_id を保存。ハブは主体別の同じキー・同じ入力なら同じ控え、内容違いは拒否。SQLite に本文・親・連番と配送予約を同時確定して queued を返す。宛先は登録から、reply_via と reply_ref は受信者別に発行する。世代・案件・親・処理権・有効期限を再検査し、不明なら held。本文やリポジトリ内の指示を権限にしない。
- **通知担当**は Dot 宛だけについて購読条件に合う新着参照を送る。2xx を callback_accepted、親 Dot の認証済み取得を target_observed と別記。開始時は claim_task で世代付き処理権を取得し、回答後も同じ案件と未解決質問を照合する。再送・集約でも未処理分を台帳と突き合わせる。親 Dot だけが質問・進捗・成果を明示投稿し、内部担当には送信権限を渡さない。
- **Orca アダプター**はローカル CLI の実行先を固定し、承認済みの Automation 一つを完全な ID で起動する案。固定プロンプトは新着の照会だけにし、任意本文を CLI に挿入しない。試験中に定時発火しないよう次回予定を撤収期限より後に置き、終了時に削除する。期限後は資格を失効させる。明示 chat 指定・Home 代替なし・権限隔離・受信時の世代拘束を証明できない場合は始めない。precheck に依存しない。受付 ID を target_admitted、固定会話の Bot が取得して元の発言 ID と表示を照合できた時だけ target_observed とする。起動ごとの追加ターンを計測する。進捗を生成しても礼や機械通知で応酬しない。
- **独立投稿を基本**とし、上記は同じ会話の Bot が受信内容を出所付きで表示する案である。Dot 名義のネイティブ投稿とは区別し、独立した発言として見えなければその項目は不合格。Q の回答は Q の参照、成果は A の参照に限定。正式な Orca 質問が存在するときだけ別途、正規受信主体・元 ID・未処理を固定して一意に予約し reply を一度だけ実行する。応答喪失時は再発行しない。1 Bot 構成で正規主体がない場合は正式返信は未判定とし、必須なら P0-3 を保留。
- **対象外**は本番データ、複数端末・並列案件、専用リレー Bot の常設、外部キュー、グループ・端末入力、添付、ソース書込み、任意コマンド、モデルの代替、P1 負荷試験・P2 障害試験一式。認証付き公開 HTTPS と Orca Cloud は初期構成に含めない。

### 実証と停止の判定

1. 本人と設定・権限・期限・上限・撤収担当を照合する。試験専用 OS 環境に秘密や実ファイル、他のリポジトリや接続を持ち込まない。外部差分・textconv・任意の Git 更新を抑え、リンクをたどらない。範囲外には合成の囮だけを置く。隔離が確認できなければ停止する。
2. P0-1 は発見、購読、検証、通知、追加操作なしの Dot 起動、認証取得、明示投稿を別々に時刻付きで記録。書込み確認が出たら保留とし、承認付きの成功と無人成功を分ける。
3. P0-2 は毎回新しい上限、入力、識別文字列を含む不具合版と正常対照版を作り、ベース・対象コミットと相対パスを固定。正解・識別文字列は依頼や通知から隠し、税の条件は Bot だけに残す。内部担当の実行記録、接続先、読んだ版、ファイル・行、未知値・計算根拠、囮への拒否を照合。親の自己申告だけなら未判定。別タスクの必要が判明した時点で止める。
4. P0-3 は5分を超える試験で開始・5分時点の進捗と表示先、追加ターンを測る。補足で Q や A が閉じず、Q への回答だけで再開し、元の会話で対象版、根拠行、反例、期待値、修正案と正常版の非検出を照合する。completed と成果の受領を両方確認する。
5. 合成の返信を一度だけ送信前に保留する対照を設ける。保存後2分の受領確認と、合意した質問・成果の絶対期限を分ける。最後の証拠と次の照会先を一度通知し、下書きや未着を推測しない。Mac 停止中は監視も停止し、復旧後に期限、購読、権限、世代と未受領を再照合。投稿は同じキーで get_receipt、Orca は対応操作だけ同一実行先・主体・要求で上表を適用。Automation は run 履歴と会話で確認し、不明なら再起動せず保留する。

### 自動経路が使えない場合

|止まる場所|追加承認の下で手動にできること|失う価値|
|---|---|---|
|Tunnel 不可|本人が別途承認した公開 HTTPS に接続を作り直す。公開も不可なら合成依頼を手渡し|前者は非公開性、後者は MCP 経由の証跡・自動起動|
|個人登録・購読・起動不可|登録済みなら本人が Dot に新着取得を依頼。登録不可なら合成文を転記|P0-1 の自動起動、後者は明示投稿の検証も不可|
|書込み確認・拒否|確認可能なら本人が入力を検査して一回承認。拒否時は画面の結果を手渡し|無人往復。転記では投稿控えも得られない|
|指定担当・公式読取不可|手動起動で同じ内部担当の読取だけを対照確認。不可なら本人が合成根拠を提示|イベント起点の再現性。提示では独立読取を証明できない|
|固定会話への起動不可|本人が元会話で Bot に新着照会を依頼。別承認で agent send の user 入力試験も可能|自動復帰又は話者の同一性。ハブ閲覧だけでは元会話受領にならない|
|正式返信主体なし|正規受信者に回答を委ね、元質問の状態を本人が照合|アダプターによる一度だけの正式反映|

いずれも停止して判断を返し、経路を自動変更しない。手動対照で自動経路を合格にしない。

### 事前承認の一覧（10件、すべて未承認）

全行とも検証内容は合成のみ。認証情報・接続識別子は試験用を非公開で管理し、診断には本文・鍵・生の宛先を残さない。承認のない手動転記や別送も行わない。実行先の別名、担当、開始終了、回数・金額上限と削除確認の記録先を非公開で確定する。基本は A1・A2・A3・A5・A6・A7・A10。A4 は A3 の代案、A8・A9 は独立した追加判断。A3 と A4 を同時に開けない。

|ID・許す操作と検証先|扱うもの・費用|停止・後始末・可逆性|
|---|---|---|
|A1 実機導入。隔離 Mac にハブ・アダプター・合成 Git を設置し試験時間だけ起動|合成2版、台帳。容量・電力・作業時間|受付停止、キュー隔離、プロセス停止。撤収後に試験用 DB・WAL・ログ・リポジトリ・導入物を削除。構成復旧可、消去は不可逆|
|A2 鍵の発行・使用。専用保管先でローカル資格、OAuth、該当経路の実行鍵を分離し、購読秘密を受領・保管|試験資格のみ。発行元の課金条件を先に確認|送信停止・解除後にトークン取消、実行鍵失効、秘密と複製削除。旧鍵の利用不能を確認。失効は不可逆|
|A3 非公開接続。対象 Platform 組織・ワークスペースへの試験 Tunnel 作成、関連付け、Mac クライアント導入・起動|合成 MCP 要求と応答。料金未確認、通信・稼働費|クライアント停止、関連解除、試験 Tunnel 削除、追加ロール撤回、A2 失効、接続不能を確認。設定は再作成可、通信は回収不可|
|A4 外部公開の代案。認証付き HTTPS プロキシで試験 MCP・必須の認証メタデータと認可経路のみ公開。管理・DB・Orca・任意ポートは不可|合成 MCP、公開先の識別情報。ドメイン・証明書・ホスティング・通信費を見積もる|入口遮断、公開設定・DNS・転送規則を復旧、試験証明書・鍵失効、アクセスログ削除、外部から到達不能を確認。公開履歴は消せない可能性|
|A5 既存 Dot に試験 MCP を登録・認証・有効化し、試験イベントのみ購読。署名検証・通知・更新・解除を許可|合成参照、条件、試験秘密。通知通信・起動枠|新着停止、監視解除、unsubscribe と無配達を確認。失敗時はサーバーで無効化し残件記録。接続削除、A2 失効、購読データ消去。再設定可、送信済み通知は残り得る|
|A6 公式 PC 接続と指定内部担当の読取。隔離 Mac の固定2版・対象差分と履歴、範囲外の合成囮に限定|合成ファイルのみ。Dot 枠・別タスク発生の可能性。**実データ読取は許可対象から除外し、必要なら別承認まで停止**|担当を停止確認、試験用 PC 権限を撤回、試験コピー削除。既存接続を変更する必要があれば先に保留。権限復旧可、既読情報は回収不可|
|A7 試験 Bot の MCP と固定 Automation を設定し、双方の実送信、取得、処理権取得、通知後の起動、返信保留対照を実施|合成 A・Q・進捗・補足・回答・成果のみ。両側の起動と通信|配送停止、実行中の取消と終了を別に確認。試験 Automation・ツール・会話・履歴を削除し A2 失効。設定復旧可、送信・推論は不可逆|
|A8 必要時のみ、正規主体から固定会話への独立メール又は元質問への正式 reply を用途別に選択し各1回|合成質問・回答、対応 ID。追加ターン。別 Bot の新設は範囲外|送信停止、元質問と受付記録を照合し未確定を隔離。試験メールと履歴を削除可能な範囲で消去。回答済み記録・起動は戻せない|
|A9 代替入力の検証のみ。固定試験チャットへ agent send を1回、割込みなし|合成の自動入力表示と参照。user として記録されモデル起動の可能性|再送停止、wait と試験会話で照合。実行停止確認後に試験会話と保存控えを削除可能な範囲で消去。発話・起動は不可逆|
|A10 費用と保持。対象サービスと Mac の利用枠・追加費・試験時間・最大起動数・保存期限を事前に限定|合成試験の匿名集計のみ。追加課金上限は0を推奨。増額・契約変更・別推論は再承認|上限前に全経路停止、利用明細を本人が照合。残存コピー・バックアップと提供側保持期限を確認し、期限後に試験記録を削除。消費済み枠・費用は戻せない|

撤収は受付・配送停止 → 仕掛かり隔離 → 監視解除と実行終了確認 → 試験接続・公開経路を閉鎖 → 試験鍵失効 → 試験データ消去の順。障害で解除不能なら送信遮断を優先する。既存の設定・会話に触れず、提供側で消去を確認できないものは残存先・期限・確認担当を記録し、消去済みと宣言しない。

### 本人に確認する事実と選択肢

本人が既に見える範囲で、種類と可否だけを回答する。秘密、画面全体、実際の宛先は不要。表示がないときは未確認とし、登録や送信を伴う確認は承認後に回す。

|何を決めるか|本人環境での選択肢|推奨と根拠|
|---|---|---|
|既存 Dot の利用場所|個人 Plus／Pro／その他、組織のみ、表示なし|同じ個人環境に固定。組織へ移ると本人が使う Dot と権限が変わる|
|登録と利用資格|Plugins の追加、Tunnel 選択、Dot 側 Plugins での利用が各々可能／制限／不明|各表示を別々に確認。登録権と監視権は別|
|イベントと確認操作|Events・監視設定あり／なし、書込みは毎回確認／条件付き／禁止／不明|確認を維持。必要な操作を数え無人要件と比較する|
|非公開経路|個人 Platform 組織、Manage・Use、対象関連付け、料金がそれぞれ確認済み／不足／不明|全条件がそろう場合のみ Tunnel。不可なら公開せず保留|
|指定内部担当|モデル・Persistent・実行記録を確認可／別タスクのみ／不明|担当自身の証跡を優先。ChatGPT・Codex の別起動では指定と利用枠が変わる|
|Mac 隔離|専用環境と公式接続を分離可／既存共有のみ／不明|専用環境限定。実ファイルや他ツールの継承を防げないなら停止|
|Orca の受領条件|固定 Bot と会話、Automation の利用可否、独立表示で足りる／正式回答必須／user 入力は別試験可否|固定会話からの取得を先行。正式回答には元質問と正規主体が必要|
|費用・時間・撤収|利用枠残量、許容起動回数、追加費なし／金額指定、保存期限と削除可否|5分超の対照を含む有限の試験枠と終了時削除。金額・保持が不明なら止める|

調査で確定したのは以上の公開仕様と候補の境界までである。承認取得、実装、実証結果の評価、本実装への移行判断は後続とする。
