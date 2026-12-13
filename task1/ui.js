/* Task 1 UI：只負責畫面，演算法在 algo.js（schedule） */
(function () {
  'use strict';

  var PALETTE = ['#3b5bdb', '#0ca678', '#f08c00', '#e03131', '#7048e8', '#1098ad', '#d6336c', '#5c940d', '#f76707', '#495057'];
  var ALGO_COLORS = { FCFS: '#257de0', SJF: '#f47230', RR: '#00b894' }; // 比較圖中每個演算法固定一色
  var ALGO_NAMES = { FCFS: 'FCFS', SJF: 'SJF', RR: 'RR' };
  var PX_PER_UNIT = 28; // Gantt 每個時間單位的最小寬度，太長時改為水平捲動

  var DEFAULT_ROWS = [[0, 5], [1, 3], [2, 8], [3, 6]];
  var PRESETS = {
    A: [[0, 5], [1, 3], [2, 8], [3, 6]],
    B: [[0, 7], [2, 4], [4, 1], [5, 4]],
    C: [[0, 3], [5, 2]]
  };

  var body = document.getElementById('proc-body');
  var algoSelect = document.getElementById('algo-select');
  var quantumLabel = document.getElementById('quantum-label');
  var quantumInput = document.getElementById('quantum-input');
  var errorMsg = document.getElementById('error-msg');
  var resultPanel = document.getElementById('result-panel');
  var comparePanel = document.getElementById('compare-panel');

  function pidColor(pid) {
    var n = parseInt(String(pid).replace(/\D+/g, ''), 10) || 1;
    return PALETTE[(n - 1) % PALETTE.length];
  }

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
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

  function loadRows(rows) {
    body.innerHTML = '';
    rows.forEach(function (r) { addRow(r[0], r[1]); });
  }

  // 只接受十進位整數字串（拒絕空白、小數、科學記號、非數字）
  function parseInteger(text) {
    var s = String(text).trim();
    if (!/^-?\d+$/.test(s)) return null;
    return parseInt(s, 10);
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
    var quantum = parseInteger(quantumInput.value);
    quantumInput.classList.remove('invalid');
    if (algoSelect.value === 'RR' && (quantum === null || quantum < 1)) {
      quantumInput.classList.add('invalid');
      problems.push('Time Quantum 必須是 ≥ 1 的整數');
    }
    if (problems.length) return { error: problems.join('；') };
    return { processes: processes, algorithm: algoSelect.value, quantum: quantum === null || quantum < 1 ? 2 : quantum };
  }

  /* ---------- Gantt Chart ---------- */
  // 建立一張 Gantt Chart（含時間刻度），回傳 { root, gantt }
  function buildGantt(gantt) {
    var total = gantt[gantt.length - 1].end;
    var root = el('div', 'gantt-scroll');
    var ganttEl = el('div', 'gantt');
    var axisEl = el('div', 'gantt-axis');
    var minWidth = total * PX_PER_UNIT + 'px';
    ganttEl.style.minWidth = minWidth;
    axisEl.style.minWidth = minWidth;

    gantt.forEach(function (seg) {
      var block = el('div', 'gantt-block');
      var isIdle = seg.pid === 'IDLE';
      if (isIdle) block.classList.add('idle');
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
      var tick = el('span', 'gantt-tick', t);
      tick.style.left = (t / total * 100) + '%';
      axisEl.appendChild(tick);
    });
    root.appendChild(ganttEl);
    root.appendChild(axisEl);
    return { root: root, gantt: ganttEl, total: total };
  }

  function renderResult(result) {
    var tbody = document.getElementById('result-body');
    tbody.innerHTML = '';
    result.stats.forEach(function (s) {
      var tr = document.createElement('tr');
      [s.pid, s.arrival, s.burst, s.completion, s.turnaround, s.waiting].forEach(function (v, i) {
        var td = el('td', '', v);
        if (i === 0) { td.className = 'pid-cell'; td.style.color = pidColor(s.pid); }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    document.getElementById('avg-wt').textContent = result.avgWaiting.toFixed(2);
    document.getElementById('avg-tat').textContent = result.avgTurnaround.toFixed(2);
  }

  /* ---------- 逐步播放 ---------- */
  var player = { result: null, total: 0, t: 0, timer: null, prevRunning: null, prevQueue: [], ganttView: null };
  var slider = document.getElementById('time-slider');
  var playBtn = document.getElementById('play-btn');
  var speedSelect = document.getElementById('speed-select');

  function chip(pid, extra) {
    var c = el('span', 'proc-chip' + (pid === 'IDLE' ? ' idle' : '') + (extra ? ' ' + extra : ''), pid === 'IDLE' ? 'Idle' : pid);
    if (pid !== 'IDLE') { c.style.background = pidColor(pid); }
    return c;
  }

  function stopPlayback() {
    if (player.timer) { clearInterval(player.timer); player.timer = null; }
    playBtn.textContent = '▶ 播放';
  }

  function showTime(t, animate) {
    player.t = Math.max(0, Math.min(player.total, t));
    t = player.t;
    slider.value = t;
    document.getElementById('time-now').textContent = t;

    // Gantt 游標：已走過的部分正常顯示，未來的部分變淡
    var g = player.ganttView;
    var cursor = g.gantt.querySelector('.gantt-cursor');
    var future = g.gantt.querySelector('.gantt-future');
    cursor.style.left = (t / player.total * 100) + '%';
    cursor.firstChild.textContent = 't=' + t;
    future.style.left = (t / player.total * 100) + '%';

    var running = null;
    var queue = [];
    if (t < player.total) {
      var step = player.result.steps[t];
      running = step.running;
      queue = step.readyQueue;
    }

    var cpu = document.getElementById('cpu');
    cpu.innerHTML = '';
    if (running === null) {
      cpu.appendChild(el('span', 'empty-mark', '全部完成'));
    } else {
      var c = chip(running, 'cpu-chip' + (animate && running !== player.prevRunning ? ' swap' : ''));
      c.style.setProperty('--ring', running === 'IDLE' ? '#adb5bd' : pidColor(running));
      cpu.appendChild(c);
    }

    var q = document.getElementById('queue');
    q.innerHTML = '';
    if (queue.length === 0) q.appendChild(el('span', 'empty-mark', '（空）'));
    queue.forEach(function (pid) {
      var isNew = animate && player.prevQueue.indexOf(pid) === -1;
      q.appendChild(chip(pid, isNew ? 'enter' : ''));
    });

    var done = player.result.stats.filter(function (s) { return s.completion <= t; });
    var d = document.getElementById('done-list');
    d.innerHTML = '';
    if (done.length === 0) d.appendChild(el('span', 'empty-mark', '（無）'));
    done.forEach(function (s) { d.appendChild(chip(s.pid, 'done-chip')); });

    player.prevRunning = running;
    player.prevQueue = queue;
    if (t >= player.total) stopPlayback();
  }

  function startPlayback() {
    if (player.t >= player.total) showTime(0, false);
    stopPlayback();
    playBtn.textContent = '⏸ 暫停';
    player.timer = setInterval(function () { showTime(player.t + 1, true); }, parseInt(speedSelect.value, 10));
  }

  function setupPlayer(result, g) {
    stopPlayback();
    player.result = result;
    player.total = g.total;
    player.ganttView = g;
    player.prevRunning = null;
    player.prevQueue = [];
    slider.max = g.total;
    document.getElementById('time-total').textContent = g.total;

    var future = el('div', 'gantt-future');
    var cursor = el('div', 'gantt-cursor');
    cursor.appendChild(el('span', '', 't=0'));
    g.gantt.appendChild(future);
    g.gantt.appendChild(cursor);
    showTime(0, false);
  }

  playBtn.addEventListener('click', function () {
    if (!player.result) return;
    if (player.timer) stopPlayback(); else startPlayback();
  });
  document.getElementById('next-btn').addEventListener('click', function () {
    if (!player.result) return; stopPlayback(); showTime(player.t + 1, true);
  });
  document.getElementById('prev-btn').addEventListener('click', function () {
    if (!player.result) return; stopPlayback(); showTime(player.t - 1, true);
  });
  document.getElementById('first-btn').addEventListener('click', function () {
    if (!player.result) return; stopPlayback(); showTime(0, false);
  });
  slider.addEventListener('input', function () {
    if (!player.result) return; stopPlayback(); showTime(parseInt(slider.value, 10), true);
  });
  speedSelect.addEventListener('change', function () {
    if (player.timer) startPlayback();
  });

  /* ---------- 執行 ---------- */
  function run() {
    var input = readInput();
    if (input.error) {
      errorMsg.textContent = '⚠ ' + input.error;
      stopPlayback();
      resultPanel.hidden = true;
      return;
    }
    try {
      var result = schedule(input.processes, input.algorithm, input.quantum);
      errorMsg.textContent = '';
      var holder = document.getElementById('gantt-holder');
      holder.innerHTML = '';
      var g = buildGantt(result.gantt);
      holder.appendChild(g.root);
      renderResult(result);
      resultPanel.hidden = false;
      setupPlayer(result, g);
    } catch (e) {
      errorMsg.textContent = '⚠ ' + e.message;
      stopPlayback();
      resultPanel.hidden = true;
    }
  }

  /* ---------- 並排比較 ---------- */
  function compare() {
    var input = readInput();
    if (input.error) {
      errorMsg.textContent = '⚠ ' + input.error;
      comparePanel.hidden = true;
      return;
    }
    errorMsg.textContent = '';
    var results = {};
    ['FCFS', 'SJF', 'RR'].forEach(function (a) {
      results[a] = schedule(input.processes, a, input.quantum);
    });
    var best = Math.min(results.FCFS.avgWaiting, results.SJF.avgWaiting, results.RR.avgWaiting);

    document.getElementById('compare-note').textContent =
      '使用上方同一組程序；RR 的 Time Quantum = ' + input.quantum + '（選擇 RR 即可修改）。';

    var gantts = document.getElementById('compare-gantts');
    gantts.innerHTML = '';
    var bars = document.getElementById('compare-bars');
    bars.innerHTML = '';
    var maxWt = Math.max(results.FCFS.avgWaiting, results.SJF.avgWaiting, results.RR.avgWaiting, 0.01);

    ['FCFS', 'SJF', 'RR'].forEach(function (a) {
      var r = results[a];
      var isBest = r.avgWaiting === best;
      var label = a === 'RR' ? 'RR（q=' + input.quantum + '）' : a;

      var row = el('div', 'cmp-row');
      var title = el('div', 'cmp-title', label + '　平均 Waiting Time ' + r.avgWaiting.toFixed(2));
      if (isBest) title.appendChild(el('span', 'best', '★ 最佳'));
      row.appendChild(title);
      row.appendChild(buildGantt(r.gantt).root);
      gantts.appendChild(row);

      var bar = el('div', 'bar-row');
      bar.appendChild(el('div', 'bar-label', a));
      var track = el('div', 'bar-track');
      var fill = el('div', 'bar-fill');
      fill.style.width = (r.avgWaiting / maxWt * 100) + '%';
      fill.style.background = ALGO_COLORS[a];
      fill.title = label + '：' + r.avgWaiting.toFixed(2);
      track.appendChild(fill);
      bar.appendChild(track);
      var val = el('div', 'bar-value', r.avgWaiting.toFixed(2));
      if (isBest) val.appendChild(el('span', 'best', '★ 最佳'));
      bar.appendChild(val);
      bars.appendChild(bar);
    });
    comparePanel.hidden = false;
  }

  /* ---------- 事件 ---------- */
  function syncQuantumVisibility() {
    quantumLabel.hidden = algoSelect.value !== 'RR';
  }

  document.getElementById('add-btn').addEventListener('click', function () { addRow(); });
  document.getElementById('run-btn').addEventListener('click', run);
  document.getElementById('compare-btn').addEventListener('click', compare);
  algoSelect.addEventListener('change', syncQuantumVisibility);
  Array.prototype.forEach.call(document.querySelectorAll('[data-preset]'), function (btn) {
    btn.addEventListener('click', function () {
      loadRows(PRESETS[btn.getAttribute('data-preset')]);
      comparePanel.hidden = true;
      run();
    });
  });

  loadRows(DEFAULT_ROWS);
  syncQuantumVisibility();
})();
