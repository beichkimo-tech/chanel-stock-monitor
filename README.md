# CHANEL 19 色號庫存監控（部署版）

這是一個獨立網站專案：前端顯示 19 色號；Node/Express 後端以 Playwright 開啟 CHANEL 台灣官方商品頁，逐一選擇色號並檢查頁面提供的購物按鈕／缺貨文字。

## 重要限制
- CHANEL 可能調整網站 DOM、反自動化措施、地區／Cookie／登入要求；若無法確認，工具會顯示「待確認」，不會把未知狀態當作缺貨。
- 這是非官方監控工具，不會下單或保證庫存。
- 每次完整查詢會依序檢查 19 個色號，可能需要數十秒。請勿頻繁刷新；後端設有 15 秒節流。
- 目前第一版的判斷依賴官網可見的色號選擇器與加入購物車按鈕。正式公開使用前，需在實際部署環境驗證 CHANEL 當下頁面結構；如官網以 API 回傳庫存或按鈕狀態不同，需調整 `server.js` 的 `inspectShade()`。

## 本機測試
需要 Docker：
```bash
docker build -t chanel-stock .
docker run --rm -p 3000:3000 chanel-stock
```
開啟 http://localhost:3000

也可使用 Node.js 22：
```bash
npm install
npx playwright install --with-deps chromium
npm start
```

## 部署到 Render
1. 將整個資料夾推送到自己的 GitHub repository。
2. 在 Render 選擇 **New → Blueprint**，連接該 repository。
3. Render 讀取 `render.yaml` 和 `Dockerfile` 建立網站。
4. 部署完成後使用 Render 提供的 `https://...onrender.com` 網址。

Render 免費方案可能休眠或有資源限制；Playwright/Chromium 建議使用可執行 Docker 的付費 Web Service。費用依 Render 當時方案為準。

## API
- `GET /api/stock`：重新查詢全部 19 色
- `GET /health`：健康檢查

色號與英文名稱依 CHANEL 官方香港商品頁列出的 19 色整理；台灣站實際供應與庫存仍須以台灣官網為準。
