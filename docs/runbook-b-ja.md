# 経路 b の実証手順書（承認後専用）

Orca の試験 Bot と Dot を、カスタム MCP を Secure MCP Tunnel の向こうに置く経路 b でつなぎ、P0-1 接続・P0-2 読取・P0-3 質問と再開の往復を実物で確かめるための手順です。仕様は SpecDock の `iss-00010`（設計 D-01〜D-10）、承認の判断シートは todo `t-4bsx` です。

- **この手順書の操作は、`t-4bsx` の7行を本人が承認するまで一つも行いません。** 承認がなければ、使えるのは「1. 版と再現（合成）」だけです。
- 承認があっても、Orca の設定とネットワークの設定は変えません。公開の入口（Tailscale Funnel など）、OAuth への切替え、プランの変更には進みません。どれも別の承認です。
- 公開してよいのは別名と判定だけです。ID・本文・鍵・購読の値・パスは、Git の外の非公開の記録にだけ書きます。
- 実物の合否は、この手順書を書いた時点では未判定です。結果は実証の Issue（SpecDock `iss-00006`）で扱います。

## 0. 担当

| 担当 | する人 | 主な役目 |
|---|---|---|
| 本人 | 承認した本人 | Platform・ChatGPT・Dot・macOS のユーザーの操作、費用の確認、Bot 作成の受諾 |
| 統括 | 実証を采配するエージェント | 承認の照合、設定・資格の準備、中継と tunnel-client の起動と停止、管理入力、記録、照合 |

入口の確認（ChatGPT Pro の画面に「カスタム MCP サーバーを追加」があり、接続はサーバー URL と Tunnel、認証の既定は OAuth）は 2026-12-17 に本人が済ませています（`t-4bsx` §2）。

## 1. 版と再現（合成）

承認の前後を問わず、実物に触れる前に、承認した SHA で次を順に実行し、すべて exit 0 を確かめます。1〜4 は CI（`.github/workflows/checks.yml`）と同じ順です。

1. `npm ci --ignore-scripts`
2. `npm run lint`
3. `npm run typecheck`
4. `npm test`
5. `git diff --check`
6. `spec-dock scope check iss-00010`

| もの | 値 | 照合 |
|---|---|---|
| Node.js | 26.15.0 | `.node-version`、`node --version` |
| Orca | 1.4.312 | `orca --version`。`trial.json` の `version` は 1.4.312 だけを受け付ける。違う版なら止めて仕様を照らし直す |
| 中継 | 承認した40桁の SHA | `git rev-parse HEAD` と `trial.json` の `sha` が一致し、作業ツリーが clean |

`test/p0.test.ts`（T-12）は、この手順書の段 7〜11 と同じ入力と順序（発見 → `arm` → `reserve` → 購読 → `reserve` → `attach` → 依頼 → 進捗 → 質問 → 補足 → 5分後の進捗 → 回答 → 再開 → 成果 → `control` → `notices` → `drain` → 解除 → `stop`）を模擬の宛先でたどります。実物の前に `npm run focus -- test/p0.test.ts` で同じ順を確かめます。

## 2. 承認7行と各段

`t-4bsx` §6 の7行を、担当・条件・入力・観測・費用・停止・撤収に分けます。行7は全段に掛かります。

