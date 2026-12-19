---
種別: レポート（Issue）
ID: "iss-00017"
関連GitHub: ["#17"]
最終更新: "2026-12-18"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Result Summary

詳細: [Report Guide](../../../docs/authoring/report.md)

## Outcome

2026-12-18、strict で合格した改訂仕様に基づき、1239282 から 9e5635fed6d4faade9c4afc34f51be4a8ea35147 までの全差分が最終品質ゲートに合格した。CTO が上限の例外として認めた1回（04）で、期限直前の応答、購読履歴の認証、停止時の隔離、停止期限の境界と照合後の復帰に関する4件を解消した。合否の Opus 5.5 と追加の GPT-6.3 Astra はともに pass、指摘0件。Gemini 4 Neon は事前検査が unsafe_input（終了コード20）で停止し、未送信・未取得。合否条件には含まない。

## Verification

合格 SHA で合成試験333件が成功した。

- `npm ci --ignore-scripts` は終了コード 0
- `npm run lint` は終了コード 0
- `npm run typecheck` は終了コード 0
- `npm test` は終了コード 0
- `git diff --check` は終了コード 0
- `spec-dock scope check iss-00017` は終了コード 0

## Residual Risks / Follow-ups

S-13〜S-15 はゲート後、マージ前に個別承認の下で合格 SHA を使って別途再実証するため、todo のままで正しい。実機の合否は未判定。旧開発版の daily 購読は認証形式が異なるため引き継げない。該当する台帳は保全し、停止済みとみなさず統括へ戻す。

# iss-00017 普段使いの中継

## レビュー記録

2026-12-18 に strict の spec-review に合格。経路は sdd。初回実測、現行コードと公開実装から必要な読取口と検査点を特定でき、失敗時を合成で観測できるため。機能・安全・運転の仕様を審査した段階で、実装や実機の合格を意味しない。

- phase_a_base と両回の対象 HEAD は 6ffcf562c5374c7aea8290a3be44485b73edd1b7。作業ツリーは clean を維持。仕様は SpecDock の自動保存。追跡ファイルへの変更なし。
- 初回の正本は 58484c8044d30ed559c8152658759e7a72933891。第2回の合格正本は 0ae787b316d8f41b22430c51752391b99b45a29d。各回の3担当は同じ正本三文書で、出力先だけ分離。非公開の原文・実証記録、他の Issue の報告、説明資料は対象外。
- 第2回の spec_set_sha256 は 3af496e1ad1cfb053c711e31302bb4f89fd7f4f363c4ec3c827f0bcf3b8bee0f。仕様の保存先は spec-dock/initiatives/00000-00999/iss-00017/。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | 7d41aedbf03ca9301a0627e01d34ea2824ba656d91c8c7bdf67e05d96fdf5e28 |
| design.cue | d9cf5ab1497b1693f62ddc40cd709a8338cdac6df0d5e3683b5fec5ca2e8cf69 |
| plan.cue | 35ff09e898eae2cd17d4b83a6899b66cf3bbcf9e4af2fc9a71ec942f340c73af |

| 回 | 担当 | 結果 | P0 / P1 / P2 / P3 | 結果の場所 |
|---|---|---|---|---|
| 1 | 合否 Opus 5.5 high | fail | 0 / 1 / 3 / 0 | .workbench/spec-review/iss-00017/round-1.json |
| 1 | 追加 GPT-6.3 Astra high | fail | 0 / 2 / 1 / 0 | .workbench/spec-review/iss-00017/secondary/round-1.json |
| 1 | 追加 Gemini 4 Neon | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017/gemini/spec-1.json |
| 2 | 合否 Opus 5.5 high | pass | 0 / 0 / 4 / 0 | .workbench/spec-review/iss-00017/round-2.json |
| 2 | 追加 GPT-6.3 Astra high | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017/secondary/round-2.json |
| 2 | 追加 Gemini 4 Neon | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017/gemini/spec-2.json |

- 修正根拠は .workbench/spec-review/iss-00017/review-response.md。初回の P1 は、普段の送信許可を作る主体、表示の重複の識別、旧承認・撤収条件の不足。D-01・03・04・07・09 と S-05、T-05・06・12・13・15 を改訂。第2回は全体を再固定し、従来の審査を継続した。P2・P3 は記録のみ。
- Gemini は両回取得。第1回は3点、第2回は自動比較の2点を加えた5点の両端の読取証拠を確認。読取エラー0、キュー内で確定、残る写しなし。3担当とも同一の文書集合で再検証が成功。第2回の P2 は担当別に4・1・1件、P3 は全員0。
- 残る注意点。未確認の送信控え、本人の操作と受信の重なり、処理権切れの未完了案件で普段の利用が止まり得る。Orca のプロセス交代で runtimeId が変われば担当が検証して結び直す。試験の Dot の照会打切りが表示待ち期限と同じで、期限後の照会専用期間を使い切れない場合がある。Gemini の指摘は、未起動からの復帰と同一プロセスの一時不通の境界に関するもの。
- spec-dock scope check iss-00017 は同じ正本につながる main checkout を --project で指定し、誤り・警告とも0。git diff --check と作業ツリー・審査対象の再照合も成功。コード試験は Phase B。Phase A では中継の起動、実機の設定変更、中継の資格操作、購読、実メッセージ送信、公開、課金操作をしていない。

## 仕様と引継ぎ

1. 経路 b は 1.4.313 一致を置き換え、利用するコマンド・引数と読取 JSON を起動前に検査。書込の応答は実行時にも検査。固定先・権限・発火・転送・指示・世代は照合し、表示題・正常な時刻更新だけなら続行する。旧台帳を引き継いで運転しない。
2. 質問の控えを最優先する。保存、受理、当該 run での取得、出力と会話の連続三行で確かめた表示を区別する。照会失敗時は同じキーで読取のみ。二回目の実証の内部エラーは停止時の切断や 503 で説明できるが、要求・応答と停止の順を結ぶ記録がなく因果は未確定。読取権が残る限定的な保留は照会専用にし、完全停止後は担当が所有確認済みの台帳を照合する。
3. 依頼元の固定会話自身が送受する。仲介 Bot を置かず、専有、自己照合、管理資格の分離、署名、一投稿だけの許可と原子的な消費を組み合わせる。普段は本人の明示入力を一回取り込む。Dot の文は外部資料で、指示を実行しない。同一 OS 権限自体の侵害や言語モデルの行動の完全な隔離は保証しない。Dot は普段、一投稿ごとに更新する依頼参照一つと種別・本文で返信できる。
4. 普段の専用会話、利用者 LaunchAgent 一件と監督下の中継・client 一組。整合する待機時だけ復帰。実行中の結果不明は隔離し、期限・累計・停止印を引き継ぐ。案内一枚と担当用手順書は S-12 で作成する。
5. S-13 で個別承認と合成予行を照合。常駐登録、新鍵、費用発生はそれぞれ実行前に何をなぜ入れるかを CTO に一行で送り、本人の承認を得る。試験と常設は別判断。本人には秘密値、サインイン・二段階認証、費用判断だけを残す。既存資源は専有・旧権限・有効期限を再確認し、見込み時刻で鍵を使わない。
6. S-14 は担当一人の合成 P0-3 一試行。基本12起動と通知再試行2を見込む。先行9と同じ20枠なら不足するため開始不可。許可された別枠と準備分も含めて照合する。S-15 で停止、未送信と不明、保全、失効、撤収を別に確認。未実施・未判定を合格としない。

## iss-00006 の正本で統括が別途照合する箇所

当時の実施条件と実際の差を履歴として残す。以前の正本は変更していない。

