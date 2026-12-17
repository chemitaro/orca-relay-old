package spec

goal: "三条件を確認してから経路 b を一度通し、成立範囲と次の判断を提出する。方法は sdd。既存の試作と手順書から観測点を固定でき、外部での成否は実証の結果として扱う。"
// ## 実装step
steps: {
	"S-01": {title: "非実機｜記録と判定の予行", realizes: ["R-01","R-02","R-03","R-04","R-05","R-06","F-01","F-02","F-03","F-04"], status: "todo", session: "trial", text: "D-01〜08 と手順書 §2・5・8・9 から空の照合表、時系列、読取、残存、7項目の報告欄を用意。合成例で T-01 を検査し、生情報の混入と誤合格がゼロなら完了。", check: "spec-dock scope check iss-00006"}
	"S-02": {title: "非実機｜実操作の可否を確定", realizes: ["R-01","F-01"], status: "todo", after: ["S-01"], session: "trial", text: "統括と D-01 の三条件と5行を照合し T-02 を記録。保留ならここで待機、不成立なら S-09。通過候補だけマージ済み承認版の手順書 §1 の合成検査を行い、合格と版一致で実操作可。", check: "spec-dock todo show t-4bsx --json、git rev-parse HEAD、git status --short、gates.test_commands（実機の版確認は S-03）"}
	"S-03": {title: "実機｜承認範囲と隔離を確定", realizes: ["R-01","R-03","F-01","F-02"], status: "todo", after: ["S-02"], session: "trial", text: "三条件通過後。本人と統括が手順書 §1 の版、段1〜5 を実行。T-03 で D-02・03・05 の制約と初期状態を照合し、専用入口、統括による拒否用ファイル・リンクの準備と読取可否が確定すれば完了。", check: "orca --version、段1の --preflight、段5の status と doctor"}
	"S-04": {title: "実機｜登録直後の購読を判定", realizes: ["R-01","R-02","F-01","F-02"], status: "todo", after: ["S-03"], session: "trial", text: "本人と統括が段6〜7 を実行。T-04 で D-01 の登録・購読の証拠がそろえば段8へ。固定宛先と結び付けを確認して完了。", check: "段7の arm・status、段8の attach・status"}
	"S-05": {title: "実機｜最初の依頼で起動・取得・書込を判定", realizes: ["R-02","R-03","F-01","F-02","F-03"], status: "todo", after: ["S-04"], session: "trial", text: "段9 順1〜4。本人の確認と統括の読取記帳（拒否試行2件も個別。読取省略時は3件とも記帳・指示なし）の後、本人が固定会話で直接指示して Bot 自身が A を一通投稿。T-05 で D-01 の残り3行、P0-1 の判定と無人区間、進捗表示を記録。成功時だけ続行。", check: "段9の reserve・get_receipt・display・status・usage"}
	"S-06": {title: "実機｜同一案件の読取と質問後の成果を照合", realizes: ["R-03","R-04","F-01","F-02","F-03"], status: "todo", after: ["S-05"], session: "trial", text: "段9の読取欄と順5〜11。本人・統括が T-06 で委任、実体・リンク各1回の拒否と各読取を照合し、本人が必要な補足・回答を同じ Bot に直接指示し、質問前の調査と回答後の再開を追う。D-05・06 の採点と元会話の確認を終え、P0-2 と P0-3 を個別判定。", check: "段9の get_receipt・claim_task 再照会・display・status・usage"}
	"S-07": {title: "実機｜一度だけ無回答を観測", realizes: ["R-05","F-01","F-03"], status: "todo", after: ["S-06"], session: "trial", text: "段10の成立条件を再確認。本人が同じ Bot に対照を直接指示し、統括が T-07 で留保した一問の超過と次の照合先を記録。余裕・条件不足なら実施せず未判定で終了処置へ。", check: "段10の control・notices と get_receipt"}
	"S-08": {title: "実機｜停止と撤収を照合", realizes: ["R-05","R-06","F-01","F-02","F-03","F-04"], status: "todo", after: ["S-02"], session: "trial", text: "S-03 以降どこからでも終了時に最優先。本人・統括がD-07 の起動有無による分岐と手順書 §6・7（段11）、§9 の匿名転記を実施。未起動・台帳なしの限定削除か、起動後の照合を選ぶ。T-08 で全資源の証拠がそろえば完了。不明なら未完のまま残存報告へ。", check: "§6の drain・stop・--inspect、jobs・notices、§7の withdraw は条件成立時のみ"}
	"S-09": {title: "非実機｜判定と次の一問を引き渡す", realizes: ["R-06","R-05","F-01","F-04"], status: "todo", after: ["S-01"], session: "trial", text: "中止時も D-08・手順書 §9 に沿い T-09 を検査。7項目と必要な判断シートを統括へ渡し、提出と残存と移行可否を別々に記録したら報告完了。", check: "spec-dock scope check iss-00006、git diff --check、公開前の目視照合"}
}
tests: {
	"T-01": {title: "架空の成功例と、起動前中止・台帳不明・削除拒否、囮の不存在と誤読取、本人指示の予約不足、2xx のみ、手動起動、承認付き書込、代理読取、表示欠落、未解除を各欄に通し三値と公開範囲を照合。", verifies: ["R-01","R-02","R-03","R-04","R-05","R-06","F-01","F-02","F-03","F-04"]}
	"T-02": {title: "承認7行、マージと差分、原本5行と総合判断を突合。一条件でも欠ける場合は実操作ゼロ。親 R-02 の iss-00005 全項目合格と iss-00010 の同等以上の再検証を実行版で確認。", verifies: ["R-01","F-01"]}
	"T-03": {title: "Node 26.15.0、Orca 1.4.312、承認 SHA、設定と専有、明細と全上限、隔離、正解の非開示、初期状態を照合。版違い・料金表示のまま進まない。", verifies: ["R-01","R-03","F-01","F-02"]}
	"T-04": {title: "5ツールとイベント、本人の監視保存・初回 challenge と購読、更新状態、受諾と専用会話を突合。購読失敗時は Bot 作成ゼロ。", verifies: ["R-01","R-02","F-01","F-02"]}
	"T-05": {title: "A と控え、別作業開始、通知、起動、取得、処理権、投稿と表示を突合。120秒警告と受付後1分・10分の観測、確認待ち・拒否・遅着・手動補助を区別。", verifies: ["R-02","R-03","F-01","F-02","F-03"]}
	"T-06": {title: "実体・リンクそれぞれの拒否と読取記帳・枠、本人指示と Bot の投稿の対応、両版採点と読取ごとの三判定、全発言の親・キー・質問状態・処理権・時刻、進捗と成果の実表示を突合。別の試行で補完しない。", verifies: ["R-03","R-04","F-01","F-02","F-03"]}
	"T-07": {title: "対照の取得と回答留保、期限後の超過種別と件数、最後の証拠、未確認と担当の受領一度を照合。", verifies: ["R-05","F-01","F-03"]}
	"T-08": {title: "未起動で台帳・副ファイルなしの場合だけ作成記録と同一性を確認して個別削除。開始前後の資源表、停止・隔離、失効、削除と既存資源、残存、再配送なしを照合。部分失敗を完了にしない。", verifies: ["R-05","R-06","F-02","F-03","F-04"]}
	"T-09": {title: "依頼書 §9 の7項目と三値、未測定、次の選択肢、匿名化、残存担当と期限を照合。研究段階の中止でも未実施を明記。", verifies: ["R-06","F-01","F-04"]}
}
verification: "S-01〜02 と S-09 は実物に触れない。通常は番号順。after は最小の依存であり、S-08 は実操作開始後の終了・中止時だけ、S-09 は実操作なしの中止か S-08 の結果確定後（未解決の速報を含む）だけ。各段で §3 の限度と D-01 の前提を再照合。全停止なら残りの実証を飛ばして直ちに S-08 へ。未実施は理由付き未判定。上限や障害を実物で意図的に発生させず、異常分岐は合成例と実際に起きた場合の記録で確認する。"
// ## モデルと推論
execution: sessions: {
	spec: {task: "Phase A 仕様のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-17 統括が方針 §2 の仕様作成欄で起動。"}
	trial: {task: "Phase B S-01〜09 の実証計画の遂行と報告", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "方針 §2 の手順・文書担当。時系列と停止責任を一人に集約。手順書 §0 の統括のもとで記録・照合を担当し、実操作は各段の本人・統括の分担を守る。"}
}
reviewers: {
	spec: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	final: {primary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}, secondary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon、推論指定なし。各回で別枠の追加。取得できない場合は理由を残す。"}
	basis: "方針 §2。仕様と Phase B の各作成者と逆の会社が合否を決める。Phase C は文書担当と同じ claude / claude-opus-5-5 / medium。"
}
// ## 関門
gates: {
	checkpoints: "S-01〜09 のコードレビューはすべてなし。コードを変更しない。"
	before_real: "S-03 の前に t-4bsx 承認、iss-00010 マージ、iss-00011 方式成立の三条件が必須。手順書 §1 の合成検査と焦点試験も承認対象の clean な同一 SHA で全成功、失敗・省略ゼロ。"
	scope: "仕様3文書の spec-review。最終品質ゲートは全手順の公開可能な証跡と報告、実行版の合成検証を対象にし、実操作と非公開資料の送信を含めない。review-run 合否担当の合格、追加 P0/P1 の修正または根拠付き反論、同一版全検査成功を要する。"
	perspectives: ["functional-correctness","requirements-closure","test-adequacy","承認・隔離、到達の証拠、費用、匿名化、残存の確認"]
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00010","npm run focus -- test/p0.test.ts","spec-dock scope check iss-00006"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00006/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
rollback: "手順書 §6・7 で停止し、証拠と残存を照合。実行版・経路変更は試作と合成検証に戻す。自動再開・再送なし。"
exit: "報告と全資源の停止・撤収確認をもって実証作業を区切る。未解消があれば終了処置を継続。結果が不合格でも記録し、本人の移行決定前に epic-00004 を始めない。"