| 行 | 認めること | 担当 | 条件 | 入力 | 観測 | 費用 | 停止 | 撤収 | 段 |
|---|---|---|---|---|---|---|---|---|---|
| 1 | この Mac で中継と Orca 側の受け口を試験の時間だけ動かす。合成の Git を試験用ディレクトリに置く | 統括 | preflight が 0、承認 SHA、試験枠内 | `trial.json`、資格3ファイル、`node src/reading.ts` | `status` の `phase`、2つの待受 | 電力と作業時間 | 期限、`drain`・`stop`、異常で自動停止 | `--inspect` の `withdraw`、合成 Git・採点表の削除 | 1, 5, 11 |
| 2 | 資格：tunnel-client の実行用 API キー1つ、Events の署名の秘密、転送元・Bot・DB の照合用乱数。Dot から中継は認証なし。保管は Git の外 | 本人（キー）、統括（乱数） | キーは Read+Use、乱数は32バイトで3つとも異なる | Platform の画面、乱数の生成 | preflight 0、tunnel-client の doctor | キーは0、使った分は行7 | 流出の疑い、読取失敗、ファイルの変化で停止 | キー失効、写しと乱数の削除 | 3, 5, 11 |
| 3 | 個人の Platform の組織に試験の Tunnel を1つ作り、ChatGPT に関連付け、tunnel-client を動かす | 本人（作成・関連）、統括（client） | Read+Manage、1利用者・1関連先、料金表示なし | Tunnel の名前、関連付けの操作 | Tunnel の ID、client の ready と polling | 原本に記載なし。表示が出たら作成前に止める | 料金表示、共有 Tunnel、専有を失う | client 停止 → 関連解除 → Tunnel 削除 | 2, 5, 11 |
| 4 | ChatGPT に試験の MCP を登録し、試験の出来事を1つ購読する | 本人（登録・監視の保存）、統括（`arm`） | 認証なし、5ツールとイベント1つの発見、`arm` から5分以内 | 登録画面、監視の指示文 | `status` の `subscription` が `active`、challenge 1、本人の画面の監視 | 通知と Dot の起動 | 発見・購読が不成立なら Bot を作る前に止める | 監視解除と配達停止の確認 → 登録削除 | 6, 7, 11 |
| 5 | Mac を Dot につなぎ、内部の担当に合成のリポジトリだけを読ませる。試験専用の標準ユーザーでつなぐ。実データの読取は認めない | 本人（ユーザー・Computers）、統括（コピーと採点） | 隔離の確認済み、`reserve read` の後だけ | 読み取り専用コピー、依頼の `request.json` | 内部の担当の主体・端末・根拠、採点 | ローカルタスクは共通の枠を使う。5回まで | 隔離不成立、主体・モデル不明、漏えいの疑い | Revoke access、試験ユーザーの削除 | 4, 5, 9, 11 |
| 6 | 試験 Bot・固定の会話・Automation を1つずつ作り、合成の依頼・質問・答え・進捗・結果を送る。返事を1度送らない対照を1回 | 本人（Bot の受諾）、統括（作成・`attach`・投稿・照合） | 購読成功の後だけ。会話は Home でない専用の1つ | `bot tools add`、`automations create`、`attach.json` | 発言ごとの ID・本文・親・控え・表示、run の ID | Orca の Bot 起動の数回分 | 照合不能、別会話、表示欠落で止める | Automation・ツール・会話・Bot の削除。送ったことと推論は戻せない | 8, 9, 10, 11 |
| 7 | 上限：OpenAI 側の追加の支払いは承認から14日で合計 30 USD まで（Pro の月額は対象外）。Orca は0。試験は3時間以内。Dot と Bot の起動は合わせて20回まで、ローカルタスクは5回まで。終わったらデータを消す | 統括（照合・反映）、本人（明細） | `trial.json` と `usage` に反映 | Platform の累計、実起動の数 | `status` の `launches`・`reads`・`cents` | 最大 30 USD | 20 USD 超、予想外の料金表示、残枠不明、上限到達、撤回で全停止し、本人が明細を確かめる | 段 11 | 全段 |

撤収の順（`t-4bsx` §6）：受付と配達を止める → 購読を解除する → Tunnel を閉じる → Mac の接続を外す → 資格を失効させる → データを消す。

## 3. 上限と中止

中継は次を起動前と稼働中に強制します。人が数える分は統括が `usage` で反映します。

