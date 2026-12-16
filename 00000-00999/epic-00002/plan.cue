package spec

goal: "成立性を先に確かめる（exploration_first）。実証の設計はここで定め、製品の経路選択は結果と本人判断に委ねる。"
slices: {
	"iss-00003": {
		covers: ["R-01", "F-01"]
		text: "一次資料と該当版を照合し、最小構成、未確定条件、操作別の承認一覧を提示する。実機操作を伴わず、試作で検証すべき契約と、実環境でしか判定できない点を分ける。"
	}
	"iss-00005": {
		after: ["iss-00003"]
		covers: ["R-02", "F-01", "F-02", "F-03"]
		text: "照合結果に沿って実証用の最小ハブ・Dot 用 MCP/Events・Orca CLI アダプターを試作する。手元の合成データだけで R-02 全項目（親 R-08 の購読・宛先・署名・再送と R-09 の経路・正式回答の一回性を含む）を検証。許可外・重複・応答喪失・期限超過を含む結果、固定版と停止手順を渡す。外部操作を含めず、試作を本実装に昇格しない。"
	}
	"iss-00006": {
		after: ["iss-00005"]
		covers: ["R-03", "R-04", "R-05", "R-06", "R-07", "R-08", "F-01", "F-02", "F-03", "F-04"]
		text: "iss-00005 の全項目合格と対象版の一致を確認後、実証条件を提示して本人の個別承認を確認。試作の追加実装は担わず、差異は接続前に iss-00005 相当の試作・再検証へ戻す。承認された範囲で統合往復、対照と無応答、後始末を検証し、判定と移行判断の材料を提出する。承認がなければ実行しない。"
	}
}
verification: "統括が原本対応表、模擬結果、承認対象と実行版、実測時系列、停止前後の資源一覧を照合する。実証担当は R-04〜07 ごとに D-05 と判定規則に従い、R-08 の形式で報告する。"
rollback: "隔離違反、未承認、経路不成立、上限到達、試験終了のいずれでも新規処理を止め R-07 に従う。途中で止まった場合は統括がその時点の証拠で R-08 を提出し、依存する作業は開始しない。"
exit: "判断材料の提出と停止・残存の確認で区切る。試験の合否、報告の完了、本人の移行決定は別々に記録する。"
execution: sessions: {
	spec: {task: "仕様作成", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-16 統括指定の起動値。実装は担当しない。"}
}
gates: {
	scope: "親スコープの要件・設計・切り分けを一括審査。コードレビューの中間関門はなし。具体的な実装手順・担当と全単体・結合試験コマンドは子 Issue の計画で実装前に固定する。"
	test_commands: ["spec-dock scope check epic-00002"]
	record_paths: ["spec-dock/initiatives/00000-00999/epic-00002/report.md"]
	merge: "owner"
	second_opinion: "review-run"
	spec_review: {
		primary: {provider: "anthropic", model: "claude-opus-5-5", effort: "high"}
		secondary: {provider: "openai", model: "gpt-6.3-astra", effort: "high"}
	}
	gemini: {provider: "google", backend: "gemini-web", model: "neon", note: "Gemini 4 Neon。推論指定なし。各レビューで別枠で並行。"}
	implementation: "方針 §2 の想定。テスト可能な実装は codex gpt-6.3-astra / medium、運用指示は claude claude-opus-5-5 / medium。担当の確定は子の仕様化時。"
	final: "コード変更の最終品質ゲートは同一版の全試験と全変更の審査。権限、誤配送、復旧と停止を重点確認。主実装が codex なら合否 anthropic claude-opus-5-5 / high、追加 openai gpt-6.3-astra / high。主実装が claude なら両者を交換する。"
}
