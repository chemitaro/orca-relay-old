---
種別: レポート（Issue）
ID: "iss-00013"
関連GitHub: ["#13"]
最終更新: "2026-12-17"
依存: ["requirement.cue", "design.cue", "plan.cue"]
---

# Result Summary

詳細: [Report Guide](../../../docs/authoring/report.md)

## Outcome

経路 b の管理応答に有効な購読の期限を追加し、実証の進行・停止・撤収手順を更新した。

## Verification

2026-12-17、最終品質ゲート合格。対象は ad9c1be4efb25e34372017310627161be80733b8 から 4e6333514d323db324f9482dadefa46261ce7bba まで。Node 26.15.0。記録は .workbench/final-quality-gate/iss-00013/ 配下。

- 試行01（5de7b6e）は全検査成功、合否担当が手順書に P1 を6件指摘。先行検証の証拠不足、5分境界をまたぐ検証、送信時刻の欠落と着信後の拒否、遅着と手動補助の重複、読取後の測定時点、台帳照合不能時の外部権限の残存を机上で再現した。
- 4e63335 で手順書を修正。同じ例で、段1前の保留、5分ちょうどの中止と停止確認、観測不能と着信後失敗の区別、再照合・予約・重複排除前の補助禁止、最後の読取直後の測定、証拠を保全しながらの外部権限解除を確認した。
- 試行02 は GPT-6.3 Astra / medium が全範囲と先の6件を確認し合格。P0〜P3 各0件。attempts/02/review.check.json と同じ SHA で npm ci --ignore-scripts、npm run lint、npm run typecheck、npm test、git diff --check、spec-dock scope check iss-00013 がすべて終了0（attempts/02/tests/manifest.json）。仕様検査は同じ正本へのリンクがある main 側で実施した。
- Gemini 4 Neon は初回が preview の worktree_changed で未送信。試行02 は送信後 STALLED、同じ依頼の回収は late、追加指摘なし。有効な結果は未取得。再送なし。

## Residual Risks / Follow-ups

実操作は行っていない。実証の承認、本人が確認できる期限の観測元、時間の未決事項と実機の成否は iss-00006 で扱う。CI の結果確認は統括が担当する。

## レビュー記録

### 2026-12-17 仕様化と予行の照合

- 基点 ad9c1be。経路 b の status に active の行だけ UTC ミリ秒表示を加える。実証の承認、期限観測元の事前合格、実機での成立は未判定。
- 手順書の当初7群をすべて採用。実証 iss-00006 の版・due・期限は D-01〜03 と S-02、順序・予行・未着は D-03 と T-04、貼付文・控え・予約は rehearsal と D-02・04、進捗と対照は D-06 と S-07、無操作と書込確認は T-05 と D-04、委任・囮・利用枠と判定は R-03 と D-05、未起動撤収は D-07。14回は本人の補足・回答込みの見積で、実績とは別。統括だけで本人側の期限確認を済ませる扱いは R-01 と D-03 に反するため採用しない。
- 追加予行の手順差異18件を全件採用。D-06 に順に対応付けた。旧版の status が期限を返さないという記述は現状の説明に限定。実証 plan の S-01 の進捗だけが変わり、done を todo に戻して読み取った内容のハッシュは合格版と一致。参照元は編集していない。
- 時間6件は実証で裏付けられる制約のみ採用。①両側の厳密な不等式、②開始前の上積みと開始後の固定、③撤収見積と最低10分、④対照を先に省く条件、⑤処理権と確認待ち、⑥本人の表示確認と応答時間。試算を規則にしない。
- 統括に返す未解決事項は購読完了の許容窓と早い場合の arm 待機可否、遅延を見た due の上積み、撤収見積・end と打切り、確認待ちと本人応答の個別予算、確認待ちのまま期限切れの P0-1 判定。22〜28分や撤収25分は予行の仮定。期限は検証完了時からでなく受付時から計算する。本人が閲覧できる観測元の適格性も実証 S-02 で裏付けるまで未確定。
- 初回 .workbench/spec-review/iss-00013/round-1.json は Opus 合格 P2 3、secondary/round-1.json は GPT 合格 P2 0、双方 P0・P1・P3 0。初回 Gemini は自動保存前の準備中止後、再準備したが待機中に参照先が変わり stale、未送信。追加入力もあり初回は最終判定に使わない。

### 更新版の合格記録

