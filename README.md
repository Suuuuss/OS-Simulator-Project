# Operating System Lab — OS 互動模擬器

**GitHub Pages 網址：** https://suuuuss.github.io/OS-Simulator-Project/

> 網址在 GitHub Pages 設定完成、`main` 分支有內容之後才會生效。

## 專題介紹

這是作業系統課的個人專題，包含三個可以在瀏覽器直接操作的模擬器：**CPU 排程**、**程序同步**、**頁面置換**，再加一個首頁。
全部使用純 HTML / CSS / 原生 JavaScript，不依賴任何框架、build 工具或 CDN，所以部署在 GitHub Pages 或下載後雙擊 `index.html` 都能運作。
演算法邏輯（`algo.js`，純函式）與畫面（`ui.js`）分開，演算法部分有 Node.js 自動化測試。

## 已實作的功能

### Task 1 — CPU Scheduling（CPU 排程）
- 程序表格：新增 / 刪除列、PID 自動編號（P1、P2…）、輸入檢查（整數、Arrival ≥ 0、Burst ≥ 1）
- 演算法：FCFS、SJF（非搶先）、RR（可設定 Time Quantum ≥ 1）
- Gantt Chart：色塊寬度依時間比例、每個 PID 固定顏色、CPU 閒置顯示灰色 Idle、下方有時間刻度
- 結果表：每個程序的 Completion、Turnaround、Waiting Time，以及平均 Waiting / Turnaround Time（小數 2 位）

### Task 2 — Process Synchronization（程序同步）
- 共享變數 `counter`（初始值可設定）、2–4 個 Thread、各自有暫存器 `reg` 與指令序列
- 無鎖模式：`LOAD` → `ADD` → `STORE`；Mutex 模式：`LOCK` → `LOAD` → `ADD` → `STORE` → `UNLOCK`
- 由使用者逐一點擊各 Thread 的「執行下一步」，自己安排交錯順序
- Mutex：鎖被佔用時 Thread 變成 Blocked 並進入等待佇列（按鈕停用並顯示原因）；`UNLOCK` 時鎖交給等待佇列的第一個 Thread
- 執行紀錄表（步驟、Thread、指令、reg、counter）、全部完成後顯示預期值 vs 實際值，不同時標示「Lost Update！」
- 重設按鈕；切換模式、Thread 數量或初始值時自動重設

### Task 3 — Page Replacement（頁面置換）
- 輸入 Reference String（空白或逗號分隔的非負整數）與 Frame 數量（1–10），並檢查格式
- 演算法：FIFO、LRU
- 輸出表格：每欄一次存取，顯示各 Frame 內容（空的顯示 `-`）、Hit（綠）/ Fault（紅）、被換出的頁面；Frame 位置固定，新頁面放進被換掉頁面原本的格子
- 統計：Page Fault 次數、Hit 次數、Fault Rate

## 操作方式

**Task 1 — CPU 排程**
1. 在表格中輸入各程序的 Arrival Time、Burst Time（或按「載入範例」）。
2. 選擇演算法；選 RR 時填入 Time Quantum。
3. 按「執行排程」，查看 Gantt Chart、結果表與平均值。
4. 用「逐步播放」觀察每個時間點誰在 CPU、Ready Queue 的樣子；按「並排比較三種演算法」比較優劣。

**Task 2 — 程序同步**
1. 選擇模式（無鎖 / Mutex）、Thread 數量與 counter 初始值。
2. 點各 Thread 的「執行下一步」，自己決定交錯順序，觀察 `reg`、`counter` 與執行紀錄。
3. 全部執行完後，看預期值與實際值是否相同。
4. 也可以按「重現 Lost Update」或「Mutex 版本」自動播放，或用「隨機交錯實驗」跑大量次數看分布。

**Task 3 — 頁面置換**
1. 輸入 Reference String 與 Frame 數量，選擇 FIFO 或 LRU。
2. 按「執行模擬」，看表格與統計。
3. 用「播放 / 上一步 / 下一步」逐步查看每一步為什麼 Hit、為什麼換掉某一頁。
4. 按「FIFO vs LRU 並排比較」或「Belady's Anomaly 示範」做進一步觀察。

