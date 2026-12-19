package spec

goal: "S-01〜05 は導入済みの基礎。今回の補足は S-06〜08 のみ。表示差を一通に限定し、照会拒否の形を判別できることを示す。"
phase_a_base: "c23c5728b5c4e6966c4a86155944b8a971497ac9"
integration: "同じ一担当が順に TDD で行う。各手順で合成の失敗を先に確認し、最小実装後の成功と回帰を記録。中間審査なし。既存の試験・検査を弱めず、D-09 が変える受理外装、daily 表示差の停止・待機・控え・監視、案内・拒否文・受付記録の期待を更新する。test/automation-b.test.ts の未表示なら一律停止という検査は、表示差なら未表示かつ停止なし・当該一通 held、それ以外の従来停止例なら未表示かつ停止（理由も照合）に分ける。test/direct.test.ts の拒否前後の不変比較では既存の除外に receipt_shape だけを加え、別に前後差が対象 operation ごとの所定の一行だけであることを全列で確認する。既存の副作用禁止、trial の表示判定、期限と破損の検査を維持する。"
steps: {
	"S-01": {title: "本文を変えず、両方向の見出しと案内を一意に作れる", realizes: ["R-01","R-02","R-03","R-04","F-01","F-02"], status: "todo", session: "impl", text: "AC1〜5・7、D-01〜03・07。T-01・02 の固定例を先に置き、表示用の一つの定義と事前の大きさ検査を作る。既存引用の回帰を保ち、三要素の分離と原文一致・拒否がすべて一致したら完了。まだ実経路に接続しない。", check: "npm run focus -- test/envelope.test.ts test/receiver.test.ts"}
	"S-02": {title: "予定と版を原文に混ぜず一件として保存する", realizes: ["R-01","R-02","R-03","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-01"], session: "impl", text: "AC2〜6・10、D-04・08。T-03・04・05 で初回分類、保存情報、両方式の予定、同一性と拒否時の残件を検査。台帳・簡易参照の取引と内部入力を作り、保存失敗時に作用がなく旧キーも一致すれば完了。外部からの新引数の受入は表示経路と同時に S-03 で有効化。", check: "npm run focus -- test/envelope.test.ts test/daily.test.ts test/post.test.ts test/case-b.test.ts"}
	"S-03": {title: "Dot の返事が引用のまま届いたときだけ表示済みになる", realizes: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-02"], session: "impl", text: "AC2〜8・10、D-03・04・06・08。T-02〜07。模擬起動・受信・表示の全文を突合し、daily の二形式とその定義を接続する。照合箇所ごとの不一致で display が増えず、正しい受信が一度だけ記録されたら完了。", check: "npm run focus -- test/envelope.test.ts test/delivery-b.test.ts test/receiver.test.ts test/direct.test.ts test/daily.test.ts"}
	"S-04": {title: "取得と返信の手順がそろい六通のやり取りが完結する", realizes: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-03"], session: "impl", text: "AC1〜10、D-01〜08。T-01〜09。dailyTools.get と handle の版別成功応答、ツール説明を結線し、模擬 MCP・CLI と実 SQLite で六通と補足ありを検証する。既存 direct.test.ts の共用 tool と send では trial と他の結果の従来の検査を保ち、daily の取得成功だけ全要素の型・位置・外枠・メタデータと原文の一致を直接確かめる。test/daily.test.ts の参照検査も新しい戻り値に合わせる。旧経路の回帰も全検査を通し、案内担当へ渡す。", check: "npm run focus -- test/direct.test.ts test/mcp.test.ts test/receipt-b.test.ts test/resident.test.ts test/roundtrip.test.ts と gates.test_commands"}
	"S-05": {title: "利用者と運用担当が同じ判断で待ち、答え、止められる", realizes: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], status: "todo", after: ["S-04"], session: "guide", text: "AC1〜10、D-02〜08。docs/runbook-b-ja.md と docs/usage-ja.md を更新する。T-10 の対照表を報告に記し、実装の固定出力、全検査、未実施の実機段を照合して完了。統括へ Phase C を引き渡す。", check: "npm run focus -- test/direct.test.ts test/envelope.test.ts、T-10 の机上照合と gates.test_commands"}
	"S-06": {title: "外装だけが増えた表示を証明できる", realizes: ["R-04","R-06","F-01"], session: "hold", status: "todo", text: "AC8・11、D-09.1〜2。T-11 の受理集合だけに表示証拠が一つあれば完了。", check: "npm run focus -- test/automation-b.test.ts test/direct.test.ts test/envelope.test.ts"}
	"S-07": {title: "表示差を一通で確定する", realizes: ["R-04","R-05","R-06","F-02","F-03"], session: "hold", status: "todo", after: ["S-06"], text: "AC8・11、D-09.2〜4。T-12 で取引、監視、控え、購読更新、停止と残件を照合し全件一致で完了。", check: "npm run focus -- test/automation-b.test.ts test/direct.test.ts test/resident.test.ts test/daily.test.ts"}
	"S-08": {title: "表示指示と控えの拒否案内をそろえる", realizes: ["R-05","R-06","F-03"], session: "hold", status: "todo", after: ["S-07"], text: "AC9・12、D-09.5〜7。T-13 の受付記録と応答を照合し、手順書・使い方の表示判定、保留、両 A0、B-2 とツール説明の机上照合 T-10 に差がなければ完了。", check: "npm run focus -- test/direct.test.ts test/mcp.test.ts"}
}
tests: {
	"T-01": {title: "固定入力と独立に書いた期待全文の比較", verifies: ["R-01","R-02","R-03","R-04"], text: "D-07 の六通と message、予定のない短い受領を加える。メタデータの日時・親、見出し・案内一行・BEGIN/END・表示番号・囲み、本文の全バイトを、実装の定型文を import せずに比較。両方向で同文別投稿の印が異なり、再合成は同じ入力なら同じ出力。日付をまたぐ UTC→JST の切替も確かめる。"}
	"T-02": {title: "偽の境界と指示を本文のまま保つ", verifies: ["R-01","R-02","R-04","F-01","F-02"], text: "両方向で別の印の END・BEGIN、旧版の全文、Dot 回答、偽の source・kind・親・予定、JSON、URL、タグ、置換記号、連続バッククォート、結合文字、絵文字、タブ、空行、先頭と末尾の空白、LF・CRLF・末尾改行を入力。本文は一つで全バイト一致し、追加操作ゼロ。外枠の LF と本文末を区別し、囲みは最長列より長い。乱数を固定した同じ M の偽境界と部分衝突、裸の CR、NUL、ESC、C1、方向制御等 D-01 の各禁止範囲と境界、方向違い、壊れた表示番号は拒否する。"}
	"T-03": {title: "原文の長さと合成後の長さの境界", verifies: ["R-01","R-02","F-02"], text: "UTF-8 で0・1・8192・8193、和文、多バイト、孤立サロゲートを区別。バッククォートの連続数と通常文字の数を変え Orca 全体16383・16384・16385を作る。Dot は最大原文でも表示五要素と区切りが65536以内、長さ判定単体で65535・65536・65537。上限以下の正例は無損失、超過は新規保存なし。取引内の合成失敗で本文・参照発行・当該 fetch が残らないことも検査。"}
	"T-04": {title: "予定の表現と申告の範囲", verifies: ["R-02","R-03","R-05","F-01","F-02"], text: "簡易・明示それぞれの広告と実呼出しを検査。省略、正しい日付、うるう日、短縮・延長を受け、欠落は未提示。本文のみの予定で補わない。相対時刻、別の時差、架空日、24時、秒なし、余分な桁、null、改行、過去、保存時刻および最早の締切の前後1秒と等号、他種の指定、入力の混在を区別。期限・監視値・起動上限の変化ゼロ。"}
	"T-05": {title: "保存の一回性と失敗時の取引", verifies: ["R-01","R-03","R-05","F-02","F-03"], text: "両方式で同じ参照または投稿キーの一致、予定だけの相違・追加・削除、予定通過後の同一照合、次のキーでの更新、旧省略値の一致を比較。競合は id_conflict、同一は追加なし。時刻不正・サイズ超過・保存途中の例外で発言、配送予約、案件、回答、許可消費、参照消費と発行は取引前と同じ。受理後の応答喪失では元の控えだけから次へ。"}
	"T-06": {title: "同じ内容でも違う表示に証拠を付けない", verifies: ["R-02","R-04","F-01","F-02","F-03"], text: "模擬の履歴と最終発言を両方同じように改変する場合も含め、見出しだけ、案内だけ、囲みだけ、予定だけ、開始と終端の M 片方または両方、版、本文、番号、改行、切断、truncated、対象先・run・世代・処理権・時刻・ツールの差を個別に入れる。正例だけ display 一つ、他はゼロ。取得済み証拠を保持し、再起動・再送なし。表示期限の直前と等号、起動成否不明、照会専用の期限と停止を検査。"}
	"T-07": {title: "版、旧履歴、送信を許さない場面", verifies: ["R-01","R-02","R-04","R-05","F-01","F-02","F-03"], text: "版なしの保存行、数値1、文字列の2、未知版、内部値不整合で新たな本文取得・起動・表示を拒否。旧控えは従来の範囲でのみ読める。旧表示を v2 として突合できない。別の印の旧版を引用した正規の v2 は受理。引用、過去発言、受信中、二読不一致、質問の未表示、複数、回答済み、権限失効、期限等号で送信・追加回答ゼロ。"}
	"T-08": {title: "一件を通じて受信、着手、質問、再開、完了を追える", verifies: ["R-01","R-02","R-03","R-04","R-05","F-03"], text: "D-07 を簡易と明示でそれぞれ行う。MCP の対応三版とヘッダー省略で D-02 の要素数・順・型・各値、metadata の位置と旧欄の保持、T が一度だけ原文で現れること、本文・案内が機械欄にないことを調べる。通知・一覧・取得時の情報量と内外の対応、再取得、初回応答喪失からの回収、受領必須、5分の更新、予定変更、質問中の補足、回答の取得・再照会なしの再開拒否、重複回答拒否、最終一度、次件の順を確認。補足ありは別ケースで、補足取得→回答保存、回答保存→補足取得→回答取得、回答取得・再開→遅れた補足取得、次の質問中の古い補足・回答再取得を試す。各時点で親別の unanswered、取得記録、着手状態と案内を突合し、保存と取得の間に投稿ゼロ、該当回答からの再開一度、誤った待機や追加着手ゼロ。表示一件につき起動一回、受信中の追加呼出しなし。"}
	"T-09": {title: "受信と控え、試験と普段の区別", verifies: ["R-01","R-03","R-04","R-05","F-02","F-03"], text: "自分・相手・未知・使用前後のキーで通常5ツール、denied の同じ案内、一時障害、照会専用の一覧と次参照なし、停止後の拒否、応答直前の権限消失を検査。誤照会で状態を消費しない。trial 八通、従来経路、既存の表示根拠と時刻制限を維持。daily 以外では予定引数を拒否し案内にも出さない。"}
	"T-10": {title: "文面と操作可否の机上照合", verifies: ["R-01","R-02","R-03","R-04","R-05","F-01","F-02","F-03"], text: "五つの指摘に一つずつ対応させ、開始時の指示と各通の案内一行を分ける。版ごとの欄の欠け、順違い、不一致では着手・投稿禁止。両方向とも区切りの中に加筆なし、各通に返信コマンド・定期報告等の定型手順なし。二つの A0、付録 B-2・B-3、使い方、D-02・03 の全行、通常5種と照会専用1種の説明、拒否案内を突合。受信、着手前後、各投稿、回答の保存・取得と補足到着の前後、表示待ち、未着、誤照会確定と原因不明、停止、版の切替の各場面で許す操作と禁止する操作を列記し D-04〜08 と照合する。A0 の見本は架空の最大長参照に置換して8192バイト以内。矛盾・抜けゼロが合格。"}
	"T-11": {title: "外装の境界", verifies: ["R-04","R-06","F-01"], text: "合成の七行、4本一重、異なる本数の二重、1本、深い多重、末尾空白・タブ・LF・CRLF の混在を両証拠で受理。片側だけ、段の本数違い、言語名、前置き、内部一字・改行・空白、偽 BEGIN/END 追加、本文二重は不合格。原文にある偽境界はそのまま。trial は従来どおり。"}
	"T-12": {title: "一通の保留と安全停止", verifies: ["R-04","R-05","R-06","F-02","F-03"], text: "T-11 の daily 表示差で当該行だけ held、表示ゼロ、受理・取得あり、通知記録一件。反復 tick と120秒後も待ちなし・ready、本人控えと正常な購読更新可、再表示・依存投稿なし。他行不変。別 actor、別 run、旧表示再生は文字差と重ねても全体停止。保存失敗で半端な確定なし。T-06 の期限境界も維持。"}
	"T-13": {title: "照会の形と記録", verifies: ["R-05","R-06","F-03"], text: "通常と照会専用で両 profile の各正例、簡易の次参照回収可否、D-09.7 の各拒否、着手用・次回用、他者・未知の同形拒否、unavailable を合成。-32602 と denied の名前・分類、operation 別の一行と終端を並行要求でも照合し、模擬秘密値・未知キー名の応答と記録への混入ゼロ。非対象ツール不変。"}
}
verification: "コード変更は各手順の焦点を失敗から成功へ進め、原因と結果を残す。各手順で lint・型・試験を維持する。全試験は Node 26.15.0 の test/focus.sh と guard.ts で外部通信、子プロセス、ワーカー、実環境変数を遮断する。文書はこの権限で読めないので T-10 は机上で実施し、根拠と差の有無を記録する。Phase C でも同一版で再照合する。"
rollback: "実装中の不整合は配布を止め、該当変更を通常の差し戻しで戻して全検査を行う。稼働を伴う版変更は別の承認段。障害時は既存の停止・隔離手順で記録を保全し、別版への自動復帰や混在運転、未達の再実行をしない。再開は残件と読取可能な版を担当が照合し必要な承認がそろってから。"
execution: sessions: {
	supplement: {task: "今回の Phase A", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "統括が standard で起動。"}
	hold: {task: "Phase B S-06〜08", provider: "codex", model: "gpt-6.3-astra", effort: "low", rationale: "standard の試験可能な実装。案内も同じ契約で照合する。"}
	spec: {task: "Phase A 仕様作成のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-19 の改訂で統括が明示指定して起動。仕様審査の追加担当も今回の指示で high。"}
	impl: {task: "Phase B S-01〜04 と結合試験", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "役割表の試験可能な実装。表示と取引の両端を一人で結合する。"}
	guide: {task: "Phase B S-05 利用案内と手順書", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "役割表の日本語の指示文書。固定出力を基に操作と停止を照合する。"}
}
reviewers: {
	spec: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	final: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "medium"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "今回の仕様審査は予算指定により取得しない。"}
}
gates: {
	before_implementation: "三文書の同じ固定点で仕様審査に合格し、統括が本人へ資料を提示してから引き渡す。基点後に同じ経路の変更が入った場合は差分を再照合し、仕様の前提が変われば実装前に再審査する。"
	checkpoints: "S-06〜08 の中間コードレビューはすべてなし。普段用の両方向を同時に評価できる全体審査にまとめ、中間版の配布や台帳移行をしない。"
	phase_c: {provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "補足の結合検証を担当。全検査、独立審査、必要な修正と再検査、PR を担当する。"}
	scope: "Phase C は新規キャンペーンで表示差と再生の区別、待ちの解除、拒否記録の秘匿を確認する。phase_a_base から候補 HEAD までの全差分と受理済みの三文書を対象にする。制御欄への本文混入、定型文の一元性、明示入力と簡易入力の整合、版・サイズ・応答喪失時の互換性、全表示の突合、停止・照会・個人情報の保護を追加で見る。"
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00019"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00019/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
exit: "Phase C は同じ SHA の全検査成功、机上照合、合否担当の全範囲合格、追加担当の P0/P1 解消または証拠による反論がそろって合格。審査記録は全合格まで .workbench/review-records/iss-00019/report.md に蓄積し、Phase A の合格記録は今回の委任により直ちに正本 report.md にも追記する。Phase C 合格後は未反映分だけを一度追記する。PR と CI 合格を確認して統括から CTO へ引き渡す。担当はマージしない。実機はマージ後の別段。本人の最優先の指示で承認済みの範囲で、新しい世代で起動し、試しの依頼と購読の更新1回を見届ける。D-08 と既存の停止・撤収条件を守る。仕様・実装・審査中に実機操作なし。"
