package spec

goals: ["外部製品がなくても、保存したもの、試みた配送、相手が実際に受け取ったものを一通ごとに突き合わせられるようにする。"]
current: "依頼書と原本照合がある。コードはまだない。実際の契約権限や自動起動を前提にしない。"
target: "一つの Node.js 26 LTS プロセスで TypeScript の MCP 入口、SQLite 台帳、予約を処理する配送・監視、ローカル管理入口を動かす。試験では同じ組立関数に境界を注入する。"
sources: [
	"2026-12-16 確認。[Node.js LTS](https://nodejs.org/en/about/previous-releases)、[node:sqlite](https://nodejs.org/api/sqlite.html)、[SQLite WAL](https://www.sqlite.org/wal.html)。外部 DB サービス不要でファイルの再オープンまで検証できる。",
	"同日。[MCP HTTP](https://modelcontextprotocol.io/specification/2025-11-25/basic/transports)、[認可](https://modelcontextprotocol.io/specification/2025-11-25/basic/authorization)、[公式 TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)、[OpenAI MCP Events](https://developers.openai.com/plugins/build/mcp-events) の宣言・購読・検証・署名・応答・管理。SDK 主系列は 2026-07-28 対応。今回は初期化方式と同一入口の Events を小さい固定範囲で直接扱い、SDK に拡張対応を仮定しない。",
	"同日。[Standard Webhooks](https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md) の対称署名、[公式 JS テスト](https://github.com/standard-webhooks/standard-webhooks/blob/main/libraries/javascript/src/webhook.test.ts) の sign function works。HMAC 一方式なので node:crypto を採り、署名用パッケージは増やさない。OAuth アクセストークンの検証には [jose](https://github.com/panva/jose)（MIT）を使う。",
	"同日。[Orca 1.4.311 の公開コードと原本対照・承認一覧](../iss-00003/report.md)、[Automation](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/automations.ts#L201-L220)、[返信](https://github.com/stablyai/orca/blob/v1.4.311/src/cli/specs/orchestration.ts#L90-L100)。製品の再試行だけでは一回性を保証できない。"
]
design: {
	"D-01": {
		title: "構成と入口の分離"
		satisfies: ["R-01", "R-09", "F-01", "F-02"]
		text: """
			起動引数なしなら外部作用なしで停止。試験はメモリ内の HTTP 要求・応答、時計、乱数、秘密保管、名前解決、TLS 接続、プロセス起動を注入する。テスト専用構成は実用の生成関数に到達せず環境設定も読まない。実用の起動入口も実装するが、検査では最下層を模擬し、実 listen、実 DNS、実 CLI、実鍵アクセスを禁止する。

			実用は明示スイッチと所有者限定の設定ファイルを両方要求。経路別の承認範囲、登録、専用資格の保管参照、固定宛先、版、停止期限、送信回数上限を起動時と作用直前に照合。不足・撤回・上限到達では該当経路を閉じる。起動時は停止状態から検査し、再起動で勝手に有効化しない。ファイルは専用ディレクトリ（所有者のみ）に限定し、リンク・他者書込を拒否。合成以外の秘密は引数、リポジトリ、ログに置かない。監査出力は時刻・試行内の別名・種別・結果コードと件数に限定。例外、子出力、URL も生で出さない。

			二つのループバック専用リスナーで Orca と Dot のルートを分離し、転送側にローカル入口・管理操作を出さない。Host と存在する Origin は登録値に限定。Orca は専用の不透明な Bearer を定時間照合。Dot は別の承認済み認可サーバーによる OAuth を前提とするリソースサーバー。保護リソースメタデータと 401 の WWW-Authenticate を提供。固定公開鍵・許可アルゴリズムで署名、発行者、当該リソース宛、期限・有効開始、主体・クライアント・scope を検証し、登録と結ぶ。トークン指定の鍵取得はしない。専用発行元と適合する資格を用意できなければ実証停止。発行・Tunnel の構築は行わない。
			"""
	}
	"D-02": {
		title: "両側の MCP 契約"
		satisfies: ["R-01", "R-02", "R-03", "R-04", "R-05", "R-06", "F-02"]
		text: """
			Streamable HTTP の 2025-11-25、JSON 応答、SSE なし（GET は405）。認証後 POST で単一 JSON-RPC 2.0、initialize で protocolVersion、serverInfo、capabilities.tools と Dot のみ capabilities.events を返す。通知 notifications/initialized は本文なし202、ping は空結果。初期化後は版ヘッダーを照合し不対応は400。セッションレス。入力総量は128 KiB、厳格な UTF-8 と型・必須・未知属性を検査。未知メソッド -32601、不正引数 -32602、資格なし401、権限外403または対象の有無を隠す一律 denied。tools/list で5件の JSON Schema、tools/call の name と arguments で次を実行。結果は content の text に JSON、業務エラーは isError と安定したコード。post と claim は書込みと宣言し確認を迂回しない。

			- post_message(context_ref, client_msg_id, kind, text, task_ref?, reply_ref?, scope_ref?, response_due_at?, processing_generation?, claim_ref?) → R-02 の控え。参照・キーは非空の長さ制限付き文字列、時刻はタイムゾーン付き日時。入力の target、宛先、親 ID、producer の申告は拒否。scope_ref が版を一意に指す。
			- list_messages(context_ref, cursor?, limit=50) → 受信した ID・seq・kind の一覧と next_cursor。1〜50 の整数、会話・世代・受信者に束縛した不透明な位置から seq 昇順。走査した位置を返し、未処理 ID を受け手で保存。カーソル流用は拒否。本文も受領証拠も出さない。
			- get_message(message_id) → R-03 の詳細、seq、context_ref、親、処理世代、未回答 ID。一致する期待主体だけが取得できる。中継用の照会がある場合は ID と段階だけ。返信可能なら reply_via={tool:post_message,context_ref,reply_ref}、終了後など返信不可なら null。
			- get_receipt(message_id | client_msg_id) → R-05。指定は排他。キーは認証した投稿者内、ID は権限内の当事者だけ。本文・返信参照・処理権の値は出さず、未確認と不存在を外部へ区別して漏らさない。
			- claim_task(task_ref, message_id, processing_generation) → granted、世代、権利期限、状態、未回答 ID、新規取得時だけ claim_ref。権利・照合の規則は D-05。
			"""
	}
	"D-03": {
		title: "登録と案件の固定、親の解決"
		satisfies: ["R-01", "R-02", "R-03", "R-04", "R-08", "F-02"]
		text: """
			管理者が所有者・tenant・接続・producer・端末・Bot・ワークスペース・会話・世代・両側の主体・操作権・経路・期限と承認した版、読取範囲、絶対期限を固定。参照はハブが128ビット以上の乱数で発行。認証由来の接続に context_ref を結び、対向は登録から一意に選ぶ。新規 request は親・案件なしで範囲と期限を登録から選び、確定時に両接続の実行枠を一案件に固定する。P0 の作業依頼は Orca 発、Dot が処理者。双方の案件なしの新規 message と question も可。別案件に切り替える際は旧案件の終了・仕掛かり照合と接続の再登録を要し、古い資格を新枠に割り当てない。

			案件内の発言は task_ref 必須。message は補足（親省略可）、progress・question・result は当該 request 宛、answer は対向の未解決 question 宛のみ。案件外の answer も同じ親検査。返信は受信者別に保存した reply_ref から親を解決し、元発言・受信者・用途・案件（なしを含む）・版・世代・期限を照合する。質問の期限は登録済み絶対時刻から選ぶ。完了・取消で案件の返信権を失効。本文による操作選択や空欄の別案件への補完を禁止。

			全操作で現登録を再読。実行枠は引数から選ばせない。受信権だけを持つ別案件の参照が本物でも実行枠の一致が必要。配送予約には登録世代・実行枠・対象・親・権利世代・受信者と経路のスナップショットを保存。配送・再送・本文開示直前にも一致と有効期間を確認。回答済みにした本人の answer や確定した result は、記録した決定メッセージ ID と同一の場合に限り、元の未解決条件や消費済み返信権の再使用を求めず配送・取得可。完了済み成果は固定済みの権利世代で検証する。権限・対象・世代・配送許可期限は緩めない。不明・取消は held、本文取得も不可。登録変更と最後の検査から送信開始までを同じ排他区間とし、開始済み分は遡って取消済みにしない。
			"""
	}
	"D-04": {
		title: "投稿台帳と配送予約"
		satisfies: ["R-02", "R-03", "R-04", "R-05", "F-02", "F-03"]
		text: """
			送信側の契約見本で意図とキーを送信前に永続化。実証時も送り手が保存できることが前提。ハブは node:sqlite、WAL、synchronous=FULL、外部キー有効、短い BEGIN IMMEDIATE。登録・枠・案件・質問・権利、投稿・受信者別参照、予約・試行・証拠、購読・検証、正式回答枠、期限通知をファイルで復元。外部 I/O は確定後。会話内 seq と (tenant,producer,client_msg_id)、一通一予約をそれぞれ UNIQUE にする。

			構文と現行の照会権限を検査し、主体別キーを先に引く。投稿意図は固定順の型付き組。会話と世代、入力案件（新規は空）、返信参照と対応する親、kind、本文の正確なバイト、対象範囲と版、絶対期限、処理世代・権利識別を含む。省略時の既定は固定登録から解決し UTC に統一。生成した案件 ID・現在時刻・配送状態は含めない。同じキーで有効な入力の差は id_conflict。完全一致なら消費後も原控えを replayed=true で返すだけで親の再消費も再予約もしない。権限喪失なら拒否優先。

			新規だけ D-03・05 を検査し、採番、親子・案件更新、控え、予約を一括確定。失敗はロールバック、競合時も再読。確定後に配送を待たず応答。未受付と応答喪失を区別し、不明時は元キー照会から始める。停止中のキューを勝手に再生しない。
			"""
	}
	"D-05": {
		title: "処理権と作業の進行"
		satisfies: ["R-03", "R-04", "R-05", "F-02", "F-03"]
		text: """
			依頼の処理世代は1から。認証された受信担当が取得済みの当該 request に対してだけ原子的に取得。権利期限は初期30分以内かつ登録期限まで。再取得は同一主体でも既存状態のみ。開始意思と処理権を区別し、初回の権利付き progress を送り手による開始報告として started とする。実モデル起動の証明には使わない。処理者からの案件投稿には現世代・claim_ref の一致と期限内を要求。紛失・失効なら保留し、管理者が旧実行停止と残予約を照合してからのみ世代を増やし再取得可能。旧世代を新世代に繰り越さない。

			開始後の質問は一件ずつ未回答集合へ。対応する answer 確定でその一件だけを除く。空になっても回答取得まで再開待ち。処理者が全回答を取得し、同じ権利・版で元依頼を再照合して started に戻る。質問中も進捗・補足を許す。result は started で未回答・未取得回答なし、登録版を指す scope_ref が一致するものを一度だけ確定。completed 後は新規案件書込みを禁止。正常終了判定にはその result 自体の target_observed も必要。
			"""
	}