## 創意設計

| 功能 | 如何幫助理解 OS 原理 |
|---|---|
| **Task 1：Ready Queue 動畫 + 逐步播放**（播放 / 暫停 / 上一步 / 下一步 / 速度、時間游標） | 排程的結果只看 Gantt Chart 容易變成死背。逐步播放讓人看到「每個時間點誰在跑、誰在排隊、誰剛被搶走 CPU」，特別是 RR 的 Ready Queue 順序和平手規則。 |
| **Task 1：三種演算法並排比較** | 用同一組程序同時看 FCFS、SJF、RR 的 Gantt Chart 與平均 Waiting Time，直接體會 SJF 為什麼能降低平均等待時間，以及 RR 用較多的切換換取回應性。 |
| **Task 1：預設範例按鈕（A / B / C 組）** | 一鍵載入有代表性的資料：一般情況、SJF 平手、CPU 閒置，方便驗證與比較。 |
| **Task 2：一鍵重現 Lost Update / Mutex 版本** | 把「Race Condition 是怎麼發生的」變成一步一步有說明文字的重播，並且和加了 Mutex 的同一情境對照。 |
| **Task 2：鎖持有者動畫與等待佇列** | 鎖的圖示會移到持有者的 Thread 上，被擋住的 Thread 以方塊排隊，具體呈現 Mutex 的互斥與喚醒順序。 |
| **Task 2：隨機交錯實驗** | 手動只能試少數幾種交錯。隨機跑數千次後，無鎖的結果分布在不同值，Mutex 則 100% 等於預期值，用統計說明「偶爾才會出錯」的 Race Condition 為什麼難以發現、而同步機制能保證正確。 |
| **Task 3：逐步播放與 `reason`** | 每一步都說明「為什麼 Hit / 為什麼換掉這一頁」（FIFO：最早進入；LRU：最久未使用，並顯示各 Frame 的最後使用時間），把演算法的決策過程說清楚。 |
| **Task 3：FIFO vs LRU 並排比較** | 標出兩者結果第一次不同的步驟，看出「最早進入」與「最久未使用」在什麼情況下開始分歧。 |
| **Task 3：Belady's Anomaly 示範** | 載入經典的 Reference String，畫出 Frame 數 1–7 對 Page Fault 的折線圖，看見 FIFO 增加 Frame 後 Fault 反而變多，而 LRU 不會。圖中另外加入 OPT（理論最佳）作為參考線。 |

## 測試紀錄

「實際結果」欄請在網頁上實際操作後填寫。

### Task 1 — CPU Scheduling

| 輸入參數 | 預期結果 | 實際結果 |
|---|---|---|
| A 組：P1(0,5) P2(1,3) P3(2,8) P4(3,6)，FCFS | Gantt：P1 0–5、P2 5–8、P3 8–16、P4 16–22；各 WT：0, 4, 6, 13；平均 WT 5.75 | |
| A 組，SJF | Gantt：P1 0–5、P2 5–8、P4 8–14、P3 14–22；各 WT：0, 4, 12, 5；平均 WT 5.25 | |
| A 組，RR（Time Quantum = 2） | Gantt：P1 0–2、P2 2–4、P3 4–6、P1 6–8、P4 8–10、P2 10–11、P3 11–13、P1 13–14、P4 14–16、P3 16–18、P4 18–20、P3 20–22；各 WT：9, 7, 12, 11；平均 WT 9.75 | |
| B 組：P1(0,7) P2(2,4) P3(4,1) P4(5,4)，SJF | Gantt：P1 0–7、P3 7–8、P2 8–12、P4 12–16；平均 WT 4.00（P2、P4 Burst 平手，P2 較早到達先執行） | |
| C 組：P1(0,3) P2(5,2)，FCFS | Gantt：P1 0–3、Idle 3–5、P2 5–7；平均 WT 0.00 | |
| Burst Time 填 0 或留空 | 顯示錯誤提示，不產生結果 | |

### Task 2 — Process Synchronization

