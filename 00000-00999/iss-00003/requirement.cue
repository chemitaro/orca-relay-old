package spec

// 要件（Issue）。型 specdock/v1。書き方は spec-dock/docs/authoring/ のガイドにある。
// 文章の項目には Markdown を書いてよい。型にない項目は、必要に応じて足してよい。

// 型の版。消さない。
schema: "specdock/v1"

// 保証レベル（light、standard、strict、critical）と、その理由。
// 失敗したときの影響と回復の難しさで選ぶ（工数や作業の難しさでは選ばない）。
// 具体化や作業の途中で、上げても下げてもよい。正本はここだけで、ほかの場所に写さない。
assurance: {
	level:  "standard"
	reason: "コードを変えない調査で、結果は本人の承認の判断材料になるが、実行は承認後に別に行うため"
}

purpose: "P0の実行可否と、実行前に必要な本人判断を公開根拠から整理する。"
excludes: ["実装、接続、購読、実データ読取、送信、課金"]
requirements: {
 "R-01": {title: "依頼書の製品前提を検証する", acceptance: ["確認日、公開URLと箇所、Orcaのタグと行、CLIヘルプとの差、未確認点を追跡できる"]}
 "R-02": {title: "実証の条件を提示する", acceptance: ["P0各段階の判定方法、手動化の損失、対象別の承認・費用・撤収・可逆性と本人確認事項が分かる"]}
}
failures: {
 "F-01": {title: "権限や実行主体を確認できないときは未判定のまま止める"}
}