- plan.cue:50 の T-02 は Orca 1.4.312 のまま。実行版 1.4.313 の受入決定、6ffcf56 の版変更と手順書の再照合を記録する。
- plan.cue:8–14 の S-03〜09 は todo。二試行で成立した段、質問後の未判定、未実施の対照、停止済みと撤収対象外・保全を区別し、全段完了に読み替えない。
- requirement.cue の decisions・R-01、design.cue D-03 第38〜47行、D-04 第54〜60行、plan.cue の S-03〜06・T-03〜06・T-10 と prepare・monitor・送信用文例。本人の直接照合・貼付・書込許可、購読後の準備、手動 display の原計画と、担当の代行・再発見・購読前の読取拒否・初回の記録漏れの実測を区別する。新手順では先に購読し、時刻に依存する操作を担当が直接行う。
- design.cue D-02 第31行の起動見積14は旧試行の想定。実績9、再試行・準備の増分、承認別累計を分ける。plan.cue:32 の更新時刻照合も旧方式のまま。
- report.md:33・39・43〜45 の因果。時刻の変化と停止は確認済み。題の変更が引き金との断定は避ける。通常の実行履歴更新でも変化する。照会エラーは停止との因果未確定。同35〜36・50・55〜56の停止、持越し、起動、失効と撤収の記録を混同しない。

## Phase B 実装記録

### S-01 e6c3b5618456c9e767ed6ff2a30643c488b4486a

- 基準は 6ffcf56。npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test（235/235）、git diff --check 成功。spec-dock scope check iss-00017 はリンク欠落で終了3、spec-dock canonical link --no-schedule --offline 後成功。
- Red は質問保存後の一時競合が例外のまま伝播、匿名記録の入口なし。Green は通知と一覧、取得、投稿応答喪失後の照会、両キーの四段の時刻と欠落、重複作用なし、書出しと切断の分離。合成データで既存の表示証拠を利用。自動照合は S-06。
- npm run focus -- test/receipt.test.ts test/receipt-b.test.ts 7/7、同じ対象に test/p0.test.ts を追加して98/98。npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。

### D-10 の照合期間の解釈（統括の判断）

新契約だけに照合承認と期限を明示して保存する。管理 receipt は承認期間内かつ end 未満だけ。end 後の照会は許さない。旧契約の停止後は従来どおり jobs・notices・withdraw のみ。

### S-02 6f21690a418934992fe794f62fdb86cc77bf99d2

Red は停止後の管理照会が未定義、結果不明後も受け手口が開いたまま。Green は承認開始前、承認期限、end、end 後、別側と二重キーの拒否、119秒と120秒、古い応答の遮断。npm run focus -- test/receipt-b.test.ts test/p0.test.ts test/drain.test.ts 122/122、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。新設定の読込は S-04、表示待ち超過との接続は S-06。

### S-03 faa4555f6d12c68e98615c1b79640ebd0c41904c

Red は新契約での対象検査なし、操作完了後にも許可を使えた。Green は保存済みの公開ソースで検査欄を確認し、題・時刻差の二回通過、欄の欠落・未知欄・所有者・実行先の拒否、世代差と完了での許可失効を確認。npm run focus -- test/automation-b.test.ts test/delivery-b.test.ts test/p0.test.ts 113/113、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。新入口の結線は S-11。

### S-04 802b41491f852c5c8a1cf80516afe15d0aedf7dc

Red は新設定拒否と旧設定受理、互換性検査なし。Green は help 5種・読取4種、重複キー、過大、例外、別 runtime、空履歴と旧形式拒否。npm run focus -- test/preflight.test.ts test/automation-b.test.ts test/drain.test.ts 50/50、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。新業務入口は S-11 まで閉鎖。

### S-05 ab5ea7a16f441062cc6b3df807848755fcd93308

Red は直接の送信許可と署名付き受け口なし。Green は本人入力三種、未表示・古い入力と差替え拒否、試験一件、予約失敗時の巻戻し、署名・本文差・再利用・期限、引用復元。npm run focus -- test/receiver.test.ts test/bridge.test.ts test/p0.test.ts 101/101、test/preflight.test.ts 追加時107/107、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。実機・実資格なし。

### S-06 712e52429e25b1615b5ccc56c417de07bee98e9e

Red は直接の実行・表示検査なし。Green は一実行の受理・専用取得・表示、別 run、早着、短縮、反復、古い時刻、shared、working、期限と同時 tick の合成確認。npm run focus -- test/automation-b.test.ts test/receiver.test.ts test/receipt-b.test.ts test/p0.test.ts 128/128、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。

### S-07 69f35ce2531f2e9a03cb27b0035d02e0a2776f5c

Red は新しい案件制約なし。Green は試験の八通、表示と取得、開始からの定期時刻、回答再照会、普段の前件表示・配送完了と次件、旧親の拒否。npm run focus -- test/case-b.test.ts test/task.test.ts test/reply.test.ts test/daily.test.ts 11/11、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。

### S-08 30136d0ae7bf9cc0e4617e2bd8f808e480956ff1

Red は参照操作なし、daily tools/list に request_ref なし。Green は再取得、初回 claim と次の参照の復元、ロールバック、同文別投稿と衝突、回答取得と再開、完了、別世代拒否。npm run focus -- test/mcp.test.ts test/daily.test.ts test/receipt-b.test.ts test/post.test.ts 10/10、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。

### S-09 bc86f379feb5ff6c8551dbef9989efc15ab64107

Red は新規の上限と時刻検査なし。Green は既往分、短命鍵、費用、予約20件目と21件目、再試行枠、予告と失効、最早の購読期限、残時間等号を確認。npm run focus -- test/budget.test.ts test/subscription-b.test.ts test/delivery-b.test.ts test/daily.test.ts 19/19、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。

### S-10 ea9706eaf150827c6cde13fd3c76e067096fa36b

Red は監督機能なし。実 SQLite の再開時に新規の WAL が照合に失敗することも再現し、取得時の照合対象に追加。Green は初期化後の連続2回の再開、累計、停止優先、異常時の隔離、模擬の子の停止と再試行上限。npm run focus -- test/resident.test.ts test/drain.test.ts test/admin.test.ts test/start.test.ts 37/37、npm run lint、npm run typecheck、git diff --check、git diff --cached --check 成功。実機登録なし。

### impl 引継ぎ

作業量の区切りで S-10 まで完了。S-11 は未着手。main.ts の新入口は未結線で --enable-b は閉じたまま。旧経路の回帰を保ち、新契約の起動、常駐の初期化・再開・管理、同一購読の確認、所有・世代・資格の再検証、送受信と表示、参照、予算と期限、停止・撤収・照合を結合する。既存台帳の再開で所有記録を再作成しないこと、停止要求を先に永続化すること、同一案件の取得後の message_id 照合も確認する。T-10 の組込みと T-11、各受入条件の結合確認、最終検証1〜6が残る。実機操作なし。

### S-11 132b37e9ad215dcccc27418400b3093d4d4de1ca

新契約の --enable-b、--init-b、--serve-b、--admin-b と --inspect を結線。管理は試験で標準入力、常駐で管理ソケット。試験の authorize は kind、text、client_msg_id、attach は saved=true。常駐は試験用の authorize を拒否。停止後の照合は D-10 の決定どおり。計画の変更は進捗のみ。

Red は起動の disabled、未結線の authorize、常駐初期化の拒否、結果不明時の即時全閉鎖、購読更新後の送信拒否。追加で期限時の残存口、復帰前の資格差替え時に CLI 読取9件、別 runtime の取得・送信時の閉鎖漏れと drain が直ちに stop になる現象を確認。Green は npm run focus -- test/direct.test.ts 16/16（うち T-11 は10件）。模擬 Transport・CLI・子と実 SQLite で、時刻差と質問の応答喪失後の同一キー照会、受信起動5回で成果一件、署名拒否、撤回、更新、期限、再発見と累計、停止・照合・再開拒否を確認。npm run focus -- test/p0.test.ts test/roundtrip.test.ts test/daily.test.ts test/resident.test.ts 129/129。

