const test = require('node:test');
const assert = require('node:assert/strict');
const { createSim, step, canStep, runnable, isFinished, summary, experiment, SCRIPTS } = require('../task2/algo.js');

// 依序執行 [threadId, ...]
const run = (state, order) => order.reduce((s, id) => step(s, id), state);
const thread = (s, id) => s.threads.find((t) => t.id === id);

test('Lost Update：無鎖、2 Threads、交錯執行 ⇒ counter = 1', () => {
  const s = run(createSim({ threads: 2, initial: 0, mode: 'none' }), [1, 2, 1, 1, 2, 2]);
  assert.equal(s.counter, 1);
  assert.ok(isFinished(s));
  const r = summary(s);
  assert.equal(r.expected, 2);
  assert.equal(r.actual, 1);
  assert.equal(r.lostUpdate, true);
});

test('循序執行（無鎖）⇒ counter = 2', () => {
  const s = run(createSim({ threads: 2, initial: 0, mode: 'none' }), [1, 1, 1, 2, 2, 2]);
  assert.equal(s.counter, 2);
  assert.equal(summary(s).lostUpdate, false);
});

test('Mutex：T2 被擋住，最後 counter = 2', () => {
  let s = createSim({ threads: 2, initial: 0, mode: 'mutex' });
  s = run(s, [1, 1]); // T1 LOCK, LOAD
  assert.equal(s.lockOwner, 1);
  s = step(s, 2); // T2 LOCK → Blocked
  assert.equal(thread(s, 2).status, 'Blocked');
  assert.deepEqual(s.waitQueue, [2]);
  s = run(s, [1, 1]); // T1 ADD, STORE
  s = step(s, 1); // T1 UNLOCK → 鎖交給 T2
  assert.equal(s.lockOwner, 2);
  assert.deepEqual(s.waitQueue, []);
  assert.equal(thread(s, 2).status, 'Ready');
  assert.equal(thread(s, 2).pc, 1); // 它的 LOCK 已完成
  assert.equal(thread(s, 1).status, 'Done');
  s = run(s, [2, 2, 2, 2]); // LOAD ADD STORE UNLOCK
  assert.equal(s.counter, 2);
  assert.equal(s.lockOwner, null);
  assert.ok(isFinished(s));
  assert.equal(summary(s).lostUpdate, false);
});

test('Blocked 的 Thread 呼叫 step 必須被拒絕', () => {
  let s = createSim({ threads: 2, mode: 'mutex' });
  s = run(s, [1, 2]); // T1 持鎖，T2 Blocked
  assert.equal(canStep(s, 2).ok, false);
  assert.throws(() => step(s, 2), /等待鎖/);
});

test('Done 的 Thread 呼叫 step 必須被拒絕；不存在的 Thread 也是', () => {
  const s = run(createSim({ threads: 2, mode: 'none' }), [1, 1, 1]);
  assert.equal(thread(s, 1).status, 'Done');
  assert.throws(() => step(s, 1), /已完成/);
  assert.throws(() => step(s, 9), /沒有/);
});

test('step 不修改舊 state（不可變）', () => {
  const s0 = createSim({ threads: 2, mode: 'mutex' });
  const snapshot = JSON.stringify(s0);
  const s1 = step(s0, 1);
  assert.equal(JSON.stringify(s0), snapshot);
  assert.notEqual(s1, s0);
  const s2 = step(s1, 2); // T2 Blocked
  assert.deepEqual(s1.waitQueue, []);
  assert.deepEqual(s2.waitQueue, [2]);
  assert.equal(s1.log.length, 1);
  assert.equal(s2.log.length, 2);
});

test('初始值：預期值 = 初值 + Thread 數', () => {
  const s = run(createSim({ threads: 3, initial: 10, mode: 'none' }), [1, 1, 1, 2, 2, 2, 3, 3, 3]);
  assert.equal(s.counter, 13);
  assert.equal(summary(s).expected, 13);
});

test('3 個 Thread：等待佇列先進先出，鎖依序交接', () => {
  let s = createSim({ threads: 3, mode: 'mutex' });
  s = run(s, [1, 3, 2]); // T1 取得鎖；T3、T2 依序 Blocked
  assert.deepEqual(s.waitQueue, [3, 2]);
  assert.deepEqual(runnable(s), [1]);
  s = run(s, [1, 1, 1, 1]); // T1 LOAD ADD STORE UNLOCK
  assert.equal(s.lockOwner, 3);
  assert.deepEqual(s.waitQueue, [2]);
  assert.deepEqual(runnable(s), [3]);
});

