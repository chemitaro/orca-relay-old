package spec

current: "requirement.cue の差分表を基準とする。試作の初期設定では、購読前に callback URL と作成前の会話 ID が必要になる。"
target: "初めに試験枠と Dot の接続を固定し、購読成功後だけ実際の Bot 側の対応を一度追加する。既存の登録に使う試験内の別名を変えず、同じ購読と台帳を使い続ける。"
sources: [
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

			試験用ディレクトリは Git 外、本人所有0700、ファイル0600、実パス一致、通常ファイル、単リンク、サイズ上限、追従禁止。既存 privateRead を共用。mode=b、enabled、承認6項目、承認日時、最初の実操作時刻、終了期限（UTC ミリ秒）、追加支払累計（整数セント）、起動済み数、確認済み上限、試験識別子、承認した実装 SHA、所有者・専用接続・作業範囲・世代・本文対の識別子、両側別ポート、許可 Origin、実行ファイル絶対パスと対象版、資格の固定相対参照を必須にする。未知キー・同一ポート・権限不足・空値・期限矛盾・外部待受・既存台帳と残存副ファイルを拒否。Host は固定ループバックとポートから組み立てる。登録の id は試験ごとの不透明な context_ref。両当事者・conversation は試験内で一意な別名、read/write は有効、scope は対象版、due と until は試験期限。実 ID は D-05 の専用対応表にだけ置く。

			専用の転送元、Bot、DB 保護用に各32バイトの異なる暗号学的乱数を別ファイルで管理（標準 base64、正規形を検査）。起動前に手順書で生成。Platform 鍵は別管理で中継は読まない。購読秘密と URL は暗号化して台帳だけに保存。起動時に検査を再実行し台帳の試験枠を一意確保。設定・資格の読取失敗や変更、承認撤回は再読時に停止を確定し、復元で再開しない。初期化途中の例外も待受・DB を閉じる。検査と本起動で使う関数を共通にし、時計、ファイル、HTTP、DB、子起動は注入する。
			"""
	}
	"D-02": {
		title: "期限と起動の予約（AC2）"
		satisfies: ["R-01","R-06","F-01","F-04"]
		text: """
			統括が承認日時から14日以内の枠を記録。日境界が曖昧なら承認日を含め14日目の終了を上限とする。段階0を除く最初の実操作直前を開始とし、開始≧承認、開始≦現在＜終了、終了≦開始+7200000 かつ承認枠内。準備・撤収を含む。終了10分前を通常の作業打切りとし、それまでに起動できない設定を拒否。起動後は壁時計と単調時計の早い方で打切り、時計逆行は停止。毎秒、受付、認証後、予約、非同期復帰、送信・起動と本文返却直前に検査する。

			別々の経路上限だけでは手動分を数えられない。試験ごとに SQLite で起動済み数と予約履歴を持つ。起動前の累計を引き継ぎ、管理標準入力 reserve（用途・一意な操作番号）で監視設定、Bot の初回、手動確認などを各実行前に計上。通知 POST は再送も各1、Automation run は1、検証 challenge はモデルを起こさず別計数。show も読取だけ。BEGIN IMMEDIATE 内で総数と状態を確認し、最後の送出直前に加算してから同期的に開始。失敗や結果不明でも戻さない。同じ操作番号に再許可しない。10件目はその作用だけを許可して直後に停止、11件目は並行でもゼロ。手動分は予約済みの1回だけとし、完走余裕がなければ先に撤収する。

			中継外の追加ターン・実課金は自動観測できない。統括は各段の前後と稼働中に実起動を突合し、想定より多い分を加算、未確定なら停止。予約と観測の同一分は重ねて足さない。本人は Platform の累計と未反映分を確認し、統括が管理入力 usage（累計セント、追加起動数、確認時刻）で反映。累計減少、20 USD 超、上限到達見込み、明細不明、Orca 追加課金、予想外の料金、撤回なら停止。新規作用の見込額込みで30 USD を守れなければ実施しない。試験ごとに14日枠をリセットしない。料金表示があれば作成前に判断を戻し、無償とは推定しない。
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