Node 26.15.0。初回 lint の代入式を修正。npm ci --ignore-scripts、npm run lint（情報46件）、npm run typecheck、npm test（282/282）、git diff --check、spec-dock scope check iss-00017（errors=0 warnings=0）を順に再実行し全成功。git diff --cached --check 成功。実機・実資格・実通信・常駐登録なし。実プロセス、ソケット、実環境の動作は未検証。仕様逸脱なし。S-12 以降と最終品質ゲートは引継ぎ。

### S-12 f9330f360595a43819a262911478dc8832e78e97

docs/runbook-b-ja.md を担当一人の順に全面改訂し、docs/usage-ja.md（本人用の1枚）を追加。内容は、役割と本人に残す操作、旧七項目の照合表、個別承認（常駐登録・新鍵・費用）の1行の例、実操作前に固定する事項と本人へのまとめた依頼、準備（棚卸し、資格、Tunnel と鍵の画面の注意、固定会話と check・tool 名、Automation、attach.json、trial.json、--preflight・--check-b）、試験の残時間表（3+10+10+24=47分）と起動・費用の累計表、A0〜A3 の送信手順、照会、書込の確認、採点、普段の承認台帳・常駐ファイル・--init-b・LaunchAgent の登録・状態照会の例・再起動と復帰・鍵交換・登録解除の例、停止・receipt_only・停止後の照合、撤収と withdraw の六欄、判定表、引渡し、付録 A（A0 試験・普段、A1〜A3）と付録 B（固定会話の使い方、固定文、attach.json・client.json・daemon.json の見本）。伝言・合図の板・sig ファイル・手動 display・手貼りは工程から外した。plan の S-12 を done（進捗のみ）。

机上照合（T-12）：HEAD 132b37e の src と、管理コマンド（arm、reserve、attach、authorize、status、notices、jobs、usage、drain、stop、receipt、withdraw）の入力の形、receiver.ts の check・send・receive・receipt と pending.json、daily の request_ref、trial の投稿順と経過時間、trialWindow の区間、予算の検査、withdraw の対象を突き合わせた。合成値の照合（.workbench/implement/iss-00017/s12/desk.ts）で、文書の attach.json の見本が attachment に、client.json の見本が validateClient に通り、付録 B-3 が directPrompt と完全一致、合成の trial.json が directSchema と prepareDirect の時刻・予算の条件をすべて満たし、残時間と累計の例（15+47+1<73 可・<63 不可、5+14<20 可、9+14<20 不可）を確認。手順書と実装の不一致は、下の3件を除き0。3件は統括の判断（2026-12-18）で、手順書を設計に合わせて書いた。本人への転記の作業は0。

実装が未追随で、統括が直しを依頼する3件（手順書は設計どおり）：

1. D-09 の通常停止。設計は drain → 許された解除（Dot の events/unsubscribe を中継で受ける）→ stop。実装は src/direct.ts の startDirect 内の admin(command="drain") で、supervisor がある（daily の --serve-b）と drain() の直後に stop() と await shutdown を行い、daily では解除を受ける drain 期間がない。手順書 6-1 は「普段用も同じ順。drain の前に再起動の禁止が保存される」と書いた。直す側は、daily の drain で disable（operation.json の停止印）と drain を行い、解除の受付または期限・明示の stop まで stop を遅らせる。
2. D-01 の --check-b の失敗時の出力。設計は検査名と理由分類だけを返す（生の出力は捨てる）。実装は src/main.ts の trialMain の --check-b 分岐が checkCapabilities（src/capabilities.ts）の例外をそのまま投げ、closed() が標準エラーに "check remaining ledger files" と "closed"、exit 1 を出すだけで、検査名・理由分類がない（しかも台帳と無関係の文言）。手順書 3-8 と判定表は「失敗のときは検査名と理由の分類だけが返る」と書いた。直す側は、help 5種と読取4種（show、runs、bot chats、agent read）の検査名と理由分類（欠落、形の不一致、別 runtime、実行失敗など）を出力する。
3. D-06 の期限の予告。設計は鍵・承認の24時間前と1時間前、購読の残り10分の予告を status と notices に一度ずつ出す。実装は src/limits.ts の directBudget の warn() が warnings 表に入れ、notices（admin の notices）にだけ出る。status（src/direct.ts の admin(command="status")）には key_until・approval_until・subscription_until の期限値だけで予告がない。手順書 5-5 は「status と notices へ一度ずつ出る」と書いた。直す側は status に未確認の予告（kind・deadline・lead）を加える。

検証：npm run focus -- test/direct.test.ts test/p0.test.ts test/receiver.test.ts test/receipt-b.test.ts test/daily.test.ts test/resident.test.ts 124/124。Node 26.15.0 で npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test（282/282）、git diff --check、spec-dock scope check iss-00017（errors=0 warnings=0）を順に実行し全成功。commit 後の作業ツリーは clean。実機・実資格・実通信・常駐登録なし。

#### S-12 机上照合後の実装修正（impl）

- D-09。T-11 daily で drain 後が stop になる Red を確認。再起動禁止を先に保存し、同じ所有者の監督と健全性の検査を drain 中も継続。受け手口を閉じたまま、監督の tick 後も同じ events/unsubscribe に二度とも {} を返し、stop で閉鎖、再起動拒否まで確認。direct・resident の focus は21/21。
- D-01。T-04 で検査名と分類が undefined の Red を確認。help 5種と読取4種の失敗を check・reason だけに限定。空出力、形の不一致、実行失敗、重複キー、別 runtime 等を合成で確認し preflight の focus は6/6。権限制限下で引数不足の --check-b は標準エラーに {"check":"preflight","reason":"invalid"} のみ、exit 1。
- D-06。T-11 daily で status.warnings が undefined の Red を確認。notices と同じ一意な kind・deadline・lead を返し、開始時の鍵・承認24時間、再起動後の1時間と購読10分、反復照会で重複なし。direct の focus は16/16。
- 手順書 3-8、5-5、6-1、判定表と本人用一枚の該当箇所を再照合し、依頼3件の不一致は解消。文書変更なし。Node 26.15.0 で npm ci --ignore-scripts、npm run lint（情報47件）、npm run typecheck、npm test（282/282）、git diff --check、spec-dock scope check iss-00017（errors=0 warnings=0）が順に成功。実機・実資格・実通信・常駐登録なし。

## レビュー記録（2026-12-18、D-06 の登録交代）

FQG-007 に伴う AC10・D-06・plan.cue の verification の小改訂。案Aを採用し、承認ごとに固定した所有者専用の管理領域で現登録を特定する。旧登録の停止と残件なしを照合し、新しい空の業務台帳へ累計・期限・保持義務を一度だけ引き継ぐ。未確定時は起動不可。管理領域は最終撤収時だけ削除する。

- 仕様担当は統括指定の GPT-6.3 Astra / xhigh。既存の担当・モデル・推論・S 番号は変更なし。Phase C の impl に S-10 の追加修正を明記した。方式は sdd を継続。登録別の初期化と累計の保存箇所から、同一承認の別登録で差を観測できる。
- strict の spec-review 第1回で合格。審査用の clean な detached HEAD は 0b3b9909add906f1f0ca54de0174fb37eb69fc7c、SpecDock の自動保存先は 388ea7f551586b11cc5dd2b535c7d7257ccee2a1。spec_set_sha256 は 8faeca4811655f46b17731d6732f050ad140f446d8869b9bba4651d5927d71e4。spec-dock scope check iss-00017 は errors=0 warnings=0。実装、合成試験の実行、実機確認、最終品質ゲートの合格はこの記録に含めない。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | 79479c4b56d59afc135d89c5241d88bf6e7ddde004adacc01870e8d24151e524 |
| design.cue | 40cfe61cd58913ee256fd0b53caded4502917c57f55cf0dce32621e1193e1200 |
| plan.cue | a24c0bde3c06936f4fb725be81baefe3d90bbba30a57f9947c8eaa8adbdc63d6 |