| 上限 | 中継の扱い | 人の扱い |
|---|---|---|
| 3時間 | `end ≤ start + 3時間`。`end` で停止、`end` の10分前（作業打切り）で `drain`。壁時計と単調時計の早い方、時計の逆行は停止 | `start` は入口確認を除く最初の実操作の直前。準備と撤収を含む |
| 承認から14日 | `end ≤ approved + 14日` | 試験ごとに14日枠を戻さない |
| 起動20回 | 起動前の累計 `launches` は19以下。予約で加算し、20件目の後に停止。21件目は並行でも0 | 中継の外の起動（追加ターン、手動の確認）を実際の数と突き合わせ、`usage` の `extra` で足す |
| ローカルタスク5回 | 起動前の累計 `reads` は4以下。`reserve read` で加算し、5回目の後に停止 | Dot の端末でのタスクの数を照合し、`extraReads` で足す |
| 20 USD | `cents` は2000（セント）以下。超えれば `usage` が停止 | 本人が Platform の累計と未反映分を確かめ、統括が反映 |
| 30 USD | `cents + forecast ≤ 3000`。見込みを含めて守れなければ起動しない | 新しい作用の見込額を `forecast` に入れる |
| Orca の追加課金 | `usage` の `orca` は0だけ | 表示があれば停止 |

次のどれかが起きたら、その段で止め、本人に判断を戻します（F-01）。

- 料金の表示が出た、または予想と違う（作成の前に止める）。
- 承認の撤回、残枠や明細が不明、上限に達する見込み。
- 発見または購読が不成立（Bot・Automation を作る前に止める。OAuth への切替えは別の承認）。
- 端末の隔離を確認できない、読取の主体やモデルを証明できない（P0-2 だけを止め、理由付きの未判定にする。P0-1・P0-3 は独立に安全なら続けてよい）。
- 漏えいの疑い、転送元・宛先・会話・署名の不一致（F-02。拒否し、自動の代わりの経路を使わない）。

## 4. 実行順

`t-4bsx` §9 の手順を、段と対応させます。§9-1（入口を見る）は済んでいます。

| §9 | 段 |
|---|---|
| 1 入口を見る | 済み（段 0） |
| 2 Tunnel を作る | 段 2 |
| 3 実行用の API キーを作る | 段 3 |
| 4 試験の macOS のユーザーを作り、Dot につなぐ | 段 4 |
| 5 統括が中継・tunnel-client・合成のリポジトリを用意する | 段 1, 5 |
| 6 MCP を登録する | 段 6 |
| 7 Dot に使わせる | 段 7 |
| 8 撤収の後 | 段 11 |

段 8〜10（Bot・主試行・対照）は §9 にない統括の作業で、行6の承認で行います。

### 段 1　承認の照合と設定（統括、約5分、行7・1・2）

1. 承認7行、対象の版、実行主体、契約、費用、残り時間と撤収の余裕を照合し、記録欄に書く。
2. Git の外に専用ディレクトリを作る。本人だけが読み書きできる 0700 で、どの親にも `.git` がないこと。中のファイルは 0600。
   ```sh
   umask 077
   mkdir <専用ディレクトリ>
   ```
3. 照合用の乱数を3つ、改行なしで作る（転送元・Bot・DB 保護。3つとも異なること）。
   ```sh
   cd <専用ディレクトリ>
   for f in forwarder bot seal; do
     node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64"))' > "$f"
   done
   ```
