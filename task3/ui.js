/* Task 3 UI：只負責畫面，演算法在 algo.js（simulate / parseRefString） */
(function () {
  'use strict';

  var refInput = document.getElementById('ref-input');
  var frameInput = document.getElementById('frame-input');
  var algoSelect = document.getElementById('algo-select');
  var errorMsg = document.getElementById('error-msg');
  var resultPanel = document.getElementById('result-panel');
  var table = document.getElementById('pr-table');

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

  function render(result, frameCount) {
    table.innerHTML = '';

    // 參照的頁面
    var refRow = el('tr', 'ref-row');
    refRow.appendChild(el('th', 'row-head', '參照頁面'));
    result.steps.forEach(function (s) { refRow.appendChild(el('td', '', s.page)); });
    table.appendChild(refRow);

    // 每個 frame 一列
    for (var f = 0; f < frameCount; f++) {
      var tr = el('tr');
      tr.appendChild(el('th', 'row-head', 'Frame ' + (f + 1)));
      result.steps.forEach(function (s) {
        var page = s.frames[f];
        var td = el('td', '', page === null ? '-' : page);
        if (page === null) td.className = 'empty';
        else if (page === s.page) td.className = s.hit ? 'hit-cell' : 'loaded';
        td.title = s.reason;
        tr.appendChild(td);
      });
      table.appendChild(tr);
    }

    // Hit / Fault
    var resRow = el('tr');
    resRow.appendChild(el('th', 'row-head', '結果'));
    result.steps.forEach(function (s) {
      var td = el('td', s.hit ? 'result-hit hit' : 'result-fault fault', s.hit ? 'Hit' : 'Fault');
      td.title = s.reason;
      resRow.appendChild(td);
    });
    table.appendChild(resRow);

    // 被換出的頁面
    var evRow = el('tr');
    evRow.appendChild(el('th', 'row-head', '換出'));
    result.steps.forEach(function (s) {
      evRow.appendChild(el('td', s.evicted === null ? 'empty' : 'evicted', s.evicted === null ? '' : s.evicted));
    });
    table.appendChild(evRow);

    document.getElementById('stat-faults').textContent = result.faults;
    document.getElementById('stat-hits').textContent = result.hits;
    document.getElementById('stat-rate').textContent = (result.faultRate * 100).toFixed(2) + '%';
  }

  function run() {
    refInput.classList.remove('invalid');
    frameInput.classList.remove('invalid');
    errorMsg.textContent = '';

    var refs;
    try {
      refs = parseRefString(refInput.value);
    } catch (e) {
      refInput.classList.add('invalid');
      errorMsg.textContent = '⚠ ' + e.message;
      resultPanel.hidden = true;
      return;
    }
    var frames = parseFrameCount(frameInput.value);
    if (frames === null || frames < 1 || frames > MAX_FRAMES) {
      frameInput.classList.add('invalid');
      errorMsg.textContent = '⚠ Frame 數量必須是 1–' + MAX_FRAMES + ' 的整數';
      resultPanel.hidden = true;
      return;
    }
    try {
      render(simulate(refs, frames, algoSelect.value), frames);
      resultPanel.hidden = false;
    } catch (e) {
      errorMsg.textContent = '⚠ ' + e.message;
      resultPanel.hidden = true;
    }
  }

  document.getElementById('run-btn').addEventListener('click', run);
  refInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
  frameInput.addEventListener('keydown', function (e) { if (e.key === 'Enter') run(); });
})();
