package spec

goal: "実証結果で本人が移行を判断し、移行後は転記なしの往復と安全な停止を一体で受け入れる。"
slices: {
	"epic-00002": {
		covers: ["R-13", "F-01", "F-02", "F-03", "F-04"]
		text: "最小構成と承認一覧、合成データの手元試作、承認後の P0-1〜3 と無応答の実証、停止結果を提出する。R-01〜12 は当該往復の範囲で守る。成立・不成立によらず証拠と限界を本人へ返し、本実装は行わない。"
	}
	"epic-00004": {
		after: ["epic-00002"]
		covers: ["R-01", "R-02", "R-03", "R-04", "R-05", "R-06", "R-07", "R-08", "R-09", "R-10", "R-11", "R-12", "R-14", "R-15", "R-16", "F-01", "F-02", "F-03", "F-04"]
		text: "P0 の結果を受けた本人の明示的な移行決定を追加条件とする。実証で残った制約を仕様に反映して再審査し、ハブ、両側の接続、運用手順と契約テストを統合する。P1・P2 と納品物の照合までを担う。実証の完了は着手許可を意味しない。"
	}
}
verification: "統括が P0 の時系列と判断記録を先に確認。移行後は R-01〜12 の契約と R-14〜16 の全試験について、同一版の台帳・宛先・手順の対応を照合する。"
rollback: "経路の不成立や誤配送リスクがあれば受付と配送を止め、未配送を隔離。許可済みの試験資源だけを解除・失効・削除し、影響と残件を報告して本人判断に戻す。"
exit: "正しい対象版の成果が元会話で受領され、P1・P2 と納品物の確認が揃ったときに達成。実証での中止判断は達成と区別する。"
execution: sessions: {
	spec: {task: "仕様作成", provider: "codex", model: "gpt-6.3-astra", effort: "xhigh", rationale: "2026-12-16 統括指定の起動値。実装は担当しない。"}
}
gates: {
	scope: "親スコープの要件・設計・切り分けを一括審査。コードレビューの中間関門はなし。具体的な実装手順・担当と全単体・結合試験コマンドは子 Issue の計画で実装前に固定する。"
	test_commands: ["spec-dock scope check init-00001"]
	record_paths: ["spec-dock/initiatives/00000-00999/init-00001/report.md"]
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