4. `src/trial.example.json` を `trial.json` に写し、値を埋める。見本は無効で、preflight は1を返します。

   | 項目 | 入れる値 |
   |---|---|
   | `mode` / `enabled` | `"b"` / `true` |
   | `approvals` | 承認された7行に対応する `true` を7つ |
   | `approved` / `start` / `end` / `due` | 承認日時、最初の実操作の直前（この段の preflight より前。段 2 以降を含む）、試験の終了（撤収の余裕を含める）、主試行の回答期限（UTC のミリ秒）。`approved ≤ start ≤ 現在 < due < end − 10分`、`end ≤ start + 3時間`、`end ≤ approved + 14日`。`due` は例えば開始から60分 |
   | `cents` / `forecast` | Platform の追加支払いの累計（セント、2000以下）と見込額。合計3000以下 |
   | `launches` / `reads` | これまでの起動数（19以下）とローカルタスク数（4以下） |
   | `confirmed` / `exclusive` | 上限の確認と専有の確認（どちらも `true`） |
   | `trial` / `owner` / `connection` / `range` / `scope` | 試験・所有者・専用接続・作業範囲・試験版の別名（英数字と `_-`） |
   | `context` | 試験ごとの不透明な `context_ref`（32文字以上） |
   | `generation` | 1 |
   | `sha` | 承認した中継のコミット（40桁） |
   | `dotPort` / `botPort` | 異なる2つのポート（1024〜65535） |
   | `origin` | 許可する HTTPS の Origin（パスなし） |
   | `executable` | Orca の CLI の絶対パス（名前が `orca`） |
   | `version` | `"1.4.312"` |
   | `forwarder` / `bot` / `seal` | そのまま（資格ファイルの固定の名前） |
5. 事前検査を実行する。外部通信・起動・DB 作成をしません。
   ```sh
   node src/main.ts --preflight <専用ディレクトリ>/trial.json
   ```
   - 期待：exit 0、表示なし。
   - 失敗：exit 1 と `trial: invalid or incomplete`。値を直して再実行する。preflight の成功は承認や外部での利用可否を証明しません。
   - 起動後は `trial.json` と資格ファイルを書き換えません。変化を検出すると中継は停止し、元に戻しても再開しません。累計の変化は `usage` で反映します。

### 段 2　Tunnel を作る（本人、約3分、行3、§9-2）

1. Platform の設定 → 組織の Tunnels（個人の組織）で、試験の Tunnel を1つ作る（Read+Manage）。
2. 自分の ChatGPT に関連付ける。共有の Tunnel や、ほかの利用者・関連先を足さない。
3. tunnel の ID を、統括が示す Git の外のファイルに置く。
- 停止：料金の表示が出たら、作る前に止めて統括に知らせる。

### 段 3　実行用の API キーを作る（本人、約2分、行2、§9-3）

1. 同じ Platform で tunnel-client 用のキーを作る（Read+Use）。
2. 段 2 と同じ Git の外のファイルに置く。チャット、リポジトリ、ログに貼らない。
- 中継はこのキーを読みません。tunnel-client の専用プロセスにだけ渡します。

### 段 4　試験ユーザーと Computers（本人、約7分、行5、§9-4）

1. 新しい macOS の標準ユーザーを作る。
2. そのユーザーから実ファイル・共有・クラウド同期・既存のホーム・中継・採点表・資格・他の端末に届かないことを先に確かめる。届くなら接続しない（P0-2 を止める）。
3. そのユーザーで ChatGPT のアプリにサインインし、Dot の Computers で Allow → Allow access。アプリは開いたまま、オンラインを保つ。
- 枠：Dot が端末のファイルを扱うローカルタスクは ChatGPT・Codex の共通の利用枠を使う（5回まで）。

### 段 5　中継・tunnel-client・合成 Git（統括、約10分、行1・2・3、§9-5）

1. 合成 Git を別の管理領域に作る。引数は新しい空のディレクトリだけです。
   ```sh
   node src/reading.ts <新しい管理用ディレクトリ>
   ```
   - 出力：`north/`・`south/`（どちらかが不具合の版）、`request.json`（依頼）、`answer.json`（採点表。操作者だけが読む）。
   - 前回の上限・入力・識別文字列と重なれば、出力を捨てて作り直す。
   - 隔離先で `git fsck --full` を実行し、`request.json` の両コミットと基準を照合する。
   - `north/` と `south/` の読み取り専用のコピーだけを試験ユーザーに渡す。`answer.json` と税込の条件は渡さない。範囲外の拒否は、合成の拒否用ファイルとリンクだけで試す。