- spec-dock scope check iss-00013 は errors=0。既存の説明ひな形の警告1。作業ツリーにリンクがないため同じカタログの main 側で検査。
- standard、基点 ad9c1be4efb25e34372017310627161be80733b8、clean。判定は合格。以下のパスは .workbench/spec-review/iss-00013/ 配下。
- Opus 5.5 high（round-2.json）合格、P0/P1/P3 0、P2 2。本人の観測元としての管理端末の適格性、稼働中の失効による緊急停止と撤収時間の関係。
- GPT-6.3 Astra high（secondary/round-2.json）合格、P0/P1/P3 0、P2 1。購読更新と attach が重なり拒否後も phase が active の場合の照合。
- Gemini 4 Neon は queue_timeout で未取得。送信後 STALLED、同じ依頼で recover しても STALLED、終了20。再送なし。gemini/state.json の予約と failed-runs を保全。回収は同じ版の review-run recover に限り、遅着の指摘は別途統括へ。現時点で遅着回答・追加の指摘なし。
- 合格版 SHA-256
  - requirement.cue 97744382cc5b1c05311486a24158195c40692f5b1d05fb50cab92ee1994096bb
  - design.cue 67acf29e0d35f639afe5b7ba2fc5bc0891afe3faaaf3494d9d7e2667d2815f76
  - plan.cue 8c72dae3071067f18c5208b46fc81cc5150a176d46e4afb3996e3a3687af1416

## S-01 管理応答で現在の購読期限を確かめる

- 2026-12-17。基点 ad9c1be4efb25e34372017310627161be80733b8、合格版3文書の SHA-256 一致。Node 26.15.0。変更前は下記の全検査成功、232/232。
- npm run focus -- test/p0.test.ts は変更前の実装で89/91成功。T-01 は期待 2027-01-15T08:01:30.001Z に対して undefined、T-02 は none で subscription_until: null が欠落。証拠は .workbench/implement/iss-00013/red.log。表示変更後は91/91成功。
- D-01、AC1〜3。従来の読取位置で同じ行から状態と期限を表示。active は UTC ミリ秒の文字列、none・checking・off は null。合成時計と模擬先で短期・上限・省略・end による短縮、経過・更新・検証待ち・失効境界、連続照会時の全欄と送信・実行回数を照合した。
- npm ci --ignore-scripts、npm run lint（56ファイル、既存と同数の情報30件）、npm run typecheck、npm test（234/234）、git diff --check、main 側の spec-dock scope check iss-00013（errors=0、既存 EXPLANATION_SKELETON 1件）が成功。baseline.log と checks.log に記録。S-02 未着手、実機未検証。
- S-01 commit 98c72806df6a8d44e5abd370edfb4788525e5b5f。git-autocommit 成功、対象2ファイルのみ、作業ツリー clean。

## S-02 実証手順の進行・停止と後始末を照合する

- 2026-12-17。基点 98c7280、合格版 requirement・design の SHA-256 一致、plan は S-01 の status 差だけ（todo に戻したハッシュが 8c72dae…）。iss-00006 の3文書は verification の値と一致（plan は eeae886…）。Claude Opus 5.5 / medium（plan の guide）。
- 先に差を .workbench/implement/iss-00013/s02-diff.md に記録（18点・時間6点の根拠・節・判定・未決）。その後 docs/runbook-b-ja.md を更新。D-02〜06、AC4〜7。
- 取り入れたもの：冒頭に iss-00006 優先と未決の一覧、§1 に subscription_until と T-16 の模擬範囲、§1-1 段1前の確認（三条件・原本5項目・期限の観測元・版・段8机上予行・時間見積）、§2 行4・5・6、§3 書込の確認と期限の停止、§4 実行順と時間の関門（80分下限・両側の不等式・段7後50/40分・段8前40分・段9前30分・合成例・実効期限・対照の別枠）、段4・5 の前半と後半・囮、段6 の書込方針と5ツール固定、段7 の貼付準備→arm→reserve→送信→同じ status 応答で phase・subscription・challenges・subscription_until の照合と本人の観測元・未着5分類・停止、段8 の関門と予行、段9 の本人の直接指示・Bot 投稿・予約・get_receipt・300秒・無操作・手動補助・順の拒否・14回、読取の記録の全体 Usage 必須・委任・囮、段10 の条件と受領一度、§5 の列、§6・7 の未起動 7-0 と囮の撤収、§8 の三値、§9 の7項目、付録A の監視全文と4文。
- 未決として残したもの（固定値を補わず「iss-00006 の仕様で決める」と記載）：購読完了の許容窓、早着時の arm 待機、due の上積み、撤収見積と end・打切り、確認と本人応答の予算、確認待ち失効時の P0-1 判定、本人が見られる期限の観測元。
- 机上照合 T-03〜05：欠落0、旧記述の矛盾0（詳細は s02-diff.md）。付録A は iss-00006 plan rehearsal と一致、合成置換で未置換0・最大3270バイト。
- 検査：npm run focus -- test/p0.test.ts 91/91、npm run lint（56ファイル、既存と同数の情報30件）、npm test 234/234、git diff --check 成功（s02-checks.log）。main 側の spec-dock scope check iss-00013 errors=0（既存 EXPLANATION_SKELETON 1件）。plan の S-02 を done に更新。手順書の実操作は実行していない。実機未検証。
- S-02 commit 5de7b6e（git-autocommit 成功、docs/runbook-b-ja.md のみ、作業ツリー clean）。
