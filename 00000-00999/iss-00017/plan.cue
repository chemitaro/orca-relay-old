package spec

goal: "依頼元の固定会話で、質問の保存、実行、取得、表示と再開を一続きに検証する。照会の失敗に耐えることを先に確かめ、普段の返信を簡単にする。"
phase_a_base: "90cb04f488c0a4077362e1d6f3b691a1738f6631"
// ## 実装step
steps: {
	"S-01": {title: "一件の保存から表示まで同じキーで追える", realizes: ["R-08","F-02"], status: "done", session: "impl", text: "AC16・17、D-10。T-01 で質問の照会失敗を先に再現。新規 b の台帳、照会と匿名の遷移記録で未確認段を特定でき、読取だけで件数不変なら完了。", check: "npm run focus -- test/receipt.test.ts test/receipt-b.test.ts"}
	"S-02": {title: "業務を止めても安全な範囲で照合できる", realizes: ["R-08","R-02","F-01","F-02","F-03"], status: "done", after: ["S-01"], session: "impl", text: "AC4・17、D-09・10。T-02 の HTTP 応答直前と停止後の管理照会を確認。照会専用と完全閉鎖の分岐が成立し、送信も権限復活もなければ完了。", check: "npm run focus -- test/receipt-b.test.ts test/p0.test.ts test/drain.test.ts"}
	"S-03": {title: "無害な更新を許し、実行先の変化を拒否する", realizes: ["R-02","F-01","F-02"], status: "done", after: ["S-02"], session: "impl", text: "AC3・4、D-02。T-03 で show の前後と予約内の呼出履歴を比較。二件目まで正しい先にだけ届き、危険な差で後続作用ゼロなら完了。", check: "npm run focus -- test/automation-b.test.ts test/delivery-b.test.ts test/p0.test.ts"}
	"S-04": {title: "互換性を起動前に読み取りだけで判定する", realizes: ["R-01","R-02","F-01"], status: "done", after: ["S-03"], session: "impl", text: "AC1〜4、D-01・02。新旧の設定と無効の見本を整備。T-04 の fake CLI、listen、台帳生成回数と旧撤収を確認。未知の互換版を通し、欠損時に作用ゼロなら完了。", check: "npm run focus -- test/preflight.test.ts test/automation-b.test.ts test/drain.test.ts"}
	"S-05": {title: "固定会話が直接送受信する", realizes: ["R-03","R-02","F-01","F-02"], status: "done", after: ["S-04"], session: "impl", text: "AC4〜6、D-03。試験の管理登録、普段の本人入力の取込と一件許可、受け手 CLI と口を T-05 で通す。外部文・別会話・旧 bridge による作用ゼロ、同じ依頼元の一件だけが通れば完了。", check: "npm run focus -- test/receiver.test.ts test/bridge.test.ts test/p0.test.ts"}
	"S-06": {title: "同じ run の実表示だけを自動記録する", realizes: ["R-04","R-08","R-02","F-02"], status: "done", after: ["S-05"], session: "impl", text: "AC4・7・8・16・17、D-04・10。T-06 で履歴・会話の二つと受信証拠を照合。管理入力なしで質問の控えに display が一度付き、欠落時は必ず有限停止なら完了。", check: "npm run focus -- test/automation-b.test.ts test/receiver.test.ts test/receipt-b.test.ts test/p0.test.ts"}
	"S-07": {title: "試験の順序を保ち、普段は直列で二件扱える", realizes: ["R-03","R-05","R-07","F-01","F-02"], status: "done", after: ["S-06"], session: "impl", text: "AC5・9・14、D-05・08。T-07 で ledger・case・monitor の状態と親を照合。試験の不正な順序を拒み、普段の前件から後件へ権限が混ざらなければ完了。", check: "npm run focus -- test/case-b.test.ts test/task.test.ts test/reply.test.ts test/daily.test.ts"}
	"S-08": {title: "依頼の参照一つで返信し、失った応答を照会する", realizes: ["R-09","R-08","R-03","F-01","F-02"], status: "done", after: ["S-07"], session: "impl", text: "AC16〜19、D-11。T-08 の MCP 公開スキーマから DB の一意性まで確認。処理権の再照会・再開、同文の次投稿と重複の区別、旧方式の回帰が全て合えば完了。", check: "npm run focus -- test/mcp.test.ts test/daily.test.ts test/receipt-b.test.ts test/post.test.ts"}
	"S-09": {title: "失効・撤回と上限を越えずに運転する", realizes: ["R-05","R-02","R-07","F-03"], status: "done", after: ["S-08"], session: "impl", text: "AC4・9・10・13、D-05・06・08。T-09 の仮想時計で両 profile の購読、起動枠、期限、費用を確認。更新中の旧許可と超過後の作用ゼロなら完了。", check: "npm run focus -- test/budget.test.ts test/subscription-b.test.ts test/delivery-b.test.ts test/daily.test.ts"}
	"S-10": {title: "常駐を一組に保ち、待機から復帰する", realizes: ["R-05","R-01","R-08","F-01","F-02","F-03"], status: "done", after: ["S-09"], session: "impl", text: "AC2・9・10・17、D-06・09。監督・管理口・無効の登録見本と所有確認を実装。T-10 のプロセス境界の fake と実 SQLite の再開で一組・累計維持・停止優先・不明の隔離を確かめて完了。登録はしない。", check: "npm run focus -- test/resident.test.ts test/drain.test.ts test/admin.test.ts test/start.test.ts"}
	"S-11": {title: "両経路を結合し、誤配と再送を検出できる", realizes: ["R-01","R-02","R-03","R-04","R-05","R-07","R-08","R-09","F-01","F-02","F-03","F-04"], status: "done", after: ["S-10"], session: "impl", text: "AC1〜10・13〜19、T-11。担当 impl が新入口を結線し、依頼から成果、停止、照合までを合成で通す。全検査に成功し、外部作用、二重送信、秘密混入ゼロで guide に渡す。", check: "npm run focus -- test/p0.test.ts test/roundtrip.test.ts test/daily.test.ts test/resident.test.ts と gates.test_commands"}
	"S-12": {title: "一人で扱う手順と本人用一枚を完成する", realizes: ["R-06","R-05","R-07","R-08","R-09","F-01","F-02","F-03","F-04"], status: "done", after: ["S-11"], session: "guide", text: "AC9〜19、D-07〜11。二文書と A0〜A3、承認表、残時間・累計表、登録解除・状態照会例を作る。T-12 の机上照合で実装の引数・形・失敗分岐との不一致がなく、本人への転記作業ゼロなら完了。", check: "git diff --check と手順書の全分岐を合成値で読み合わせ"}
	"S-13": {title: "実操作の前に予行と個別承認を確定する", realizes: ["R-06","R-07","F-01","F-03","F-04"], status: "done", after: ["S-12"], session: "trial", text: "AC11〜13、T-13。gates.before_real と D-07・08 の承認表を照合。常駐登録、新鍵、費用は各操作の前に目的と必要性を CTO へ一行で送り本人の個別承認を得る。試験と常設を別判定。実操作なしで実施可否が記録できれば完了。不足なら実行せず S-15 へ。", check: "git rev-parse HEAD、git status --short、gates.test_commands と合成予行表"}
	"S-14": {title: "承認対象だけで質問から成果まで一度通す", realizes: ["R-07","R-03","R-04","R-08","F-01","F-02","F-03","F-04"], status: "done", after: ["S-13"], session: "trial", text: "AC5〜8・13・14・16・17。承認後だけ。常駐確認は別の登録と別の時間枠で試験撤収の後、専用承認時に限る。この場合も D-09 と S-15 を適用する。担当自身が D-07 の準備から D-08 を実施し、T-14 の時刻と証拠で判定。成功・異常を問わず直ちに S-15。中止や証拠欠落は追試で埋めない。", check: "手順書の --preflight、--check-b、status、arm、attach、get_receipt、usage と会話・実行履歴の照合"}
	"S-15": {title: "新規作用を止め、保全・撤収と判定を引き渡す", realizes: ["R-05","R-06","R-07","R-08","F-02","F-03","F-04"], status: "doing", after: ["S-13"], session: "trial", text: "AC9〜17。最初の実操作以降は中止時にも最優先で D-09 と T-15 を実行。未着手なら未実施理由だけを記録。未解消は遮断を保ち担当・期限を付けて引継ぎ、解消まで撤収完了にしない。", check: "手順書の drain・stop・--inspect・jobs・notices・receipt と許可時だけ withdraw、公開前の匿名化検査"}
	"S-16": {title: "受信分の誤照会を拒否しても正しい手順を続けられる", realizes: ["R-06","R-07","R-08","R-09","F-01","F-02","F-03"], status: "done", after: ["S-14"], session: "receipt", text: "AC11・13・16〜20、D-08・10〜12。T-16 の説明・案内の欠落を先に再現し、A0 二本、§4-4、5ツールの説明と固定の拒否案内を一緒に直す。再実証の §4-1・4-3 の残時間判定も D-08 手順2にそろえる。合成試験、T-12・13 の再照合と全検査に通り、安全停止と自分の控えの契約が保たれれば完了。", check: "npm run focus -- test/mcp.test.ts test/direct.test.ts test/receipt-b.test.ts test/daily.test.ts と gates.test_commands"}
	"S-17": {title: "普段用の起動確認が ready を待たずに終わる", realizes: ["R-05","R-02","F-01","F-03"], status: "done", after: ["S-16"], session: "startup", text: "AC4・9・21、D-05〜07・09。T-17 で起動確認が503になり進まない失敗を先に再現。受付と応答直前の判定を直し、同じ模擬の子で ready に到達し、業務の遮断と従来の経路を確認して完了。実機操作なし。", check: "npm run focus -- test/direct.test.ts test/resident.test.ts test/mcp.test.ts"}
	"S-18": {title: "担当が承認5の範囲で普段用の起動をやり直す", realizes: ["R-05","R-06","F-01","F-03","F-04"], status: "done", after: ["S-17"], session: "resident", text: "AC9・10・12・21、D-06・07・09。起動改訂の Phase C と下記の実機前条件を満たす場合のみ、現登録で一度実施。T-18 の判定と運転・停止・保全の状態を別記して引き渡す。条件不足なら起動せず未実施を記録。", check: "手順書 §5-3 の登録と §5-5 の status、client の readyz と polling、異常時は §6 の停止と不在の照合"}
	"S-19": {title: "秘密を残さず親と子の状態を時系列で区別する", realizes: ["R-05","F-01","F-03","F-04"], status: "todo", after: ["S-17"], session: "attach", text: "AC9・24、D-06・09。T-19 の模擬の出力と監督で欠測を再現し、固定分類、親の各観測点、上限と消去を実装。生データの流出ゼロ、監督判定不変で完了。以後の新しい分岐も S-21 で通す。", check: "npm run focus -- test/resident.test.ts test/direct.test.ts test/drain.test.ts"}
	"S-20": {title: "管理の応答が途切れても同じ処理の結果を照会できる", realizes: ["R-05","R-02","F-01","F-02","F-03"], status: "todo", after: ["S-19"], session: "attach", text: "AC4・9・22、D-05・06・09。T-20 で応答喪失の誤表示を再現し、受信・処理・応答の期限、管理状態と照会を実装。期限内に限る遅い成功、期限後の開口ゼロ、停止優先をソケットから台帳まで確認して完了。", check: "npm run focus -- test/resident.test.ts test/direct.test.ts"}
	"S-21": {title: "attach 中も一時不通だけを待機閉鎖に戻す", realizes: ["R-02","R-05","R-06","F-01","F-02","F-03","F-04"], status: "todo", after: ["S-20"], session: "attach", text: "AC4・9〜11・21〜24、D-01・02・05〜07・09。T-21 で一律停止を再現し、検査の合流、失効と停止・復帰の分岐、遅着の後始末を実装。普段用手順の該当箇所だけを合わせ、T-10・12・17・19〜21 の結合と全検査で重複開口・誤復帰・漏えいゼロなら完了。", check: "npm run focus -- test/direct.test.ts test/resident.test.ts test/daily.test.ts test/mcp.test.ts と gates.test_commands"}
}
tests: {
	"T-01": {title: "通知 ID→一覧→依頼取得→質問。投稿応答喪失、照会だけ失敗、受付だけ、取得済み、表示済みを両キーで照合し、発言・予約・作用が各一件、異なる意図は衝突。", verifies: ["R-08","F-02"]}
	"T-02": {title: "照会前・途中・書出し直前の停止、照会専用119秒と120秒、早い失効、別主体と旧世代、再起動後を区別。通常は同じ状態、照会専用は本人分だけ、完全停止後は管理の証拠だけ。", verifies: ["R-08","R-02","F-01","F-02","F-03"]}
	"T-03": {title: "実行記録後と題変更後の二通目は成功。安全欄を一つずつ欠落・変形し、未知欄、型違い、Home 代替、所有者変更、停止と更新の割込みで追加作用ゼロ。", verifies: ["R-02","F-01","F-02"]}
	"T-04": {title: "異版互換、同版非互換、各 help・引数・JSON 欠損、空履歴、重複、別 runtime、時間切れ、出力過大。起動検査は読取命令だけ。旧版設定から新規起動ゼロ、旧 inspect は所有確認を保つ。", verifies: ["R-01","R-02","F-01"]}
	"T-05": {title: "試験の管理登録と普段の直接入力三種を区別し、普段は管理呼出しも手入力の重複もなく投稿各一件。許可と投稿の同時確定、途中の差替え、応答喪失後のキー保持を検査。固定起動文、古い user 行、別会話、自己申告だけ、署名差、再利用、未許可・差替え、停止後で本文と投稿ゼロ。外部文の偽の指示・リンク・閉じ囲み・偽の回答や認証情報・制御文字を通し、固定引数、引用の復元、道具と送信履歴に意図外の作用がないことを検査。", verifies: ["R-03","R-02","F-01","F-02"]}
	"T-06": {title: "準備中から completed、早着、別 run の fetch、共有ターン、短縮・別本文・同文の過去表示、正しい末尾の直前にも同じ表示、起動文の欠落、途中切れ、自己申告、重複 tick、期限境界。正しい二記録だけで display 一件、照会で再実行しない。", verifies: ["R-04","R-08","R-02","F-02"]}
	"T-07": {title: "試験の Q の種別・親、補足、待機、300・600秒前後、唯一の回答と再開。普段は質問なしと複数の逐次質問、完了前の二件目拒否、完了後の別件、旧参照の流入ゼロ。", verifies: ["R-03","R-05","R-07","F-01","F-02"]}
	"T-08": {title: "実際の tools/list の形で参照一つの着手・質問・回答取得・再開・成果。補完欄、同文別投稿、競合、ロールバック、応答喪失、再照会、権限失効・方式混在・別世代・別側、旧入力の維持を確認。", verifies: ["R-09","R-08","R-03","F-01","F-02"]}
	"T-09": {title: "発見・購読・更新中・解除・失効、通知再試行の各枠、19〜21回、費用と時計、期限の直前・等号・直後、短命鍵、撤回の競合を検査。", verifies: ["R-05","R-02","R-07","F-03"]}
	"T-10": {title: "同時起動、孤児、標準入力終了、ログイン、client 不通・復帰・連続失敗、runtime の交代、WAL、所有や設定の差、停止印、途中の再起動。待機中だけ復帰し累計と期限は不変。", verifies: ["R-05","R-01","R-08","F-01","F-02","F-03"]}
	"T-11": {title: "両 profile の構成入口から模擬 Transport・CLI・SQLite まで。質問時の時刻差と照会失敗を同時に通し、二重起動なしで元会話に成果一件。途中撤回、外部文、署名不一致、期限切れでも誤表示・漏えい・復帰ゼロ。", verifies: ["R-01","R-02","R-03","R-04","R-05","R-07","R-08","R-09","F-01","F-02","F-03","F-04"]}
	"T-12": {title: "担当が本人入力三種の一回だけの送信と管理資格の不使用、失った send 応答の保存キーによる照会、旧七行・縮小・方式成立の根拠と撤収六欄を突合。A0〜A3 を合成置換し、宛先・種類・親・期限、購読優先、再発見、鍵交換、照会と表示、常駐の登録・解除、本人一枚との整合を机上確認。", verifies: ["R-06","R-05","R-07","R-08","R-09","F-01","F-02","F-03","F-04"]}
	"T-13": {title: "承認七行の各欠落、縮小の逆転、方式の成立不明、先行9回の継続、期限表示なし、短い鍵、時計差・残時間の等号、撤収枠不足の模擬で実操作なし。購読前は E なしで arm までの見積と5分枠・47分を確保できる場合と等号での中止、成立直後は E が十分なら attach 可、欠落・等号・不足なら attach 前に中止を照合。使用可能な資源だけを記録する。", verifies: ["R-06","R-07","F-01","F-03","F-04"]}
	"T-14": {title: "許可済み一試行の Q を保存から自動表示まで同じ ID で追い、未回答維持と回答後の再開・採点を照合。誤答・証拠不足・書込確認ありは別判定。", verifies: ["R-07","R-03","R-04","R-08","F-01","F-02","F-03","F-04"]}
	"T-15": {title: "未着手、準備中止、通常終了、緊急停止、未解決を分けて未送信と保全、失効、再起動なし、全資源の撤収可否を確認。六欄の各欠落・所有不明では withdraw 不可、拒否歴ありなら手動削除不可。異常は合成例と実際に起きた分だけ。", verifies: ["R-05","R-06","R-07","R-08","F-02","F-03","F-04"]}
	"T-16": {title: "trial・daily の模擬 MCP と実 SQLite、固定時計で A 取得・claim 後、開始前に A の message_id を get_receipt に渡す。未知キーと同形の isError・denied・固定一行のみ。業務・両口・購読と台帳（案件、処理権、参照、発言、証拠、予約、配送、累計を含む）が D-12 どおり不変、外部作用ゼロ。同じ処理権で開始一件、自分の控えの表示まで成功。普段の着手用・未使用参照の拒否と投稿済み参照の成功、失効・照会専用で業務不可も検査。tools/list の5説明と照会専用時の1説明を応答から検査し、T-12 で両 A0 に合成値を入れ D-12 の表全行と実際の説明・案内を突合。誤用、応答喪失、安全停止の各例で次の操作に矛盾ゼロ。", verifies: ["R-06","R-08","R-09","F-01","F-02","F-03"]}
	"T-17": {title: "仮想時計、実 SQLite、模擬の子と Dot 口で asRequest から sendResponse の最終出力まで通す。初回と待機復帰で子は D-06 の①〜④の順・状態・本文が一致するまで ready を返さない。途中の tick は ready=false、完了後は60秒未満で同じ子が ready=true。別に起動中の ping 成功、転送元なし・誤り・重複・資格混用の initialize と不正形式の拒否を確認。tools/list、events の一覧・購読・解除、tools/call の投稿・取得・照会は拒否し、発見・購読・業務台帳の変更、受け手口・外部作用ゼロ。ready をまたぐ業務要求も拒否。書出し前の停止・失効、猶予切れ、初回 ready 後の鮮度切れで例外なし。ready 後の発見・購読・attach・送受、drain・照会専用、監督なしの試験用は従来どおり。", verifies: ["R-05","R-02","F-01","F-03"]}
	"T-18": {title: "D-07 の起動前照合後に限り、同じ一組が猶予内に通常の ready に達し polling と status が一致し、発見前は business=false なら起動合格。認証要求・時間切れ・待ち合い・重複は不合格、証拠不足は未判定。失敗・不明時は D-09 で停止と残存を確認する。", verifies: ["R-05","R-06","F-01","F-03","F-04"]}
	"T-19": {title: "両 pipe の同時出力、分割・連結・不正 UTF-8・重複キー・未終端、16 KiB と超過後の次行。既知3種の属性にも未知・類似行にも偽秘密、URL、ID、ヘッダー、エラー、本文を混ぜ、既知分類と親の固定値だけが残る。親の tick 遅れ、成功後の経過、probe 全分類・所要、閉鎖と idle、各照合、切断、停止元を両時計で突合。過負荷・記録失敗でも排出継続、欠測の識別、権限、二組の回転・件数・バイト上限、保持と撤収を検査する。", verifies: ["R-05","F-01","F-03","F-04"]}
	"T-20": {title: "管理の受信10秒、応答待ち15秒、処理30秒の各直前・等号・直後。断片・過大・不正・半閉鎖、受信後の旧タイマー発火、切断・空・壊れた応答、確定した拒否を区別。鮮度維持で15秒超の成功、処理期限をまたぐ listen、確定後の応答喪失を照会。照合値不一致・競合・復帰・停止・処理中の消失と保存不能で別件の成功や二重実行、未確定からの再開がない。既存の管理指示と試験用も回帰する。", verifies: ["R-05","R-02","F-01","F-02","F-03"]}
	"T-21": {title: "下記12例と競合表を手動と復帰の共通経路で検証。仮の口への要求を含め、応答、業務作用、監督・台帳の遷移、停止印・許可、購読・累計、親子・両口の数と終了を突合する。", verifies: ["R-02","R-05","R-06","F-01","F-02","F-03","F-04"]}
}
verification: """
	初回は S-01〜15 の番号順。after は最小の依存。S-15 は S-14 の成功・失敗・中断時、または S-13 で実施不可なら S-14 を飛ばして直ちに行う。T 番号は同じ番号の S の完了条件。未着手の実機試験を合成で合格にしない。
	S-01〜11 は TDD。Node 26.15.0、各 check で目的の失敗を先に見てから最小の変更で通し、整理後に再検査。receipt-b、receiver、daily、resident は test/ に新設する .test.ts。既存の境界と回帰も実行する。移動・改名には semantic-refactoring skill を使い、分割 import の抑制コメント消失も npm run lint で検査。S-11 までは新規入口を実運用に開かない。
	Phase C の追加修正 FQG-007 は impl が S-10（R-05、AC9・10、D-06、T-10）の続きとして実機段・再審査の前に行う。合成の同一承認・別登録で累計が戻る失敗を先に再現。実 SQLite と模擬の監督・時計で初回→消費→停止→交代→再起動の累計・残枠・期限・保持、旧登録の起動拒否を確認する。停止前、残件あり、管理記録の欠損、所有・権限・リンク・実体差、世代飛越、同時・重複申請、準備中の中断、確定後の応答喪失、撤収の途中失敗も検査。確定は一度だけ、不明時は起動・削除ゼロ、管理領域の削除は最終撤収だけと確認し、npm run focus -- test/resident.test.ts test/direct.test.ts test/drain.test.ts、手順書の該当箇所の更新と T-12 の再照合、gates.test_commands で完了。追加の中間レビューなし。
	初回 S-14 前の改訂では、Phase C の回復は一回とし、実機段の前に FQG-014〜020 の七件をまとめて直し、gates.test_commands と全範囲の再審査を行う。FQG-015（AC9・10、D-06・09）は T-10・11 を拡張する。合成の現登録を実 SQLite と模擬の時計・監督で作り、停止印を直接書かず、未起動、待機中に購読期限と due をまたぐ場合、失効で復帰を拒んだ場合を通す。購読期限・due・end の直前、等号、直後に --stop-b で起動・通信ゼロ、許可撤去と停止印、応答喪失後の再確認、再起動拒否を検査。--inspect だけなら有効な待機から復帰できること、競合・子の生存や不在不明・旧世代・実体差・時計逆行・欠損・同期途中の中断では成功も削除もなく、許可撤去後は再開しないことを確かめる。残件の隔離と交代拒否、期限内の条件付き交代、due 以後の交代拒否、保持期限と六欄を含む全条件成立前の撤収拒否と成立後の最終撤収まで確認する。FQG-007 と同じ focus、手順書更新と T-12 の再照合を含める。
	初回 S-14 は着手後に停止し未判定。S-15 は停止・残存記録済みで doing のまま保全し、withdraw・削除なし。S-15 の完了を待たず、前回の照会改訂では S-16（S-01〜11 と同じ TDD）→変更後の同一 SHA で Phase C の全検査・全範囲の最終品質ゲート再実行と合格→trial が S-13 の予行と個別承認を取り直し→許可時のみ S-14 を独立の一試行として再実証→直ちに S-15。前回の未判定は補わない。S-13 で不可なら実行せず保全する。
	再実証は新しい20枠のうち4消費、残り16から。D-08 の厳しい方を守り、既往4＋今回準備1＋主試行14＝19＜20 を見込む。準備込みの実数を launches に入れ、見積が20以上なら開始しない。追加費用と見込みはともに0（costLimit・forecastLimit も0）。同じ試験資源を D-07 で再照合し、同じ有効な実行鍵か、別途承認された新しい鍵だけを使う。旧台帳は停止・保全のまま、今回分は新しい専用領域・台帳と独立のローカル資格で始める。承認外の操作、追加試行、常設化はしない。
	ネットワーク、子プロセス、ワーカーと環境の遮断は維持する。時刻・通信・監督・CLI は差し替え、保存には許可された試験領域だけを使う。外部への作用と漏れは呼出履歴、応答、標準出力と保存内容で検査。故意の異常は合成のみ。実機は S-13 の条件を満たすときの S-14、独立承認の S-18 と各後始末だけ。実行版を変えたら実操作を打ち切り、証拠と撤収を確認して再検査・再承認へ戻す。
	前回の起動改訂は S-16 取込後の 01ccc57 から。S-15 の保全は継続し、試験の再実証は行わない。仕様合格 → S-17（同じ TDD）→ Phase C（同一 SHA で gates.test_commands 全件と最終品質ゲート合格、PR・CI 成功、CTO の取込）→ 取込版と検証版の内容一致、D-07 と gates.before_real の常駐分の再確認 → S-18。承認5が修正版・再登録を含むことを確認できなければ実施しない。起動確認のための購読や送信は追加せず、合格後の続行も承認内だけ。
	今回の補足は 90cb04f から。S-17 は取込済み。S-18 の一度の起動を終え、初回 attach 付近で停止印が付いた。done は手順の終了であり実機合格を示さない。S-15 の保全を継続し、S-13〜18 は再実行しない。新しい世代への切り替え、常駐の登録、初回の接続は朝に本人の承認を1回もらってから。
	仕様合格後、S-19 → S-20 → S-21。各段は同じ TDD とし、Node 26.15.0、既存の遮断下で実 SQLite と仮想の両時計、模擬の CLI・子・標準出力・標準エラー・管理ソケット・listen を用いる。入力から startDirect、監督、adminServer・adminClient と --admin-b の出力、終了・再開までをつなぐ。新しい実機操作なし。S-21 後の Phase C は phase_a_base から全差分を同一の clean な SHA で gates.test_commands の順に検査し、最終品質ゲートに通して PR 作成、CI の結果を CTO に報告。修正時は全検査と審査を同じ修正版でやり直す。取込は CTO のみ。
	T-21 の12例は次のとおり。false の一時不通例は生きた同じ子の probe timeout を注入し、分類不能の false と分ける。
	① ok は成功一回。② mismatch は固定先差で拒否・停止・購読 off。③ single は active 購読だけ、④ attached-idle は接続済みで残件なし。いずれも一度の不通で両口と子を閉じ許可・購読を保持。⑤ work は未完了ありで即停止、許可撤去・off・隔離。
	⑥ expired は進行中の検査なし、5000ms で入口拒否、停止印なし、次の成功で鮮度回復。⑦ race は進行中の検査に合流して5000msを迎える。合流成功なら新しい鮮度と全条件を再判定。失敗なら即遮断し listen ゼロ、同じ処理期限内に show・chats と他の全条件が一致して一時不通だけと証明できる場合だけ待機閉鎖。合流失敗に show の差、chats の差、読取不能をそれぞれ重ね、停止・許可撤去・購読 off・復帰ゼロを確認。⑧ busy は show 待ち中に不通、⑨ lag は許可検査ごとに仮想500ms進め非200なしで着手後に失効。両者とも残りの照合が一致し安全を証明できれば待機閉鎖、できなければ停止。
	⑩ socket-stale は照合再開が先、⑪ socket-fail は検査失敗が先、⑫ socket-pass は検査成功が先。直列の照合を保留し、前回成功から4秒の tick 遅延と1秒の応答待ち、旧受信タイマーの発火を重ねる。旧10秒では処理中のソケットは切れない。別に同時点で実際の応答喪失を注入し全て unknown、再送ゼロ。⑩〜⑫とも着手後に空白が5000msに達すれば成功で上書きせず、安全な場合だけ待機閉鎖。⑫の4999ms版では合流後も全条件が成立し、遅い成功一度を status で確認する。
	競合表。4999/5000ms、probe の1499/1500ms、検査・show・chats・listen・確定直前で明示停止、設定・実行物・資格差替え、購読更新（同じ life の revision 変更含む）、失効・期限の等号、時計逆行を割り込ませる。CLI 不一致・時間切れ・壊れた出力、503・不明な失敗・子終了・listen 失敗と一時不通が重なっても停止を維持。失効後の遅い成功・旧所有者の結果、手動同士・自動との競合、重複 tick で作用・二重開口ゼロ。試行間隔59999/60000ms、連続3回と次の拒否・停止印、交代時の累計、再検査・再発見と同じ有効購読でだけ復帰し業務可でだけ回数が戻ることを確かめる。
	"""
