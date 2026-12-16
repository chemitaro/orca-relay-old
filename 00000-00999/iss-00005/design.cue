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

			案件内の後続発言は task_ref 必須。message は補足（親省略可）、処理者からの progress・question・result は当該 request 宛、answer は対向の未解決 question 宛のみ。依頼元からの案件内 question は同じ案件で受信した progress 宛とする。案件外の answer も同じ親検査。返信は受信者別に保存した reply_ref から親を解決し、元発言・受信者・用途・案件（なしを含む）・版・世代・期限を照合する。質問の期限は登録済み絶対時刻から選ぶ。完了・取消で案件の返信権を失効。本文による操作選択や空欄の別案件への補完を禁止。

			全操作で現登録を再読。実行枠は引数から選ばせない。受信権だけを持つ別案件の参照が本物でも実行枠の一致が必要。配送予約には登録世代・実行枠・対象・親・権利世代・受信者と経路のスナップショットを保存。配送・再送・本文開示直前にも一致と有効期間を確認。回答済みにした本人の answer や確定した result は、記録した決定メッセージ ID と同一の場合に限り、元の未解決条件や消費済み返信権の再使用を求めず配送・取得可。完了済み成果は固定済みの権利世代で検証する。権限・対象・世代・配送許可期限は緩めない。不明・取消は held、本文取得も不可。登録変更と最後の検査から送信開始までを同じ排他区間とし、開始済み分は遡って取消済みにしない。
			"""
	}
	"D-04": {
		title: "投稿台帳と配送予約"
		satisfies: ["R-02", "R-03", "R-04", "R-05", "F-02", "F-03"]
		text: """
			送信側の契約見本で意図とキーを送信前に永続化。実証時も送り手が保存できることが前提。ハブは node:sqlite、WAL、synchronous=FULL、外部キー有効、短い BEGIN IMMEDIATE。登録・枠・案件・質問・権利、投稿・受信者別参照、予約・試行・証拠、購読・検証、正式回答枠、期限通知をファイルで復元。外部 I/O は確定後。会話内 seq と (tenant,producer,client_msg_id)、一通一予約をそれぞれ UNIQUE にする。

			構文と現行の照会権限を検査し、主体別キーを先に引く。投稿意図は固定順の型付き組。会話と世代、入力案件（新規は空）、返信参照と対応する親、kind、本文の正確なバイト、対象範囲と版、絶対期限、処理世代・権利識別を含む。省略時の既定は固定登録から解決し UTC に統一。生成した案件 ID・現在時刻・配送状態は含めない。同じキーで有効な入力の差は id_conflict。完全一致なら消費後も元の控えを replayed=true で返すだけで親の再消費も再予約もしない。権限喪失なら拒否優先。

			新規だけ D-03・05 を検査し、採番、親子・案件更新、控え、予約を一括確定。失敗はロールバック、競合時も再読。確定後に配送を待たず応答。未受付と応答喪失を区別し、不明時は元キー照会から始める。停止中のキューを勝手に再生しない。
			"""
	}
	"D-05": {
		title: "処理権と作業の進行"
		satisfies: ["R-03", "R-04", "R-05", "F-02", "F-03"]
		text: """
			依頼の処理世代は1から。認証された受信担当が取得済みの当該 request に対してだけ原子的に取得。権利期限は初期30分以内かつ登録期限まで。再取得は同一主体でも既存状態のみ。開始意思と処理権を区別し、初回の権利付き progress を送り手による開始報告として started とする。実モデル起動の証明には使わない。処理者からの案件投稿には現世代・claim_ref の一致と期限内を要求。紛失・失効なら保留し、管理者が旧実行停止と残予約を照合してからのみ世代を増やし再取得可能。旧世代を新世代に繰り越さない。

			開始後の質問は一件ずつ未回答集合へ。対応する answer 確定でその一件だけを除く。空になっても回答取得まで再開待ち。各質問者が対応する全回答を取得し、処理者が同じ権利・版で元依頼を再照合して started に戻る。質問中も進捗・補足を許す。result は started で未回答・未取得回答なし、登録版を指す scope_ref が一致するものを一度だけ確定。completed 後は新規案件書込みを禁止。作業と到達の成功にはその result 自体の target_observed も必要。模擬往復全体の合格にはさらに D-08 の独立表示を確認する。
			"""
	}
	"D-06": {
		title: "購読の本人確認と宛先検査"
		satisfies: ["R-01", "R-06", "R-07", "F-01", "F-02"]
		text: """
			events/list は events に一種類 orca.message.created、説明、delivery=[webhook]、inputSchema（context_ref 必須）、payloadSchema（message_id 必須）を返す。両 schema は他属性不可。events/subscribe は name、arguments、delivery(mode=webhook,url,secret)、任意の ttlMs と cursor（再生なし、null のみ）。登録者と受信権、名前・条件、whsec_ に続く厳密な Base64 の復号長24〜64バイトを検査。認証主体（tenant と接続を含む）、URL、名前、正規 JSON 条件の組から決定的な ID を作る。期限は登録期限、要求した正のミリ秒、1時間の最短。省略・null も有限。結果は id、refreshBefore（期限）、cursor=null、truncated=false。
			
			両 POST とも承認済み HTTPS のホスト・ポート・パス範囲に限定。資格入り URL、フラグメント、アドレス直書き、曖昧な表記を拒否。毎回全解決結果を検査し、一つでも非公開なら拒否。P0 は公開 IPv4 だけを採用し特殊用途全域・IPv6・混在・未解決は停止。元の名前で Host、SNI と証明書検証を維持し検査済みアドレスへ直結、接続相手も送信前に照合。再解決・プロキシ・接続再利用・転送追随なし。TLS 確立後も書出し直前に現行の登録・購読世代を照合。制限で実サービスに合わなければ接続せず再設計。
			
			検証は一意な ID と新しい乱数を使い {type:verification,challenge} を D-07 と同じ方式で署名。10秒以内、応答4 KiB以下の JSON、2xx かつ challenge の定時間一致を一回だけ消費。失敗は -32015 と data.reason、候補は無効。成功は主体・URL・登録世代・秘密版に束縛し最長60秒だけ再利用。失効時に破棄。検証中は配送を止め、開始時の改訂番号が一致した場合だけ有効化する。検証中断や更新失敗は保留。古い応答で解除後に復活させない。
			
			同一組の再購読は一行を更新。秘密と URL は外部保管の専用保護鍵で認証付き暗号化し、行 ID と版に拘束、乱数 nonce を再利用しない。鍵交替は再検証し60秒だけ前後二署名を空白で連結、旧値を破棄。失効・撤回・410・解除で停止し未配送を隔離。events/unsubscribe は同じ主体、名前、条件、delivery の方式・URL で照合し、繰返しも空結果。解除済みの秘密を消去。新規購読へ旧予約を移さない。
			"""
	}
	"D-07": {
		title: "署名・試行台帳と再送"
		satisfies: ["R-05", "R-06", "R-07", "F-02", "F-03"]
		text: """
			Dot 宛予約には投稿時点の有効な一致購読一つとその存続期間を識別する世代を固定。P0 は同じ接続・条件で別 URL の同時購読を拒む。更新時は同じ存続期間内だけ現行秘密に従う。購読なし・条件外なら通知せず事情を残し、まだ認可された受信分は一覧で照合可能。失効や解除後は通知を再開しない。
			
			一件の JSON は eventId、name、timestamp（発生時刻、UTC）、data={message_id}、cursor=null。256 KiB 以下を一度 UTF-8 化して保存。Content-Type は application/json、webhook-id は eventId（検証時は検証専用 ID）、webhook-timestamp は署名時 Unix 秒の十進、X-MCP-Subscription-Id は購読 ID。ID、署名秒、送信するバイト列をピリオドで連結し、復号した秘密で HMAC-SHA256。webhook-signature は v1, と標準 Base64 の連結。公式 JS テストの固定入力と既知の期待値で照合する。
			
			送信前に試行番号・時刻を永続確保。2xx は通知受付だけ。タイムアウト・一時切断・408・429・5xx は初回後2、4、8秒の順に最大3回再送、前回より新しい秒で再署名し、ID と本文を保持。毎回10秒上限。410 は購読停止、413 は当該通知打切り、他の恒久エラー、検証違反、上限到達も再送なし。失敗理由と次の照合方法を残す。再起動時に未完試行は照合まで保留。再送予定は回数・時刻・有効条件を再確認する。模擬受信者は署名・時刻・購読を確認後、購読とイベント ID の一意制約で取り込み、順不同・重複・欠番は保存したページ位置から list_messages を走査し message_id と突合。受信側の実挙動は未確認。
			"""
	}
	"D-08": {
		title: "Orca への作用の一回性"
		satisfies: ["R-03", "R-04", "R-05", "R-08", "F-01", "F-02", "F-03"]
		text: """
			固定した実行ファイルに引数配列で渡す runner を注入。shell 無効、実行環境・時間・出力量を制限。通常は automations run <完全ID> --json のみ。試験専用、固定 Bot と明示 chat、Home 代替なし、試験中の予定発火・外部転送なし、権限・世代の隔離を確認した契約が必要。固定指示は新着照会だけ。起動時に本文を渡さず、期待 Bot が MCP で取得して出所付きで独立表示し、質問は当該返信参照から回答。起動受付と表示の照合は分ける。status、agent send、暗黙の会話、precheck 依存、別経路への切替は使わない。
			
			例外は正式契約を持つ Orca 発の question への Dot の answer。管理側で正式質問とハブ親を対応付け、同一実行先、未処理の元 ID、正規の返信主体、対象会話、転送なしを検証。自己申告は採らない。不足時は独立投稿に逃がさず held。起動は orchestration reply --id <元ID> --body-file - --json、標準入力に当該回答のみ。正式反映の証拠は元質問の記録で確認し、ハブ内の解決と分ける。
			
			通常は予約 ID、正式は固定した Orca 実行先と元質問 ID の組に UNIQUE 制約。案件・投稿キー・資格・世代を変えても同じ正式枠を増やせない。検査と枠の INSERT を短い取引で確定し、成功した一担当だけが最終照合後に起動。開始前の停止も含め枠を解放しない。異常終了、不明応答、確保後の再起動なら held。Automation は履歴と会話、対応する正式操作は同じ実行先・主体・要求の request-show と元質問で人が照合。absent も未送信の証明にせず、再起動・再送・--retry-request を自動実行しない。
			"""
	}
	"D-09": {
		title: "証拠を追記し、超過を一度だけ知らせる"
		satisfies: ["R-05", "R-08", "R-09", "F-01", "F-03"]
		text: """
			時刻・ID・主体・世代・根拠種別を追記。確定、イベント2xx、正規受付 ID、期待主体取得を独立に集計。target_observed は期待主体（親 Dot または固定会話の Bot）による当該 ID の取得、または対象会話の正規の受領証拠と当該 ID の照合で成立する。最初に成立した時刻を到達監視に使い、もう一方の証拠は未確認のまま残せる。Orca の独立表示は別に出所付き表示と同一 ID を照合する。Bot の取得だけで独立表示の成功にせず、表示記録から取得も推定しない。管理入口は専用 OS 権限下のローカル操作に限定。承認登録、正式質問の対応付け、表示・実行停止・受付記録の取込、照合、停止、撤収を提供。取込は試行・会話・世代・主体・発言の一致する正規記録に限定し、出所不明は棄却。MCP や本文で証明させない。
			
			保存時から到達、開始から作業更新、質問・依頼から回答・成果の期限を記録。作業更新は完了まで開始基準の各5分区間で progress を照合。回答と成果は対応する投稿確定、到達は target_observed で判定。監視は定期・復旧時に証拠の時刻を期限と比較し（期限ちょうどまでの証拠は有効、現時刻が期限を過ぎてから検出。資格・購読・処理権は期限到達で失効）、遅着でも超過を消さない。対象 ID・期限種別・期日の一意行をローカル運用担当の通知一覧に追加することが通知。機械通知は会話に送らない。最後の証拠、返信未確認などの欠落、次の照合先を示す。監視期限と送信許可の期限は区別する。
			
			停止は受付・新規送信を閉じて未配送を隔離。仕掛かりと取消結果を照合し、試験用購読・資格を無効化、DB を閉じ、専用領域の DB・WAL・共有メモリ・秘密・ログの撤収を確認。未確認なら隔離を維持し再開しない。復旧は台帳から購読・権利・未受付・未受領・超過を確認してから。未確認の外部作用は手動照合のみ。
			"""
	}
}
observation: "各 D の観測点と判定は plan.cue の同じ R・F を引く tests に示す。MCP の応答、模擬送信先の独立履歴、実ファイル DB の再読、管理記録の四つを突き合わせる。"
risks: ["試験用固定経路が成立するかは未確認。自動起動不可なら手動照会で着手できるが無人性を失い、会話表示不可なら手動転記を要する。指定担当や読取の代行は実証条件を満たさない。いずれも停止し、事前調査の承認一覧に戻す。"]
