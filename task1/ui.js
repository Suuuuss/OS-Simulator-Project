/* Task 1 UI：只負責畫面，演算法在 algo.js（schedule） */
(function () {
  'use strict';

  var PALETTE = ['#3b5bdb', '#0ca678', '#f08c00', '#e03131', '#7048e8', '#1098ad', '#d6336c', '#5c940d', '#f76707', '#495057'];
  var PX_PER_UNIT = 28; // Gantt 每個時間單位的最小寬度，太長時改為水平捲動

  var DEFAULT_ROWS = [[0, 5], [1, 3], [2, 8], [3, 6]];

  var body = document.getElementById('proc-body');
  var algoSelect = document.getElementById('algo-select');
  var quantumLabel = document.getElementById('quantum-label');
  var quantumInput = document.getElementById('quantum-input');
  var errorMsg = document.getElementById('error-msg');
  var resultPanel = document.getElementById('result-panel');

  function pidColor(pid) {
    var n = parseInt(String(pid).replace(/\D+/g, ''), 10) || 1;
    return PALETTE[(n - 1) % PALETTE.length];
  }

  /* ---------- 程序表格 ---------- */
  function renumber() {
    Array.prototype.forEach.call(body.rows, function (tr, i) {
      tr.querySelector('.pid-cell').textContent = 'P' + (i + 1);
    });
    var onlyOne = body.rows.length <= 1;
    Array.prototype.forEach.call(body.querySelectorAll('.del-btn'), function (b) { b.disabled = onlyOne; });
  }

  function addRow(arrival, burst) {
    var tr = document.createElement('tr');
    tr.innerHTML =
      '<td class="pid-cell"></td>' +
      '<td><input type="number" class="arrival" min="0" step="1" aria-label="Arrival Time"></td>' +
      '<td><input type="number" class="burst" min="1" step="1" aria-label="Burst Time"></td>' +
      '<td><button type="button" class="btn secondary del-btn">刪除</button></td>';
    tr.querySelector('.arrival').value = arrival === undefined ? '' : arrival;
    tr.querySelector('.burst').value = burst === undefined ? '' : burst;
    tr.querySelector('.del-btn').addEventListener('click', function () {
      body.removeChild(tr);
      renumber();
    });
    body.appendChild(tr);
    renumber();
  }

  // 讀取並檢查輸入；有錯就回傳 { error }
  function readInput() {
    var processes = [];
    var problems = [];
    Array.prototype.forEach.call(body.rows, function (tr, i) {
      var pid = 'P' + (i + 1);
      var aIn = tr.querySelector('.arrival');
      var bIn = tr.querySelector('.burst');
      aIn.classList.remove('invalid');
      bIn.classList.remove('invalid');
      var a = parseInteger(aIn.value);
      var b = parseInteger(bIn.value);
      if (a === null || a < 0) { aIn.classList.add('invalid'); problems.push(pid + ' 的 Arrival Time 必須是 ≥ 0 的整數'); }
      if (b === null || b < 1) { bIn.classList.add('invalid'); problems.push(pid + ' 的 Burst Time 必須是 ≥ 1 的整數'); }
      processes.push({ pid: pid, arrival: a, burst: b });
    });
    var algorithm = algoSelect.value;
    var quantum;
    quantumInput.classList.remove('invalid');
    if (algorithm === 'RR') {
      quantum = parseInteger(quantumInput.value);
      if (quantum === null || quantum < 1) {
        quantumInput.classList.add('invalid');
        problems.push('Time Quantum 必須是 ≥ 1 的整數');
      }
    }
    if (problems.length) return { error: problems.join('；') };
    return { processes: processes, algorithm: algorithm, quantum: quantum };
  }

  // 只接受十進位整數字串（拒絕空白、小數、科學記號、非數字）
  function parseInteger(text) {
    var s = String(text).trim();
    if (!/^-?\d+$/.test(s)) return null;
    return parseInt(s, 10);
  }

  /* ---------- 繪圖 ---------- */
  function renderGantt(gantt) {
    var total = gantt[gantt.length - 1].end;
    var ganttEl = document.getElementById('gantt');
    var axisEl = document.getElementById('gantt-axis');
    ganttEl.innerHTML = '';
    axisEl.innerHTML = '';
    var minWidth = total * PX_PER_UNIT + 'px';
    ganttEl.style.minWidth = minWidth;
    axisEl.style.minWidth = minWidth;

    gantt.forEach(function (seg) {
      var block = document.createElement('div');
      var isIdle = seg.pid === 'IDLE';
      block.className = 'gantt-block' + (isIdle ? ' idle' : '');
      block.style.left = (seg.start / total * 100) + '%';
      block.style.width = ((seg.end - seg.start) / total * 100) + '%';
      if (!isIdle) block.style.background = pidColor(seg.pid);
      block.textContent = isIdle ? 'Idle' : seg.pid;
      block.title = (isIdle ? 'Idle' : seg.pid) + '：' + seg.start + ' – ' + seg.end;
      ganttEl.appendChild(block);
    });

    // 刻度：每個區段的起點，再加上最後的結束時間
    var times = gantt.map(function (s) { return s.start; });
    times.push(total);
    times.forEach(function (t) {
      var tick = document.createElement('span');
      tick.className = 'gantt-tick';
      tick.style.left = (t / total * 100) + '%';
      tick.textContent = t;
      axisEl.appendChild(tick);
    });
  }

  function renderResult(result) {
    var tbody = document.getElementById('result-body');
    tbody.innerHTML = '';
    result.stats.forEach(function (s) {
      var tr = document.createElement('tr');
      [s.pid, s.arrival, s.burst, s.completion, s.turnaround, s.waiting].forEach(function (v, i) {
        var td = document.createElement('td');
        td.textContent = v;
        if (i === 0) { td.className = 'pid-cell'; td.style.color = pidColor(s.pid); }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    document.getElementById('avg-wt').textContent = result.avgWaiting.toFixed(2);
    document.getElementById('avg-tat').textContent = result.avgTurnaround.toFixed(2);
  }

  /* ---------- 事件 ---------- */
  function run() {
    var input = readInput();
    if (input.error) {
      errorMsg.textContent = '⚠ ' + input.error;
      resultPanel.hidden = true;
      return;
    }
    try {
      var result = schedule(input.processes, input.algorithm, input.quantum);
      errorMsg.textContent = '';
      renderGantt(result.gantt);
      renderResult(result);
      resultPanel.hidden = false;
    } catch (e) {
      errorMsg.textContent = '⚠ ' + e.message;
      resultPanel.hidden = true;
    }
  }

  function syncQuantumVisibility() {
    quantumLabel.hidden = algoSelect.value !== 'RR';
  }

  document.getElementById('add-btn').addEventListener('click', function () { addRow(); });
  document.getElementById('run-btn').addEventListener('click', run);
  algoSelect.addEventListener('change', syncQuantumVisibility);

  DEFAULT_ROWS.forEach(function (r) { addRow(r[0], r[1]); });
  syncQuantumVisibility();
})();
