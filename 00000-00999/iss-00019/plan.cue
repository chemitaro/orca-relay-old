package spec

goal: "普段用の固定会話で、本文だけを渡した往復と偽装時の扱いを合成で示す。仕様合格後、実装前に統括が本人へ版別の説明資料を提示する。"
phase_a_base: "01ccc57e0e0547b6565023e95392c9a3af27c4fe"
steps: {
	"S-01": {title: "一行引用と両方向の全文が一意に決まる", realizes: ["R-01","R-02","R-03","R-04","F-01","F-02"], status: "todo", session: "impl", text: "AC1〜5・7、D-01〜03・07。T-01・02 の固定例を先に置き、表示用の一つの定義と事前の大きさ検査を作る。既存引用の回帰を保ち、合成と復号・拒否がすべて一致したら完了。まだ実経路に接続しない。", check: "npm run focus -- test/envelope.test.ts test/receiver.test.ts"}
	"S-02": {title: "予定と版を原文に混ぜず一件として保存する", realizes: ["R-01","R-02","R-03","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-01"], session: "impl", text: "AC2〜6・10、D-04・08。T-03・04・05 で初回分類、保存情報、両方式の予定、同一性と拒否時の残件を検査。台帳・簡易参照の取引と内部入力を作り、保存失敗時に作用がなく旧キーも一致すれば完了。外部からの新引数の受入は表示経路と同時に S-03 で有効化。", check: "npm run focus -- test/envelope.test.ts test/daily.test.ts test/post.test.ts test/case-b.test.ts"}
	"S-03": {title: "Dot の返事が引用のまま届いたときだけ表示済みになる", realizes: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-02"], session: "impl", text: "AC2〜8・10、D-03・04・06・08。T-02〜07。模擬起動・受信・表示の全文を突合し、daily の二形式とその定義を接続する。照合箇所ごとの不一致で display が増えず、正しい受信が一度だけ記録されたら完了。", check: "npm run focus -- test/envelope.test.ts test/delivery-b.test.ts test/receiver.test.ts test/direct.test.ts test/daily.test.ts"}
	"S-04": {title: "取得と返信の手順がそろい六通のやり取りが完結する", realizes: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-03"], session: "impl", text: "AC1〜10、D-01〜08。T-01〜09。dailyTools.get とツール説明を結線し、模擬 MCP・CLI と実 SQLite で六通と補足ありを検証する。既存 direct.test.ts の共用 send では trial の原文一致を保ち、daily は全文一致と復号後の原文一致を確かめる。旧経路の回帰も全検査を通し、案内担当へ渡す。", check: "npm run focus -- test/direct.test.ts test/mcp.test.ts test/receipt-b.test.ts test/resident.test.ts test/roundtrip.test.ts と gates.test_commands"}
	"S-05": {title: "利用者と運用担当が同じ判断で待ち、答え、止められる", realizes: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-04"], session: "guide", text: "AC1〜10、D-02〜08。docs/runbook-b-ja.md と docs/usage-ja.md を更新する。T-10 の対照表を報告に記し、実装の固定出力、全検査、未実施の実機段を照合して完了。統括へ Phase C を引き渡す。", check: "npm run focus -- test/direct.test.ts test/envelope.test.ts、T-10 の机上照合と gates.test_commands"}
}
tests: {
	"T-01": {title: "固定入力と独立に書いた期待全文の比較", verifies: ["R-01","R-02","R-03","R-04"], text: "D-07 の六通と message、予定のない短い受領を加える。日時・ラベル・A 行・親・BEGIN/END・表示番号・コマンドを含む全バイトを、実装の定型文を import せずに比較。両方向で同文別投稿の印が異なり、再合成は同じ入力なら同じ出力。日付をまたぐ UTC→JST の切替も確かめる。"}
	"T-02": {title: "偽の境界・前置きは両方向とも一行に閉じる", verifies: ["R-01","R-02","R-04","F-01","F-02"], text: "実際と同じ M の偽 END・BEGIN、別の M、全文の入れ子、別版、前置き・後書きのコピー、Dot 回答、権限や source・kind・親・予定の自称、引用符、波括弧の置換記号、改行、囲み、URL、方向制御、NUL を注入。一行復号で原文に戻り、外枠の行と制御値は正常例と同じ。偽のオプションや別方向の種類、壊れた表示番号は拒否。本文起因の追加操作・誤回答ゼロ。"}
	"T-03": {title: "原文の長さと合成後の長さの境界", verifies: ["R-01","R-02","F-02"], text: "UTF-8 で0・1・8192・8193、和文、多バイト、孤立サロゲートを区別。エスケープで増える入力で Orca 全体16383・16384・16385を作る。Dot は最大膨張の原文と固定部を実測し65536以内、長さ判定単体で65535・65536・65537。上限以下の正例は無損失、超過は新規保存なし。後段の合成失敗も取引内で注入し、生本文・新たな参照・当該 fetch が返らないことを検査。"}
	"T-04": {title: "予定の表現と申告の範囲", verifies: ["R-02","R-03","R-05","F-01","F-02"], text: "簡易・明示それぞれの広告と実呼出しを検査。省略、正しい日付、うるう日、短縮・延長を受け、欠落は未提示。本文のみの予定で補わない。相対時刻、別の時差、架空日、24時、秒なし、余分な桁、null、改行、過去、保存時刻および最早の締切の前後1秒と等号、他種の指定、入力の混在を区別。期限・監視値・起動上限の変化ゼロ。"}
	"T-05": {title: "保存の一回性と失敗時の取引", verifies: ["R-01","R-03","R-05","F-02","F-03"], text: "両方式で同じ参照または投稿キーの一致、予定だけの相違・追加・削除、予定通過後の同一照合、次のキーでの更新、旧省略値の一致を比較。競合は id_conflict、同一は追加なし。時刻不正・サイズ超過・保存途中の例外で発言、配送予約、案件、回答、許可消費、参照消費と発行は取引前と同じ。受理後の応答喪失では元の控えだけから次へ。"}
	"T-06": {title: "同じ内容でも違う表示に証拠を付けない", verifies: ["R-02","R-04","F-01","F-02","F-03"], text: "模擬の履歴と最終発言を両方同じように改変する場合も含め、前置きだけ、後書きだけ、開始と終端の M 片方または両方、版、本文、番号、改行、切断、truncated、対象先・run・世代・処理権・時刻・ツールの差を個別に入れる。正例だけ display 一つ、他はゼロ。取得済み証拠を保持し、再起動・再送なし。表示期限の直前と等号、起動成否不明、照会専用の期限と停止を検査。"}
	"T-07": {title: "版、旧履歴、送信を許さない場面", verifies: ["R-01","R-02","R-04","R-05","F-01","F-02","F-03"], text: "旧版なしの保存行、未知版、内部値不整合で新たな本文取得・起動・表示を拒否。旧控えは従来の範囲でのみ読める。旧表示を v1 として突合できない。旧版を引用した正規の v1 は受理。引用、過去発言、受信中、二読不一致、質問の未表示、複数、回答済み、権限失効、期限等号で送信・追加回答ゼロ。"}
	"T-08": {title: "一件を通じて受信、着手、質問、再開、完了を追える", verifies: ["R-01","R-02","R-03","R-04","R-05","F-03"], text: "D-07 を簡易と明示でそれぞれ行う。通知・一覧・取得時の情報量と内外の対応、再取得、初回応答喪失からの回収、受領必須、5分の更新、予定変更、質問中の補足、回答の取得・再照会なしの再開拒否、重複回答拒否、最終一度、次件の順を確認。補足ありは別ケースで、補足取得→回答保存、回答保存→補足取得→回答取得、回答取得・再開→遅れた補足取得、次の質問中の古い補足・回答再取得を試す。各時点で親別の unanswered、取得記録、着手状態と案内を突合し、保存と取得の間に投稿ゼロ、該当回答からの再開一度、誤った待機や追加着手ゼロ。表示一件につき起動一回、受信中の追加呼出しなし。"}
	"T-09": {title: "受信と控え、試験と普段の区別", verifies: ["R-01","R-03","R-04","R-05","F-02","F-03"], text: "自分・相手・未知・使用前後のキーで通常5ツール、denied の同じ案内、一時障害、照会専用の一覧と次参照なし、停止後の拒否、応答直前の権限消失を検査。誤照会で状態を消費しない。trial 八通、従来経路、既存の表示根拠と時刻制限を維持。daily 以外では予定引数を拒否し案内にも出さない。"}
	"T-10": {title: "文面と操作可否の机上照合", verifies: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], text: "二つの A0、付録 B-2・B-3、使い方、D-02・03 の全行、通常5種と照会専用1種の説明、拒否案内を突合。受信、着手前後、各投稿、回答の保存・取得と補足到着の前後、表示待ち、未着、誤照会確定と原因不明、停止、版の切替の各場面で許す操作と禁止する操作を列記し D-04〜08 と照合する。A0 の見本は架空の最大長参照に置換して8192バイト以内。矛盾・抜けゼロが合格。"}
}
verification: "コード変更は各手順の焦点を失敗から成功へ進め、原因と結果を残す。各手順で lint・型・試験を維持する。全試験は Node 26.15.0 の test/focus.sh と guard.ts で外部通信、子プロセス、ワーカー、実環境変数を遮断する。文書はこの権限で読めないので T-10 は机上で実施し、根拠と差の有無を記録する。Phase C でも同一版で再照合する。"
rollback: "実装中の不整合は配布を止め、該当変更を通常の差し戻しで戻して全検査を行う。稼働を伴う版変更は別の承認段。障害時は既存の停止・隔離手順で記録を保全し、別版への自動復帰や混在運転、未達の再実行をしない。再開は残件と読取可能な版を担当が照合し必要な承認がそろってから。"
execution: sessions: {
	spec: {task: "Phase A 仕様作成のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-18 に統括が役割表と今回の依頼で指定して起動。"}
	impl: {task: "Phase B S-01〜04 と結合試験", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "役割表の試験可能な実装。表示と取引の両端を一人で結合する。"}
	guide: {task: "Phase B S-05 利用案内と手順書", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "役割表の日本語の指示文書。固定出力を基に操作と停止を照合する。"}
}
reviewers: {
	spec: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	final: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon は各審査の独立した追加枠。推論の指定なし。未取得理由を残し、合否の条件にしない。"}
}
gates: {
	before_implementation: "三文書の同じ固定点で仕様審査に合格し、統括が本人へ資料を提示してから引き渡す。基点後に同じ経路の変更が入った場合は差分を再照合し、仕様の前提が変われば実装前に再審査する。"
	checkpoints: "S-01〜05 の中間コードレビューはすべてなし。普段用の両方向を同時に評価できる全体審査にまとめ、中間版の配布や台帳移行をしない。"
	phase_c: {provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "Phase B の五手順中四つを担当する実装側と同じ選択。全検査、独立審査、必要な修正と再検査、PR を担当する。"}
	scope: "Phase C は phase_a_base から候補 HEAD までの全差分と受理済みの三文書を対象にする。制御欄への本文混入、定型文の一元性、明示入力と簡易入力の整合、版・サイズ・応答喪失時の互換性、全表示の突合、停止・照会・個人情報の保護を追加で見る。"
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00019"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00019/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
exit: "Phase C は同じ SHA の全検査成功、机上照合、合否担当の全範囲合格、追加担当の P0/P1 解消または証拠による反論がそろって合格。審査記録は全合格まで .workbench/review-records/iss-00019/report.md に蓄積し、合格後だけ正本 report.md へ一度反映する。PR と CI 合格を確認して統括から CTO へ引き渡す。担当はマージしない。実機の確認は別途承認後の別作業で、ここでは行わない。"
