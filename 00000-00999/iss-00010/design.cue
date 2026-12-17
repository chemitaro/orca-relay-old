package spec

current: "requirement.cue の差分表を基準とする。試作の初期設定では、購読前に callback URL と作成前の会話 ID が必要になる。"
target: "初めに試験枠と Dot の接続を固定し、購読成功後だけ実際の Bot 側の対応を一度追加する。既存の登録に使う試験内の別名を変えず、同じ購読と台帳を使い続ける。"
sources: [
	"2026-12-17 [Computers](https://learn.chatgpt.com/docs/dots/computers-and-apps) Connect your computers、[Tasks](https://learn.chatgpt.com/docs/dots/tasks-and-memory) Assigned work、[共通枠](https://help.openai.com/en/articles/20001625-understanding-chatgpt-and-codex-shared-usage-limits)。端末の許可は継続し、オフラインでも失効しない。公式のローカル ChatGPT・Codex タスクは共通枠を使う。指定モデルの本人環境での可用性と隔離は未確認。",
	"以下はすべて 2026-12-17 に照合。[MCP Events](https://developers.openai.com/plugins/build/mcp-events) Before you start、Advertise、Create、Verify、Sign、Handle delivery responses、Manage。Dot、initialize、同じ認証済み入口、主体、署名、更新、解除の根拠。Tunnel との組合せや固定 callback ドメインの指定は見当たらない。",
	"[Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) Permissions、Associate、Set up、Connect from ChatGPT、OAuth。外向き長期ポーリング、組織と対象の関連、実行用資格、HTTP 転送。料金の明記なし。[導入](https://github.com/openai/tunnel-client/blob/master/docs/onboarding.md) §4〜6、[設定](https://github.com/openai/tunnel-client/blob/master/docs/configuration.md) Static headers、OAuth discovery。mcp.extra_headers は転送先専用、file: 参照可、同名の転送ヘッダーが優先する。",
	"[カスタム MCP](https://developers.openai.com/api/docs/guides/custom-mcp-server) How to use、[接続ヘルプ](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) Configure the server connection。OAuth、認証なし、混合が候補。Pro での作成権限は未確定。[MCP transports](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports) の stdio と Streamable HTTP に従う。",
	"Orca の版は統括が同日 orca --version で 1.4.312 と確認。依頼書の [v1.4.311](https://codeload.github.com/stablyai/orca/tar.gz/refs/tags/v1.4.311) と [v1.4.312](https://codeload.github.com/stablyai/orca/tar.gz/refs/tags/v1.4.312) の公開ソースを比較。取得 SHA-256 は順に 34f8f5875adfcf3d92ac9bfceadc899b3fa5fce142391f4f8691c82c8bbf6049、3912d698ccea6d52c7e9cefec767cb6acd21469b115779be7f295345af3ee64f。次の相対パスは両タグの src 配下。",
	"両版で同一。[cli/specs/bot.ts](https://github.com/stablyai/orca/blob/v1.4.312/src/cli/specs/bot.ts) 14–37,67–76,224–240、cli/bots/bot-tools.ts:216–234、main/runtime/rpc/methods/bots-tools.ts:148–152,204–233、shared/bot-tool-paste.ts。作成提案には人の受諾が必要。専用コマンドを登録できるが、Bot 単位であり固定会話の認証にはならない。",
	"両版で同一。[cli/specs/automations.ts](https://github.com/stablyai/orca/blob/v1.4.312/src/cli/specs/automations.ts) 21,40–86,192–225、cli/automations/automation-bot-create.ts:117–126,281–297、main/runtime/integrations/automations/runtime-automation-target.ts:232–258、shared/automation-bot-target.ts:26–44、shared/automations/automation-definition.ts:45–104。明示 chat、disabled、完全 UUID。run は precheck を通らず cancel-run だけではエージェントは止まらない。",
	"両版で同一。[cli/automations/automations.ts](https://github.com/stablyai/orca/blob/v1.4.312/src/cli/automations/automations.ts) 109–130,274–291、同ディレクトリの automation-format.ts:54–74、cli/output/command-result-output.ts:5–16、shared/remote-runtime/rpc/runtime-rpc-envelope.ts:26–35、shared/automations/history/automation-run.ts:7–18,130–154。手動起動の main/runtime/integrations/automations/runtime-automation-controller.ts:302–316、main/automations/dispatch/refused-manual-run.ts:17–35、main/automations/automation-service.ts:124–143 は所有者を確認して実行記録を先に返す。",
	"版差あり。[起動 311](https://github.com/stablyai/orca/blob/v1.4.311/src/main/automations/bot-automation-launch.ts#L285-L317) と [312](https://github.com/stablyai/orca/blob/v1.4.312/src/main/automations/bot-automation-launch.ts#L244-L277) はターン監視とスレッド処理が変わった。明示 chat と homeIfGone 分岐は共通。main/bots/bot-run-results.ts は結果通知の処理に差があるが、311:202 と312:205 の resultsTo=none で追加配送しない分岐は共通。実際の画面表示は別途確認する。",
]
design: {
	"D-01": {
		title: "試験専用の設定とオフライン検査（AC1）"
		satisfies: ["R-01","F-01"]
		text: """
			src/main.ts の引数判定を副作用から分ける。既存 --enable と --inspect に加え、--preflight <trial.json>、--enable-b <trial.json> を作る。旧形式との相互受理なし。無指定・未知・余分な引数で起動しない。src 配下に秘密なしの無効な JSON 見本と型を置く。preflight は読み取り専用で 0=開始条件整合、1=不足・不正。項目名と固定の理由だけを表示し、待受・DNS・子プロセス・乱数発行・DB 操作をしない。承認前の見本で1を返す。成功は人の承認や外部での利用可否を証明しない。

			中継の試験用ディレクトリは Git 外、本人所有0700、ファイル0600、実パス一致、通常ファイル、単リンク、サイズ上限、追従禁止。既存 privateRead を共用。mode=b、enabled、承認7項目、承認日時、最初の実操作時刻、終了期限（UTC ミリ秒）、追加支払累計（整数セント）、起動済み数・読取の計上済み件数（D-02）、確認済み上限、試験識別子、承認した実装 SHA、所有者・専用接続・作業範囲・世代・合成案件の識別子、両側別ポート、許可 Origin、実行ファイル絶対パスと対象版、資格の固定相対参照を必須にする。未知キー・同一ポート・権限不足・空値・期限矛盾・外部待受・既存台帳と残存副ファイルを拒否。Host は固定ループバックとポートから組み立てる。登録の id は試験ごとの不透明な context_ref。両当事者・conversation は試験内で一意な別名、read/write は有効、scope は両版を束ねた不変の試験版、until は試験期限。due は主試行の回答期限（D-06）。Bot 側の実 ID は D-05 の対応表と保護された照合記録に限定。

			専用の転送元、Bot、DB 保護用に各32バイトの異なる暗号学的乱数を別ファイルで管理（標準 base64、正規形を検査）。起動前に手順書で生成。Platform 鍵は別管理で中継は読まない。購読秘密と URL は暗号化して台帳だけに保存。起動時に検査を再実行し台帳の試験枠を一意確保。設定・資格の読取失敗や変更、承認撤回は再読時に停止を確定し、復元で再開しない。初期化途中の例外も待受・DB を閉じる。検査と本起動で使う関数を共通にし、時計、ファイル、HTTP、DB、子起動は注入する。
			"""
	}
	"D-02": {
		title: "期限と起動の予約（AC2）"
		satisfies: ["R-01","R-06","F-01","F-04"]
		text: """
			統括が承認日時から14日以内の枠を記録。日境界が曖昧なら承認日を含め14日目の終了を上限とする。入口確認を除く最初の実操作直前を開始とし、開始≧承認、開始≦現在＜終了、終了≦開始+10800000 かつ承認枠内。準備・撤収を含む。終了10分前を通常の作業打切りとし、それまでに起動できない設定を拒否。起動後は壁時計と単調時計の早い方で打切り、時計逆行は停止。毎秒、受付、認証後、予約、非同期復帰、送信・起動と本文返却直前に検査する。

			別々の経路上限だけでは手動分を数えられない。試験ごとに SQLite で起動済み数と予約履歴を持つ。起動前の累計を引き継ぎ、管理標準入力 reserve（用途・一意な操作番号）で監視設定、Bot の初回、手動確認などを各実行前に計上。通知 POST は再送も各1、Automation run は1、検証 challenge はモデルを起こさず別計数。show も読取だけ。BEGIN IMMEDIATE 内で総数と状態を確認し、最後の送出直前に加算してから同期的に開始。失敗や結果不明でも戻さない。同じ操作番号に再許可しない。20件目はその作用だけを許可して直後に停止、21件目は並行でもゼロ。手動分は予約済みの1回だけとし、完走余裕がなければ先に撤収する。

			中継外の追加ターン・実課金は自動観測できない。統括は各段の前後と稼働中に実起動を突合し、想定より多い分を加算、未確定なら停止。予約と観測の同一分は重ねて足さない。本人は Platform の累計と未反映分を確認し、統括が管理入力 usage（累計セント、追加起動数、確認時刻）で反映。累計減少、20 USD 超、上限到達見込み、明細不明、Orca 追加課金、予想外の料金、撤回なら停止。新規作用の見込額込みで30 USD を守れなければ実施しない。試験ごとに14日枠をリセットしない。明細とタスクの自動取得・制御はしない。上限前に余裕を残して終える。料金表示があれば作成前に判断を戻し、無償とは推定しない。

			読取は件数だけを集計する。trial.json の reads を初期値とし、従来の reserve の kind=read は読取依頼ごとに実行前に一意な操作番号で1件を記帳する。重複は拒否し加算しない。これは回数枠の確保でも端末への実行許可でもない。usage.extraReads は他で計上していない追加読取の増分だけを一度反映する。status.reads はこの合計で、未実行の記帳も含み、実際のタスク生成数を示さない。reads と extraReads は0以上の安全な整数。加算結果も安全な整数であることを更新前に検査し、範囲外は不正入力として部分更新せず拒否（usage は停止）。読取件数で開始・継続・他の予約を制限せず、launches を消費しない。追加の Dot・Bot 起動は従来どおり予約または usage.extra に計上する。共通枠の表示有無は usage.confirmed の判定に使わず、実際の枯渇・追加請求の疑いは停止して確認する。
			"""
	}
	"D-03": {
		title: "Dot 用の転送と Bot 用 stdio（AC3・4）"
		satisfies: ["R-02","F-01","F-02"]
		text: """
			専用の2つのループバック HTTP /mcp を使う。Dot 側は専用の1利用者・1関連先の Tunnel、ChatGPT は No authentication。tunnel-client の mcp.extra_headers に X-Relay-Forwarder の file: 参照を設定し、mcp.oauth_discovery は disabled。転送元の値と承認した接続を全要求で照合し、対応する一主体に限る。ヘッダー上書きでも欠落・不一致なら拒否。共有 Tunnel、利用主体の限定不能、別 Authorization、重複ヘッダー、Host 違い、存在する Origin の不一致を拒否。OAuth は既存の別モードに維持。混合認証、匿名のローカル入口、JWT 失敗後の降格は不採用。接続の専有を失えば停止する。

			Bot は bot tools add "<固定 Node> <専用ブリッジ> <設定参照>" --name <試験名> --bot <試験 Bot> で登録する想定。src の専用 stdio ブリッジが所有者限定の設定と Bot 用値だけを読み、固定ローカル先に Bearer 付きで転送。任意 URL・追加引数・転送・プロキシ・再送なし。UTF-8 改行単位の JSON-RPC を上限付きで直列処理、分割・複数行を区別。通知の202は出力なし、応答は ID を照合し一行ずつ stdout に返す。破損、過大、非成功、期限切れは安全に終了し、生の入力・子出力・資格を診断に出さない。接続だけでは会話を識別できない。専用 Bot に他の稼働会話・共有・自動化・外部連携がなく対象会話だけが使えることを操作者が確認。継承ツールの隔離や専有を確認できなければ開始しない。同じ OS 利用者による秘密窃取への耐性は保証しない。

			既存の単一要求、128 KiB、JSON 応答、GET 405、ping、5ツール、Dot 限定 events を共用。初期化で 2025-11-25 と 2025-06-18、2025-03-26 の共通機能に限定し提示した対応版を返す。他版の提示には対応する最新を返し、合意不能なら中止。以後 HTTP は版ヘッダーを照合し未指定は 2025-03-26 相当、非対応は400。ブリッジは初期化応答の版を保持。標準の clientInfo 任意表示項目・params._meta・空の初頁を扱い、メタ情報を権限やツール引数に使わない。未知の業務引数は拒否。MCP 2.0、SSE 配信、ポーリングは足さない。
			"""
	}
	"D-04": {
		title: "一つの購読の検証・更新と配達（AC4〜6）"
		satisfies: ["R-02","R-03","F-01","F-02","F-04"]
		text: """
			準備中は Dot 側で初期化・発見・ping と購読管理だけを許す。tools/list は既存5件、events/list は orca.message.created、webhook、context_ref 必須の inputSchema、message_id だけの payloadSchema。操作者が同じ試験用 context_ref を監視指示に渡す。購読の name、arguments、delivery.mode/url/secret、ttlMs?、cursor=null を検査。検証前の引数不備は -32602。認証済み接続に限定し、管理入力 arm で初回だけ最長5分の受付を開ける。時間切れ・初回の検証失敗は終了。構文・主体・公開先検査に合格した一候補だけを排他で checking にし、成功まで他候補を検証しない。事前に完全 URL を推測せず、既存の固定宛先検査を b では検証中の一候補と検証後の固定値に適用する。

			両 POST で標準ポートの正規 HTTPS を要求。利用者情報・断片・IP 直書き・曖昧な表記を拒否する規則、毎回の全解決先検査（公開 IPv4 のみ）、検査済みアドレスに固定した接続、元の名前で TLS 検証、peer 一致、転送禁止を維持。名前解決前後・TLS 書込直前にも許可を再検査。whsec_ の復号長24〜64、単回乱数 challenge と固有 ID、10秒未満、応答4096バイト以内、2xx と定時間一致でのみ有効化。検証失敗は -32015 と challenge_failed、timeout、unsafe_destination 等の固定理由。入力値は返さない。challenge は宛先の応答を示すだけで所有組織を証明しない。専用 Tunnel の排他と本人の監視操作との照合も必須。

			所有者・接続・完全 URL・名前・正規化引数から同一 ID、秘密と完全 URL は既存の封印を再利用。以後は同一 ID の更新だけ。期限は要求 ttlMs と1時間と試験の残りの最小（省略・null でも有限）。refreshBefore は許可期限、cursor=null、truncated=false。検証の再利用は同じ主体・URL・鍵で60秒未満、鍵交替は再検証し60秒だけ新旧で署名。更新は同時1件、検証中は新規投稿と新規送出を一時拒否・保留し、既存予約は失わない。成功で同じ life の未送信を引き継ぐ。書込前の旧 revision は送らず未送信が確実なら新 revision で再判定。失効・解除・410・停止・更新失敗は終端。古い完了から復活させない。購読状態は台帳に永続化し、異常終了は試験の権限取消として inspect で無効化。自動で配送を再開しない。

			src/event.ts と webhook.ts の署名・再送を使う。発生時刻、eventId、name、data.message_id、cursor:null の UTF-8 全体を一度予約。検証・通知とも ID、Unix 秒、生バイトをピリオドでつないで HMAC-SHA256、v1, と base64、交替時は空白連結。Content-Type、webhook-id、webhook-timestamp、webhook-signature、X-MCP-Subscription-Id を照合。上限262144バイト、1件ずつ。408・429・5xx と既定の一時通信障害だけ2/4/8秒後、計4回以内で同じ ID とバイト、新しい秒と署名。2xx は受付、410 は失効、413 は当該予約を held、恒久失敗で再送なし。通信後の遅い完了は試行履歴に残し、停止後は再予約させない。
			"""
	}
	"D-05": {
		title: "試験 Bot と固定会話の拘束（AC7）"
		satisfies: ["R-04","R-05","F-02","F-03"]
		text: """
			購読成功・本人側の保存・5ツールとイベントの発見を確認後に限り、試験 Bot、非 Home 会話、専用ツール、Automation を作る手順とする。Bot 作成は画面で本人の受諾まで確認。bot chats --bot <試験名> で試験用会話だけを照合し、内容を転記しない。automations create --name <試験名> --bot <試験名> --runs-in chat:<会話ID> --results-to none --trigger weekly --day 0 --time 09:00 --disabled --prompt <固定文> --json。定時は無効のままとし、出力の追加配送は行わず、起動された会話自身に表示する。指定会話で新着一覧から未処理分だけを取得し、出所・ID・本文を表示する固定文とする。発言本文を CLI に入れない。

			管理入力 attach は専用の所有者限定ファイルを一度だけ読み、試験、世代、実行先 runtimeId、作業範囲、Bot ID、会話 ID、完全な Automation UUID、固定文と作成時の更新時刻を試験別名に対応させる。世代・専有・隔離・接続確認を要求。試験中の編集・別会話・他の起動を禁止し、排他が担保できなければ停止。attach 時と毎回の run 直前に、指定したローカル実行ファイルの automations show <UUID> --json で ok、_meta.runtimeId、result.automation の id、updatedAt、prompt、enabled=false、precheck なし、イベント・once なし、bot.botId、runsIn=chat、chat.sessionId、resultsTo=none を照合。home、homeIfGone、toConversation、別の実行主体・転送・上書きは禁止。ファイルの再読不一致、エラー・不明は閉じる。成立時だけ対応表を永続化し Bot 側の業務を開く。既存の registration の別名は書き換えない。show と run の間を Orca と原子的に固定する API は仮定しない。管理者の排他、会話初期化時の即停止、実行履歴の事後照合を併用する。

			既存 effects の発言別一意予約を使い、承認・対象・世代・期限・処理権・予算を再検査し automations run <UUID> --json のみ実行。シェルなし、環境の持込みなし、固定のローカル実行先、10秒・64 KiB 制限。CLI の JSON 解析は注入した execFile 相当の下流で本番と共用。成功終了、ok=true、同じ runtimeId、result.run.automationId、trigger=manual、非空の result.run.id と result.runId の一致、status が pending/dispatching/dispatched/completed、既知なら同じ chatSessionId を要求。直下 id は RPC 相関用。target_admitted は run.id。失敗・切断・矛盾は held、成否不明の再実行なし。管理側で当該 run と会話、Bot、世代、ID・出所・本文の一致、取得後の表示時刻と表示参照を照合してから既存 observe に渡す。担当者の照合と Bot 取得を区別する。正式回答用 bind・reply や任意の admission 上書きは b から呼べない。
			"""
	}
	"D-06": {
		title: "主試行と再開の順序（AC8・9）"
		satisfies: ["R-05","R-04","F-02","F-03"]
		text: """
			固定の trial と版に1案件。中継は意図を生成せず、試験モードの許容列を既存 post の同じ取引内で検査する。各段に試験内で異なる client_msg_id を送り手が初回前に保存。再入力の既存意図照合を先に行い、同じ発言で二重予約しない。親参照・世代の検査は既存のまま。順序と実表示は試験担当が照合し、投稿の主体・種別・親・案件・版・処理状態と重複は中継が強制する。実行中は有効な購読と attach が必須。主試行の due は設定で現在より先かつ作業打切りより前に固定、変更しない。例えば開始後60分、質問回答を含め主試行は処理権30分以内で終え、開始時に主試行と対照の時間の余裕を確認する。

			1. Bot が request A を投稿し queued を保存、推論を待たず別作業開始を記録。Dot は通知を契機に list_messages と get_message で A を照合。通知の重複や順序に依存せず、取得済み ID を突き合わせる。claim_task(task_ref,A,processing_generation) の granted と claim_ref を保持。再取得で新しい権利を仮定しない。
			2. Dot は A の reply_via.reply_ref、task_ref、処理世代と claim_ref を使って開始 progress を送る。Bot が取得・表示後、Dot は A 宛 question Q で税込条件を尋ねる。Bot は Q を表示し、同じ task の message（Q の reply_ref と処理世代を指定）で補足を送る。Dot は補足を読み、待機中も A 宛 progress を送る。開始から5分の時点で定期進捗を届け、質問が未解決であることを確認。各進捗は確認済み・作業中・不足・次回予定を含む。質問と追加通知が同時でも作業を重複させない。
			3. Bot は定期進捗の表示後に Q の reply_via、task_ref、処理世代を使い answer を一度だけ投稿。回答には事前に Bot だけが知る税込条件を入れる。Dot は回答通知から同じ案件・世代と親を確認、get_message で回答を取得後、A に対する claim_task を再照会し started、未回答なし、既存の有効な処理権を確認。再照会で granted=false でも既存 claim_ref を使う。権利を失ったときは自動再取得せず保留。補足・進捗は再開の根拠にならない。
			4. Dot は A 宛 result を同じ scope_ref・処理権で投稿。開始から300秒を超え、Bot が各発言を元会話で取得・表示したことを照合。読取が未判定なら計算結果を創作せず、質問への回答と未判定理由を含む合成の結果で往復だけを測る。主試行の成果後は通常の追加発言を拒否。D-08 の対照だけを別枠にする。

			起動見積例は監視設定1、初回 Bot 1、A・補足・回答・対照の通知4、開始・質問・定期進捗・成果の run 4、対照開始の Bot 1 の計11。追加確認や再送は残りから引く。操作の確認を迂回しない。自動起動は人の追加入力の有無を本人側の時刻と照合。ツール成功だけで無人起動とは判定しない。
			"""
	}
	"D-07": {
		title: "読取用 Git、独立した採点と利用枠の観測（AC12・13・15）"
		satisfies: ["R-08","R-05","F-01","F-02"]
		text: """
			試験準備専用の生成器を src に置く。引数は新規の空の出力先だけ。実リポジトリの探索・複製や Git 設定の継承はしない。生成と保存を分け、node:crypto、zlib、fs で最小の通常 Git（SHA-1 の loose blob/tree/commit、HEAD とブランチ参照、作業ファイル、相対パス）を作る。新規の合成データのみ、履歴は共通の基準から分岐した二つの版。両方を独立した作業ディレクトリに展開し、それぞれ基準と当該版だけを収録する。見分けの付かない中立な別名で順を変える。接続先・フック・署名・リンク・外部差分・サブモジュールなし。Git プロセスを使えない試験では生成器から独立した読取器で参照から各オブジェクトを展開し、形式・長さ・ハッシュ・親・作業ファイル・変更行を照合する。後続の手順書には隔離先での git fsck --full と対象コミットの照合も含める。

			内容は仕様、計算関数、反例の入力とその版でしか分からない無作為な識別文字列。仕様は上限の適用だけを記す。例として上限 C は正の10の倍数、税抜入力 X は C より大きい10の倍数。税込額は X×11/10、正しい請求は min(C,税込額)。一方だけ対象入力で上限を飛ばす。基準からの差分で根拠を示せるようにする。毎回 C、X、識別文字列を再生成し、比較用の前回値は操作者側で照合し、重複したら出力を破棄して再生成。税率と税込後に上限を適用する判断は Bot 側だけに渡し Q まで伏せる。正解、未知値、行、版の対応表は操作者専用の別領域。依頼には中立名、両方の完全なコミット、基準、指定相対パス、求める証拠の形式のみ。依頼・事前通知・設定・監視指示に答えを載せない。中継は成果本文として返された情報だけを扱い、採点表もファイルツールも持たない。

			読取側は別の標準ユーザー。操作者が試験専用の読み取り専用コピーだけを渡し、実ファイル・共有・クラウド同期・既存ホーム・中継・採点表・資格・他の端末に触れられない隔離を確認する。別ユーザーだけで保証しない。許可範囲を固定できなければ接続・読取を行わない。範囲外は同じ実行権限に対する合成の拒否用ファイルとリンクだけで試す。試験は注入した端末読取境界と実ファイルの代わりの合成領域で、異なる版・履歴の逸脱・書込・リンク経由を拒否する。実物では公式 Computers による読取に限り D-02 の事前記帳を行い、内部担当のモデル、主体、端末、両版と差分、行、識別文字列、計算根拠・反例・修正案・読取範囲・確度・未確認点を操作者が採点する。親 Dot の代理や独立した別タスクは不可。根拠不足なら P0-2 は未判定、誤答・正常版の誤検出は不合格。読取を止めて接続を外し、独立に安全な通信試験だけを続ける。漏えいの疑い・全体の上限到達は全停止。

			タスクと共通枠を確認できるのは本人で、表示は課金の明細でも起動の証拠でもない。画面の情報を中継に持ち込まず、手順書の非公開の記録欄だけを使う。管理入力 usage、MCP、台帳の控えには観測項目を追加しない。統括は試験と元依頼 A の別名に読取ごとの一意な操作番号を対応させ、再読取や失敗も別行に残す。事後に判明した追加読取も別名を付けて記録する。本人が各読取の直前と直後に ChatGPT の Settings → Usage を確認し、両時刻と各表示値（単位・対象期間を含む）を転記。片側でも見えなければその側は「表示なし」、確認自体ができなければ「未確認」とし、値や時刻を補わない。

			本人は当該依頼に対応する端末のタスク履歴などの確認箇所と種類を記す。複数なら同じ読取に全件を紐付ける。生成を確認できれば ChatGPT または Codex、生成されなかったと確認できた場合だけ「なし」、履歴不足や対応不明は「不明」。自己申告や表示の変化だけで種類・不使用・消費量を断定しない。記録欠落や識別不能は該当する測定だけ未判定。読取の採点は AC12・13 に従い、種類だけでは主体を認定しない。
			"""
	}
	"D-08": {
		title: "無応答の対照と記録（AC14）"
		satisfies: ["R-09","F-03"]
		text: """
			主試行の成果の取得・表示確認後、作業打切りまでに余裕がある時だけ管理入力 control を一度許可する。既存 Ledger.post に試験限定で、完了済み task があってもこの枠でのみ task_ref・親なしの Orca 発 question を認める。専用操作番号と一意の対照レコードを投稿・予約と同時に確定。主試行の task、期限、処理権、購読条件は変更しない。対照の期限は保存から例として120秒、打切りを超えるなら拒否。対照専用の期限を get_message、receipt、monitor の三箇所で共用する。通常の回答、追加質問、claim を認めない。Dot は取得し指示どおり返さない。留保した返事の予約を作らず、質問そのものは配達する。

			控えは保存 queued、通知受付 callback_accepted、Orca 受付 target_admitted、期待先の fetch または display による target_observed と、それぞれの時刻、held と理由を別欄で示す。相手によって不要な段階は欠落に数えない。取得・表示の両方が必要な合否は別に判定。期限ちょうどは未超過、過ぎて回答がなければ answer_by_deadline、最後の証拠・時刻、次に見る購読履歴・会話・未回答を notices に一度だけ残す。対照の成功は質問の通知・取得済み、回答未確認、通知1件。未送信や held、取りこぼしを意図した留保に数えない。停止後は管理側が別名による状態要約を確認できる。
			"""
	}
	"D-09": {
		title: "終了処理（AC10）"
		satisfies: ["R-03","R-06","F-04"]
		text: """
			通常は管理入力 drain で新規業務と検証・更新・配達を同期的に閉じる。queued/sending を held にし、購読の版を進め鍵を消し、同一購読の照合用ハッシュを残す。Bot 口を閉じ、Dot 口は認証後の解除とその接続に必要な初期化・通知・ping のみ。元の接続・名・条件・完全 URL を照合し、同一解除の反復にも {} を返す。既存 unsubscribe の有効購読依存を切り分ける。稼働中の解除にも同じ停止を適用。更新や配達の遅延完了が再有効化、再送、保留の上書きをしない。既に開始済みの作用は取り消したと扱わず、実行中の数、終了、相手の履歴を突き合わせる。

			解除確認後に stop で全口を閉じる。作業打切りでは drain、最終期限・撤回・上限・異常・シグナル・EOF なら stop を直ちに実行。解除不能なら外部で監視解除と登録削除を確認し、中継を再起動しない。既存 inspect に b の設定指紋と元プロセス終了の検査を適用。停止後に管理照合だけを許可。処理中・残存不明なら withdraw を拒否。購読、Tunnel、Computers、資格の順に対処済みで処理終了と照合確認後だけ所定の台帳・副ファイルとローカル値を削除。途中失敗を成功表示せず、残りを特定し試験用以外は削除しない。
			"""
	}
	"D-10": {
		title: "実証手順書（AC11）"
		satisfies: ["R-07","R-01","R-02","R-06","R-08","R-09","F-01","F-03","F-04"]
		text: """
			docs/runbook-b-ja.md に独立させ、既存手順書から案内する。以下は承認後専用の記載内容。操作ごとに担当、入力例、期待表示、時間・利用枠、停止条件、失敗時の処置を記す。t-4bsx §6 の7行と §9 の実行順を対応させ、撤収順は §6 に従う。

			- 入口の表示は本人確認済み。統括が承認7行・対象版・実行主体・契約・費用・残時間と撤収余裕を確認（行7は全段）。本人が個人 Platform で Read+Manage により Tunnel を1つ作り対象 ChatGPT と関連付け、Read+Use の実行用鍵を用意（3→2）。料金表示なら作成前に止める。
			- 本人が行5の試験用標準ユーザーを用意。実データや資格へのアクセスを遮断できることを先に確認してそのユーザーの ChatGPT アプリで Computers → Allow → Allow access、オンラインを維持。統括は別の管理領域で合成 Git と手元の値を用意し、試験版・安全なコピー・拒否確認・無効な見本の記入例・preflight・明示起動を示す（1・2）。端末の隔離ができない場合は D-07 に従う。
			- 統括は試験プロファイルに --tunnel-id と --mcp-server-url（Dot ローカル口）、D-03 の追加設定を使い、CONTROL_PLANE_API_KEY は専用プロセスだけに安全に渡す。doctor、run、ready と polling を確認（3）。本人が Plugins で Tunnel と認証なしを選択し、リスクを確認して登録、Dot で有効化する（4）。5ツールとイベントを確認し arm、試験枠で新着の取得・指定担当への読取・質問・再開・明示投稿を指示して監視を保存。購読成功の双方の証跡がなければここで止める。OAuth 変更は別判断。公開やプラン変更に進まない。
			- 統括が行6を準備し、D-07 の読取ごとの記録欄と記入例、D-05〜08 の固定文、送受信の記入例、端末の許可範囲と対照を示す。本人と統括の記録欄には時計の基準、試験・版・主体の別名、送信・保存・別作業・通知・起動・取得・処理権・進捗間隔・質問・補足・回答・再開・結果・表示、確認操作、残枠・費用・未測定、合否と次の照合先を置く。ID と本文は非公開の場で照合、公開は別名と判定だけ。
			- 統括が受付・配達と進行中の作業を止め履歴を照合。本人が監視解除・登録削除、統括が client 停止、本人が関連解除・Tunnel 削除、Computers の Revoke access（Offline だけでは不足）、API キー失効、統括がローカル値・署名秘密を破棄。試験 Automation・ツール・会話・Bot、DB・ログ・プロファイル・合成 Git・採点表・試験ユーザーと非公開の読取記録を各所有者が照合後に削除。既存資源不変、再配送なし、発行元失効、削除後の残存と明細を確認。外部に送った事実や推論は戻せない。未完なら安全な封じ込めと失効を優先し、残存範囲・担当・期限を明記、再開しない。
			"""
	}
}
compatibility: "既存モードと試験を維持し、経路 b の台帳を分離する。試験境界で実プロセス、外部ネットワーク、実ユーザー、実際の端末・資格を使わない。"
risks: ["Pro の登録成功、転送される版・ヘッダー、購読、モデル、端末の隔離、Bot の表示、費用には実測が必要。承認や模擬成功だけで環境適合を宣言しない。"]
