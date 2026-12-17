package spec

steps: {
 "S-01": {title: "公式資料、公開事例、失敗報告の追記と状態を照合する", realizes: ["R-01","R-02"], status: "done"}
 "S-02": {title: "観測別の判定表と実証への提案をまとめ、公開範囲を確認する", realizes: ["R-03","F-01"], status: "done", after: ["S-01"]}
}
tests: {
 "T-01": {title: "五つの判定を出典の日付、プラン明記、経路、実際の観測点と突き合わせる", verifies: ["R-01","R-02"]}
 "T-02": {title: "未着・受領後の不発・起動後の本文欠落に別々の結果を付けられるか確認する", verifies: ["R-03","F-01"]}
}
