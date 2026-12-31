# 北護智慧預選課與課程規劃系統 (NTUNHS Course Planner)

## 倉庫範圍說明

本倉庫同時存放其他練習專案。**期末專題（課程查詢系統）的繳交與評分範圍僅限 [`ntunhs-planner/`](./ntunhs-planner)**，資安掃描（`.github/workflows/sast.yml`）與部署（`ntunhs-pages.yml`）也都針對此目錄。

| 路徑 | 性質 | 是否屬於期末專題 |
| --- | --- | --- |
| `ntunhs-planner/` | 課程查詢與預排課系統（React + Express + PostgreSQL / SQLite） | **是** |
| `SAST_SECURITY_REPORT.md`、`SAST_弱點掃描證明報告.docx` | 資安掃描報告 | **是** |
| `drone-quiz/`、`retro-rhythm/` | 與課程無關的個人網頁練習 | 否 |
| `server.js`、`package.json`（根目錄） | 早期的練習用 Express 範例，與課程系統無關 | 否 |

本專案針對國立臺北護理健康大學現行「課程查詢系統」之痛點進行前後端重構與優化，主要網站應用位於 [`ntunhs-planner/`](./ntunhs-planner)，並已部署至正式前端：**[GitHub Pages](https://kileyou123-maker.github.io/course-system/)**；[Render 備援網站與 API](https://ntunhs-planner.onrender.com)。

## 系統架構圖

```mermaid
flowchart LR
  User["使用者瀏覽器 / 手機 (RWD / Material UI)"] -->|"HTTPS / JSON"| Frontend["React 19 + MUI 前端"]
  Frontend -->|"HTTPS /api/*"| Backend["Render Express API（獨立後端）"]
  Backend -->|"Helmet + RateLimit + JWT + scrypt"| Auth["身份驗證與資安中介層"]
  Backend -->|"Parameterized SQL + 14-bit Bitmask"| DB[("PostgreSQL（雲端）/ SQLite（本機）")]
```

## 資料庫關聯圖 (ERD)

```mermaid
erDiagram
  USERS ||--o{ USER_SCHEDULES : "plans"
  COURSES ||--o{ USER_SCHEDULES : "scheduled_in"
  COURSES ||--o{ COURSE_PROGRAMS : "belongs_to"
  PROGRAMS ||--o{ COURSE_PROGRAMS : "contains"
  USERS {
    int id PK
    string username UK
    string password_hash
    string role
    string department
    int grade
    string completed_courses
  }
  COURSES {
    int id PK
    string code UK
    string semester
    string department
    string name_zh
    int credits
    string category
    int weekday
    string periods
    int period_mask
  }
  PROGRAMS {
    int id PK
    string code UK
    string name
    int required_credits
  }
```

## 核心功能與 Use Case

1. **輕量化多條件檢索**：支援關鍵字、學期、系所、課別、年級、課程分類、學程與節次篩選（300ms 防抖 AJAX 局部更新與伺服器端分頁）。
2. **14-bit 位元遮罩節次比對**：支援嚴格／彈性節次篩選，並於預選時即時檢查衝堂與學分上限（25 學分）。
3. **預排週課表與空堂找課**：點擊課表空堂格位（`+ 找課`）自動帶入時段篩選，支援無個資課表分享連結。
4. **畢業門檻進度與學程追蹤**：依據 113 資管系四技畢業門檻（總學分 128、通識必修 28、專業必修 62、專業選修 19、一般選修 19、跨系/跨域 4、雙學程擇一 20）即時計算已修及格與模擬進度。
5. **中／英雙語與深色模式**：支援雙語切換、深色／淺色主題、手機版 RWD 卡片與 Material Design 工作區。

## API 規格摘要

| 方法 | 路徑 | 說明 | 權限 |
| --- | --- | --- | --- |
| `GET` | `/api/health` | 服務健康檢查 | Public |
| `GET` | `/api/courses/meta` | 取得學期、系所、課別與學程清單 | Public |
| `GET` | `/api/courses` | 多條件分頁查詢課程（進階條件須登入） | Basic: Public / Advanced: Auth |
| `POST` | `/api/courses` | 新增課程 | Admin |
| `PUT` | `/api/courses/:id` | 修改課程 | Admin |
| `DELETE` | `/api/courses/:id` | 刪除課程 | Admin |
| `POST` | `/api/auth/login` | 使用者登入（回傳 JWT） | Public |
| `POST` | `/api/auth/register` | 註冊學生帳號 | Public |
| `GET` | `/api/auth/me` | 取得目前登入使用者資料 | Auth |
| `POST` | `/api/auth/completed-courses/toggle` | 標記／取消已修過課程 | Auth |
| `GET` | `/api/schedule` | 取得個人預排課表 | Auth |
| `POST` | `/api/schedule` | 加入課程至預排課表（含衝堂與年級檢查） | Auth |
| `DELETE` | `/api/schedule/:courseId` | 自預排課表移除課程 | Auth |
| `POST` | `/api/schedule/share` | 產生去識別化課表分享連結 | Auth |

## 本地部署與啟動說明

### 1. 環境需求
- Node.js 22.5+（建議 v24，內建 `node:sqlite`）

### 2. 安裝與建置
```bash
cd ntunhs-planner
npm ci
npm --prefix client ci
cp .env.example .env
npm run build
```

### 3. 環境變數設定（`.env`）
請於 `ntunhs-planner/.env` 設定以下變數（切勿將 `.env` 提交至 GitHub）：
- `PORT=3001`
- `JWT_SECRET=<請填入隨機長字串>`
- `DEMO_STUDENT_PASSWORD=<選填，測試學生帳號密碼>`
- `DEMO_ADMIN_PASSWORD=<選填，測試管理者帳號密碼>`

### 4. 啟動伺服器與執行測試
```bash
npm test
npm start
```
啟動後可於瀏覽器開啟 `http://localhost:3001`。

## 雲端部署（GitHub Pages + Render）

GitHub Pages 發布靜態 React 前端（`/course-system/`），Render 提供 API 與備援入口。正式獨立部署需設定 PostgreSQL 連線，才能不依賴原系統。原系統帳號及個人資料不移轉；學生可註冊新帳號。首次初始化由版本庫既有的課程種子建立完整公開課程、教師、學程與關聯，之後不會重置個人課表或已修紀錄。
- **Root Directory**：倉庫根目錄
- **Build Command**：`cd ntunhs-planner && npm ci && npm --prefix client ci && npm run build`
- **Start Command**：`node ntunhs-planner/server/hosted-render.mjs`
- **Environment Variables**：`NODE_VERSION=24`、`DATABASE_URL`（Render PostgreSQL Internal URL）、`JWT_SECRET`（至少 32 字元的隨機值）、`CLIENT_ORIGIN=https://kileyou123-maker.github.io`、選填 `DEMO_STUDENT_PASSWORD` 與 `DEMO_ADMIN_PASSWORD`（初始化示範帳號）。如需重設既有 PostgreSQL 管理員 `admin01`，在 Render 的環境變數設定新 `DEMO_ADMIN_PASSWORD`（至少 12 字元）及唯一 `DEMO_ADMIN_RESET_ID` 後重新部署；相同重設 ID 僅執行一次，其他帳號及課程、個人課表不受影響。密碼不得寫入版本庫。
- PostgreSQL 免費方案有期限，僅供本次期末展示；如未配置 `DATABASE_URL`，Hosted 入口仍沿用舊代理，不能視為已切換。SQLite 僅供本機開發與測試，無持久磁碟的免費 Render 不應儲存正式帳號。

### 免費部署的課程查詢效能
GitHub Pages 建置時（`npm run build`）從版本庫既有的 `server/seed_history.json` 產生公開課程唯讀快照，訪客無須等 Render 啟動即可搜尋、篩選與翻頁。快照只含公開課程欄位，不包含帳號、個人課表、正式資料庫 ID 或修課資格；畫面會標註資料來源，並在背景取得即時結果。匿名查詢在前端記憶體保留最多 20 組、5 分鐘的相同查詢結果。連線逾時或失敗時可明確重試，不重送寫入操作。登入後的基本查詢也可先顯示明確標註的唯讀公開快照；進階查詢、預排、管理及其他個人化資料一律使用即時 API；免費 Render 仍可能需要冷啟動時間，快照不保證反映最新開課資訊。

### 人因錯誤與回歸測試
登入、登出、帳號切換、快速連按、課表同步失敗及資料格式異常均有回歸測試，請見 [人因錯誤 Code Review](./ntunhs-planner/HUMAN_ERROR_REVIEW.md)。Pages 發布前執行測試，避免正常流程以外的缺陷再次出現。

### 權限與匯入
訪客可基本查詢；登入後解鎖進階篩選、預排及進度；管理員才能維護課程。公開分享連結維持去識別化存取。移除有漏洞的 xlsx 依賴後，CLI 支援 CSV 與 HTML 表格格式的學校匯出檔；真正的二進位 Excel 檔須先轉存 CSV。管理員 JSON 匯入不受影響。

## 資安合規與弱點掃描
- 無任何硬編碼金鑰、密碼或資料庫連線字串（全面改用 `process.env` 注入，預設測試帳號若未設定環境變數則於執行期以 `crypto.randomBytes` 隨機產生）。
- PostgreSQL 與 SQLite 均使用參數化查詢防止 SQL Injection。
- 使用 `helmet` 設定 CSP 與安全標頭，並以 `express-rate-limit` 防護暴力破解。
- 密碼採 `crypto.scryptSync` 加鹽雜湊與 `crypto.timingSafeEqual` 比對。
- 組員倉庫 2026-12-14 的掃描已通過；合併後必須以本倉庫 Actions 最新結果及 Security 告警清單驗收，不將舊報告視為本次掃描證明。

## 協作與繳交
- 組員修正來源：[mochi0821/course-system-main](https://github.com/mochi0821/course-system-main) (commit `f6fa6aa700f57fdc870c6b750d8bf788474f7f62`)，[原始安全掃描](https://github.com/mochi0821/course-system-main/actions/runs/49304660349)。
- 本倉庫保留原有 Git 歷史與其他子專案；團隊成員應依實際工作提交與署名。
- [掃描與測試](https://github.com/kileyou123-maker/course-system/actions/workflows/sast.yml)；[資安報告](./SAST_SECURITY_REPORT.md)。

## 團隊成員分工

| 姓名 | 學號 | GitHub 帳號 | 主要負責項目 |
| --- | --- | --- | --- |
| 黃玥慈 | 132214205 | `kileyou123-maker` | 第二版系統架構建立（GitHub Pages + Render + PostgreSQL）、核心功能整合、Bug 修復與回歸測試、雲端部署維護 |

| 曾珈薰 | 132214230 | — | 期末專題口頭報告 |
| 謝吉茂 | 132214207 | — | 期末專題口頭報告（負責簡報 3 頁） |
| 孫語婕 | 132214246 | — | 期末專題書面報告撰寫、口頭報告 |
| 洪思玄 | 132214235 | `mochi0821` | 早期全端開發與課程資料整理（[ntunhs-course-system-web](https://github.com/mochi0821/ntunhs-course-system-web)）、資安弱點修正與掃描清零（CodeQL / npm audit，[course-system-main](https://github.com/mochi0821/course-system-main)）、簡報製作（21 頁）、文件撰寫與測試驗證 |

> 說明：部分前期開發與資安修正先於個人倉庫完成並驗證，再整合至本主倉庫，故 GitHub `Contributors` 統計圖表未完整反映全部歷史修改行數；上述連結可供查驗原始 Commit 紀錄與掃描結果。
> 非程式開發組員負責書面報告與口頭報告，其貢獻記錄於期末報告文件，未反映於 Git commit。