test('log 記錄每一步', () => {
  const s = run(createSim({ threads: 2, mode: 'none' }), [1, 2, 1]);
  assert.deepEqual(s.log.map((e) => [e.step, e.thread, e.instr, e.reg, e.counter]), [
    [1, 1, 'LOAD', 0, 0],
    [2, 2, 'LOAD', 0, 0],
    [3, 1, 'ADD', 1, 0]
  ]);
});

test('Blocked 的 LOCK 嘗試也會進 log', () => {
  const s = run(createSim({ threads: 2, mode: 'mutex' }), [1, 2]);
  assert.equal(s.log[1].instr, 'LOCK');
  assert.match(s.log[1].note, /等待佇列/);
});

// 隨機交錯：用固定種子的簡單亂數，結果可重現
function lcg(seed) {
  let x = seed;
  return () => (x = (x * 1664525 + 1013904223) % 4294967296) / 4294967296;
}
function randomRun(mode, threads, rand) {
  let s = createSim({ threads, initial: 0, mode });
  while (!isFinished(s)) {
    const r = runnable(s);
    assert.ok(r.length > 0, '不應該死結');
    s = step(s, r[Math.floor(rand() * r.length)]);
  }
  return s;
}

test('隨機交錯 500 次：Mutex 永遠等於預期值', () => {
  const rand = lcg(42);
  for (let i = 0; i < 500; i++) {
    const n = 2 + (i % 3);
    const s = randomRun('mutex', n, rand);
    assert.equal(s.counter, n);
  }
});

test('隨機交錯：無鎖模式確實會出現 Lost Update', () => {
  const rand = lcg(7);
  let lost = 0;
  for (let i = 0; i < 500; i++) if (summary(randomRun('none', 2, rand)).lostUpdate) lost++;
  assert.ok(lost > 0);
});

test('建立時的輸入驗證', () => {
  assert.throws(() => createSim({ threads: 1 }), /2–4/);
  assert.throws(() => createSim({ threads: 5 }), /2–4/);
  assert.throws(() => createSim({ threads: 2.5 }), /2–4/);
  assert.throws(() => createSim({ threads: 2, initial: 1.5 }), /整數/);
  assert.throws(() => createSim({ threads: 2, mode: 'spin' }), /模式/);
  const d = createSim({});
  assert.equal(d.threads.length, 2);
  assert.equal(d.counter, 0);
  assert.equal(d.mode, 'none');
});

test('一鍵重現腳本：Lost Update 版 ⇒ counter = 1', () => {
  const sc = SCRIPTS.lostUpdate;
  assert.equal(sc.order.length, sc.captions.length);
  const s = run(createSim({ threads: sc.threads, initial: 0, mode: sc.mode }), sc.order);
  assert.equal(s.counter, 1);
  assert.equal(summary(s).lostUpdate, true);
});

test('一鍵重現腳本：Mutex 版 ⇒ counter = 2，且每一步都合法', () => {
  const sc = SCRIPTS.mutex;
  assert.equal(sc.order.length, sc.captions.length);
  const s = run(createSim({ threads: sc.threads, initial: 0, mode: sc.mode }), sc.order);
  assert.equal(s.counter, 2);
  assert.ok(isFinished(s));
  assert.equal(summary(s).lostUpdate, false);
});

test('experiment：Mutex 1000 次全部等於預期值', () => {
  const r = experiment('mutex', 3, 0, 1000, lcg(1));
  assert.equal(r.runs, 1000);
  assert.equal(r.expected, 3);
  assert.equal(r.correct, 1000);
  assert.deepEqual(r.counts, { 3: 1000 });
});

test('experiment：無鎖會出現不同的結果，次數加總 = runs', () => {
  const r = experiment('none', 2, 0, 1000, lcg(2));
  const total = Object.values(r.counts).reduce((a, b) => a + b, 0);
  assert.equal(total, 1000);
  assert.ok(r.correct < 1000);
  assert.ok(r.correct > 0);
  assert.ok(Object.keys(r.counts).length >= 2);
  for (const v of Object.keys(r.counts)) assert.ok(Number(v) >= 1 && Number(v) <= 2);
});

test('experiment：初始值會平移結果', () => {
  const r = experiment('mutex', 2, 100, 10, lcg(3));
  assert.deepEqual(r.counts, { 102: 10 });
});
