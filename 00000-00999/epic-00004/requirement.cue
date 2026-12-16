package spec

// 要件（Epic）。型 specdock/v1。書き方は spec-dock/docs/authoring/ のガイドにある。
// 文章の項目には Markdown を書いてよい。型にない項目は、必要に応じて足してよい。

// 型の版。消さない。
schema: "specdock/v1"

// 保証レベル（light、standard、strict、critical）と、その理由。
// 失敗したときの影響と回復の難しさで選ぶ（工数や作業の難しさでは選ばない）。
// 具体化や作業の途中で、上げても下げてもよい。正本はここだけで、ほかの場所に写さない。
assurance: {
	level:  "strict"
	reason: "誤配送や認証情報の漏えいを防ぎ、公開する送受信契約と復旧時の整合性を守る必要があるため"
}

purpose: "Orca と MCP 対応エージェントが人の転記なしでやり取りできる中継を提供する。"
constraints: ["[親計画](../init-00001/plan.cue) に従い、epic-00002 の報告を受けた本人の移行判断まで未着手。現時点は要件の骨子のみ。"]
includes: ["[親要件](../init-00001/requirement.cue) R-01〜12 のハブ・両アダプター・最小ツール・契約テスト・双方の運用指示と導入、停止、復旧手順。", "同 R-14〜16 と F-01〜04 に基づく P1・P2 の受入結果。"]