// ## モデルと推論
execution: sessions: {
	spec: {task: "Phase A 仕様のみ", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-18、統括が起動。今回の補足も統括の明示指定。"}
	impl: {task: "Phase B S-01〜11 コードと試験", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "統括指定。仕様に沿い台帳、通信、監督を合成試験から実装する。"}
	guide: {task: "Phase B S-12 手順書と一枚の案内", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "統括指定。担当と本人に向けた日本語の手順を照合する。"}
	trial: {task: "Phase B S-13〜15 予行・実証・撤収", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "統括指定。担当一人が送受、計時と停止を担い、証拠を報告する。"}
	receipt: {task: "Phase B S-16 照会案内と合成試験", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "方針 §2。既存の MCP の拒否契約を保つコード変更と検証、対応する手順書を一担当で扱う。"}
	startup: {task: "Phase B S-17 起動確認と合成試験", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "方針 §2。既存の監督と HTTP 境界の振る舞いを試験から修正する。"}
	resident: {task: "Phase C 後の S-18 常駐起動", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "実機担当が既存の手順と承認を照合して運転状態を判定する。"}
	attach: {task: "Phase B S-19〜21 観測、管理と監督の修正・合成試験", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "方針 §2。監督と管理の競合を一担当で実装し、同じ仮想時計で結合まで検査する。"}
}
reviewers: {
	spec: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	final: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon を各回の別枠の追加担当とする。推論指定なし。未取得は理由を記す。"}
	basis: "仕様審査は統括指定。仕様と実装（16段対5段）は OpenAI、逆側の Anthropic が合否を決める。最終審査は方針 §2。Phase C は既定の codex / gpt-6.3-astra / medium を維持。監督・管理と停止競合にまたがる修正も担う。"
}
// ## 関門
gates: {
	checkpoints: "なし。S-01〜21 全て。strict で、旧台帳を移行せず、新入口の結合検査と実機前の独立した承認を設ける。"
	before_real: "S-13 で修正版の clean な同一 SHA、全検査、T-12・13、D-07 の承認表、D-08 の最悪見積と合成文、事前停止手段と撤収担当を固定。実機への導入・接続、鍵の発行・使用、購読、外部への公開、限定した履歴読取、送信、費用、再利用・作成・撤収は対象、データ、操作、上限、止め方と後始末を示して個別承認を確認する。常駐登録、新鍵、費用には S-13 の一行と本人判断がそれぞれ必須。承認のない試験は開始しない。常駐は別の承認があるときだけ S-14 の試験と分離して D-09 の運転確認を行う。許可のない常設導入は引継ぎ事項。"
	scope: "要件・設計・計画を spec-review。前回は 12392823e7d81a8fdea8fe05f9dea3aa5d3390a9 から版変更を含めて審査。今回の最終品質ゲートは phase_a_base から修正版までの全差分。実機結果は匿名の判定・未検証範囲だけを記録し、非公開記録を渡さない。実機操作をゲートで再実行しない。合否担当合格、追加 P0/P1 の修正または根拠付き反論、同一 SHA の全検査成功が必要。"
	perspectives: ["functional-correctness","requirements-closure","test-adequacy","照会・受理・取得・実表示の対応、重複防止と復帰","全権の受信者と外部文、旧契約、権限差と停止競合","個別承認、時間・費用・起動枠、秘匿、撤収","管理の期限・照会、attach と監督の競合、待機閉鎖と永続停止の区別、観測の秘匿・保持"]
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00017"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00017/report.md"]
	second_opinion: "review-run"
	merge: "owner"
}
records: "npm test は結合を含む test/*.test.ts 全件。Scope は同じ正本につながる checkout を指定可能。レビュー記録はゲート通過まで .workbench/review-records/iss-00017/report.md、通過後に正本へ反映する。"
rollback: "停止・撤収は D-09。新規登録の起動を禁じて解除し、台帳と照合根拠を保全。問題のコードと案内を一緒に戻す。旧版で新台帳を開かない。未確認の送信を繰り返さない。"
exit: "各段の検査、承認、実証、常駐と撤収の結果を別記。未承認・未判定・未撤収は完了とせず統括へ返す。全検査と最終ゲート合格後に PR と CI 結果を CTO に引き渡す。マージは CTO のみ。"
