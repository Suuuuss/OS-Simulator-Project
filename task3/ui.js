/* Task 3 UI：只負責畫面，演算法在 algo.js（simulate / parseRefString / compareAlgorithms / faultsByFrames） */
(function () {
  'use strict';

  var BELADY_REF = '1 2 3 4 1 2 5 1 2 3 4 5';
  var BELADY_FRAMES = 3;
  var CHART_MAX_FRAMES = 7;
  // 折線圖：每個演算法固定一色 + 不同標記形狀（不單靠顏色區分）；OPT 是灰色虛線的參考線
  var SERIES = [
    { name: 'OPT（理論最佳）', key: 'OPT', color: '#868e96', dash: '6 4', shape: 'triangle' },
    { name: 'LRU', key: 'LRU', color: '#257de0', dash: '', shape: 'square' },
    { name: 'FIFO', key: 'FIFO', color: '#f47230', dash: '', shape: 'circle' }
  ];

  var refInput = document.getElementById('ref-input');
  var frameInput = document.getElementById('frame-input');
  var algoSelect = document.getElementById('algo-select');
  var errorMsg = document.getElementById('error-msg');
  var resultPanel = document.getElementById('result-panel');
  var table = document.getElementById('pr-table');
  var stepInfo = document.getElementById('step-info');
  var progress = document.getElementById('progress');
  var playBtn = document.getElementById('play-btn');
  var comparePanel = document.getElementById('compare-panel');
  var beladyPanel = document.getElementById('belady-panel');

  var view = { result: null, frames: 0, algo: '', cur: 0, explore: false, timer: null };

  function el(tag, className, text) {
    var e = document.createElement(tag);
    if (className) e.className = className;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  function parseFrameCount(text) {
    var s = String(text).trim();
    return /^\d+$/.test(s) ? parseInt(s, 10) : null;
  }

  // 讀取並檢查輸入；有錯就顯示提示並回傳 null
  function readInput() {
    refInput.classList.remove('invalid');
    frameInput.classList.remove('invalid');
    errorMsg.textContent = '';
    var refs;
    try {
      refs = parseRefString(refInput.value);
    } catch (e) {
      refInput.classList.add('invalid');
      errorMsg.textContent = '⚠ ' + e.message;
      return null;
    }
    var frames = parseFrameCount(frameInput.value);
    if (frames === null || frames < 1 || frames > MAX_FRAMES) {
      frameInput.classList.add('invalid');
      errorMsg.textContent = '⚠ Frame 數量必須是 1–' + MAX_FRAMES + ' 的整數';
      return null;
    }
    return { refs: refs, frames: frames };
  }

  /* ---------- 置換表 ---------- */
  // diffStep：要用紫框標出的步驟（1 起算），可省略
  function renderTable(tableEl, result, frameCount, diffStep) {
    tableEl.innerHTML = '';
    function mark(td, stepNo) { if (stepNo === diffStep) td.classList.add('diff'); return td; }

    var refRow = el('tr', 'ref-row');
    refRow.appendChild(el('th', 'row-head', '參照頁面'));
    result.steps.forEach(function (s) { refRow.appendChild(mark(el('td', '', s.page), s.step)); });
    tableEl.appendChild(refRow);

    for (var f = 0; f < frameCount; f++) {
      var tr = el('tr');
      tr.appendChild(el('th', 'row-head', 'Frame ' + (f + 1)));
      result.steps.forEach(function (s) {
        var page = s.frames[f];
        var td = el('td', '', page === null ? '-' : page);
        if (page === null) td.className = 'empty';
        else if (page === s.page) td.className = s.hit ? 'hit-cell' : 'loaded';
        td.title = s.reason;
        tr.appendChild(mark(td, s.step));
      });
      tableEl.appendChild(tr);
    }

    var resRow = el('tr');
    resRow.appendChild(el('th', 'row-head', '結果'));
    result.steps.forEach(function (s) {
      var td = el('td', s.hit ? 'result-hit hit' : 'result-fault fault', s.hit ? 'Hit' : 'Fault');
      td.title = s.reason;
      resRow.appendChild(mark(td, s.step));
    });
    tableEl.appendChild(resRow);

    var evRow = el('tr');
    evRow.appendChild(el('th', 'row-head', '換出'));
    result.steps.forEach(function (s) {
      evRow.appendChild(mark(el('td', s.evicted === null ? 'empty' : 'evicted', s.evicted === null ? '' : s.evicted), s.step));
    });
    tableEl.appendChild(evRow);
  }

  function renderStats(result) {
    document.getElementById('stat-faults').textContent = result.faults;
    document.getElementById('stat-hits').textContent = result.hits;
    document.getElementById('stat-rate').textContent = (result.faultRate * 100).toFixed(2) + '%';
  }

  /* ---------- 逐步播放 ---------- */
  function stopPlayback() {
    if (view.timer) { clearInterval(view.timer); view.timer = null; }
    playBtn.textContent = '▶ 播放';
  }

  // cur：目前顯示到第幾步（0 = 還沒開始；N = 全部）。explore=false 時不標示目前欄位
  function showStep(cur, explore) {
    var n = view.result.steps.length;
    view.cur = Math.max(0, Math.min(n, cur));
    view.explore = explore;
    Array.prototype.forEach.call(table.rows, function (tr) {
      for (var c = 1; c < tr.cells.length; c++) {
        var i = c - 1; // 第 i+1 步
        tr.cells[c].classList.toggle('future', explore && i >= view.cur);
        tr.cells[c].classList.toggle('current', explore && i === view.cur - 1);
      }
    });

    if (!explore) {
      progress.textContent = '';
      stepInfo.hidden = true;
      return;
    }
    var shown = view.result.steps.slice(0, view.cur);
    var faults = shown.filter(function (s) { return !s.hit; }).length;
    progress.textContent = '第 ' + view.cur + ' / ' + n + ' 步　到目前為止：Fault ' + faults + ' 次、Hit ' + (view.cur - faults) + ' 次';

    if (view.cur === 0) {
      stepInfo.hidden = false;
      stepInfo.textContent = '按「下一步」或「播放」開始。';
      return;
    }
    var s = view.result.steps[view.cur - 1];
    stepInfo.hidden = false;
    stepInfo.innerHTML = '';
    var head = el('div', '');
    head.appendChild(document.createTextNode('第 ' + s.step + ' 步：參照頁面 ' + s.page + '　'));
    head.appendChild(el('span', s.hit ? 'hit' : 'fault', s.hit ? 'Hit' : 'Page Fault'));
    stepInfo.appendChild(head);
    stepInfo.appendChild(el('div', 'reason', s.reason));
    if (view.algo === 'LRU') {
      var parts = s.frames.map(function (p, i) {
        return 'Frame ' + (i + 1) + '：' + (p === null ? '-' : '頁 ' + p + '（最後使用：第 ' + s.lastUsed[i] + ' 步）');
      });
      stepInfo.appendChild(el('div', 'lru-times', parts.join('　')));
    }
    if (view.cur >= n) stopPlayback();
  }

  function startPlayback() {
    var n = view.result.steps.length;
    if (!view.explore || view.cur >= n) showStep(0, true);
    stopPlayback();
    playBtn.textContent = '⏸ 暫停';
    view.timer = setInterval(function () { showStep(view.cur + 1, true); }, 900);
  }

  playBtn.addEventListener('click', function () {
    if (!view.result) return;
    if (view.timer) stopPlayback(); else startPlayback();
  });
  document.getElementById('next-btn').addEventListener('click', function () {
    if (!view.result) return; stopPlayback();
    showStep(view.explore ? view.cur + 1 : 1, true);
  });
  document.getElementById('prev-btn').addEventListener('click', function () {
    if (!view.result) return; stopPlayback();
    showStep(view.explore ? view.cur - 1 : view.result.steps.length - 1, true);
  });
  document.getElementById('first-btn').addEventListener('click', function () {
    if (!view.result) return; stopPlayback(); showStep(0, true);
  });
  document.getElementById('all-btn').addEventListener('click', function () {
    if (!view.result) return; stopPlayback(); showStep(view.result.steps.length, false);
  });

  /* ---------- 執行 ---------- */
  function run() {
    stopPlayback();
    var input = readInput();
    if (!input) { resultPanel.hidden = true; return; }
    try {
      var result = simulate(input.refs, input.frames, algoSelect.value);
      view.result = result;
      view.frames = input.frames;
      view.algo = algoSelect.value;
      renderTable(table, result, input.frames);
      renderStats(result);
      showStep(result.steps.length, false);
      resultPanel.hidden = false;
    } catch (e) {
      errorMsg.textContent = '⚠ ' + e.message;
      resultPanel.hidden = true;
    }
  }

  /* ---------- FIFO vs LRU 並排比較 ---------- */
  function compare() {
    var input = readInput();
    if (!input) { comparePanel.hidden = true; return; }
    var c = compareAlgorithms(input.refs, input.frames);
    document.getElementById('cmp-fifo-title').textContent = 'FIFO：Page Fault ' + c.fifo.faults + ' 次';
    document.getElementById('cmp-lru-title').textContent = 'LRU：Page Fault ' + c.lru.faults + ' 次';
    renderTable(document.getElementById('cmp-fifo'), c.fifo, input.frames, c.firstDiff);
    renderTable(document.getElementById('cmp-lru'), c.lru, input.frames, c.firstDiff);

    var box = document.getElementById('compare-summary');
    var verdict = c.fifo.faults === c.lru.faults ? '兩者 Page Fault 次數相同'
      : (c.fifo.faults < c.lru.faults ? 'FIFO 較少（少 ' + (c.lru.faults - c.fifo.faults) + ' 次）'
        : 'LRU 較少（少 ' + (c.fifo.faults - c.lru.faults) + ' 次）');
    var text = '參照 ' + input.refs.length + ' 次、' + input.frames + ' 個 frame：' + verdict + '。';
    if (c.firstDiff === null) {
      text += ' 兩者每一步的結果完全相同。';
    } else {
      var a = c.fifo.steps[c.firstDiff - 1];
      var b = c.lru.steps[c.firstDiff - 1];
      text += ' 第 ' + c.firstDiff + ' 步開始不同：FIFO ' + describe(a) + '；LRU ' + describe(b) + '。';
    }
    box.textContent = text;
    comparePanel.hidden = false;
  }

  function describe(s) {
    return s.hit ? 'Hit' : (s.evicted === null ? 'Fault（放入空 frame）' : 'Fault，換出 ' + s.evicted);
  }

  /* ---------- Belady's Anomaly ---------- */
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function svg(tag, attrs) {
    var e = document.createElementNS(SVG_NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { e.setAttribute(k, attrs[k]); });
    return e;
  }

  function marker(shape, x, y, color) {
    var common = { fill: color, stroke: '#fff', 'stroke-width': 2 };
    if (shape === 'square') return svg('rect', Object.assign({ x: x - 5, y: y - 5, width: 10, height: 10, rx: 1.5 }, common));
    if (shape === 'triangle') return svg('path', Object.assign({ d: 'M' + x + ' ' + (y - 6) + ' L' + (x + 6) + ' ' + (y + 5) + ' L' + (x - 6) + ' ' + (y + 5) + ' Z' }, common));
    return svg('circle', Object.assign({ cx: x, cy: y, r: 5 }, common));
  }

  function niceStep(max) {
    var steps = [1, 2, 5, 10, 20, 50];
    for (var i = 0; i < steps.length; i++) if (max / steps[i] <= 6) return steps[i];
    return 100;
  }

  function drawBelady(refs) {
    var data = {};
    SERIES.forEach(function (s) { data[s.key] = faultsByFrames(refs, s.key, CHART_MAX_FRAMES); });

    var W = 680, H = 340, L = 48, R = 20, T = 14, B = 44;
    var max = Math.max.apply(null, [].concat(data.FIFO, data.LRU, data.OPT));
    var step = niceStep(max);
    var yMax = Math.ceil(max / step) * step;
    function x(f) { return L + (f - 1) / (CHART_MAX_FRAMES - 1) * (W - L - R); }
    function y(v) { return T + (1 - v / yMax) * (H - T - B); }

    var box = document.getElementById('belady-chart');
    box.innerHTML = '';

    // 圖例（≥2 條線一定要有）
    var legend = el('div', 'legend-row');
    SERIES.slice().reverse().forEach(function (s) {
      var item = el('span', 'legend-item');
      var icon = svg('svg', { width: 34, height: 14, viewBox: '0 0 34 14', 'aria-hidden': 'true' });
      icon.appendChild(svg('line', { x1: 0, y1: 7, x2: 34, y2: 7, stroke: s.color, 'stroke-width': 2, 'stroke-dasharray': s.dash }));
      icon.appendChild(marker(s.shape, 17, 7, s.color));
      item.appendChild(icon);
      item.appendChild(document.createTextNode(s.name));
      legend.appendChild(item);
    });
    box.appendChild(legend);

    var root = svg('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Frame 數量與 Page Fault 次數的折線圖' });

    // 格線與 y 軸
    for (var v = 0; v <= yMax; v += step) {
      root.appendChild(svg('line', { x1: L, y1: y(v), x2: W - R, y2: y(v), stroke: v === 0 ? '#6b7280' : '#e5e7eb', 'stroke-width': v === 0 ? 1.5 : 1 }));
      var yl = svg('text', { x: L - 8, y: y(v) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#6b7280' });
      yl.textContent = v;
      root.appendChild(yl);
    }
    for (var f = 1; f <= CHART_MAX_FRAMES; f++) {
      var xl = svg('text', { x: x(f), y: H - B + 18, 'text-anchor': 'middle', 'font-size': 12, fill: '#6b7280' });
      xl.textContent = f;
      root.appendChild(xl);
    }
    var xt = svg('text', { x: (L + W - R) / 2, y: H - 6, 'text-anchor': 'middle', 'font-size': 12, fill: '#6b7280' });
    xt.textContent = 'Frame 數量';
    root.appendChild(xt);
    var yt = svg('text', { x: 12, y: (T + H - B) / 2, 'text-anchor': 'middle', 'font-size': 12, fill: '#6b7280', transform: 'rotate(-90 12 ' + (T + H - B) / 2 + ')' });
    yt.textContent = 'Page Fault 次數';
    root.appendChild(yt);

    // 折線與標記（OPT 先畫，FIFO 在最上層）
    SERIES.forEach(function (s) {
      var d = data[s.key].map(function (val, i) { return (i ? 'L' : 'M') + x(i + 1) + ' ' + y(val); }).join(' ');
      var path = svg('path', { d: d, fill: 'none', stroke: s.color, 'stroke-width': 2, 'stroke-linejoin': 'round' });
      if (s.dash) path.setAttribute('stroke-dasharray', s.dash);
      root.appendChild(path);
      data[s.key].forEach(function (val, i) { root.appendChild(marker(s.shape, x(i + 1), y(val), s.color)); });
    });

    // FIFO 異常處（Frame 數增加但 Fault 反而增加）：加註解
    var anomalies = [];
    for (var i = 0; i + 1 < CHART_MAX_FRAMES; i++) {
      if (data.FIFO[i + 1] > data.FIFO[i]) anomalies.push(i + 1);
    }
    anomalies.forEach(function (fr) {
      var ax = x(fr + 1), ay = y(data.FIFO[fr]);
      root.appendChild(svg('circle', { cx: ax, cy: ay, r: 11, fill: 'none', stroke: '#e03131', 'stroke-width': 2 }));
      var note = svg('text', { x: ax + 16, y: ay - 14, 'font-size': 12, 'font-weight': 700, fill: '#c92a2a' });
      note.textContent = 'Frame ' + fr + '→' + (fr + 1) + '，Fault ' + data.FIFO[fr - 1] + '→' + data.FIFO[fr];
      root.appendChild(note);
    });

    // 懸停：每個 Frame 數一條垂直感應帶，顯示三條線的值
    var tip = el('div', 'chart-tip');
    tip.hidden = true;
    var bandW = (W - L - R) / (CHART_MAX_FRAMES - 1);
    for (var k = 1; k <= CHART_MAX_FRAMES; k++) {
      (function (fr) {
        var band = svg('rect', { class: 'hover-band', x: x(fr) - bandW / 2, y: T, width: bandW, height: H - T - B });
        band.addEventListener('mousemove', function (ev) {
          tip.innerHTML = '<strong>' + fr + ' 個 Frame</strong><br>' + ['FIFO', 'LRU', 'OPT'].map(function (key) {
            return key + '：' + data[key][fr - 1] + ' 次';
          }).join('<br>');
          tip.hidden = false;
          var r = box.getBoundingClientRect();
          tip.style.left = Math.min(ev.clientX - r.left + 14, r.width - 120) + 'px';
          tip.style.top = (ev.clientY - r.top + 14) + 'px';
        });
        band.addEventListener('mouseleave', function () { tip.hidden = true; });
        root.appendChild(band);
      })(k);
    }
    box.appendChild(root);
    box.appendChild(tip);

    // 數值表（圖表的文字版）
    var tbl = document.getElementById('belady-table');
    tbl.innerHTML = '';
    var head = el('tr');
    head.appendChild(el('th', '', 'Frame 數'));
    for (var h = 1; h <= CHART_MAX_FRAMES; h++) head.appendChild(el('th', '', h));
    tbl.appendChild(head);
    ['FIFO', 'LRU', 'OPT'].forEach(function (key) {
      var tr = el('tr');
      tr.appendChild(el('th', '', key));
      data[key].forEach(function (val, i) {
        var td = el('td', key === 'FIFO' && i > 0 && val > data.FIFO[i - 1] ? 'up' : '', val + (key === 'FIFO' && i > 0 && val > data.FIFO[i - 1] ? ' ↑' : ''));
        tr.appendChild(td);
      });
      tbl.appendChild(tr);
    });

    var summary = document.getElementById('belady-summary');
    if (anomalies.length) {
      summary.innerHTML = 'Reference String：<strong>' + refs.join(' ') + '</strong>。多給記憶體應該更好，但 FIFO 在 ' +
        anomalies.map(function (fr) { return 'Frame 從 <strong>' + fr + '</strong> 增加到 <strong>' + (fr + 1) + '</strong> 時，Page Fault 由 <strong>' + data.FIFO[fr - 1] + '</strong> 增加為 <strong>' + data.FIFO[fr] + '</strong>'; }).join('；') +
        '（Belady\'s Anomaly）。LRU 與 OPT 則不會有這個現象。';
    } else {
      summary.innerHTML = 'Reference String：<strong>' + refs.join(' ') + '</strong>。這組輸入在 1–' + CHART_MAX_FRAMES + ' 個 Frame 下沒有出現 Belady\'s Anomaly。';
    }
    beladyPanel.hidden = false;
  }

  function belady() {
    refInput.value = BELADY_REF;
    frameInput.value = String(BELADY_FRAMES);
    algoSelect.value = 'FIFO';
    run();
    drawBelady(parseRefString(BELADY_REF));
  }

  /* ---------- 事件 ---------- */
  // 重新執行時，舊的比較 / 折線圖已經不對應目前輸入，先收起來
  function hideExtras() { comparePanel.hidden = true; beladyPanel.hidden = true; }
  document.getElementById('run-btn').addEventListener('click', function () { hideExtras(); run(); });
  document.getElementById('compare-btn').addEventListener('click', compare);
  document.getElementById('belady-btn').addEventListener('click', belady);
  refInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { hideExtras(); run(); } });
  frameInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') { hideExtras(); run(); } });
})();
