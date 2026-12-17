package spec

goal: "基点 262e9b55073a8a7590f13784d1d8c880eeb27698 から経路 b の不足分だけを追加する。合成の主試行、読取不能時の縮退、無応答対照、撤収までを同一版で示す。8dd60fa で完了した S-01〜13 を保ち、読取条件の改訂は S-14〜15 で反映する。"
// ## 実装step
steps: {
	"S-01": {title: "起動せずに承認条件を検査する", realizes: ["R-01","F-01"], status: "done", session: "impl", text: "D-01・AC1。T-01 で見本と副作用の観測を先に固定し、設定型と事前検査を追加。npm run focus -- test/preflight.test.ts で安全な合成例だけ0なら完了。"}
	"S-02": {title: "試験全体で残枠を共有する", realizes: ["R-01","F-01"], status: "done", after: ["S-01"], session: "impl", text: "D-02・AC2。T-02 の時計・並行予約を先に失敗させ、台帳と作用直前の検査を実装。npm run focus -- test/budget.test.ts で超過作用ゼロなら完了。"}
	"S-03": {title: "専用 Tunnel の転送元と発見を照合する", realizes: ["R-02","F-02"], status: "done", after: ["S-02"], session: "impl", text: "D-03・AC3〜4。T-03 の転送後 HTTP を先に用意し、MCP のモードと発見を実装。npm run focus -- test/tunnel.test.ts test/mcp.test.ts で両認証の混用ゼロなら完了。"}
	"S-04": {title: "Bot からローカル MCP を呼べるようにする", realizes: ["R-02","F-02"], status: "done", after: ["S-03"], session: "impl", text: "D-03・AC3。T-04 のストリーム例を先に固定し、stdio ブリッジを追加。npm run focus -- test/bridge.test.ts で呼出し・応答が対応し越境ゼロなら完了。"}
	"S-05": {title: "初回の署名検証で購読を固定する", realizes: ["R-02","R-03","F-02"], status: "done", after: ["S-04"], session: "impl", text: "D-04・AC4〜5。T-05 の購読前後と競合を先に失敗させ、受付枠・検証・更新を追加。npm run focus -- test/subscription-b.test.ts test/subscribe.test.ts で宛先差替えゼロなら完了。"}
	"S-06": {title: "署名した参照だけを回数内で配送する", realizes: ["R-03","R-01","F-02"], status: "done", after: ["S-05"], session: "impl", text: "D-02・04・AC2・6。T-06 の独立受信器を先に用意し、既存送信を試験枠に結ぶ。npm run focus -- test/delivery-b.test.ts test/event.test.ts でバイト列と試行表が一致すれば完了。"}
	"S-07": {title: "固定会話の照合後だけ Automation を起こす", realizes: ["R-04","F-02","F-03"], status: "done", after: ["S-06"], session: "impl", text: "D-05・AC7。T-07 の生の CLI 応答で誤った受付を先に再現し、attach、show、run、表示照合を実装。npm run focus -- test/automation-b.test.ts test/automation.test.ts で実行先・受付・回数が一致すれば完了。"}
	"S-08": {title: "質問の回答を取得した同じ案件だけを再開する", realizes: ["R-05","F-02","F-03"], status: "done", after: ["S-07"], session: "impl", text: "D-06・AC8〜9。T-08 の別案件と進捗の反例を先に置き、既存台帳に試験限定の制約を結ぶ。npm run focus -- test/case-b.test.ts test/task.test.ts test/context.test.ts で正しい親だけに結果が届けば完了。"}
	"S-09": {title: "読取用の二版と独立した採点材料を作る", realizes: ["R-08","F-01","F-02"], status: "done", after: ["S-08"], session: "impl", text: "D-07・AC12〜13。T-09 の独立読取と採点を先に用意し、合成 Git 生成器と依頼形式を追加。npm run focus -- test/reading.test.ts で正誤・隔離・非開示を区別できれば完了。"}
	"S-10": {title: "一度の返信留保で最後の到達点を示す", realizes: ["R-09","F-03"], status: "done", after: ["S-09"], session: "impl", text: "D-08・AC14。T-10 で完了後の対照と期限を先に固定し、対照枠・控え・通知を追加。npm run focus -- test/control.test.ts test/receipt.test.ts で重複・期限延長ゼロなら完了。"}
	"S-11": {title: "配達を止めて解除と撤収を完了する", realizes: ["R-06","R-03","F-04"], status: "done", after: ["S-10"], session: "impl", text: "D-09・AC10。T-11 の停止競合を先に再現し、drain、緊急停止、inspect、撤収を実装。npm run focus -- test/drain.test.ts test/roundtrip.test.ts で停止後の新規送出ゼロなら完了。"}
	"S-12": {title: "同じ組立で主試行と対照を通す", realizes: ["R-01","R-02","R-03","R-04","R-05","R-06","R-08","R-09","F-01","F-02","F-03","F-04"], status: "done", after: ["S-11"], session: "impl", text: "D-01〜09・AC1〜10・12〜14。T-12 の両端からの試験を先に作り、実用引数からの組立と管理を完成。npm run focus -- test/p0.test.ts で成功・拒否・未判定と後始末を再現できれば完了。"}
	"S-13": {title: "承認後の実証手順と判定表を引き渡す", realizes: ["R-07","R-06","R-08","R-09","F-01","F-04"], status: "done", after: ["S-12"], session: "guide", text: "D-10・AC11。T-13 の対照表を先に作り欠落を記録し、別冊と導線を書く。npm run focus -- test/p0.test.ts と同じ入力・順序で机上照合し git diff --check。全欄一致で完了。"}
	"S-14": {title: "回数で読取を止めずに件数と起動数を区別する", realizes: ["R-01","R-08","F-01"], status: "done", after: ["S-13"], session: "impl", text: "D-01・02・07、AC1・2・15。T-14 の拒否と停止を先に再現し、src/trial.ts の reads、src/budget.ts の state・reserve・usage.extraReads と旧上限の試験を改訂。src/p0.ts の管理入力と status を通して集計を検証し、模擬の読取記録例を T-15 に渡す。npm run focus -- test/preflight.test.ts test/budget.test.ts test/p0.test.ts で T-02・14 の件数と停止条件が一致すれば完了。"}
	"S-15": {title: "読取ごとのタスクと共通枠を手順書で照合する", realizes: ["R-07","R-08","R-01","F-01"], status: "doing", after: ["S-14"], session: "guide", text: "D-02・07・10、AC2・11・15。T-15 で docs/runbook-b-ja.md の仮制約と記録欄の不足を先に示し、承認表、上限、起動前設定、管理入力、段9、判定・撤収を S-14 に合わせる。npm run focus -- test/p0.test.ts と git diff --check、T-13・15 の机上照合で旧制限がなく全例を記録・判定できれば完了。"}
}
tests: {
	"T-01": {title: "引数なし、無効見本、承認各行欠落、旧形式混入、期限、所有者・権限・リンク・既存 DB・資格混用、正常設定。読み取り以外の呼出しゼロと診断への値の混入ゼロ。", verifies: ["R-01","F-01"]}
	"T-02": {title: "3時間・14日と打切り前後、時計逆行、20 USD ちょうど・超過、30 USD 見込超過、Orca 課金、設定変更、手動と自動と再送の19/20/21、読取件数と起動数の独立、同時・失敗・再利用時の総数。", verifies: ["R-01","F-01"]}
	"T-03": {title: "転送の模擬で初期化各版と不対応、通知、ping、発見、_meta、権限宣言、引数、Host・Origin・重複・上書き・別側資格・管理要求を検査。既存 JWT 回帰。", verifies: ["R-02","F-02"]}
	"T-04": {title: "分割行、複数行、応答 ID、202、破損、128 KiB 前後、期限、転送拒否と秘密が stdout・診断に出ないことを注入入出力で確認。", verifies: ["R-02","F-02"]}
	"T-05": {title: "arm 前後、時間切れ、同時別 URL、所有者・引数・鍵長、応答の再用・不一致・非2xx・遅延、更新中の予約、鍵交替、ttlMs と失効、エラー理由、再有効化拒否。", verifies: ["R-02","R-03","F-02","F-04"]}
	"T-06": {title: "送信台帳を見ない受信器で challenge と通知の署名・全ヘッダー・改竄、262144/262145 バイト、送信時の混在・再解決・peer 差・転送、再送秒と同一 ID、410/413、停止中の送信ゼロを照合。", verifies: ["R-01","R-03","F-02"]}
	"T-07": {title: "購読前 attach、別 runtime、短縮 ID、世代・表示差、Home・転送・有効予定・変更、show 後の撤回。生 JSON の RPC id と run.id を異ならせ、出力欠落・切断・重複でも発言ごとに最大1回。", verifies: ["R-04","F-02","F-03"]}
	"T-08": {title: "主試行の全発言と控え。別の有効な親、誤世代、同じキーの再入力と差替え、権利期限、補足と進捗、回答取得前・再照合前・完了後の投稿を検査。", verifies: ["R-05","F-02","F-03"]}
	"T-09": {title: "複数生成で値と版が異なる。Git オブジェクト、差分・行、依頼と通知への漏れ、正常版の誤検出、未知値・読取主体の不足、合成の範囲外拒否、読取停止時の判定を独立照合。", verifies: ["R-08","F-01","F-02"]}
	"T-10": {title: "同じ購読で主試行前・後、対照2件の競合、期限の直前・同時・直後、再検査、各停止位置と一度の回答超過、主試行への影響ゼロ。", verifies: ["R-09","F-03"]}
	"T-11": {title: "検証・DNS・TLS・再送待ち・show・run 中に停止。正しい解除の反復、異なる解除、遅い応答、異常終了・再起動・削除失敗で再送と誤消去ゼロ。", verifies: ["R-03","R-06","F-04"]}
	"T-12": {title: "実用と同じ入口・SQLite・HTTP 変換・stdio・購読先・生 CLI 境界を模擬接続。仮想時計で開始から300秒の進捗と300秒超の成果、別作業開始、両版読取、全 ID・本文・親・控え・表示、起動数、対照、撤収を突合。別試行で発見・購読拒否なら Bot 作成ゼロ、手動起動と読取不能は別判定、期限・失効・表示欠落は成功しない。", verifies: ["R-01","R-02","R-03","R-04","R-05","R-06","R-08","R-09","F-01","F-02","F-03","F-04"]}
	"T-13": {title: "承認7行×担当・条件・入力・観測・費用・停止・撤収を記載前後に照合。版、全検査、指示例、専用ユーザー、失効、未確認・残存、時刻欄と実装の一致を記録。実操作ゼロ。", verifies: ["R-07","R-06","R-08","R-09","F-01","F-04"]}
	"T-14": {title: "初期 reads が5以上でも開始可能。異なる番号で6件以上の読取、同一番号の重複拒否、extraReads が6以上の反映後も active。status の合計と launches 不変を照合し、追加起動だけを加算して20回で停止。負数・小数・安全整数超過・加算あふれの拒否と部分更新なし、期限・費用・停止後の拒否も検査。模擬の元依頼と複数の操作番号を照合し、画面情報を中継へ渡さない。", verifies: ["R-01","R-08","F-01"]}
	"T-15": {title: "同じ依頼の再読取を別行にし、ChatGPT・Codex・複数生成・なし・不明、両側表示・片側だけ・両側なし・確認漏れを合成例で記入。前後の時刻、識別根拠、表示値、未判定、追加起動の扱いと撤収を照合。表示欠落だけでは全停止せず、費用不明なら停止。回数による打切り、推定、自動取得、実操作はゼロ。", verifies: ["R-07","R-08","R-01","F-01"]}
}
verification: """
	.node-version の Node で npm ci --ignore-scripts 後、各 S と同番号の T を一例ずつ先に実行し、意図した失敗→最小実装→同じ検査の成功→整理を記録。未収集や環境不備は失敗の証拠にしない。各手順の指定コマンド、影響する既存検査、npm run lint と npm run typecheck が通り、対応する条件がそろえば完了。文書は対照表の不足から始める。試験は test/focus.sh・test/guard.ts の遮断を維持し、合成ファイルは .workbench/tests 配下だけで作成し消す。リンク等を作れない場合は境界を注入し実ファイル検査もコードで照合する。外部操作は手順書にしか書かず実行しない。
	"""