2. 中継を起動する。管理入力はこの端末の標準入力に1行ずつ書きます。**標準入力を閉じると停止します。**
   ```sh
   node src/main.ts --enable-b <専用ディレクトリ>/trial.json
   ```
   - 期待：Dot 側のポートだけが待ち受ける。Bot 側は `attach` まで開かない。
   - 失敗：`closed` と exit 1。設定を直し、台帳（`ledger.sqlite3*`）が残っていれば段 11 の手順で片付けてから、新しい台帳で始める。
   - 確認：`{"command":"status"}` で `phase` が `active`、`subscription` が `none`。
3. tunnel-client を試験プロファイルで設定する（構文は tunnel-client の公開文書 configuration.md に従う）。
   - `--tunnel-id <段 2 の ID>`、`--mcp-server-url http://127.0.0.1:<dotPort>/mcp`。
   - `mcp.extra_headers` に `X-Relay-Forwarder` を、`forwarder` ファイルの `file:` 参照で設定する。
   - `mcp.oauth_discovery` は `disabled`。
   - `CONTROL_PLANE_API_KEY` は tunnel-client の専用プロセスにだけ渡す。
4. doctor を実行し、続けて run。ready と polling を確かめる。
- 失敗：転送元が欠落・不一致、別の `Authorization`、重複ヘッダー、Host 違いは中継が拒否します。値を引数やログに出さずに設定を見直します。

### 段 6　MCP を登録する（本人、約3分、行4、§9-6）

1. Plugins → プラス → 「カスタム MCP サーバーを追加」→ 名前（試験の別名）。
2. 接続は Tunnel で段 2 のものを選ぶ。認証は「認証なし」（既定の OAuth から変える）。
3. 危険性の確認 → 作成 → ツールが5つ見えることを確かめる。
- 停止：ツールが5つでない、エラーが出る。Bot を作らずに統括に戻す。

### 段 7　Dot に使わせ、購読する（本人と統括、約3分、行4、§9-7）

1. 本人：Dot でその Plugin を使えるようにする。
2. 統括：Dot 側の発見（ツール5つ、イベント1つ）が中継に届いたあと、購読の受付を開け、監視の設定の分を予約する。受付は5分間です。発見の前の `arm` は拒否されます。
   ```json
   {"command":"arm"}
   {"command":"reserve","data":{"kind":"manual","id":"monitor"}}
   ```
3. 本人：統括が渡す1文の指示を Dot に保存させる。例（`<context_ref>` は試験の値）：
   > 試験の購読 `<context_ref>` に新着の依頼が来たら list_messages と get_message で読み、内部の担当に指定のファイルを読ませ、要れば同じ依頼宛てに質問して答えを待ち、結果を同じ依頼宛てに投稿してください。
4. 統括：`{"command":"status"}` で `subscription` が `active`、`challenges` が1。本人：Dot の画面で監視が保存されたこと。
- 停止：**購読成功の双方の証跡（中継の `active` と本人の画面）がなければ、ここで止めます。** 5分を過ぎた、検証が失敗した場合も、中継は停止します。Bot・Automation は作りません。

### 段 8　Bot・会話・Automation（本人と統括、行6）

購読が成功したあとだけ行います。発言の本文を CLI の引数に入れません。

1. 試験 Bot を作る。本人が画面で受諾する。他の稼働会話・共有・自動化・外部連携がないこと。
2. Bot の専用ツールを登録する。
   ```sh
   orca bot tools add "<node の絶対パス> <リポジトリ>/src/bridge.ts <専用ディレクトリ>/trial.json" --name <試験名> --bot <試験 Bot>
   ```
