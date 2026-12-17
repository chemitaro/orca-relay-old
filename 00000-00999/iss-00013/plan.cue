package spec

goal: "同じ版で期限を観測し、実証の進行・停止を机上で再現できるようにする。sdd を継続。既存の購読行、合成時計、実証の判定表で仕様と検証点を確定でき、実機での可否は別途実証に残す。"
steps: {
	"S-01": {title: "管理応答で現在の購読期限を確かめる", realizes: ["R-01","F-01"], status: "done", session: "impl", text: "D-01、AC1〜3。tdd で test/p0.test.ts の T-01〜02 を先に書き、新欄の欠落で失敗した証拠を残す。src/p0.ts の表示だけを変更し、同じ試験と既存の組立試験が全成功、既存欄と作用が不変なら完了。チェックポイントなし。", check: "npm run focus -- test/p0.test.ts"}
	"S-02": {title: "実証手順の進行・停止と後始末を照合する", realizes: ["R-02","R-03","F-01","F-02"], status: "todo", after: ["S-01"], session: "guide", text: "D-02〜06、AC4〜7。実証仕様と現行手順の差を T-03〜05 で先に記録し、docs/runbook-b-ja.md の該当節を更新。S-01 の出力と机上例を統合して再照合し、各条件・記録欄・停止先の欠落と旧記述の矛盾がゼロなら完了。チェックポイントなし。", check: "npm run focus -- test/p0.test.ts と git diff --check、T-03〜05 の机上照合"}
}
tests: {
	"T-01": {title: "setup の合成時計と模擬先で発見・arm・予約後、attach 前に events/subscribe。別試行で ttlMs 90001、7200000、省略、end が先の例（有効な短い end と due を設定）を通す。各々の受付時刻から独立に求めた UTC と refreshBefore、status の値を照合。期限内の時計前進だけで不変、同じ購読の別 ttlMs で更新後は新値に一致。", verifies: ["R-01","F-01"]}
	"T-02": {title: "行なし、模擬 challenge 保留中、成功、失効で none/null、checking/null、active/日時、off/null をキー存在込みで検査。安定時に連続照会し既存欄一式、pending、予約数、送信・実行回数に差がなく、追加キーは期限だけ。期限境界の停止は従来どおり。", verifies: ["R-01","F-01"]}
	"T-03": {title: "D-06 の18点と時間6点を根拠・節・判定・未決で一覧化し T-04〜05 と合わせ全行照合。早着・遅延・撤収見積不足・対照余裕なし・expires 先着・本人応答遅延に固定値を補わない。実証 S-01〜04 と§1〜4を照合。版違い・事前根拠なしは実操作ゼロ。段7の未着・期限 null・対象違いでは通さない。診断欄だけの欠落と購読の証拠不足を分ける。開始26分＋50分 < due 80分 < 期限86分は他条件成立で通し、期限80分、段8開始40分＋40分は止める。読取省略、段8の別宛先拒否、段9直前不足も追う。", verifies: ["R-02","F-01"]}
	"T-04": {title: "実証 rehearsal 全文・T-05〜07 と§2〜5・8〜9を照合。合成置換で未置換ゼロ・本文8192バイト以内。4文ごとに保存のみ・受付のみ・取得・held・応答喪失を追い再送ゼロ。14回見積、手動代替、承認待ち失効、代理読取、拒否不明・成功読取、Usage 全体のみ、進捗の300秒境界、順の拒否、対照省略と超過を採点。", verifies: ["R-03","F-01","F-02"]}
	"T-05": {title: "実証 T-08〜09 と§6〜9を照合。未起動で条件一致の例だけ個別削除可。親差替え・複数リンク・副ファイル残存・起動歴不明・withdraw 拒否は不可。通常停止、緊急停止、未解除、残存、匿名報告まで机上でたどる。", verifies: ["R-03","F-02"]}
}
verification: "実証の参照元は iss-00006 の requirement・design・plan（SHA-256 順に 67b68ca35cb8f75af6773d3209541538aa32e168fdf2656c899e44f5e5471699、c84841a09cd60402bcdd37689628b71bc39c34864533682dd7556d2b9db0ce79、d02d5d22d247988368e5bd4abb01dded12df1b37f94ec28903a4b3452f4fd134）。今回の参照時の plan は eeae886e97609dd0f3b18b0a5e241958da73578c431178f3466122a71be7379b。S-01 の status が todo から done に変わっただけと照合済み。以後も進捗だけの差を区別し、内容差があれば統括へ。手順書内の実操作は実行しない。"
execution: sessions: {
	spec: {task: "Phase A 仕様", provider: "codex", model: "gpt-6.3-astra", effort: "high", rationale: "統括が方針§2で起動した値。"}
	impl: {task: "Phase B S-01", provider: "codex", model: "gpt-6.3-astra", effort: "medium", rationale: "統括指定。合成試験で確かめる管理出力。"}
	guide: {task: "Phase B S-02", provider: "claude", model: "claude-opus-5-5", effort: "medium", rationale: "統括指定。日本語の実証手順書。"}
}
reviewers: {
	spec: {primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}, secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}}
	final: {primary: {provider: "openai", model: "gpt-6.3-astra", effort: "medium"}}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon、推論指定なし。各レビュー毎回別枠で並行。"}
	basis: "仕様は統括指定で追加担当あり。最終は方針§2により同数のため最後の guide を実装会社として逆側が合否担当。Phase C 作業担当は codex gpt-6.3-astra / medium（試験を伴う実装）。"
}
gates: {
	checkpoints: "なし"
	scope: "仕様3文書を spec-review。最終品質ゲートは ad9c1be4efb25e34372017310627161be80733b8 から両手順完了までの全差分と机上照合。合否担当合格、追加担当の P0/P1 修正または根拠付き反論、同一 SHA の全検査成功を要する。"
	perspectives: ["functional-correctness","requirements-closure","test-adequacy","管理出力の互換性と秘密、時間境界、実証手順の証拠・停止と撤収"]
	test_commands: ["npm ci --ignore-scripts","npm run lint","npm run typecheck","npm test","git diff --check","spec-dock scope check iss-00013"]
	record_paths: ["spec-dock/initiatives/00000-00999/iss-00013/report.md"]
	second_opinion: "none"
	merge: "owner"
}
rollback: "不一致なら実証に渡さず、管理欄・試験・手順を一組で差し戻す。旧版の値から期限を推定しない。"
exit: "先行失敗と成功、机上照合、全検査と審査の結果を記録。PR の CI 合格後に統括へ。マージは上位担当。実証は未判定。"
