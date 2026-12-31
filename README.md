# gametool_portal

遊戲輔助工具入口（GitHub Pages）。

- `index.html`：入口頁，每個工具一張卡片
- `er/`：永恆輪迴配裝器
  - `core.js`：資料整理、能力值計算、推薦、材料與路線（不碰畫面）
  - `app.js`：抓資料、狀態、畫面
  - 資料即時抓自 DAK.GG（`er.dakgg.io/api/v1`），瀏覽器快取 1 天；改版後不需要改程式
  - `data/snapshot.js`：內建備份，連不上 DAK.GG 或用 file:// 直接開時使用；更新方式見 `tools/export_snapshot_console.js`
  - 配裝存在 localStorage `er_builds_v1`