// ## モデルと推論
execution: sessions: {
	spec: {task: "Phase A 仕様作成・改訂のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-17 統括による起動値と方針 §2。"}
	impl: {task: "Phase B S-01〜12、改訂後 S-14", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "方針 §2。テストで確認するバックエンド・合成 Git・統合試験。"}
	guide: {task: "Phase B S-13、改訂後 S-15", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "方針 §2。日本語の運用手順書。"}
}
reviewers: {
	basis: "方針 §2。改訂分は統括指定の担当名と起動値を再利用し、完了済みの割当は保つ。13手順の codex が主実装。Phase C 担当は codex gpt-6.3-astra / medium。"
	spec_and_final: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon。推論指定なし。毎回通常の追加担当と別に並行。"}
}
// ## 関門
gates: {
	checkpoints: "S-01〜15 はすべてなし。既存契約の破壊や不可逆な移行を伴わない追加モード。"
	scope: "仕様3文書の spec-review と基点から S-15 完了まで全差分の最終品質ゲートを review-run で行う。合否担当の合格、追加担当の P0/P1 全件の修正または根拠付き反論、最終版と同一 SHA の全検査成功を要する。"
	perspectives: ["functional-correctness","requirements-closure","test-adequacy","専用接続と宛先、秘密、試験枠の競合、主体と版の証明、停止後の配達と撤収"]
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00010"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00010/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
rollback: "失敗した試験を止め、模擬先と試験専用ファイルを片付ける。既存モードへ自動切替せず、実証を保留し、原因を修正して同じ試験を再実行する。"
exit: "各手順の先行失敗・成功、版、全単体・結合の件数（失敗・省略ゼロ）、照合表、残存と未判定を記録する。PR の CI 合格を確認し統括へ渡す。マージは上位担当。実証の承認と実測は iss-00006 に残す。"
