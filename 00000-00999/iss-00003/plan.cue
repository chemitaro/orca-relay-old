package spec

steps: {
 "S-01": {title: "公開原本と依頼書を照合する", realizes: ["R-01"], status: "doing"}
 "S-02": {title: "最小構成と判断材料を整理し公開範囲を検査する", realizes: ["R-02","F-01"], status: "todo", after: ["S-01"]}
}
tests: {
 "T-01": {title: "依頼書の製品主張を出典・版・行と突き合わせる", verifies: ["R-01"]}
 "T-02": {title: "禁止操作と承認行、未判定と手動代替の対応を確認し、識別情報とScope検査の指摘がないことを確認する", verifies: ["R-02","F-01"]}
}