| 担当 | 結果 | P0 / P1 / P2 / P3 | 記録 |
|---|---|---|---|
| 合否 Opus 5.5 high | pass | 0 / 0 / 2 / 0 | .workbench/spec-review/iss-00017-d06/round-1.json |
| 追加 GPT-6.3 Astra high | pass | 0 / 0 / 0 / 0 | .workbench/spec-review/iss-00017-d06/secondary/round-1.json |
| 追加 Gemini 4 Neon | 未取得。Desktop Commander の bridge タイムアウトにより USER_ACTION_REQUIRED、未送信 | 判定なし | .workbench/spec-review/iss-00017-d06/review-response.md |

P2 は交代時の再承認と常駐登録の付け替え、追加修正の進捗と依存が steps に現れない点。記録のみ。実機段と再審査の前に FQG-007 の実装修正・試験・手順照合が必要。

## レビュー記録（2026-12-18、常駐不在時の停止専用操作）

統括の決定に基づき AC9、D-06・D-09、plan.cue の verification を改訂。普段用の現登録に限り、停止担当が --stop-b で業務期限後も起動せずに運転許可を撤去し停止印を確定する。--inspect の照合で停止させず、競合・中断・不一致は保全。交代と撤収の条件は維持する。

仕様担当は統括指定の GPT-6.3 Astra / xhigh。方式は sdd を継続。期限後の起動拒否、管理口の開設条件、照合時の隔離、交代・撤収での停止検査を現行コードで確認した。既存の担当・モデル・推論・手順の割当は変更なし。Phase C の回復一回で FQG-014〜020 をまとめて直す計画。実装・試験実行・手順書変更・実機確認・最終品質ゲートの合格はこの記録に含めない。

strict の spec-review 第1回で合格。HEAD は 58d99bfafe5ae7d62c8f871c16c6917fcdcc1cf2、正本の自動保存先は 7c31332d41904fe02fcf2dda212be46ec8940ddf。spec_set_sha256 は 48e51e290c5fe0abfb107a4b0c3acdb3c4960640df01886eeaf6b8e8e9e71958。spec-dock scope check iss-00017 は errors=0 warnings=0。未保存・未共有は0件。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | b9a91643b07edde4a63913e125dadf7359639888add26d0b6b04a8e304a02063 |
| design.cue | 92512ac317c8dd681a81ea22aa4edeca20fb75c8d999b49f1351330e10047637 |
| plan.cue | 1e584fc1f0df9467c418f3413d2780faacb7193c385eacd17df2aaee3a42e5ff |

| 担当 | 結果 | P0 / P1 / P2 / P3 | 記録 |
|---|---|---|---|
| 合否 Opus 5.5 high | pass | 0 / 0 / 2 / 0 | .workbench/spec-review/iss-00017-stop/round-1.json |
| 追加 GPT-6.3 Astra high | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017-stop/secondary/round-1.json |
| 追加 Gemini 4 Neon | 本人確認待ちで未取得、未送信 | 判定なし | .workbench/spec-review/iss-00017-stop/review-response.md |

P2 は許可撤去後の中断と停止前に交代許可を置いた場合の復旧経路、鍵・運転承認が end より後に失効する場合の合成試験の明記不足。3件とも記録のみ。

## Phase B 実機の記録（S-13〜S-15、session trial、2026-12-18）

匿名の記録。ID・本文・鍵・パスは Git の外の非公開の記録にだけ置いた。時刻は P（最初の実操作）からの相対。

### S-13 予行と承認
- 実行版 9e5635fed6d4faade9c4afc34f51be4a8ea35147、clean。test_commands 6件 exit 0（npm test 333/333、scope check errors=0）、手順書 1 の焦点の試験 174/174。
- 持越し資源を読み取りだけで判定し、承認表（対象・データ・操作・上限・止め方・後始末）を統括へ送った。常駐の登録と費用は不要、新しい鍵は条件つきとした。
- 承認（CTO 経由）：P0-3 を1回、合成の A0〜A3 だけ、新しい起動枠20のうち予定15、費用0、既存の鍵を使う、担当がすべての操作をする。後始末は案B（停止と残存の記録まで、削除しない）。

### S-14 実証の時系列
| 相対 | 出来事 |
|---|---|
| P+0:00 | Platform の鍵の原表示を確認。期限は end より後（約17時間後）、状態は有効、Tunnels の Read+Use。Tunnel は一つ、関連は一つ、控えの ID と一致 |
| P+0:01〜0:03 | 旧 Bot ツール（旧 bridge）を削除。B-3 の固定文の無効 Automation を新規作成。新しい専用ディレクトリと独立した資格4つ。固定会話の自己照合は verified（準備の起動1）。--preflight と --check-b は exit 0（history empty） |
| P+0:03 | 中継を起動（Dot 側の口だけ）。tunnel-client は ready |
| P+0:04 | プラグインの「ツールを更新」を1回。ツール5つとイベント1つが一致し、tools・events が true |
| P+0:05 | arm、a0 の予約、A0 を Dot へ1回。arm から約26秒で購読 active、challenge 1。E は購読から60分後 |
| P+0:05 | attach ok（attached、reason ready） |
| P+0:06 | a1 の予約、許可の登録、固定会話へ送信の文を1回。send は queued、控えは消えた |
| P+0:06 | queued から1.3秒で通知の受付、17.4秒で Dot の取得。Dot は処理権を取得 |
| P+0:06 | Dot が開始の progress の前に、受け取った A そのものに get_receipt を呼び、中継が拒否（get_receipt は送信者自身の投稿だけ）。Dot は A0 の「拒否のときは止める」に従って止まり、購読を解除 |
| P+0:06 | 中継は業務中の解除を受けて緊急停止（phase stop、両口閉鎖、購読 off） |
| P+0:08〜0:09 | 担当が tunnel-client を止め、中継のプロセスを終了 |

書込の確認は0回。Automation の run は0。

### 判定
- P0-3：**未判定**。着手（処理権の取得）までは成立したが、Q・補足・回答・成果に進まず、Dot が自ら止まった。誤配送、二重処理、誤答はない。追加の送信と再試行はしていない（未確認を他の試行で補わない）。
- 中継の振る舞い：仕様どおり。他人の発言への get_receipt を拒否し、業務中の購読解除で緊急停止した。停止後に新しい配送と自動復帰はない。
- 停止：合格。jobs は A1 の accepted 一件だけで、queued・sending・held はない。notices は空。--inspect は exit 0 で、inspect- の写しは残っていない。
- 撤収：案Bどおり、停止と記録まで。withdraw と削除はしていない（未撤収の資源は下の表）。
- 普段の運転：未実施（常駐の承認なし）。

### 費用と起動
起動は新しい枠20のうち4（準備1、A0 1、A1 1、通知1）で、受信の run は0。中継の費用の記録は0セント。鍵の利用額の表示は $0.00。料金の表示は出なかった。

### 次の判断のための所見
A0 は「各投稿のあと get_receipt」と書いているが、Dot は投稿の前に、受け取った依頼の確認に get_receipt を使った。中継の契約では get_receipt は自分の投稿にしか使えない。そのため、拒否 → 停止 → 購読の解除 → 緊急停止と続き、往復は着手の直後で止まった。再試行するなら、A0 の文で受信した発言への get_receipt を禁じるか（文書の変更）、取得済みの依頼への照会を許すか（契約の変更）の判断が要る。いずれも統括に返す。

