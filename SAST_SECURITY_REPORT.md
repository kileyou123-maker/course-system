# 原始碼檢測與弱點掃描證明報告 (SAST & Dependency Audit Report)

- **專案名稱**：北護智慧預選課與課程規劃系統 (`course-system` / `ntunhs-planner`)
- **正式部署網址**：https://kileyou123-maker.github.io/course-system/ （備援 API：https://ntunhs-planner.onrender.com）
- **檢測日期**：2026-12-27
- **檢測版本**：`main` 分支 commit `f61b075`
- **掃描範圍**：`ntunhs-planner/` 全部原始碼（`.js` / `.jsx` / `.mjs` 共 29 個檔案）與根目錄、後端、前端三層 `package.json` 相依套件
- **掃描工具**：GitHub CodeQL（SAST）、`npm audit`
- **CI 證明**：[Actions run 52108215242（成功）](https://github.com/kileyou123-maker/course-system/actions/runs/52108215242)；[工作流程歷史](https://github.com/kileyou123-maker/course-system/actions/workflows/sast.yml)；[Security 告警清單](https://github.com/kileyou123-maker/course-system/security/code-scanning)

---

## 一、總體檢測結果摘要（通過標準：0 Medium / 0 High / 0 Critical）

| 檢測項目 | 結果 | 狀態 |
| --- | :---: | :---: |
| 原始碼靜態安全檢測（CodeQL），未關閉告警 | **0 件**（High / Medium / Critical 皆 0） | **通過 ✓** |
| 根目錄相依套件 (`npm audit`) | 0 vulnerabilities | **通過 ✓** |
| `ntunhs-planner` 後端相依套件 (`npm audit`) | 0 vulnerabilities | **通過 ✓** |
| `ntunhs-planner/client` 前端相依套件 (`npm audit`) | 0 vulnerabilities | **通過 ✓** |
| 後端自動化測試 (`npm test`) | 37 / 37 通過 | **通過 ✓** |
| CI 三項工作（npm-audit、integration-tests、codeql） | 全部成功 | **通過 ✓** |

上表數字來自 2026-12-27 的 CI 執行結果與同日於本機重跑的 `npm audit`、`npm test`，可於上方連結自行驗證。

---

## 二、本次掃描發現與修復

2026-12-15 起，CodeQL 回報 9 件 `js/missing-rate-limiting`（High）告警，位置在 `server/routes/courses.js` 與 `server/routes/schedule.js`。

- **原因**：限速原本只在 `server/index.js` 以 `app.use('/api', apiLimiter)` 套用於整個 `/api`，CodeQL 無法從路由處理函式看出已被限速。
- **修復（commit `f61b075`）**：新增 `server/middleware/rateLimit.js` 集中定義限速器；於 `courses.js`、`schedule.js` 兩個 router 直接掛上 `router.use(apiLimiter)`，登入路由與 `/api/health` 亦個別套用。限速數值不變（一般 API 每 15 分鐘 300 次、登入相關 30 次）。
- **驗證**：修復後 CodeQL 重新掃描，9 件告警全部轉為「已修復」，未關閉告警為 0 件；37 項測試全數通過。

---

## 三、資安控制措施

1. **無硬編碼金鑰與敏感憑證**
   - JWT 密鑰由環境變數 `JWT_SECRET` 注入，未設定時於執行期隨機產生。
   - 示範帳號密碼由 `DEMO_STUDENT_PASSWORD` / `DEMO_ADMIN_PASSWORD` 注入，未設定時隨機產生；密碼以 `crypto.scryptSync` 加鹽雜湊、`crypto.timingSafeEqual` 比對。
2. **相依套件零已知漏洞**：三層 `npm audit` 皆為 0；已移除含原型污染漏洞的 `xlsx` 套件。
3. **注入與 XSS 防護**：SQLite 查詢全面使用參數化查詢；前端 React 以 JSX 自動跳脫輸出；API 使用 `helmet`（CSP 與安全標頭）與 `express-rate-limit`。
4. **自動化掃描**：`.github/workflows/sast.yml` 於每次推送至 `main` 執行 `npm audit` 與 CodeQL，並執行測試與建置。

---

## 四、歷史紀錄

組員於 2026-12-14 在 [mochi0821/course-system-main](https://github.com/mochi0821/course-system-main/actions/runs/49304660349) 的掃描（commit `f6fa6aa7`）為本專案資安修正的來源，其 Word 版報告（`SAST_弱點掃描證明報告.docx`）保留作為歷史紀錄。該報告所述的測試數量並未由當時 CI 獨立驗證，**本檔所列數據以 2026-12-27 的結果為準**。

## 五、已知限制

- CodeQL 與 `npm audit` 只能發現已知模式與已公開漏洞，不代表系統絕對安全。
- 根目錄的 `server.js`（早期練習範例）不屬於期末專題範圍，詳見 [README 範圍說明](./README.md)。
- 公開課程快照在建置時產生，不保證反映最新開課資訊。
