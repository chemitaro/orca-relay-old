package spec

goal: "基点 262e9b55073a8a7590f13784d1d8c880eeb27698 から経路 b の不足分を追加する。合成の主試行、読取不能時の縮退、無応答対照、撤収までを同一版で示す。8dd60fa で完了した S-01〜13 を保ち、読取条件の改訂は S-14〜15 で反映する。972ea05 までの S-01〜15 を完了のまま残し、停止・所有・起動の境界を S-16〜20 で検証し直す。S-01〜20 の完了と担当を保ち、S-21〜23 は同じ最終品質ゲートのキャンペーン内で Phase C の修正として行う。Phase B は再開しない。"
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
	"S-15": {title: "読取ごとのタスクと共通枠を手順書で照合する", realizes: ["R-07","R-08","R-01","F-01"], status: "done", after: ["S-14"], session: "guide", text: "D-02・07・10、AC2・11・15。T-15 で docs/runbook-b-ja.md の仮制約と記録欄の不足を先に示し、承認表、上限、起動前設定、管理入力、段9、判定・撤収を S-14 に合わせる。npm run focus -- test/p0.test.ts と git diff --check、T-13・15 の机上照合で旧制限がなく全例を記録・判定できれば完了。"}
	"S-16": {title: "結び付けの途中でも解除を完了できる", realizes: ["R-10","R-06","R-03","F-04"], status: "done", after: ["S-15"], session: "impl", text: "D-11・AC16。T-16 の show 中の再現を先に失敗させ、attach の全復帰点と dispatch の停止判定をそろえる。npm run focus -- test/p0.test.ts test/drain.test.ts test/admin.test.ts で通常時に解除を反復でき、Bot 残存ゼロ、異常時に全口が閉じれば完了。"}
	"S-17": {title: "所有を確認できない台帳を変えない", realizes: ["R-10","R-01","R-06","F-04"], status: "done", after: ["S-16"], session: "impl", text: "D-12・AC17。T-17 の実ファイルによる WAL 再現を現行の検査付き Ledger で最初に失敗させる。両モードの新規確保・隔離複製・受理後の接続を分け、同じ再現を実用のファイル処理に通す。npm run focus -- test/drain.test.ts test/roundtrip.test.ts test/preflight.test.ts で拒否時の原本作用と一時物残存ゼロ、正規の隔離・撤収と失敗時の残存報告を確認して完了。"}
	"S-18": {title: "起動を予約した後の失効も拒否する", realizes: ["R-10","R-04","R-01","R-05","F-02"], status: "done", after: ["S-17"], session: "impl", text: "D-13・AC18。T-18 の予約内の購読失効を先に失敗させ、処理権の反例も固定してから run 直前の検査と20件目の扱いを実装。npm run focus -- test/automation-b.test.ts test/budget.test.ts test/delivery-b.test.ts test/p0.test.ts で不正な開始ゼロ、正当な最終枠の開始1回、再試行ゼロなら完了。"}
	"S-19": {title: "全経路で停止後の作用と所有確認前の変更を防ぐ", realizes: ["R-10","R-06","R-03","F-04"], status: "done", after: ["S-18"], session: "impl", text: "D-11〜13・AC16〜19。T-19 で実装後の入口・復帰点・例外・終了処理を一覧と突合する。漏れは先に反例を試験にして同種の経路も修正する。npm run focus -- test/p0.test.ts test/bridge.test.ts test/tunnel.test.ts test/subscription-b.test.ts test/delivery-b.test.ts test/drain.test.ts test/roundtrip.test.ts test/admin.test.ts と npm test を実施。全行に試験名と結果又は作用不能の根拠を記録し、未確認・復活・誤消去ゼロで完了。"}
	"S-20": {title: "停止競合と台帳拒否時の撤収を手順書で区別する", realizes: ["R-10","R-07","R-06","F-04"], status: "done", after: ["S-19"], session: "guide", text: "D-10〜13・AC11・19。T-20 の対照で不足を先に示し、docs/runbook-b-ja.md の段8・11と上限・残存欄を更新する。npm run focus -- test/p0.test.ts test/drain.test.ts と git diff --check、T-13・20 の机上照合で模擬結果と処置が全行一致すれば完了。"}
	"S-21": {title: "B09　通知許可・同期の判定間で打ち切っても解除を受ける", realizes: ["R-10","R-06","R-03","F-04"], status: "todo", after: ["S-20"], session: "impl", text: "Phase C。D-11・AC16・19。T-21 で二つの経路がそれぞれ通常打切りで stop になる失敗を先に記録し、照合前の打切りと実際の照合失敗を区別する。npm run focus -- test/p0.test.ts test/budget.test.ts test/delivery-b.test.ts で通常時の解除反復、緊急時の全閉鎖、予約と送出の既存境界を確認して完了。"}
	"S-22": {title: "B10　旧モードの全経路で削除をやめて残存を報告する", realizes: ["R-11","R-10","F-04"], status: "todo", after: ["S-21"], session: "impl", text: "Phase C。D-12・14、AC17・20・21。T-22 の異常終了後初回 inspect で削除呼出しが起きる失敗を先に記録。旧 --enable も先に失敗させ、両者の削除経路と removed 表示を撤去し一覧へ置き換える。旧削除成功を期待する試験も同じ入力で削除ゼロと報告を検証する。npm run focus -- test/roundtrip.test.ts test/drain.test.ts test/admin.test.ts で全経路の記録、報告と現物の一致、経路 b の撤収の正例・拒否例の維持を確認して完了。"}
	"S-23": {title: "旧モードの手順書で一覧から手作業の撤収を判断する", realizes: ["R-11","F-04"], status: "todo", after: ["S-22"], session: "guide", text: "Phase C。D-14・AC21。T-23 で docs/runbook-ja.md の旧記載との不一致を先に記録し、起動前の用意（A案）と撤収の関係、管理入力と出力例、手で消す条件と保全の判定表を直す。npm run focus -- test/roundtrip.test.ts test/drain.test.ts test/admin.test.ts と git diff --check、T-23 の机上照合で模擬結果と手順が全行一致すれば完了。"}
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
	"T-16": {title: "発見・arm・購読後、模擬 show 内で drain して attach を拒否。phase=drain、Bot 閉鎖、Dot の同一解除2回は {}、別解除と業務は拒否。show と Bot listen の成功・例外それぞれで管理 drain・打切り時計・HTTP 解除を挟み、遅延ポートと run ゼロ。稼働時の照合失敗・緊急停止・最終期限は stop。", verifies: ["R-10","R-06","R-03","F-04"]}
	"T-17": {title: "別 DB の WAL モードで確定直後・切断前の本体と WAL・SHM を別名一式にコピーして検査し、拒否前後で4名の存在・識別子・モード・全バイト一致。副ファイル欠落・単独・journal、別設定、生存・不明 PID、指紋違い、複製中の差替え、照会・清掃失敗も注入し原本 SQLite open ゼロ。正規の本体単独と WAL 込みは隔離・jobs・notices・確認後の withdraw を照合する。", verifies: ["R-10","R-01","R-06","F-04"]}
	"T-18": {title: "予約の入口では許可、コールバック直前で購読を失効させ run ゼロ。別々に処理期限ちょうど・claim 取消・世代変更・固定先変更・drain を注入。成果の期限後の取得と起動も区別。held・受付なし・再 dispatch ゼロ。実際の budget と接続し19→20の有効な run と POST は各別試行で1回、失効時と21件目は0回。再入、例外、応答保留中も枠を戻さない。", verifies: ["R-10","R-04","R-01","R-05","F-02"]}
	"T-19": {title: "D-11・12 の全行を入口から照合。保留可能な模擬先と仮想時計で HTTP 本文・応答、購読開始・更新、DNS・TLS、challenge・通知、再送待ち、show・run、管理中の通常停止と異常停止を対比。遅い成功・失敗とも再有効化・後続送出なし。両形式の起動・inspect・初期化失敗・閉鎖・削除で原本の変更時点を記録。旧形式から b への誤操作も拒否。", verifies: ["R-10","R-06","R-03","F-04"]}
	"T-20": {title: "通常終了中の attach 拒否から解除・stop、異常時の外部照合、失効した予約と20件目、inspect の排他・複製・所有拒否・一時物残存・自動削除禁止・正規の撤収を、模擬の入力と結果で担当、判定、処置まで照合。", verifies: ["R-10","R-07","R-06","F-04"]}
	"T-21": {title: "permitNotification と sync で別々に先の判定を active、automation.ts current の再判定を通常打切りちょうどにする。仮想時計で壁・単調の両方、通知では予約前と予約内も検査。独立した停止理由がなければ書込・再送ゼロ、held、Bot 閉鎖、drain、認証済み同一解除2回は {}、別解除・業務は拒否。実際の添付不一致（一時的な差替えを含む）・最終期限・上限は stop を維持。正常な20件目も T-18 で対照。", verifies: ["R-10","R-06","R-03","F-04"]}
	"T-22": {
		title: "旧 --enable・--inspect の削除呼出しゼロと残存一覧"
		verifies: ["R-11","R-10","F-04"]
		text: """
			- 合成の実ファイルと実用の組立を共用する。異常終了を模して起動時の関数・識別子を引き継がず、元 PID の終了を注入し、初回 inspect → jobs・notices → withdraw(true) を通す。formal.json の後発・置換、credentials の置換を独立に再現する。同一ファイルの更新・不在、正規一式、未知の項目、再検査、停止後の同一プロセスも対照にする。
			- main・manage、runtime.ts launch・inspect の入口から正常停止、自動停止、確認不足、処理中、EOF・シグナル、例外、初期化中断、所有拒否まで経路と試験名を対応付ける。実用のファイル操作境界を通し、同期・非同期の unlink・rm・上書き rename 等の対象を試行時に記録し、管理者の全ファイルに対する呼出し0を各経路で明示的に assert。境界の迂回がないことも照合し、経路 b の正規の撤収で記録できることを確認。試験の準備・後片付けは計数外。残存の有無だけで代用しない。
			- D-12 の検査成功・拒否・清掃失敗で一時物の清掃先は今回作った複製と専用一時ディレクトリに限定し、既存の同名接頭辞の領域は不変。T-17 の拒否時は原本 SQLite open 0、本体・WAL・SHM・journal の有無・識別子・権限・全バイト一致。受理後は隔離を確認し SQLite の close 前後を分けて記録する。
			- 実際の管理入出力を模擬ストリームで照合。旧入口で removed なし、拒否は denied、一覧は閉鎖後の直下と一対一で全件に相対パスと理由あり。リンク・制御文字・不明な項目、所有拒否、列挙不能、withdraw なしの検査終了も含め D-14 の出力先・不完全の表示・内容漏えいゼロを確認。経路 b は従来の確認後のみ削除できる。
			"""
	}
	"T-23": {title: "旧手順書の第3〜7節を T-22 の正常・異常終了、正式回答用ファイルの用意・更新・後発・置換、資格の差替え、拒否・未確認・残存の例で改訂前後に突合。自動削除の約束を残さず、相対パス・理由ごとの手作業、失効確認、保全、担当・期限、完了判定を照合。実操作ゼロ。", verifies: ["R-11","F-04"]}
}
verification: """
	.node-version の Node で npm ci --ignore-scripts 後、各 S と同番号の T を一例ずつ先に実行し、意図した失敗→最小実装→同じ検査の成功→整理を記録。未収集や環境不備は失敗の証拠にしない。各手順の指定コマンド、影響する既存検査、npm run lint と npm run typecheck が通り、対応する条件がそろえば完了。文書は対照表の不足から始める。試験は test/focus.sh・test/guard.ts の遮断を維持し、合成ファイルは .workbench/tests 配下だけで作成し消す。リンク等を作れない場合は境界を注入し実ファイル検査もコードで照合する。外部操作は手順書にしか書かず実行しない。
	S-16〜19 でファイル又はシンボルの移動・改名が必要な場合は、共通 skill semantic-refactoring（sem-refactor）を使う。T-17・19 は実用のファイル操作を共用し、Git 外の専用ディレクトリ確認や PID 判定等、遮断下で実行できない境界だけを注入する。実際のファイル識別子と WAL を使い、外部差替えは注入した変更以外に作用がないことを比較する。D-14 で確定した旧モード以外に撤収方式の変更が必要なら、特に経路 b の D-09〜13 は変えずに止め、根拠と選択肢を統括に ask で返す。
	"""
