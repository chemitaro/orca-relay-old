package spec

goal: "iss-00003 の調査を前提に sdd で進める。合成入力で実証用の判断処理を検査できる。実サービスの成立性の観測は後続に残す。"
// ## 実装step
steps: {
	"S-01": {title: "明示許可がなければ起動しない", realizes: ["R-01", "F-01"], status: "done", session: "impl", text: "D-01。最小の実行・試験環境を用意。T-01 の既定起動を Red にし、設定検査と境界分離を実装。npm run focus -- test/start.test.ts で外部呼出しゼロ。"}
	"S-02": {title: "両側から認証して許可範囲を発見する", realizes: ["R-01", "R-06", "F-02"], status: "done", after: ["S-01"], session: "impl", text: "D-01〜03。T-02 の別側資格を先に失敗させ、実用の認証・HTTP と一覧を実装。npm run focus -- test/mcp.test.ts で両側の公開範囲が一致。未実装の作用は拒否。"}
	"S-03": {title: "保存と予約を一度だけ確定する", realizes: ["R-02", "R-05", "F-03"], status: "done", after: ["S-02"], session: "impl", text: "D-02〜04。T-03 の同一キー競合を先に再現し、投稿・保存控え照会と送信側のキー保存見本を通す。npm run focus -- test/post.test.ts で再開後も控えと予約各一つ。"}
	"S-04": {title: "受信した発言にだけ正しく返信できる", realizes: ["R-01", "R-02", "R-03", "F-02"], status: "doing", after: ["S-03"], session: "impl", text: "D-02〜04。T-04 の別案件差替えを先に検査し、一覧・取得・親解決と配送前検査を実装。npm run focus -- test/context.test.ts で認可分だけを取得し不正な配送ゼロ。"}
	"S-05": {title: "同じ担当が質問後に作業を再開する", realizes: ["R-03", "R-04", "F-02", "F-03"], status: "todo", after: ["S-04"], session: "impl", text: "D-03〜05。T-05 の同時 claim から始め権利と作業状態を実装。npm run focus -- test/task.test.ts で重複着手なし、正しい親・版の成果だけ確定。"}
	"S-06": {title: "署名付き検証に成功した購読だけを残す", realizes: ["R-01", "R-06", "R-07", "F-01", "F-02"], status: "todo", after: ["S-05"], session: "impl", text: "D-06・07。T-06 の公開ベクトルから始め、署名、実用 HTTPS 境界と購読管理を実装。npm run focus -- test/subscribe.test.ts で有効な購読だけが復元される。"}
	"S-07": {title: "新着参照を上限内で再送する", realizes: ["R-03", "R-05", "R-06", "R-07", "F-02", "F-03"], status: "todo", after: ["S-06"], session: "impl", text: "D-06・07。T-07 で一時障害後の送信履歴を先に検査し、予約処理と受け手の照合見本を実装。npm run focus -- test/event.test.ts で ID・署名・回数・時刻が一致。"}
	"S-08": {title: "元会話への独立表示を促す", realizes: ["R-03", "R-05", "R-08", "F-01", "F-02", "F-03"], status: "todo", after: ["S-07"], session: "impl", text: "D-08・09。T-08 で Home 代替リスクを先に再現し、runner と受付・表示照合を実装。npm run focus -- test/automation.test.ts で固定宛先だけを呼び出す。"}
	"S-09": {title: "正式質問への回答を一回に制限する", realizes: ["R-04", "R-08", "F-02", "F-03"], status: "todo", after: ["S-08"], session: "impl", text: "D-08。T-09 の受付直後の切断から始め、元質問の対応付けと一意枠を実装。npm run focus -- test/reply.test.ts で同一質問への再適用ゼロ。"}
	"S-10": {title: "未確認箇所を復旧後も一度だけ通知する", realizes: ["R-04", "R-05", "R-09", "F-03"], status: "todo", after: ["S-09"], session: "impl", text: "D-09。T-10 の停止中の期限超過を先に検査し、控え集計・監視と管理照合を実装。npm run focus -- test/receipt.test.ts で対象と期限ごとに一行。"}
	"S-11": {title: "組み立てたサービスで往復し安全に停止する", realizes: ["R-01", "R-02", "R-03", "R-04", "R-05", "R-06", "R-07", "R-08", "R-09", "F-01", "F-02", "F-03"], status: "todo", after: ["S-10"], session: "impl", text: "D-01〜09。impl が T-11 の停止時の隔離を先に失敗させ、実用起動・管理・撤収と両経路を統合。npm run focus -- test/roundtrip.test.ts で正常・異常の全履歴と撤収が一致。"}
	"S-12": {title: "同じ検査を手元と PR で再現できる", realizes: ["R-01", "R-09", "F-01"], status: "todo", after: ["S-11"], session: "impl", text: "T-12 で検査の欠落を先に確認してから CI を追加。npm run focus -- test/checks.test.ts で実行コマンド・権限・実物遮断を検査し、全件結果と設定条件を引き継ぐ。"}
	"S-13": {title: "検証と停止の手順を引き渡す", realizes: ["R-09", "F-01", "F-03"], status: "todo", after: ["S-12"], session: "guide", text: "T-13 で現在の AGENTS.md の不足を先に対照し、「Git と検証」に検査順、対象、実物禁止を追記。再現・停止・撤収と判定表を公開可能な手順書に整理。git diff --check と T-13 再照合で欠落ゼロ。"}
}
tests: {
	"T-01": {title: "既定・不足・撤回・回数上限・停止・危険な設定ファイル・環境混入で listen、秘密読出し（許可前）、外部送信、子起動ゼロ。完全な合成設定で注入先だけが有効", verifies: ["R-01", "F-01"]}
	"T-02": {title: "メモリ内 POST で初期化・通知・5ツールの schema と書込宣言、Dot のみ Events。未知メソッド、不正型・版・Origin・Host、失効・別側・別 audience・署名不正・scope 不足を拒否。メタデータと401を確認", verifies: ["R-01", "R-06", "F-02"]}
	"T-03": {title: "送信前保存、配送を塞いだまま queued、マルチバイト8192/8193、添付、同文別キー、正規化同値と比較項目ごとの変更。実 DB に独立接続で競合、確定前後の障害、再オープンで発言・親・予約・採番と控えを照合", verifies: ["R-02", "R-05", "F-03"]}
	"T-04": {title: "双方の新規発言、50/51・ページ境界・再開・他者カーソル。全ツールで権限外拒否。同一主体に別枠 B の正規参照を取得させ、A に参照だけ、次に案件ごと差し込む。受信者違い、期限境界、世代・版変更、取消を受付前と予約後に注入し本文漏れ・配送ゼロ", verifies: ["R-01", "R-02", "R-03", "F-02"]}
	"T-05": {title: "独立 DB 接続の同時 claim、旧世代・期限切れ・照合後の再取得。二質問中に補足・進捗、一件だけ回答、別親・重複拒否。全回答取得と再照合前の成果と別版は拒否、確定後は返信失効・成果取得可", verifies: ["R-03", "R-04", "F-02", "F-03"]}
	"T-06": {title: "公式固定値、検証用 POST の生バイトと全ヘッダー。所有者・条件違い、秘密長23/24/64/65、HTTP・転送・非公開・混在・再解決・TLS 不一致、challenge 不一致・再用・時間切れ・非2xx で無効。並行更新と解除競合、短期キャッシュ、二署名終了、期限・撤回・冪等解除、再起動、秘密保護を照合", verifies: ["R-01", "R-06", "R-07", "F-01", "F-02"]}
	"T-07": {title: "条件外ゼロ。受信した実バイトとヘッダーを独立検証し改竄拒否。仮想時計で一時障害計4回、410/413は各1回、2xxで停止。再試行前の宛先変化・転送・解除・権限喪失・再起動、順不同と重複・欠番時の取得件数を照合", verifies: ["R-03", "R-05", "R-06", "R-07", "F-02", "F-03"]}
	"T-08": {title: "独立投稿の引数・回数、出所と表示 ID を照合。進捗・補足・質問で正式回答なし。世代不明・Home 代替・権限不足は起動ゼロ。受付のみ・中継取得のみで受領なし。期待 Bot の取得だけなら到達済み・独立表示未確認。出所付き表示の正規受領証拠だけなら到達と表示を確認し取得は未確認。応答喪失後の再起動で再送なし", verifies: ["R-03", "R-05", "R-08", "F-01", "F-02", "F-03"]}
	"T-09": {title: "正式契約で元 ID・主体・用途・未処理が一致すれば模擬反映一回。不足時ゼロ。別キーや同じ元 ID の別親、独立接続の並行競合、枠確定直後の停止、反映直後の切断、absent と再開で履歴・枠を照合", verifies: ["R-04", "R-08", "F-02", "F-03"]}
	"T-10": {title: "期限内の期待主体取得と元会話受領証拠の有無4通りでどちらもない時だけ到達超過を一度通知。証拠の逆順、返信なし、承認待ち、遅着、期限直前・ちょうど・超過、更新間隔変更と停止中の複数期限、復旧二回で控え・次の処置・通知件数を突合", verifies: ["R-04", "R-05", "R-09", "F-03"]}
	"T-11": {title: "模擬両クライアントから実 DB へ依頼→通知→取得→処理権→開始→質問→進捗・補足→回答→再開→成果→独立表示。各段の時刻・親・版・呼出し数を突合。別試行で配送直前の失効と返信留保、停止・未確定隔離・復旧・撤収、例外を含むログ漏れゼロ", verifies: ["R-01", "R-02", "R-03", "R-04", "R-05", "R-06", "R-07", "R-08", "R-09", "F-01", "F-02", "F-03"]}
	"T-12": {title: "PR workflow の検査順と読み取り権限を照合。実物用起動、資格の引渡し、公開・配備なし。手元の同じコマンドで全試験を発見し実行", verifies: ["R-01", "R-09", "F-01"]}
	"T-13": {title: "文書の対照表で AGENTS.md と workflow のコマンド、停止と未送信確認、実証禁止条件、版・設定・結果・未確認事項と引渡し先を一項目ずつ照合", verifies: ["R-09", "F-01", "F-03"]}
}
verification: """
	番号順。S-01 で Node.js 26 LTS、npm lock、TypeScript strict、Biome、node:test を用意。依存のライセンス・保守状況を確認し固定。focus は node --test へのファイル指定、test は test/*.test.ts の全単体・結合を実行。Node で直接実行可能な型消去構文に限定。S-01〜12 は対応する同番号 T の観測を一例ずつ先に書き、指定ファイルで意図した失敗を確認→最小実装→同じ試験を通す。起動失敗や未収集は Red に含めない。各手順で対応する R の該当条件、T の全例、影響する既存検査、npm run lint と npm run typecheck が通れば完了。S-13 は文書のみで対照前後を記録。途中で実物の経路を開けない。

	GitHub Actions は採用。PR で読み取り専用、固定版の checkout と Node、資格を持ち越さず下記 npm 4コマンドを順に実行。インストール時の依存取得と試験を分け、試験中のネットワーク・Orca 等の外部プロセス起動・実資格利用には失敗するガードを置く。CI に canonical や実証環境を要求しない。仕様検査と Git 差分確認は手元で追加する。
	"""