| 輸入參數 | 預期結果 | 實際結果 |
|---|---|---|
| 無鎖、2 Threads、初值 0；執行順序 T1 LOAD → T2 LOAD → T1 ADD → T1 STORE → T2 ADD → T2 STORE | 最終 counter = 1；預期值 2；顯示「Lost Update！」 | |
| 無鎖、2 Threads、初值 0；T1 執行完三步後再執行 T2 | 最終 counter = 2；結果正確 | |
| Mutex、2 Threads；T1 LOCK → T1 LOAD → T2 LOCK → T1 ADD → T1 STORE → T1 UNLOCK → T2 LOAD → T2 ADD → T2 STORE → T2 UNLOCK | T2 LOCK 後變成 Blocked 且按鈕停用；T1 UNLOCK 後 T2 取得鎖；最終 counter = 2 | |
| 隨機交錯實驗：3 Threads、初值 0、1000 次 | Mutex 的結果 1000 / 1000 次等於預期值 3；無鎖只有少數次等於 3，其餘落在 1、2 | |

### Task 3 — Page Replacement

| 輸入參數 | 預期結果 | 實際結果 |
|---|---|---|
| `7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1`，3 frames，FIFO | Page Fault 15 次（Hit 5 次） | |
| 同上，LRU | Page Fault 12 次（Hit 8 次） | |
| `1 2 3 4 1 2 5 1 2 3 4 5`，FIFO，3 frames 與 4 frames | 3 frames：9 次；4 frames：10 次（Belady's Anomaly） | |
| 同上，LRU，3 frames | Page Fault 10 次（此組 FIFO 的 9 次比 LRU 少） | |
| `5 5 5 5 5`，3 frames | 只有第一次 Fault（Fault 1 次、Hit 4 次） | |
| Reference String 輸入 `1 a 3`，或 Frame 數量填 0 / 11 | 顯示錯誤提示，不產生結果 | |

## 平手規則與設計假設

**CPU 排程**
- **FCFS**：Arrival 相同時，PID 小的先執行。
- **SJF（非搶先）**：Burst 相同時，Arrival 早的先；兩者都相同時，PID 小的先。
- **RR**：同一個時間點，新到達的程序先進 ready queue，被搶走 CPU 的程序後進。
- 沒有程序可執行時插入 Idle 區段，直到下一個程序到達。
- PID 以自然順序比較（P2 排在 P10 前面）。
- 同一程序連續的執行區段會合併成一個色塊（例如只剩一個程序時 RR 不會切成多塊）。
- Waiting Time = Turnaround − Burst；Turnaround = Completion − Arrival。

**程序同步**
- 每個 Thread 都執行一次 `counter++`，因此預期值 = 初始值 + Thread 數量。
- 被擋住的 `LOCK` 也算使用者執行的一步，會寫進執行紀錄。
- `UNLOCK` 時若有等待者，鎖直接交給等待佇列的第一個 Thread，其 `LOCK` 視為已完成。
- 暫存器 `reg` 的初始值為 0。
- 「一鍵重現」的腳本固定為 2 個 Thread、初始值 0，點下去會自動套用這些設定。

**頁面置換**
- Frame 位置固定：有空格時放進編號最小的空格；沒有空格時，新頁面放進被換掉頁面原本的格子，不重新排序。
- FIFO 依「進入 Frame 的先後」換出；LRU 依「最後一次被使用的步驟」換出（Hit 也會更新）。
- OPT 只用在 Belady's Anomaly 的折線圖當參考線：換出「未來最久才會再用到（或不會再用到）」的頁面，平手時取編號小的格子。

## AI 使用說明

> 此段請自行撰寫：使用的工具、用途、你自己修改與驗證了哪些內容。

## 參考資料

- NITK OS Simulator（僅參考概念，未複製任何程式碼）
- 作業系統課程教科書與課堂講義

## 本機執行方式

- **直接使用：** 下載或 clone 專案後，直接用瀏覽器開啟根目錄的 `index.html`（不需要伺服器、不需要安裝任何東西）。
- **執行測試：** 需要 Node.js，在專案根目錄執行：

  ```bash
  node --test
  ```

  （等同執行 `tests/` 底下的 `task1.test.js`、`task2.test.js`、`task3.test.js`；Node 22 以上請用上面的寫法，不要寫成 `node --test tests/`。）
