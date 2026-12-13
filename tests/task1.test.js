const test = require('node:test');
const assert = require('node:assert/strict');
const { schedule } = require('../task1/algo.js');

const P = (pid, arrival, burst) => ({ pid, arrival, burst });
const A = [P('P1', 0, 5), P('P2', 1, 3), P('P3', 2, 8), P('P4', 3, 6)];
const B = [P('P1', 0, 7), P('P2', 2, 4), P('P3', 4, 1), P('P4', 5, 4)];
const C = [P('P1', 0, 3), P('P2', 5, 2)];

// 把 gantt 轉成 [[pid,start,end], ...] 方便比對
const g = (r) => r.gantt.map((s) => [s.pid, s.start, s.end]);
const wt = (r) => r.stats.map((s) => s.waiting);

test('A 組 FCFS', () => {
  const r = schedule(A, 'FCFS');
  assert.deepEqual(g(r), [['P1', 0, 5], ['P2', 5, 8], ['P3', 8, 16], ['P4', 16, 22]]);
  assert.deepEqual(wt(r), [0, 4, 6, 13]);
  assert.equal(r.avgWaiting, 5.75);
});

test('A 組 SJF', () => {
  const r = schedule(A, 'SJF');
  assert.deepEqual(g(r), [['P1', 0, 5], ['P2', 5, 8], ['P4', 8, 14], ['P3', 14, 22]]);
  assert.deepEqual(wt(r), [0, 4, 12, 5]);
  assert.equal(r.avgWaiting, 5.25);
});

test('A 組 RR q=2', () => {
  const r = schedule(A, 'RR', 2);
  assert.deepEqual(g(r), [
    ['P1', 0, 2], ['P2', 2, 4], ['P3', 4, 6], ['P1', 6, 8], ['P4', 8, 10], ['P2', 10, 11],
    ['P3', 11, 13], ['P1', 13, 14], ['P4', 14, 16], ['P3', 16, 18], ['P4', 18, 20], ['P3', 20, 22]
  ]);
  assert.deepEqual(wt(r), [9, 7, 12, 11]);
  assert.equal(r.avgWaiting, 9.75);
});

test('B 組 FCFS', () => {
  const r = schedule(B, 'FCFS');
  assert.deepEqual(g(r), [['P1', 0, 7], ['P2', 7, 11], ['P3', 11, 12], ['P4', 12, 16]]);
  assert.equal(r.avgWaiting, 4.75);
});

test('B 組 SJF（P2、P4 Burst 平手，Arrival 早的先）', () => {
  const r = schedule(B, 'SJF');
  assert.deepEqual(g(r), [['P1', 0, 7], ['P3', 7, 8], ['P2', 8, 12], ['P4', 12, 16]]);
  assert.equal(r.avgWaiting, 4.0);
});

test('C 組 FCFS 有 CPU 閒置', () => {
  const r = schedule(C, 'FCFS');
  assert.deepEqual(g(r), [['P1', 0, 3], ['IDLE', 3, 5], ['P2', 5, 7]]);
  assert.equal(r.avgWaiting, 0);
});

test('C 組 SJF / RR 也會插入 IDLE', () => {
  const expected = [['P1', 0, 3], ['IDLE', 3, 5], ['P2', 5, 7]];
  assert.deepEqual(g(schedule(C, 'SJF')), expected);
  assert.deepEqual(g(schedule(C, 'RR', 2)), expected); // P1 的 0–2、2–3 相鄰會合併
});

test('FCFS 平手：Arrival 相同時 PID 小的先', () => {
  const r = schedule([P('P2', 0, 2), P('P1', 0, 3)], 'FCFS');
  assert.deepEqual(g(r), [['P1', 0, 3], ['P2', 3, 5]]);
});

test('SJF 平手：Burst、Arrival 都相同時 PID 小的先', () => {
  const r = schedule([P('P3', 0, 2), P('P2', 0, 2), P('P1', 0, 4)], 'SJF');
  assert.deepEqual(g(r), [['P2', 0, 2], ['P3', 2, 4], ['P1', 4, 8]]);
});

test('PID 採自然排序（P2 < P10）', () => {
  const r = schedule([P('P10', 0, 1), P('P2', 0, 1)], 'FCFS');
  assert.deepEqual(g(r), [['P2', 0, 1], ['P10', 1, 2]]);
});

test('RR 平手：同時間點新到達者先進 queue，被搶走者後進', () => {
  // P1 在 t=2 被搶走，P2 恰在 t=2 到達 → P2 排在 P1 前面
  const r = schedule([P('P1', 0, 4), P('P2', 2, 2)], 'RR', 2);
  assert.deepEqual(g(r), [['P1', 0, 2], ['P2', 2, 4], ['P1', 4, 6]]);
});

test('RR 單一程序：連續區段合併', () => {
  const r = schedule([P('P1', 0, 5)], 'RR', 2);
  assert.deepEqual(g(r), [['P1', 0, 5]]);
});

test('turnaround = completion - arrival；waiting = turnaround - burst', () => {
  const r = schedule(A, 'RR', 3);
  for (const s of r.stats) {
    assert.equal(s.turnaround, s.completion - s.arrival);
    assert.equal(s.waiting, s.turnaround - s.burst);
  }
});

test('steps：每個時間單位一筆，running 與 gantt 一致', () => {
  const r = schedule(A, 'RR', 2);
  assert.equal(r.steps.length, 22);
  r.steps.forEach((s, i) => assert.equal(s.time, i));
  for (const seg of r.gantt) {
    for (let t = seg.start; t < seg.end; t++) assert.equal(r.steps[t].running, seg.pid);
  }
});

test('steps：ready queue 內容（A 組 FCFS）', () => {
  const r = schedule(A, 'FCFS');
  assert.deepEqual(r.steps[0].readyQueue, []);
  assert.deepEqual(r.steps[3].readyQueue, ['P2', 'P3', 'P4']);
  assert.deepEqual(r.steps[5].readyQueue, ['P3', 'P4']);
});

test('steps：RR ready queue 順序（A 組）', () => {
  const r = schedule(A, 'RR', 2);
  assert.deepEqual(r.steps[0].readyQueue, []);
  assert.deepEqual(r.steps[2].readyQueue, ['P3', 'P1']); // P2 執行中；P1 在 t=2 被搶走，排在 P3 之後
  assert.deepEqual(r.steps[3].readyQueue, ['P3', 'P1', 'P4']);
});

test('不修改傳入的 processes', () => {
  const input = A.map((p) => ({ ...p }));
  schedule(input, 'RR', 2);
  assert.deepEqual(input, A);
});

test('輸入驗證', () => {
  assert.throws(() => schedule([], 'FCFS'), /至少/);
  assert.throws(() => schedule([P('P1', -1, 3)], 'FCFS'), /Arrival/);
  assert.throws(() => schedule([P('P1', 0, 0)], 'FCFS'), /Burst/);
  assert.throws(() => schedule([P('P1', 0.5, 3)], 'FCFS'), /Arrival/);
  assert.throws(() => schedule([P('P1', 0, NaN)], 'FCFS'), /Burst/);
  assert.throws(() => schedule([P('P1', 0, 3)], 'RR', 0), /Quantum/);
  assert.throws(() => schedule([P('P1', 0, 3)], 'RR'), /Quantum/);
  assert.throws(() => schedule([P('P1', 0, 3), P('P1', 1, 2)], 'FCFS'), /重複/);
  assert.throws(() => schedule([P('P1', 0, 3)], 'XYZ'), /不支援/);
});