// ## モデルと推論
execution: sessions: {
	spec: {task: "Phase A 仕様作成のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-16 統括による起動値。方針 §2 の仕様作成。"}
	impl: {task: "Phase B S-01〜12、統合と試験の責任者", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "方針 §2。テストで検証できるバックエンドと CI。"}
	guide: {task: "Phase B S-13", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "方針 §2。指示・運用文書を担当。"}
}
reviewers: {
	basis: "方針 §2。12手順を担当する codex を主実装とする。Phase C 担当も codex gpt-6.3-astra / medium。"
	spec_and_final: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	code: "区切りなし"
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "推論指定なし。全レビューで通常追加枠とは別に Gemini 4 Neon を review-run から並行起動。"}
}
// ## 関門
gates: {
	checkpoints: "全手順なし。既存の公開契約の破壊や不可逆な移行を伴わない。"
	scope: "仕様レビューと最終品質ゲートは review-run。後者は Phase B 開始コミットから S-13 完了まで全差分。合否担当が合格、追加担当の P0/P1 は修正または証拠付き反論、同一 SHA の全検査 exit 0 が必要。"
	perspectives: ["functional-correctness", "requirements-closure", "test-adequacy", "権限・宛先の再検査、署名、秘密の保護、停止・再起動後の一回性"]
	test_commands: ["npm ci --ignore-scripts", "npm run lint", "npm run typecheck", "npm test", "git diff --check", "spec-dock scope check iss-00005"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00005/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
rollback: "失敗時は新着と配送を止め、D-09 に従い未配送と不明分を隔離。試験専用資源だけを撤収し、既存環境は変更しない。実証には進まず、原因修正後に同一版で再検証する。"
exit: "実装担当は手順ごとの先行失敗・成功、版・設定、試験 ID 別の判定と証拠、停止・残存を報告。Phase C は全検査と審査の版を固定。CI と PR の結果を統括に渡し、マージは上位担当に委ねる。実証候補は全項目合格時のみ。実物の承認・成立は未判定のまま iss-00006 へ渡す。"
