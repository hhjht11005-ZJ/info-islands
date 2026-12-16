# 教材維護

目前使用 `main.js` 匯入的 `data/units/island-*.js`，單元編號對應 `data/islands.js` 的 `sequence` 順序。每個單元包含 `study`、`lesson`、`worksheet`、`quiz`。

`lesson.flow` 的每一階段提供 `phase`、`min`、`teacher` 與 `student`。分鐘數總和須等於該單元建議節數乘以 45。`data/curriculum.js` 在原教案之後補入延伸實作、同儕測試及成果檢核安排。延伸內容會依單元活動與學習主題產生，教師可按學生程度調整。

課綱說明使用全站共用的 `window.CURRICULUM_STANDARDS`，允許單元引用其他島嶼的條目。課綱代碼必須可在這份對照表找到。跨島引用不需修改或重複課綱文字。

`worksheet` 提供 `title`、`intro`、`sections`。每道題目均有題幹及教師參考答案。

每份測驗分為易 3 題、中 4 題、難 5 題，現有題庫均為四選一。題目包含唯一 `id`、認知層次 `level`、題幹 `q`、四個不同選項 `options`、從 0 起算的正解 `answer` 與解析 `explain`。認知層次包括記憶、理解、應用、分析、綜合及評鑑。

`data/curriculum.js` 在發布資料中平衡正解位置。學生測驗、答案解析和教師投影使用同一份發布資料，題目順序與錯題索引維持一致。測驗事件會保存教材版本、原題文字、選項及學生選擇，便於日後查核。

執行 `node tools/validate-content.js all` 檢查實際匯入的 31 個單元與 372 題，也可以用 `sys`、`citizen`、`create`、`code`、`algo`、`data` 或 `ai` 檢查單一島。這個工具檢查結構、時數、課綱引用與答案位置，不代替逐題教學內容審查。
