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
  var stage = document.getElementById('stage');
  var lockBar = document.getElementById('lock-bar');
  var lockText = document.getElementById('lock-text');
  var lockHome = document.getElementById('lock-home');
  var lockIcon = document.getElementById('lock-icon');
  var waitQueueEl = document.getElementById('wait-queue');
  var caption = document.getElementById('caption');
  var demoStop = document.getElementById('demo-stop-btn');

  var STEP_DELAY = 1100;   // 一鍵重現：每一步的間隔（毫秒）
  var autoTimer = null;    // 非 null 表示正在自動播放
  var lockPlaced = false;  // 鎖圖示第一次定位時不要做動畫

  var state = null;

  function parseInteger(text) {
    var s = String(text).trim();
    return /^-?\d+$/.test(s) ? parseInt(s, 10) : null;
  }

  // 依目前設定建立新模擬；初始值不合法時保留畫面並提示
  function reset() {
    stopAuto(true);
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
    lockPlaced = false;
    renderLock.prevQueue = [];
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
    placeLock();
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
    var mutex = state.mode === 'mutex';
    lockBar.hidden = !mutex;
    lockIcon.hidden = !mutex;
    document.getElementById('lock-status').textContent = mutex ? '' : '無鎖模式：沒有任何保護機制';
    if (!mutex) return;

    lockText.innerHTML = state.lockOwner === null
      ? 'Mutex：<strong>空閒</strong>'
      : 'Mutex：由 <strong>T' + state.lockOwner + '</strong> 持有';
    waitQueueEl.innerHTML = '';
    if (state.waitQueue.length === 0) {
      waitQueueEl.appendChild(Object.assign(document.createElement('span'), { className: 'wait-empty', textContent: '（無）' }));
    }
    var prev = renderLock.prevQueue || [];
    state.waitQueue.forEach(function (id) {
      var chip = document.createElement('span');
      chip.className = 'wait-chip';
      if (prev.indexOf(id) !== -1) chip.style.animation = 'none'; // 只讓新加入者有進場動畫
      chip.textContent = 'T' + id;
      waitQueueEl.appendChild(chip);
    });
    renderLock.prevQueue = state.waitQueue.slice();
  }

  // 把鎖圖示移到持有者的 Thread 上；沒人持有時放回「鎖的位置」
  function placeLock() {
    if (state.mode !== 'mutex') return;
    var target = lockHome;
    if (state.lockOwner !== null) {
      var slot = threadsEl.querySelector('.thread[data-id="' + state.lockOwner + '"] .lock-slot');
      if (slot) target = slot;
    }
    var s = stage.getBoundingClientRect();
    var t = target.getBoundingClientRect();
    var x = t.left - s.left + (t.width - 34) / 2;
    var y = t.top - s.top + (t.height - 34) / 2;
    lockIcon.classList.toggle('no-anim', !lockPlaced);
    lockIcon.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    lockPlaced = true;
  }

  function renderThreads() {
    threadsEl.innerHTML = '';
    state.threads.forEach(function (t) {
      var box = document.createElement('div');
      box.className = 'thread' + (t.status === 'Blocked' ? ' blocked' : t.status === 'Done' ? ' done' : '') +
        (state.lockOwner === t.id ? ' holder' : '');
      box.setAttribute('data-id', t.id);

      var head = document.createElement('div');
      head.className = 'thread-head';
      head.innerHTML = '<h3>T' + t.id + '</h3>' +
        (state.mode === 'mutex' ? '<span class="lock-slot" title="鎖會移到持有者身上"></span>' : '') +
        '<span class="badge ' + t.status + '">' + t.status + '</span>';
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
      if (check.ok && autoTimer) {
        btn.disabled = true;
        btn.textContent = '自動播放中';
      } else if (check.ok) {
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


  /* ---------- 一鍵重現 ---------- */
  function stopAuto(silent) {
    if (autoTimer) { clearInterval(autoTimer); autoTimer = null; }
    demoStop.hidden = true;
    if (!silent && state) renderThreads();
    if (silent) caption.hidden = true;
  }

  function playScript(key) {
    var sc = SCRIPTS[key];
    stopAuto(true);
    modeSelect.value = sc.mode;
    threadCount.value = String(sc.threads);
    initialInput.value = '0'; // 腳本的說明文字以初始值 0 為前提
    reset();
    var i = 0;
    demoStop.hidden = false;
    caption.hidden = false;
    caption.textContent = sc.title + '：按下去後會自動依序執行每一步。';
    autoTimer = true; // 先標記為自動播放中，讓按鈕停用
    renderThreads();
    autoTimer = setInterval(function () {
      if (i >= sc.order.length) { stopAuto(false); return; }
      state = step(state, sc.order[i]);
      caption.textContent = sc.title + '（' + (i + 1) + '/' + sc.order.length + '）' + sc.captions[i];
      i++;
      render(true);
      if (i >= sc.order.length) { clearInterval(autoTimer); autoTimer = null; demoStop.hidden = true; renderThreads(); }
    }, STEP_DELAY);
    // 立刻執行第一步，不要讓人乾等
    state = step(state, sc.order[0]);
    caption.textContent = sc.title + '（1/' + sc.order.length + '）' + sc.captions[0];
    i = 1;
    render(true);
  }

  /* ---------- 隨機交錯實驗 ---------- */
  function renderHistogram(fig, title, result, threads, initial) {
    var values = [];
    for (var v = initial + 1; v <= initial + threads; v++) values.push(v);
    var pct = (result.correct / result.runs * 100).toFixed(1);
    fig.innerHTML = '';
    var cap = document.createElement('figcaption');
    cap.textContent = title;
    fig.appendChild(cap);
    var sum = document.createElement('p');
    sum.className = 'summary';
    sum.innerHTML = '結果等於預期值 <strong>' + result.expected + '</strong> 的有 <strong>' + result.correct +
      ' / ' + result.runs + '</strong> 次（' + pct + '%）';
    fig.appendChild(sum);

    var max = 1;
    values.forEach(function (v) { max = Math.max(max, result.counts[v] || 0); });
    var hist = document.createElement('div');
    hist.className = 'hist';
    var axis = document.createElement('div');
    axis.className = 'hist-axis';
    values.forEach(function (v) {
      var n = result.counts[v] || 0;
      var ok = v === result.expected;
      var col = document.createElement('div');
      col.className = 'hist-col';
      col.title = 'counter = ' + v + '：' + n + ' 次（' + (n / result.runs * 100).toFixed(1) + '%）';
      var count = document.createElement('div');
      count.className = 'hist-count';
      count.textContent = n;
      var bar = document.createElement('div');
      bar.className = 'hist-bar ' + (ok ? 'ok' : 'bad');
      bar.style.height = (n / max * 82) + '%';
      col.appendChild(count);
      col.appendChild(bar);
      hist.appendChild(col);

      var lab = document.createElement('div');
      lab.innerHTML = v + '<small>' + (ok ? '預期值' : 'Lost Update') + '</small>';
      axis.appendChild(lab);
    });
    fig.appendChild(hist);
    fig.appendChild(axis);
    var t = document.createElement('div');
    t.className = 'axis-title';
    t.textContent = '最終 counter 值（長條上方為次數）';
    fig.appendChild(t);
  }

  function runExperiment() {
    var errEl = document.getElementById('exp-error');
    var runs = parseInteger(document.getElementById('runs-input').value);
    var initial = parseInteger(initialInput.value);
    errEl.textContent = '';
    if (runs === null || runs < 1 || runs > 20000) {
      errEl.textContent = '⚠ 實驗次數必須是 1–20000 的整數';
      return;
    }
    if (initial === null) {
      errEl.textContent = '⚠ counter 初始值必須是整數（請先修正上方設定）';
      return;
    }
    var threads = parseInt(threadCount.value, 10);
    var btn = document.getElementById('exp-btn');
    btn.disabled = true;
    btn.textContent = '計算中…';
    setTimeout(function () {
      var none = experiment('none', threads, initial, runs);
      var mutex = experiment('mutex', threads, initial, runs);
      renderHistogram(document.getElementById('chart-none'), '無鎖', none, threads, initial);
      renderHistogram(document.getElementById('chart-mutex'), 'Mutex', mutex, threads, initial);
      document.getElementById('exp-charts').hidden = false;
      btn.disabled = false;
      btn.textContent = '執行實驗';
    }, 30);
  }

  // 切換模式、Thread 數量、初始值時自動重設
  modeSelect.addEventListener('change', reset);
  threadCount.addEventListener('change', reset);
  initialInput.addEventListener('change', reset);
  document.getElementById('reset-btn').addEventListener('click', reset);
  document.getElementById('demo-lost-btn').addEventListener('click', function () { playScript('lostUpdate'); });
  document.getElementById('demo-mutex-btn').addEventListener('click', function () { playScript('mutex'); });
  demoStop.addEventListener('click', function () { stopAuto(false); });
  document.getElementById('exp-btn').addEventListener('click', runExperiment);
  window.addEventListener('resize', function () { if (state) { lockPlaced = false; placeLock(); } });

  reset();
})();
