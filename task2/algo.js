/*
 * Task 2 — Process Synchronization 模擬（純函式，不碰 DOM）
 *
 * 模型：共享變數 counter，每個 Thread 有自己的暫存器 reg，做 counter++。
 *   無鎖模式 (none)  ：LOAD → ADD → STORE
 *   Mutex 模式 (mutex)：LOCK → LOAD → ADD → STORE → UNLOCK
 * 由使用者決定每一步讓哪個 Thread 執行，所以 state 是不可變的：
 * step() 回傳新 state，不修改傳入的 state。
 *
 * Mutex 規則：
 *  - LOCK：鎖空著就取得；被別人持有時，該 Thread 變 Blocked 並進 waitQueue（pc 停在 LOCK）。
 *  - UNLOCK：把鎖直接交給 waitQueue 第一個 Thread，該 Thread 的 LOCK 視為完成（pc +1），
 *    狀態變 Ready；沒人等待就釋放鎖。
 *
 * state: { mode, initial, counter, lockOwner, waitQueue,
 *          threads: [{id, pc, reg, status, program}], log: [...] }
 *   thread id 從 1 開始；status 為 'Ready' | 'Blocked' | 'Done'。
 *   log 每筆：{ step, thread, instr, reg, counter, note }
 */

var PROGRAMS = {
  none: ['LOAD', 'ADD', 'STORE'],
  mutex: ['LOCK', 'LOAD', 'ADD', 'STORE', 'UNLOCK']
};

function createSim(options) {
  var threads = options.threads === undefined ? 2 : options.threads;
  var initial = options.initial === undefined ? 0 : options.initial;
  var mode = options.mode === undefined ? 'none' : options.mode;

  if (!PROGRAMS[mode]) throw new Error('不支援的模式：' + mode);
  if (!Number.isInteger(threads) || threads < 2 || threads > 4) {
    throw new Error('Thread 數量必須是 2–4 的整數');
  }
  if (!Number.isInteger(initial)) throw new Error('counter 初始值必須是整數');

  var list = [];
  for (var i = 1; i <= threads; i++) {
    list.push({ id: i, pc: 0, reg: 0, status: 'Ready', program: PROGRAMS[mode].slice() });
  }
  return {
    mode: mode,
    initial: initial,
    counter: initial,
    lockOwner: null,
    waitQueue: [],
    threads: list,
    log: []
  };
}

function cloneState(state) {
  return {
    mode: state.mode,
    initial: state.initial,
    counter: state.counter,
    lockOwner: state.lockOwner,
    waitQueue: state.waitQueue.slice(),
    threads: state.threads.map(function (t) {
      return { id: t.id, pc: t.pc, reg: t.reg, status: t.status, program: t.program.slice() };
    }),
    log: state.log.slice()
  };
}

function findThread(state, id) {
  for (var i = 0; i < state.threads.length; i++) {
    if (state.threads[i].id === id) return state.threads[i];
  }
  return null;
}

// 這個 Thread 現在能不能執行？回傳 { ok, reason }
function canStep(state, threadId) {
  var t = findThread(state, threadId);
  if (!t) return { ok: false, reason: '沒有 T' + threadId };
  if (t.status === 'Done') return { ok: false, reason: 'T' + threadId + ' 已完成' };
  if (t.status === 'Blocked') {
    return { ok: false, reason: 'T' + threadId + ' 在等待鎖（目前由 T' + state.lockOwner + ' 持有）' };
  }
  return { ok: true, reason: '' };
}

// 目前可執行的 Thread id 清單
function runnable(state) {
  return state.threads.filter(function (t) { return t.status === 'Ready'; })
    .map(function (t) { return t.id; });
}

function isFinished(state) {
  return state.threads.every(function (t) { return t.status === 'Done'; });
}