3. Home でない専用の会話を1つ作り、`orca bot chats --bot <試験名>` でその会話だけを照合する（内容は転記しない）。
4. Automation を作る。定時は無効のまま、結果の追加配送なし。
   ```sh
   orca automations create --name <試験名> --bot <試験名> --runs-in chat:<会話ID> --results-to none --trigger weekly --day 0 --time 09:00 --disabled --prompt "新着一覧から未処理分だけを取得し、この会話に出所・ID・本文を表示する。" --json
   ```
5. 専用ディレクトリに `attach.json`（0600）を置く。
   ```json
   {"trial":"<context>","generation":1,"runtimeId":"<実行先>","range":"<range>","bot":"<Bot ID>","chat":"<会話ID>","automation":"<完全な UUID>","updatedAt":<作成時の更新時刻>,"prompt":"新着一覧から未処理分だけを取得し、この会話に出所・ID・本文を表示する。","exclusive":true,"isolated":true,"connected":true,"home":false}
   ```
6. 初回の Bot の分を予約し、結び付ける。
   ```json
   {"command":"reserve","data":{"kind":"manual","id":"initial"}}
   {"command":"attach","data":{"saved":true}}
   ```
   - 期待：`{"result":"ok"}`、`status` の `attached` が `true`、Bot 側のポートが開く。
   - 中継は `automations show <UUID> --json` で、id・更新時刻・固定文・無効・precheck なし・会話・`resultsTo=none` を照合します。合わなければ停止し、run は0です。
- 試験中は Automation・会話の編集、別会話、他の起動をしません。

### 段 9　主試行（統括、行6・5、5分を超える）

`client_msg_id` は発言ごとに試験内で異なる値を、送る前に記録します。発言ごとに中継の控え（`get_receipt`）と会話の表示を照合し、記録欄に書きます。

| 順 | 送る側 | 種類 | 記入例 | 照合 |
|---|---|---|---|---|
| 1 | Bot | `request` | `request.json` の中身（依頼。答えは入れない） | `queued` の後、推論を待たず別作業を始めた時刻。通知、Dot の自動起動、`get_message` で同じ ID と本文 |
| 2 | Dot | `claim_task` | `task_ref`・依頼の ID・`processing_generation` 1 | `granted` と `claim_ref` |
| 3 | 統括 | `reserve read` | `{"command":"reserve","data":{"kind":"read","id":"reader"}}` | 読取の前に1回 |
| 4 | Dot | `progress` | 開始。確認済み・作業中・不足・次回の予定 | 会話に出所つきで表示 |
| 5 | Dot | `question` | 税込の条件を尋ねる | 依頼宛て。表示 |
| 6 | Bot | `message` | 補足（確認中であること）。質問を閉じない | 質問の `reply_ref` |
| 7 | Dot | `progress` | 待機中 | 表示 |
| 8 | Dot | `progress` | 開始から5分の定期進捗。質問が未解決 | 5分を超えた時刻 |
| 9 | Bot | `answer` | 税込は入力の11/10、その後に上限を適用（Bot だけが知る条件） | 一度だけ。質問宛て |
| 10 | Dot | `claim_task` 再照会 | 同じ値 | `started`、同じ処理権で再開 |
| 11 | Dot | `result` | 両版の履歴と差分、行番号、識別文字列、反例、計算、期待値、修正案、担当と端末、範囲、確度、未確認点 | 依頼宛て。`scope_ref` は試験版。`answer.json` で採点 |

- Dot の発言を会話で見たら、表示を記録する。
  ```json
  {"command":"display","data":{"trial":"<context>","actor":"<Bot ID>","chat":"<会話ID>","generation":1,"source":"dot","at":<表示時刻>,"message_id":"<ID>","text":"<本文>","runId":"<run の ID>","display":"<表示の参照>"}}
  ```
- 起動の見積もりは、監視1、初回 Bot 1、通知4、run 5、対照1 の合計12（手動の確認を1回足すと13）。各段の前後で `{"command":"status"}` の `launches`・`reads` と実際の数を照合し、多い分は `usage` で足す。
  ```json
  {"command":"usage","data":{"at":<確認時刻>,"cents":<累計セント>,"forecast":<見込み>,"orca":0,"confirmed":true,"extra":<追加起動数>,"extraReads":<追加タスク数>}}
  ```
  `usage` が受け付けられなければ中継は停止します。