### 残した資源（案B）
| 資源 | 状態 | 担当 | 期限・処置 |
|---|---|---|---|
| Tunnel r3trial と関連 | client 停止、関連は残す | trial → 普段用の担当 | 普段用で再利用、または撤収のときに削除 |
| 実行鍵 r3trial-tunnel-client-2 | 有効。値は試験の資格ファイル一つだけ | 同上 | 2026-12-19 05:35 UTC に失効。撤収のときに発行元で失効を確認し、写しを処理 |
| プラグイン r3trial | 接続済み、購読なし | 同上 | 残す |
| r3trial-bot と専用の会話 | 残す。旧 Bot ツールは削除済み | 同上 | 残す |
| 新しい Automation | 無効のまま | 同上 | 普段用で作り直す |
| 旧 Automation（固定文が違う） | 無効のまま | 同上 | 撤収のときに削除 |
| 今回の専用ディレクトリと台帳 | stop 済み、残件なし、withdraw していない | trial | 保全。撤収は六欄がそろってから |
| 旧の専用ディレクトリ2つ | 前回の台帳。照合と保全だけ | trial | 保全。新しい中継では開かない |

## レビュー記録（2026-12-18、受信した依頼への照会の誤用）

S-14 の記録と CTO 決定（案A）に基づき、R-08 の AC20、D-08・10〜12、S-16・T-16 と再実証の計画を改訂。両 A0 と5ツールを突合し、送信者限定のまま同形の拒否に固定一行を添える。誤用と確定できるときは購読を保ち、期限、権限、重複、順序・表示等の停止は維持する。

統括指定の仕様担当は GPT-6.3 Astra / xhigh。既存の契約と実機記録を根拠に sdd を継続。既存の割当は維持し、S-16 を codex / gpt-6.3-astra / medium に割り当てた。実装後は Phase C を再実行し、合格・再予行・個別承認の後だけ S-14 を再試行する。新しい20枠のうち残り16、追加費用0。S-15 は doing のまま保全し withdraw なし。

strict の spec-review 第2回で合格。HEAD は 9e5635fed6d4faade9c4afc34f51be4a8ea35147、正本自動保存先は d931cd13bfc5e735835b701c8fecdc523a06e913。spec_set_sha256 は 64e35db4d0210aa78c588eb93ccb0eeef1d0a59fc177d93f67e0c54d3745f945。固定した手順書・ツール定義・MCP 処理と正本三文書だけを同じ対象とした。spec-dock scope check iss-00017 は errors=0 warnings=0、未保存・未共有とも0件。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | 9bbbee31279a4e55d6e7a1f30c141f3df8e38f4fa8f9b54fe8e8b072e154f291 |
| design.cue | 7a8a99245a9e2aa88d47df14fd255fa20b0d808c48639fcc2235ade32c0d6374 |
| plan.cue | 473b8f4b74822d2ace10ca13291ab3e245cccccc660f412c7e282c950cae9c59 |

| 回・担当 | 結果 | P0 / P1 / P2 / P3 | 記録 |
|---|---|---|---|
| 1 合否 Opus 5.5 high | pass | 0 / 0 / 2 / 0 | .workbench/spec-review/iss-00017-receipt/round-1.json |
| 1 追加 GPT-6.3 Astra high | fail | 0 / 1 / 1 / 0 | .workbench/spec-review/iss-00017-receipt/secondary/round-1.json |
| 2 合否 Opus 5.5 high | pass | 0 / 0 / 2 / 0 | .workbench/spec-review/iss-00017-receipt/round-2.json |
| 2 追加 GPT-6.3 Astra high | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017-receipt/secondary/round-2.json |
| 追加 Gemini 4 Neon | 未取得。送信前の診断で BROWSER_UNAVAILABLE。未送信、予約取消、1回で終了 | 判定なし | .workbench/spec-review/iss-00017-receipt/review-response.md |

第1回の P1 は、購読成立前に期限 E を取得できない点。D-08 で購読前の見積と成立直後の実測値による attach 前の再判定を分け、S-16 の手順書 §4-1・4-3 と T-13 に反映。第2回で解消を確認した。P2 は未使用 request_ref の誤照会後の区分、再試行の状態追跡、最終照会と停止の競合の3件。記録のみ。今回の仕様審査に実装、試験実行、手順書の編集、最終品質ゲート、実機の再実証は含まない。

### S-16 受信分の誤照会（計画の receipt、依頼上の impl、GPT-6.3 Astra medium）

- commit 2fc15e8。新経路 b の Dot だけに5説明と照会専用の説明、get_receipt の denied に固定一行を追加。拒否と停止処理は維持。A-1・A-6・4-4 は手元で誤照会を確定し他の停止条件なしの場合だけ購読を保って正しい段から続行。4-1・4-3 は購読前の見積と成立直後の実測を分離。
- npm run focus -- test/direct.test.ts で説明 undefined → 31/31、固定案内なし → 31/31。固定時計・実 SQLite で受信分、未知キー、普段の着手用・未使用参照を拒否。匿名通信以外の状態・両口・外部作用不変、同じ処理権で開始と表示、使用済み参照の成功を確認。照会専用の取得は403。型検査の profile 絞り込みと全件試験で検出した旧経路の照会専用一覧の回帰を修正。
- T-12・13 机上照合。付録 A の合成置換で受信確認の明示なし → 6文とも未置換なし、A0 は試験3605・普段3318バイト。購読優先、受信照合、着手・再開、投稿キー、応答喪失時の照会、誤用と安全停止を説明・固定案内と照合。承認七行欠落・縮小逆転・方式不明・先行9回＋14回・期限不明・鍵や撤収枠不足は実施不可。購読前8+2+5+47+1=63分は上限64分なら可、63以下不可。成立後15+47+1=63分は E=73分なら可、欠落・63以下は attach 不可（他条件成立時）。
- npm run focus -- test/mcp.test.ts test/direct.test.ts test/receipt-b.test.ts test/daily.test.ts は41/41、旧経路修正後 test/p0.test.ts も加えて133/133。Node 26.15.0 で npm ci --ignore-scripts、npm run lint（情報63）、npm run typecheck、npm test（333/333）、git diff --check、spec-dock scope check iss-00017（errors 0 warnings 0）すべて成功。実機・再実証、最終品質ゲート、公開は対象外。

## S-16 最終品質ゲート（2026-12-18）

9e5635f から 2fc15e8ab9a5471dbe70c1d85939cbd9e9a6a55a までの差分が第1回で合格。合否の Opus 5.5 と追加の GPT-6.3 Astra は全観点を確認し、ともに pass。P0・P1 は0件。追加の P2 は daily の説明文にも request_ref が含まれ、入力スキーマの欠落を検査が見逃し得る点。合否の P3 は他ツール・旧経路の拒否に案内が付かないことを完全一致で検査していない点。いずれも現行動作の不具合はなく、参考記録のみで修正なし。Gemini 4 Neon は事前検査で unsafe_input（終了20）となり未送信、予約取消済み。

同一 SHA で合成試験333件成功、スキップなし。抑制コメントの増減なし。実機の再予行と再試行は別途実施する。

- `npm ci --ignore-scripts` は終了コード 0
- `npm run lint` は終了コード 0
- `npm run typecheck` は終了コード 0
- `npm test` は終了コード 0
- `git diff --check` は終了コード 0
- `spec-dock scope check iss-00017` は終了コード 0

## Phase B 再実証の記録（S-13 再予行・S-14・S-15、session trial、2026-12-18）

匿名の記録。ID・本文・鍵・パスは Git の外の非公開の記録にだけ置いた。時刻は P（最初の実操作）からの相対。