// 執行某個 Thread 的下一條指令，回傳新 state；非法操作丟出 Error
function step(state, threadId) {
  var check = canStep(state, threadId);
  if (!check.ok) throw new Error(check.reason);

  var next = cloneState(state);
  var t = findThread(next, threadId);
  var instr = t.program[t.pc];
  var note = '';

  switch (instr) {
    case 'LOAD':
      t.reg = next.counter;
      t.pc++;
      break;
    case 'ADD':
      t.reg = t.reg + 1;
      t.pc++;
      break;
    case 'STORE':
      next.counter = t.reg;
      t.pc++;
      break;
    case 'LOCK':
      if (next.lockOwner === null) {
        next.lockOwner = t.id;
        t.pc++;
        note = '取得鎖';
      } else {
        t.status = 'Blocked';
        next.waitQueue.push(t.id);
        note = '鎖被 T' + next.lockOwner + ' 持有，進入等待佇列';
      }
      break;
    case 'UNLOCK':
      if (next.lockOwner !== t.id) throw new Error('T' + t.id + ' 沒有持有鎖，不能 UNLOCK');
      t.pc++;
      if (next.waitQueue.length > 0) {
        var wakeId = next.waitQueue.shift();
        var woken = findThread(next, wakeId);
        next.lockOwner = wakeId;
        woken.pc++; // 它的 LOCK 視為已完成
        woken.status = 'Ready';
        note = '釋放鎖，交給 T' + wakeId;
      } else {
        next.lockOwner = null;
        note = '釋放鎖';
      }
      break;
    default:
      throw new Error('未知指令：' + instr);
  }

  if (t.status !== 'Blocked' && t.pc >= t.program.length) t.status = 'Done';

  next.log.push({
    step: next.log.length + 1,
    thread: t.id,
    instr: instr,
    reg: t.reg,
    counter: next.counter,
    note: note
  });
  return next;
}

// 全部完成後的結果：預期值 = 初值 + Thread 數量
function summary(state) {
  var expected = state.initial + state.threads.length;
  return {
    finished: isFinished(state),
    expected: expected,
    actual: state.counter,
    lostUpdate: isFinished(state) && state.counter !== expected
  };
}

/*
 * 一鍵重現用的腳本：mode / threads 固定，initial 必須為 0；order 是依序執行的 Thread id，
 * captions 是每一步的說明（與 order 一一對應）。
 */
var SCRIPTS = {
  lostUpdate: {
    title: '重現 Lost Update',
    mode: 'none',
    threads: 2,
    order: [1, 2, 1, 1, 2, 2],
    captions: [
      'T1 LOAD：T1 讀到 counter = 0',
      'T2 LOAD：T2 也讀到 counter = 0（T1 還沒寫回）',
      'T1 ADD：T1 的 reg 變成 1',
      'T1 STORE：T1 把 1 寫回 counter',
      'T2 ADD：T2 手上是舊值 0，算出 reg = 1',
      'T2 STORE：T2 又寫入 1，T1 的更新被覆蓋 → Lost Update！'
    ]
  },
  mutex: {
    title: 'Mutex 版本',
    mode: 'mutex',
    threads: 2,
    order: [1, 1, 2, 1, 1, 1, 2, 2, 2, 2],
    captions: [
      'T1 LOCK：鎖是空的，T1 取得鎖',
      'T1 LOAD：T1 讀到 counter = 0',
      'T2 LOCK：鎖被 T1 持有，T2 變成 Blocked 並進入等待佇列',
      'T1 ADD：T1 的 reg 變成 1',
      'T1 STORE：T1 把 1 寫回 counter',
      'T1 UNLOCK：鎖交給等待佇列的 T2，T2 變成 Ready',
      'T2 LOAD：T2 讀到最新的 counter = 1',
      'T2 ADD：T2 的 reg 變成 2',
      'T2 STORE：T2 把 2 寫回 counter',
      'T2 UNLOCK：釋放鎖。counter = 2，結果正確'
    ]
  }
};

/*
 * 隨機交錯實驗：每次從「目前可執行」的 Thread 中隨機挑一個執行，直到全部完成。
 * 回傳 { runs, expected, correct, counts }，counts 是 { 最終 counter 值: 次數 }。
 * rand 預設為 Math.random（測試時可傳入固定種子的亂數函式）。
 */
function experiment(mode, threads, initial, runs, rand) {
  rand = rand || Math.random;
  var counts = {};
  var correct = 0;
  var expected = initial + threads;
  for (var i = 0; i < runs; i++) {
    var s = createSim({ threads: threads, initial: initial, mode: mode });
    while (!isFinished(s)) {
      var ready = runnable(s);
      s = step(s, ready[Math.floor(rand() * ready.length)]);
    }
    counts[s.counter] = (counts[s.counter] || 0) + 1;
    if (s.counter === expected) correct++;
  }
  return { runs: runs, expected: expected, correct: correct, counts: counts };
}

if (typeof module !== 'undefined') {
  module.exports = {
    createSim: createSim,
    step: step,
    canStep: canStep,
    runnable: runnable,
    isFinished: isFinished,
    summary: summary,
    experiment: experiment,
    SCRIPTS: SCRIPTS,
    PROGRAMS: PROGRAMS
  };
}