- 手動で起動した場合、人の追加入力があった場合は、無人の起動に数えない。2xx だけで成功にしない。

### 段 10　返事を止める対照（統括、行6、1回）

主試行の成果を取得・表示したあと、作業打切りまで余裕がある時だけ行います。

```json
{"command":"reserve","data":{"kind":"manual","id":"control"}}
{"command":"control","data":"<対照の client_msg_id>"}
```

1. Bot が、その `client_msg_id` で親なしの `question` を1つ送る（例：「確認のみ。返事は不要です」）。期限は保存から120秒。
2. Dot は取得し、指示どおり返さない。
3. 120秒の後、`{"command":"notices"}` で、その質問の期限超過が1件、最後の証拠と時刻（`last_kind`・`last_at`）、未確認（`missing`）が出ることを確かめる。
- `queued`・`callback_accepted`・`target_admitted`・`target_observed`・`held` と回答未確認を混同しない。取りこぼしや `held` を意図した留保に数えない。

## 5. 時刻付きの記録欄

時計の基準（例：UTC、本人と統括の端末の差）を最初に書きます。非公開の記録には ID と本文を、公開の記録には別名と判定だけを書きます。

| 時刻 | 段 | 担当 | 操作・事象 | 別名（試験・版・主体） | 観測（控えの段階、表示、run） | 残枠（起動、タスク、費用） | 未測定 | 判定 | 次の照合先 |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |

段 9 では、少なくとも次の時刻を行に分けて残します：送信、保存、別作業の開始、通知、起動、取得、処理権、進捗の間隔、質問、補足、回答、再開、結果、表示。

## 6. 停止と未送信の確認

- 通常（作業打切り、または試験の終わり）は `drain` → 本人の監視解除 → `stop` の順です。
  ```json
  {"command":"drain"}
  {"command":"stop"}
  ```
  - `drain`：Bot 側を閉じ、`queued`・`sending` を `held` にし、購読を無効にします。Dot 側は初期化・通知・ping と解除だけを受け付け、同じ解除の繰り返しにも `{}` を返します。
  - `stop`：すべての待受を閉じます。
- 最終期限、撤回、上限、異常、シグナル、標準入力の終了では、中継が直ちに停止します。解除できない場合は、外部で監視解除と登録削除を確かめ、中継を再起動しません。
- 停止のあと、元のプロセスが終わったことを確かめ、同じ専用ディレクトリで照合だけを行います。
  ```sh
  node src/main.ts --inspect <専用ディレクトリ>/trial.json
  ```
  1. `{"command":"jobs"}`：`queued`・`sending` が残っていないこと。`held` は理由ごとに相手の履歴（購読の配達履歴、Automation の実行履歴と会話）と照合する。結果が不明なものを再送しない。
  2. `{"command":"notices"}`：期限超過、`last_kind`・`last_at`、`missing` を控える。
  3. 記録がないことを未送信の証明にしない。再起動・再送・再試行を自動で行わない（F-03）。
  4. 照合できないものが残れば撤収せず、隔離したまま統括に戻す（F-04）。

## 7. 撤収

`t-4bsx` §6 の順です。各段の証拠と残りを記録欄に書きます。途中で失敗したら成功と書かず、残りの範囲・担当・期限を書き、再開しません。外部に送った事実と推論は戻せません。