### S-13 再予行
- 実行版 2fc15e8ab9a5471dbe70c1d85939cbd9e9a6a55a（S-16 の後に最終品質ゲートに合格）、clean。test_commands 6件 exit 0（npm test 333/333、scope check errors=0）、焦点の試験 177/177。実操作は0。
- 承認（CTO 経由）：P0-3 を1試行、合成の A0〜A3 だけ（新しい A-1 の文）、起動は既往4＋準備1＋主試行14＝19＜20、費用と見込みの上限0、同じ試験資源、担当がすべての操作をする、後始末は案B。
- 新しい専用ディレクトリと台帳、独立したローカル資格で始めた。前回の台帳とポートは使っていない。普段用のディレクトリにも触れていない。前回作った無効の Automation は固定文が B-3 と一致し、run 0、未編集だったので再利用した。

### S-14 時系列
| 相対 | 出来事 |
|---|---|
| P+0:00 | 鍵の原表示を確認（有効、期限は end より後、Tunnels の Read+Use）。Tunnel は一つ、関連は一つ |
| P+0:01 | 専用ディレクトリと資格を作り、Automation を照合。固定会話の自己照合は verified（準備の起動1）。--preflight と --check-b は exit 0（history empty） |
| P+0:02 | 中継（Dot 側の口だけ）と tunnel-client を起動して ready |
| P+0:03 | プラグインの「ツールを更新」を1回。5ツールの新しい説明（受信確認は get_message、get_receipt は自分の投稿の控えだけ）とイベントを照合 |
| P+0:04 | 4-1 の式（E を含めない形）を確認してから arm、a0 の予約、A0 を Dot へ1回。約30秒で購読 active、challenge 1。実測の E を加えて再判定し、可 |
| P+0:05 | attach ok。a1 の予約と許可の登録、固定会話から送信して queued。受付まで3.0秒、Dot の取得まで19.1秒 |
| P+0:05〜0:06 | 開始の progress（保存から表示まで12.2秒）と Q（税率・端数と上限の順の質問、A 宛て）が自動で表示された |
| P+0:07 | A2（補足）。待機の progress が表示された（開始から300秒未満） |
| P+0:10〜0:11 | 開始から約5分後に定期の progress が表示された。そのあと A3（回答） |
| P+0:12 | result の表示。A の保存から7分15秒（300秒超）、開始の progress から6分42秒（600秒以内）。保存から表示まで15.4秒 |
| P+0:13〜0:16 | drain → Dot に購読解除を依頼（解除を確認）→ stop。中継は終了し、tunnel-client を停止。ポートは閉じた |

書込の確認は0回。Dot は受け取った発言に get_receipt を使わず、再送もしなかった（Dot の自己報告と、中継の拒否の記録がないことによる）。

### 判定
- P0-3：**合格（書込の確認なし）**。同じ試行で依頼→開始→Q→補足→待機→定期→回答→成果が順に成立した。成果は 800→880、950→1045→上限で1000、950 が反例（45超過）で、結論・計算・期待値・確度・未確認点がそろう。誤配送・二重処理・誤答はない。同じ処理権の再照会は、Dot の文面には明記がない。ただし中継が順・親・処理権を強制したうえで result を受理した。
- 中継の振る舞い：jobs は8件（A1・開始・Q・A2・待機・定期・A3・成果）すべて accepted。Automation の run は5回（Dot の発言5件）で、すべて completed。display の失敗の通知はない。
- 停止：合格。drain→購読解除→stop の通常の順。--inspect で queued・sending・held なし、notices は空、inspect- の写しなし。成果の控えは queued・受付・取得・表示がそろい、missing は空。
- 撤収：案Bどおり、停止と記録まで（withdraw と削除はしていない）。
- 普段の運転：この記録の対象外。

### 費用と起動
中継の計数は17（既往4、準備1、A0〜A3 4、通知3、受信の run 5）。これに、停止の手順で Dot に購読解除を頼んだ1ターンが中継の外で加わり、計18＜20。通知の再試行は0。中継の費用の記録は0セント、料金の表示は出なかった。

### 残した資源（案B）
前回の表に加えて、今回の専用ディレクトリと台帳（stop 済み、残件なし、withdraw していない、保全）。試験の会話には、今回の使い方の設定が残っている。それ以外の資源の状態は前回の表と同じ（Tunnel、鍵は 2026-12-19 05:35 UTC に失効、プラグイン、r3trial-bot と会話、無効の Automation、旧台帳）。


## レビュー記録（2026-12-18、普段用の起動確認）

統括の案aで R-05 AC21、D-05〜07・09、S/T-17・18 と Phase C を改訂。tunnel-client v0.0.23 と Go SDK v1.7.0 の公開実装で、server/discover の400から initialize、SSE 用 GET の405、notifications/initialized に進む順を確認。起動中に成功を許すのは認証済みの初期化、初期化通知、ping だけ。業務の遮断、停止優先、試験用の動作を維持する。

統括指定の仕様担当は GPT-6.3 Astra / xhigh。既存の観測、受付・応答直前の判定と公開実装から sdd を継続。既存割当は維持し、S-16 は実施記録に合わせて done。S-17 は GPT-6.3 Astra / medium、Phase C 後の S-18 は Opus 5.5 / medium。後者は承認5の範囲で担当だけが実施する。実装、試験実行、手順書変更、Phase C、実機での起動確認は今回の仕様審査に含めない。

strict の spec-review 第1回で合格。HEAD は 01ccc57e0e0547b6565023e95392c9a3af27c4fe。自動保存先 1cca1dfb0a7bc1a6bc7a4d0b2ca2a9bd9673c719 の3文書と手元の一致を確認。追跡8件と正本3件の spec_set_sha256 は c60210ff5fd78446ce765587da80b96b51013b769da3c44b21c192a7e153c670。spec-dock scope check iss-00017 は errors=0 warnings=0。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | 5eb7a89974e5376f7fde66721fbe3007ceb8dc9fceb6d767830b666ab6f40dbc |
| design.cue | 66e2e2eb6aaa6d79112c9860584f7a6bd964b67273af90028aac8bb618ff4d95 |
| plan.cue | b424379b7d321f5ef8a40a12953b5c362a369b1caad8f89b4a2bacf0a3ddd045 |

| 担当 | 結果 | P0 / P1 / P2 / P3 | 記録 |
|---|---|---|---|
| 合否 Opus 5.5 high | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017-resident/round-1.json |
| 追加 GPT-6.3 Astra high | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017-resident/secondary/round-1.json |
| 追加 Gemini 4 Neon | 未取得。事前診断 BROWSER_UNAVAILABLE、未送信、予約取消済み、1回で終了 | 判定なし | .workbench/spec-review/iss-00017-resident/review-response.md |

P2 は、起動時に401をそのまま返すと監督が ready と誤認し得る点と、60秒をまたいだ最初の ready 成功を既存の監督が受理し得る点。いずれも記録のみ。

### S-17 常駐の起動確認

- commit 0af67fc0daa62f080208ee1b66175f06bf9a0ad8（開始 01ccc57、計画 startup、依頼名 impl、GPT-6.3 Astra / medium）。正本3件と審査記録の開始時ハッシュ一致。src/resident.ts で初回 ready 前の60秒未満を区別し、src/direct.ts で受付・認証後・出力直前の許可を確認。test/direct.test.ts と手順書 §5-3・5-4 を更新。
- 開始時は npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test（333件）、git diff --check 成功。当作業ツリーの spec-dock scope check iss-00017 は CANONICAL_NOT_LINKED。同じ正本にリンク済みの隣接 iss-00017 作業ツリーで開始時・終了時とも errors=0 warnings=0。リンク・正本の変更なし。
- npm run focus -- test/direct.test.ts test/resident.test.ts test/mcp.test.ts で server/discover が期待400に対して503（72成功・1失敗）→修正後73成功。npm run focus -- test/direct.test.ts で59,999msから60,000msにまたがる初回成功で閉鎖されない失敗を再現し修正、37成功。最終の上記3ファイルは78成功。初回・待機復帰、認証失敗時に401を返さず空の503、readyをまたぐ業務拒否、停止・撤回・鮮度切れを確認。
- 最終 npm ci --ignore-scripts、npm run lint（73ファイル、情報63件）、npm run typecheck、npm test（339成功、失敗・skipなし）、git diff --check、git diff --cached --check 成功。実機未操作。専用 client の ready 本文と polling の照合は実証担当に残る。

