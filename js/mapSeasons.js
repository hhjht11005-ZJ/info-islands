// 切換節慶布置與配樂。底圖、課程、七島環線與學習紀錄共用同一份。
export const mapSeasons = {
  standard: {
    label: "原版",
    music: "海島木琴",
    description: "七座主題島、海洋生物與環島蒸汽火車"
  },
  christmas: {
    label: "聖誕節",
    music: "鈴兒響叮噹",
    nightMusic: "祝你聖誕快樂",
    description: "聖誕樹、麋鹿雪橇、雪人、飄雪與節慶列車",
    load: () => import("./christmas.js").then(module => module.christmas)
  },
  lunarNewYear: {
    label: "農曆春節",
    music: "迎春鑼鼓",
    description: "燈籠春聯、財神爺、舞龍舞獅、紅包與煙火",
    load: () => import("./lunarNewYear.js").then(module => module.lunarNewYear)
  }
};

export function seasonId(value) {
  return typeof value === "string" && Object.hasOwn(mapSeasons, value) ? value : "standard";
}