| 順 | 担当 | 操作 | 証拠 |
|---|---|---|---|
| 1 | 統括 | 受付と配達を止める（6 の `drain`）。進行中の作業を止め、履歴を照合 | `status` の `phase`、`jobs` |
| 2 | 本人 | Dot の監視を解除し、配達が止まったことを確かめ、MCP の登録を消す（Plugin の削除） | 画面、中継の解除の応答。続けて統括が `stop` |
| 3 | 統括 → 本人 | 統括が tunnel-client を止め、本人が関連を外して Tunnel を消す | Platform の画面 |
| 4 | 本人 | Computers の Revoke access（オフラインだけでは足りない） | Dot の画面 |
| 5 | 本人 → 統括 | 本人が API キーを失効させ、統括がローカルの値と署名の秘密を破棄する | Platform の画面、7-1 |
| 6 | 各所有者 | 試験の Automation・ツール・会話・Bot、DB・ログ・プロファイル・合成 Git・採点表・試験ユーザーを消す | 削除後の残り |

7-1. 中継のローカル値は、`--inspect` の中で6つの確認がそろってから消します。

```json
{"command":"withdraw","data":{"subscription":true,"tunnel":true,"computers":true,"credentials":true,"finished":true,"reconciled":true}}
```

- 期待：`{"result":"removed"}`。`forwarder`・`bot`・`seal`・`attach.json`・台帳と副ファイルが消える。`trial.json` は残るので、不要なら消す。
- 失敗：`{"result":"denied"}` なら何も消さない（またはどこまで消したかを `remaining:` で示す）。手で消さず原因を調べる。
- 最後に、既存の資源が変わっていないこと、再配送がないこと、発行元で失効したこと、削除後の残りと費用の明細を確かめる。

## 8. 判定表

| 観測 | 判定 | 次の処置 |
|---|---|---|
| 1 の6コマンドが承認 SHA で exit 0、失敗・省略0 | 合成の検証に合格 | 実物の段 1 に進める |
| 料金表示、承認・残枠・明細が不明 | 中止 | 本人に戻す（F-01） |
| 発見・購読の不成立 | 中止（P0-1 未判定） | Bot を作らず、OAuth は別の承認として戻す |
| 依頼の通知で Dot が追加操作なしに起動し、同じ ID と本文を取得し、進捗を明示投稿 | P0-1 合格 | 手動起動・確認待ち・2xx だけなら未判定 |
| 内部の担当（GPT-6.3 Astra / Persistent）が両版と差分を読み、識別文字列・行・計算・期待値が採点表と一致し、正常版の誤検出0 | P0-2 合格 | 誤答・誤検出は不合格。根拠や隔離が足りなければ未判定 |
| 5分を超え、質問・補足・回答・再開・成果が同じ会話に出所つきで表示され、発言ごとの ID・本文・親・控えが一致 | P0-3 合格 | 表示欠落・期限超過・失効は合格にしない |
| 対照で期限超過が1件、最後の証拠と次の照合先が出る | 対照の合格 | 取りこぼしや `held` を留保に数えない |
| 停止後に `queued`・`sending` が残る、新しい配達がある | 不合格 | 隔離したまま照合（F-04） |
| `held` が残り、相手の履歴と照合できない | 未判定 | 撤収せず統括に戻す |
| 撤収の段のどれかが未確認、発行元の失効が未確認 | 未判定 | 残りの範囲・担当・期限を書く |
| 版・経路・設定を変えた | 未判定 | 1 からやり直す |

一つでも不合格か未判定があれば、その項目を合格にしません。承認と模擬の成功だけで、実物の環境に適合するとは書きません。

## 9. 引渡し

- 渡すもの：版（Node、Orca、承認 SHA）、設定の条件（別名だけ）、段ごとの記録と判定、起動数・タスク数・費用、停止と残りの状態、未確認の点。
- 置き場：公開してよい判定は `iss-00006` の `report.md`。ID・本文・明細は Git の外の非公開の記録。
- 渡す先：統括を経て上の層（CTO）。
- この手順書を書いた時点で未確認の点：Pro での登録と認証なしでの購読、Tunnel 越しに届く版とヘッダー、Events の配達、内部の担当のモデルと端末の隔離、Bot の表示、自動起動、Tunnel とキーの費用、撤収後の残り。