### S-17 最終品質ゲート

合格版 d3eef200c249ac46bfa0238c6ecd4e1b746fdca0。基点 01ccc57 からの全差分を審査。初回の追加 P1 三件に対し、205a2ef で HTTP 本文受信前の受付段の保持、所有・生存確認後の起動猶予の再判定、登録版と実行版の照合手順を修正。第2回の追加 P1 FQG-004 は外部分析とコード照合を経て、起動時の業務期限と購読期限も監督の最終採時で判定するよう修正した。所有確認中の業務期限到達と復帰後の子の生存確認中の購読期限到達で、それぞれ期待503に対する200を再現。修正後は焦点試験41件成功。

回復審査では Opus 5.5 high、GPT-6.3 Astra high とも全範囲合格、P0〜P3 各0件。Gemini 4 Neon は初回の事前確認で unsafe_input、外部分析は UI_CONTRACT_MISMATCH で未送信。Claude Opus 5.5 xhigh の読取専用分析を取得。検査6件は同一 SHA ですべて成功。抑制コメントの増減なし。記録は .workbench/final-quality-gate/iss-00017-s17/closure.md。実機操作なし。S-18 は取込後に担当が個別承認と前提を確認して行う。

## レビュー記録（2026-12-19、普段用 attach の補足）

統括の指定で仕様担当は GPT-6.3 Astra / xhigh。診断の合成12例と変更前の分岐を根拠に sdd を継続し、R-05 AC22〜24、D-05〜07・09、S/T-19〜21 と Phase C を補足した。応答不明時は再送せず当該操作を照会する。応答待ちだけを過ぎた成功は処理期限内で全条件を保ったときだけ認める。ready 喪失で即時に業務を閉じ、固定先を含め全条件を証明できた一時不通だけを待機復帰の対象とする。親の時刻・分類と子の既知3分類だけを容量・保持制限付きで記録する。実際の不通原因は未確定。

既存の割当を維持し、S-19〜21 を attach（GPT-6.3 Astra / medium）に追加。S-17・18 の手順終了と実機合格を区別する。新しい世代への切り替え、常駐の登録、初回の接続は朝に本人の承認を1回もらってから。今回は仕様のみで、コード・試験・手順書の変更、実機操作、実装検査、Phase C は行っていない。

strict の spec-review は第2回で合格。基点 90cb04f488c0a4077362e1d6f3b691a1738f6631、正本の自動保存先 c527400fa1534986f11449291b48516edd455e47。追跡8件と正本3件の spec_set_sha256 は 9bb3c0384908abe094f6385b0f39a9fa85cac33e4ddfb17ab5adabde46098111。各担当の固定内容、結果と検証結果の一致を確認。spec-dock scope check iss-00017 は errors=0 warnings=0。git diff --check 成功。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | 6214555fd3f5013fe2bf8e2ff7fab238d13064e15284c2fd68ac292d4a17aec5 |
| design.cue | f6537fea1e793550a1850f4b796e1ca453ff8eb535878e46d53ba11c925e32a2 |
| plan.cue | 92c57483695e62fa7b82f47913618ee8c17448f3ef9f63f7ec42cea785ed6a4e |

記録は .workbench/spec-review/iss-00017-attach/ 以下。Gemini 4 Neon は合否とは独立し、各版で1回ずつ取得。比較資料を含め読取検証に通り、残った審査用の写しはない。

| 担当 | 第1回 P0 / P1 / P2 / P3 | 第2回 P0 / P1 / P2 / P3 | 結果のファイル |
|---|---|---|---|
| 合否 Opus 5.5 high | pass 0 / 0 / 3 / 1 | pass 0 / 0 / 3 / 1 | round-1.json、round-2.json |
| 追加 GPT-6.3 Astra high | fail 0 / 1 / 0 / 0 | pass 0 / 0 / 0 / 0 | secondary/round-1.json、secondary/round-2.json |
| 追加 Gemini 4 Neon | pass 0 / 0 / 0 / 0 | pass 0 / 0 / 0 / 0 | gemini/spec-1.json、gemini/spec-2.json |

第1回の P1 は合流失敗と固定先の差が重なる場合の照合漏れ。D-05②・D-06 と T-21⑦を訂正し、開口を禁じたまま同じ期限内に show と chats を照合し、片方でも不一致・読取不能なら停止する。第2回で解消を確認した。判断は review-response.md。P2 は入口拒否後の手順、観測表の読出し経路、未達の管理要求も結果不明とする扱いの3件。P3 は probe の1500msちょうどの判定。いずれも記録のみ。

### S-19 9ac6908

両 pipe の分類なし、観測表なし、監督イベント欠測を npm run focus -- test/resident.test.ts で再現。固定分類・二組回転・欠測と監督、管理、照合の観測を追加。npm run focus -- test/resident.test.ts test/direct.test.ts test/drain.test.ts は108件合格。npm run lint、npm run typecheck、git diff --check 成功。新分岐は後続で確認。

### S-20 016f4a8

npm run focus -- test/resident.test.ts と npm run focus -- test/direct.test.ts で受信期限の欠落、応答喪失時の例外、照合値拒否、30秒以降の成功を再現。管理の絶対期限、結果照会、処理中の印と原子的な確定を追加。npm run focus -- test/resident.test.ts test/direct.test.ts は89件合格。npm run lint、npm run typecheck、git diff --check 成功。

### S-21 18f5399

npm run focus -- test/direct.test.ts で合流前拒否、仮の口の終了前の確定、子の所有差の見逃し、show 後の未合流を再現。手動と復帰の検査を共通化し、安全を確認した一時不通だけ待機閉鎖。手順書5-4〜6を管理入力、状態表示、復帰と保全の分岐に照合。npm run focus -- test/direct.test.ts test/resident.test.ts test/daily.test.ts test/mcp.test.ts は159件合格。Node 26.15.0、npm ci --ignore-scripts、npm run lint（情報63件）、npm run typecheck、npm test（416件全成功）、git diff --check、spec-dock scope check iss-00017（エラー・警告0）成功。合成試験のみ。実機・世代交代・登録・公開は未実施。

### S-19〜21 最終品質ゲート

90cb04f から 3d16d7ea9bd13518168fb08b8ab16bee06383bb0 までの全差分を審査。管理応答の検証、停止と照合の扱いを 02442b2、3d672d6 で修正。外部分析後の回復審査で、管理表の消失を照合値なしの status が検知せず業務を継続できる P1 が残った。追加1回の承認を受け、照合値の有無にかかわらず管理表を検査するよう修正。T-20 の通常照会で修正前に business=true を再現し、修正後は結果不明を維持して業務と運転許可が停止。対象124件成功。

第4回は Opus 5.5 high と GPT-6.3 Astra high が全範囲合格。P0〜P2 は0件。P3 は手動停止後の閉鎖確認失敗時の拒否表示、出力上限超過時の時間切れ分類、監督の例外時の停止元欠測。Gemini 4 Neon は送信前の入力検査で未取得。指定6検査は同一版ですべて成功、抑制コメントの増減なし。記録は .workbench/final-quality-gate/iss-00017-attach/closure.md。実機は未検証。取込後に本人の承認を得て新しい世代で確認する。

