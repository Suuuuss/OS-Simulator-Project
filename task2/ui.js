/* Task 2 UI：只負責畫面，模擬邏輯在 algo.js（createSim / step） */
(function () {
  'use strict';

  var modeSelect = document.getElementById('mode-select');
  var threadCount = document.getElementById('thread-count');
  var initialInput = document.getElementById('initial-input');
  var errorMsg = document.getElementById('error-msg');
  var counterEl = document.getElementById('counter-value');
  var lockStatus = document.getElementById('lock-status');
  var threadsEl = document.getElementById('threads');
  var resultEl = document.getElementById('result');
  var logBody = document.getElementById('log-body');
  var logEmpty = document.getElementById('log-empty');

  var state = null;

  function parseInteger(text) {
    var s = String(text).trim();
    return /^-?\d+$/.test(s) ? parseInt(s, 10) : null;
  }

  // 依目前設定建立新模擬；初始值不合法時保留畫面並提示
  function reset() {
    var initial = parseInteger(initialInput.value);
    if (initial === null) {
      initialInput.classList.add('invalid');
      errorMsg.textContent = '⚠ counter 初始值必須是整數';
      return;
    }
    initialInput.classList.remove('invalid');
    errorMsg.textContent = '';
    state = createSim({
      threads: parseInt(threadCount.value, 10),
      initial: initial,
      mode: modeSelect.value
    });
    render(false);
  }

  function onStep(id) {
    try {
      state = step(state, id);
      render(true);
    } catch (e) {
      errorMsg.textContent = '⚠ ' + e.message;
    }
  }

  function render(flash) {
    errorMsg.textContent = '';
    renderCounter(flash);
    renderLock();
    renderThreads();
    renderResult();
    renderLog();
  }

  function renderCounter(flash) {
    counterEl.textContent = state.counter;
    counterEl.classList.remove('flash');
    var last = state.log[state.log.length - 1];
    if (flash && last && last.instr === 'STORE') {
      void counterEl.offsetWidth; // 重新觸發動畫
      counterEl.classList.add('flash');
    }
  }

  function renderLock() {
    if (state.mode !== 'mutex') {
      lockStatus.textContent = '無鎖模式：沒有任何保護機制';
      return;
    }
    var owner = state.lockOwner === null ? '<strong>空閒</strong>' : '由 <strong>T' + state.lockOwner + '</strong> 持有';
    var queue = state.waitQueue.length
      ? state.waitQueue.map(function (id) { return 'T' + id; }).join(' → ')
      : '（無）';
    lockStatus.innerHTML = '🔒 Mutex：' + owner + '　等待佇列：' + queue;
  }

  function renderThreads() {
    threadsEl.innerHTML = '';
    state.threads.forEach(function (t) {
      var box = document.createElement('div');
      box.className = 'thread' + (t.status === 'Blocked' ? ' blocked' : t.status === 'Done' ? ' done' : '');

      var head = document.createElement('div');
      head.className = 'thread-head';
      head.innerHTML = '<h3>T' + t.id + '</h3><span class="badge ' + t.status + '">' + t.status + '</span>';
      box.appendChild(head);

      var ul = document.createElement('ul');
      ul.className = 'instr-list';
      t.program.forEach(function (instr, i) {
        var li = document.createElement('li');
        var mark = '';
        if (i < t.pc) { li.className = 'executed'; mark = '✓'; }
        else if (i === t.pc && t.status !== 'Done') {
          li.className = 'current' + (t.status === 'Blocked' ? ' waiting' : '');
          mark = t.status === 'Blocked' ? '⏳' : '▶';
        }
        li.innerHTML = '<span class="mark">' + mark + '</span><span>' + instr + '</span>';
        ul.appendChild(li);
      });
      box.appendChild(ul);

      var reg = document.createElement('div');
      reg.className = 'reg';
      reg.innerHTML = 'reg = <strong>' + t.reg + '</strong>';
      box.appendChild(reg);

      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      var check = canStep(state, t.id);
      var reason = document.createElement('p');
      reason.className = 'reason';
      if (check.ok) {
        btn.textContent = '執行下一步（' + t.program[t.pc] + '）';
        btn.addEventListener('click', function () { onStep(t.id); });
      } else {
        btn.disabled = true;
        btn.textContent = t.status === 'Done' ? '已完成' : '等待中';
        if (t.status === 'Blocked') reason.textContent = check.reason;
      }
      box.appendChild(btn);
      box.appendChild(reason);
      threadsEl.appendChild(box);
    });
  }

  function renderResult() {
    var r = summary(state);
    if (!r.finished) { resultEl.hidden = true; return; }
    resultEl.hidden = false;
    resultEl.className = 'result' + (r.lostUpdate ? ' bad' : '');
    resultEl.innerHTML =
      '預期值：<strong>' + r.expected + '</strong>　實際值：<strong>' + r.actual + '</strong>' +
      (r.lostUpdate
        ? '<span class="verdict text-bad">Lost Update！</span>'
        : '<span class="verdict text-ok">結果正確</span>');
  }

  function renderLog() {
    logBody.innerHTML = '';
    logEmpty.hidden = state.log.length > 0;
    state.log.forEach(function (e) {
      var tr = document.createElement('tr');
      [e.step, 'T' + e.thread, e.instr, e.reg, e.counter, e.note].forEach(function (v) {
        var td = document.createElement('td');
        td.textContent = v;
        tr.appendChild(td);
      });
      logBody.appendChild(tr);
    });
    var wrap = logBody.parentNode.parentNode;
    wrap.scrollTop = wrap.scrollHeight;
  }

  // 切換模式、Thread 數量、初始值時自動重設
  modeSelect.addEventListener('change', reset);
  threadCount.addEventListener('change', reset);
  initialInput.addEventListener('change', reset);
  document.getElementById('reset-btn').addEventListener('click', reset);

  reset();
})();
