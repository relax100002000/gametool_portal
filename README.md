# gametool_portal

遊戲輔助工具入口（GitHub Pages）。

- `index.html`：入口頁，每個工具一張卡片
- `er/`：永恆輪迴配裝器
  - `core.js`：資料整理、能力值計算、推薦、材料與路線（不碰畫面）
  - `app.js`：抓資料、狀態、畫面
  - 資料即時抓自 DAK.GG（`er.dakgg.io/api/v1`），瀏覽器快取 1 天；改版後不需要改程式
  - `data/snapshot.js`：內建備份，連不上 DAK.GG 或用 file:// 直接開時使用；更新方式見 `tools/export_snapshot_console.js`
  - `skills.js`：技能倍率。倍率即時抓自 [PueSeul/eternal-return-item-efficiency](https://github.com/PueSeul/eternal-return-item-efficiency)（整理自 나무위키，CC BY-NC-SA 2.0 KR），沒有內建備份
  - 配裝存在 localStorage `er_builds_v1`
- `dota2/`：Dota 2 配裝器
  - `core.js` 能力值、`skills.js` 技能、`app.js` 畫面，配裝存在 localStorage `dota2_builds_v1`
  - 數值（dotaconstants、GameTracking）與熱門出裝（OpenDota）、技能數值（GameTracking）、造型清單（Dota 2 Wiki）即時抓取，快取 1 天；`data/dota.js` 是內建資料與繁中文字
  - 大改版後更新中文：`tools/export_zh_console.js` 匯出 → `python tools/build.py`
- 可安裝成 App：`manifest.webmanifest`、`sw.js`、`icons/`。新增工具時把檔案加進 `sw.js` 的 `FILES`，並把 `CACHE` 版本加 1