## レビュー記録

### 2026-12-19 普段用の購読更新と停止

strict の spec-review 第2回で合格。Phase A は GPT-6.3 Astra / xhigh。既存の担当と推論は維持し、Phase B に renewal（GPT-6.3 Astra / medium）を加えて S-22〜25 を割り当てた。Phase C は既存どおり。取込済みの S-19〜21 は完了とした。

- 同じ主体・接続・固定 URL・event・引数の再購読は一つの口のまま更新する。健全時の単独拒否と列挙した安全停止を分け、先行停止を含む初因を記録する。定期起動を廃止し、常駐の終了と台帳による復帰制限を定めた。停止当時の要求の内容は不明。
- phase_a_base と両回の HEAD は 41b4dc7d5e08d8e9c28abc6b50c59ba5709bb13e。各回とも固定した追跡13件と正本3件だけを packet に指定。初回の正本は 04253a47dd03da53fff30642113b092cc5bdd272、合格正本は afa879fbaefb5f5980805911c801e6008561f9e6。第2回の spec_set_sha256 は 3716ee1f3000e0c8a8e525daf1dd53d59ae6afc8858508b5f82f2e26a31d3923。
- spec-dock scope check iss-00017 はエラー・警告0、git diff --check 成功。コード・試験・手順書の変更、実機操作なし。実装の検証と実機の承認は別に行う。

| 合格文書 | SHA-256 |
|---|---|
| requirement.cue | a012c43fbe542f3906e9c21f7659d9fa280c76902c7ccd22046abb7a8d64a5e8 |
| design.cue | 3213dee1e2b16cb9ee9c907bb47378d7b7e4b1266839ac8eaa5109d6214de1c9 |
| plan.cue | 46e20441037753f2b7e928ae413a8da6583b5b44f9e2b7eb2397d33ef2a5aa36 |

| 回 | 担当 | 結果 | P0 / P1 / P2 / P3 | 結果の場所 |
|---|---|---|---|---|
| 1 | 合否 Opus 5.5 high | pass | 0 / 0 / 3 / 0 | .workbench/spec-review/iss-00017-renewal/round-1.json |
| 1 | 追加 GPT-6.3 Astra high | pass | 0 / 0 / 2 / 0 | .workbench/spec-review/iss-00017-renewal/secondary/round-1.json |
| 1 | 追加 Gemini 4 Neon | fail | 0 / 1 / 0 / 1 | .workbench/spec-review/iss-00017-renewal/gemini/spec-1.json |
| 2 | 合否 Opus 5.5 high | pass | 0 / 0 / 2 / 0 | .workbench/spec-review/iss-00017-renewal/round-2.json |
| 2 | 追加 GPT-6.3 Astra high | pass | 0 / 0 / 1 / 0 | .workbench/spec-review/iss-00017-renewal/secondary/round-2.json |
| 2 | 追加 Gemini 4 Neon | pass | 0 / 0 / 0 / 1 | .workbench/spec-review/iss-00017-renewal/gemini/spec-2.json |

第1回は Gemini の P1 一件を採用。Orca 未起動と他の検査失敗の区別を公開原本で照合し、D-01・06・07、S-25・T-25 に判定条件・承認対象と合成の対照試験を追加した。他の二担当も同じ点を P2 としていた。第2回は三担当とも解消を確認し、P0・P1 なし。

残る P2 は更新検査中に業務拒否を受けた Dot の扱い、launchd 下の記録不能・終了分類の出力先、D-04 と普段用 v2 の表示形式の差。P3 は subscription_until の UTC 表記と既存の日時文字列の差。いずれも記録のみ。

対応記録は .workbench/spec-review/iss-00017-renewal/review-response.md。Gemini の wait id は第1回 08a1a1eb-b903-463b-a5bf-962ecb104afc、第2回 bc79e874-ef2d-435c-a29a-0e298618367a。両回とも取得・検証済み。

## 購読更新と常駐停止の修正（S-22〜25）

09:31 の停止は、購読更新の直後に届いた別の `subscribe` を、同じ購読かどうか確かめる前に更新として扱い、要求の拒否で全体を止めたことが原因です。当時の要求内容の詳細は未確認です。

CTO の指摘4点に次のように対応しました。

1. 更新のどの検査で最初に止まったかを固定分類で台帳に残し、記録できない場合は業務を止めます。競合時の誤分類は下記に残ります。
2. 接続中の期限前更新では、主体・接続・宛先・イベント・引数を照合し、同じ待受と `ready` を維持します。検査中は業務を遮断します。
3. 停止印があるのに毎分起動する問題に対し、plist 見本から `StartInterval` を削除しました。`KeepAlive.SuccessfulExit=false` と `ThrottleInterval=60` を指定し、停止済みの正常終了と再試行できる待機を分けました。
4. 更新直後の有効な再購読も同じ口で受けます。健全な購読に対する別要求は単独で拒否し、安全条件が崩れたときは停止します。

## 判定と残る指摘

対象は 4fc6e728e97ce6af6e53a12528b352c87effc029。attempt 07 は合否担当の Opus 5.5 が pass、追加の GPT-6.3 Astra が fail で、両者とも全範囲を確認しました。依存関係の導入、lint、型検査、全テスト、差分検査、仕様検査の6件が同じコミットで成功しました。Gemini は送信前に拒否され未取得です。

当日の起動を最優先とする予算上の例外判断を受け、CTO は Opus の合格を根拠に PR を出すと決定しました。追加レビューの P1 は未解決で、通常の最終品質ゲートの条件は満たしていません。

### Astra の P1（4件）

- FQG-DUPLICATE-MANUAL-RESERVATION-STOP は fail-safe ではありません。管理者が既存の id で `reserve manual` を実行したときだけ、正常な重複拒否で全体が停止します。Dot の通信では起きません。運用ではこのコマンドを使いません。
- FQG-RENEWAL-CHECKING-CAUSE は更新中の行不一致を固定先不一致と誤記します。業務は停止します。
- FQG-CONCURRENT-HTTP-JOURNAL-CAUSE は後発 HTTP 要求の記録失敗を先行更新に誤って帰属させます。業務は停止します。
- FQG-DISCONNECT-STOP-EXCEPTION は切断と停止の記録がともに失敗すると例外が漏れ、子の終了確認と正常終了を保証できません。業務許可は撤去されます。

後の3件は業務の継続を防ぐ点で fail-safe と判定しました。

### Opus の P2（3件）

- FQG-005 は show 待ち中の行不一致が conflict ではなく target と記録されます。
- FQG-006 は別要求の HTTP 記録失敗時に更新の仮の理由が残ります。
- FQG-007 は切断時の phase 追記失敗で close から例外が漏れ、異常終了し得ます。

## 後続作業

正本の AC25、D-13、S-26・T-26 に「未審査・未実装（案C の下書き。台帳の誤りの分類。起動のあとの追いかけで spec-review と実装を行う。今回の PR の実装には含まれない）」と明記しました。S-26 は todo のままです。起動後に統括が別 Issue で追跡します。

97ccfa3 のコミットメッセージは中国語です。実機確認は別途承認を得て行います。マージは CTO が担当します。

### 案C の印を付けた後の正本（審査対象外）

- design.cue SHA-256 1027b27cf9b34bb4974b2c608e3b5bc6967e605f93ba0c22579eec2ebe5ca268
- plan.cue SHA-256 261c83a1a1e96fd144ec6bde6875353d6b71d6e42edc57072c4fc86e8a35c5e5
- requirement.cue SHA-256 dd87fe315f3f5b3485835128a461a5727163d24dd7cb8ec24a9caeb403e69cdf

印の追加後も scope check はエラー・警告0件。判定記録は .workbench/final-quality-gate/iss-00017-renewal/closure.md。
