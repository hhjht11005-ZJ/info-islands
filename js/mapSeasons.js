// 只切換節慶布置。底圖、課程、七島環線與學習紀錄共用同一份。
export const mapSeasons = {
  standard: {
    label: "原版",
    description: "七座主題島、海洋生物與環島蒸汽火車"
  },
  christmas: {
    label: "聖誕節",
    description: "聖誕樹、麋鹿雪橇、雪人、飄雪與節慶列車",
    load: () => import("./christmas.js").then(module => module.christmas)
  }
};

export function seasonId(value) {
  return typeof value === "string" && Object.hasOwn(mapSeasons, value) ? value : "standard";
}