// ## モデルと推論
execution: sessions: {
	spec: {task: "Phase A 仕様作成・改訂のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-17 統括による起動値と方針 §2。"}
	impl: {task: "Phase B S-01〜12、改訂後 S-14、追補 S-16〜19、Phase C 修正 S-21〜22", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "方針 §2。テストで確認するバックエンド・合成 Git・統合試験。"}
	guide: {task: "Phase B S-13、改訂後 S-15、追補 S-20、Phase C 修正 S-23", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "方針 §2。日本語の運用手順書。"}
}
reviewers: {
	basis: "方針 §2。改訂分は統括指定の担当名と起動値を再利用し、完了済みの割当は保つ。19手順の codex が主実装。Phase C 担当は codex gpt-6.3-astra / medium。"
	spec_and_final: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon。推論指定なし。毎回通常の追加担当と別に並行。"}
}
// ## 関門
gates: {
	checkpoints: "S-01〜23 はすべてなし。旧 withdraw の互換性変更は同一キャンペーンの回復時に手順書と合わせて審査する。"
	scope: "仕様3文書の spec-review と基点 262e9b55073a8a7590f13784d1d8c880eeb27698 から S-23 完了までの全差分の最終品質ゲートを review-run で行う。旧キャンペーンは終了済み。現キャンペーンは通常2回と外部分析が終了し、回復1回が未消費。改訂仕様の合格版を固定して B09・B10 と関連経路を修正し、回復1回だけで全範囲を再審査する。未解決なら統括へ戻す。合否担当の合格、追加担当の P0/P1 全件の修正または根拠付き反論、最終版と同一 SHA の全検査成功を要する。"
	perspectives: ["functional-correctness","requirements-closure","test-adequacy","専用接続と宛先、秘密、試験枠の競合、主体と版の証明、停止後の配達と撤収","D-11・12 の一覧の網羅性、所有拒否時の原本不変と予約内の権限再検査","判定間の通常打切り、旧モード全経路の削除呼出しゼロ・残存報告・手順書と経路 b の撤収の分離"]
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00010"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00010/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
rollback: "失敗した試験を止め、模擬先と試験専用ファイルを片付ける。既存モードへ自動切替せず、実証を保留し、原因を修正して同じ試験を再実行する。"
exit: "各手順の先行失敗・成功、版、全単体・結合の件数（失敗・省略ゼロ）、照合表、残存と未判定を記録する。PR の CI 合格を確認し統括へ渡す。マージは上位担当。実証の承認と実測は iss-00006 に残す。"
