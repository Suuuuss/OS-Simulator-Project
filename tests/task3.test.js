const test = require('node:test');
const assert = require('node:assert/strict');
const { simulate, parseRefString, compareAlgorithms, faultsByFrames } = require('../task3/algo.js');

const ref1 = '7 0 1 2 0 3 0 4 2 3 0 3 2 1 2 0 1 7 0 1';
const ref2 = '1 2 3 4 1 2 5 1 2 3 4 5';

test('測試 1：FIFO 3 frames ⇒ 15 faults', () => {
  const r = simulate(ref1, 3, 'FIFO');
  assert.equal(r.faults, 15);
  assert.equal(r.hits, 5);
});

test('測試 1：LRU 3 frames ⇒ 12 faults', () => {
  const r = simulate(ref1, 3, 'LRU');
  assert.equal(r.faults, 12);
  assert.equal(r.hits, 8);
});

test('測試 2：Belady\'s Anomaly（FIFO 3 frames 9、4 frames 10）', () => {
  assert.equal(simulate(ref2, 3, 'FIFO').faults, 9);
  assert.equal(simulate(ref2, 4, 'FIFO').faults, 10);
});

test('測試 2：LRU 3 frames ⇒ 10 faults（比 FIFO 差）', () => {
  assert.equal(simulate(ref2, 3, 'LRU').faults, 10);
});

test('LRU 沒有 Belady\'s Anomaly：frame 增加 fault 不會增加', () => {
  let prev = Infinity;
  for (let f = 1; f <= 7; f++) {
    const n = simulate(ref2, f, 'LRU').faults;
    assert.ok(n <= prev, `LRU frames=${f}`);
    prev = n;
  }
});

test('邊界：1 frame，每次換頁都 fault，相同頁面連續出現才 hit', () => {
  const r = simulate('1 2 2 3 3 3 1', 1, 'FIFO');
  assert.equal(r.faults, 4);
  assert.equal(r.hits, 3);
  assert.equal(simulate('1 2 2 3 3 3 1', 1, 'LRU').faults, 4);
});

test('邊界：全部是同一頁，只有第一次 fault', () => {
  for (const algo of ['FIFO', 'LRU']) {
    const r = simulate('5 5 5 5 5', 3, algo);
    assert.equal(r.faults, 1);
    assert.equal(r.hits, 4);
    assert.deepEqual(r.steps.map((s) => s.hit), [false, true, true, true, true]);
  }
});

test('邊界：frame 數量大於不同頁面數 ⇒ fault 數 = 不同頁面數', () => {
  assert.equal(simulate(ref1, 10, 'FIFO').faults, 6);
  assert.equal(simulate(ref1, 10, 'LRU').faults, 6);
});

test('Frame 位置固定：新頁面放進被換掉頁面的格子', () => {
  const r = simulate('1 2 3 4 1', 3, 'FIFO');
  assert.deepEqual(r.steps[0].frames, [1, null, null]);
  assert.deepEqual(r.steps[1].frames, [1, 2, null]);
  assert.deepEqual(r.steps[2].frames, [1, 2, 3]);
  assert.deepEqual(r.steps[3].frames, [4, 2, 3]); // 4 換掉 1，仍在第 0 格
  assert.equal(r.steps[3].evicted, 1);
  assert.deepEqual(r.steps[4].frames, [4, 1, 3]); // 1 換掉 2，在第 1 格
  assert.equal(r.steps[4].evicted, 2);
});

test('LRU：hit 會更新最近使用，影響被換掉的對象', () => {
  // 1 2 3 之後再用 1，LRU 該換 2；FIFO 該換 1
  const lru = simulate('1 2 3 1 4', 3, 'LRU');
  assert.equal(lru.steps[4].evicted, 2);
  assert.deepEqual(lru.steps[4].frames, [1, 4, 3]);
  const fifo = simulate('1 2 3 1 4', 3, 'FIFO');
  assert.equal(fifo.steps[4].evicted, 1);
  assert.deepEqual(fifo.steps[4].frames, [4, 2, 3]);
});

test('reason 說明被換掉的原因', () => {
  const fifo = simulate('7 0 1 2', 3, 'FIFO').steps[3];
  assert.match(fifo.reason, /7 最早進入/);
  const lru = simulate('7 0 1 7 2', 3, 'LRU').steps[4];
  assert.equal(lru.evicted, 0);
  assert.match(lru.reason, /0 最久未使用（上次在第 2 步）/);
  assert.match(simulate('1 1', 2, 'LRU').steps[1].reason, /已經在記憶體中/);
  assert.match(simulate('1', 2, 'LRU').steps[0].reason, /空的 frame/);
});

test('LRU 的 lastUsed 與 frames 對齊', () => {
  const s = simulate('7 0 1 7', 3, 'LRU').steps[3];
  assert.deepEqual(s.frames, [7, 0, 1]);
  assert.deepEqual(s.lastUsed, [4, 2, 3]);
});

test('統計：hits + faults = 長度，faultRate = faults / 長度', () => {
  const r = simulate(ref1, 3, 'LRU');
  assert.equal(r.hits + r.faults, 20);
  assert.equal(r.steps.length, 20);
  assert.equal(r.faultRate, 12 / 20);
});

test('每一步的 hit/evicted 與 frames 一致', () => {
  const r = simulate(ref1, 3, 'FIFO');
  r.steps.forEach((s, i) => {
    assert.equal(s.step, i + 1);
    assert.ok(s.frames.includes(s.page));
    if (s.hit) assert.equal(s.evicted, null);
  });
});

test('parseRefString：接受空白、逗號、混合分隔', () => {
  assert.deepEqual(parseRefString('1 2 3'), [1, 2, 3]);
  assert.deepEqual(parseRefString('1,2,3'), [1, 2, 3]);
  assert.deepEqual(parseRefString('  1, 2 ,3\n4  '), [1, 2, 3, 4]);
  assert.deepEqual(parseRefString('0 10 007'), [0, 10, 7]);
});

test('parseRefString：格式錯誤會丟出 Error', () => {
  assert.throws(() => parseRefString(''), /請輸入/);
  assert.throws(() => parseRefString('  ,, '), /請輸入/);
  assert.throws(() => parseRefString('1 a 3'), /「a」/);
  assert.throws(() => parseRefString('1 -2 3'), /「-2」/);
  assert.throws(() => parseRefString('1 2.5'), /「2.5」/);
});

test('輸入驗證：frame 數量與演算法', () => {
  assert.throws(() => simulate('1 2 3', 0, 'FIFO'), /1–10/);
  assert.throws(() => simulate('1 2 3', 11, 'FIFO'), /1–10/);
  assert.throws(() => simulate('1 2 3', 2.5, 'FIFO'), /1–10/);
  assert.throws(() => simulate('1 2 3', 3, 'MRU'), /不支援/);
  assert.throws(() => simulate([], 3, 'FIFO'), /請輸入/);
  assert.throws(() => simulate([1, -1], 3, 'FIFO'), /非負整數/);
});

test('也接受陣列輸入，且不修改傳入的陣列', () => {
  const input = [1, 2, 3, 1];
  const r = simulate(input, 2, 'LRU');
  assert.deepEqual(input, [1, 2, 3, 1]);
  assert.equal(r.steps.length, 4);
});

test('OPT：測試 1 在 3 frames 為 9 faults，且不會比 FIFO、LRU 差', () => {
  assert.equal(simulate(ref1, 3, 'OPT').faults, 9);
  for (let f = 1; f <= 7; f++) {
    for (const ref of [ref1, ref2]) {
      const opt = simulate(ref, f, 'OPT').faults;
      assert.ok(opt <= simulate(ref, f, 'FIFO').faults);
      assert.ok(opt <= simulate(ref, f, 'LRU').faults);
    }
  }
});

test('OPT：reason 說明未來何時再用到 / 不會再用到', () => {
  const s = simulate('1 2 3 4 1 2', 3, 'OPT').steps;
  assert.equal(s[3].evicted, 3); // 3 之後不會再用到
  assert.match(s[3].reason, /3 之後不會再被使用/);
  const t = simulate('1 2 3 4 3 2 1', 3, 'OPT').steps[3];
  assert.equal(t.evicted, 1); // 1 最晚（第 7 步）才會再用到
  assert.match(t.reason, /1 最晚才會再用到（第 7 步）/);
});

test('compareAlgorithms：找出 FIFO 與 LRU 第一次不同的步驟', () => {
  const c = compareAlgorithms(ref1.split(' ').map(Number), 3);
  assert.equal(c.fifo.faults, 15);
  assert.equal(c.lru.faults, 12);
  // 前 5 步完全相同；第 6 步 frame 為 [2,0,1]，FIFO 換掉最早進入的 0，LRU 換掉最久未使用的 1
  assert.equal(c.firstDiff, 6);
  assert.equal(c.fifo.steps[5].evicted, 0);
  assert.equal(c.lru.steps[5].evicted, 1);
  for (let i = 0; i < 5; i++) assert.deepEqual(c.fifo.steps[i].frames, c.lru.steps[i].frames);
});

test('compareAlgorithms：完全相同時 firstDiff 為 null', () => {
  assert.equal(compareAlgorithms([5, 5, 5], 2).firstDiff, null);
  assert.equal(compareAlgorithms([1, 2, 3], 3).firstDiff, null);
});

test('faultsByFrames：Belady\'s Anomaly 數列', () => {
  const ref = parseRefString(ref2);
  assert.deepEqual(faultsByFrames(ref, 'FIFO', 7), [12, 12, 9, 10, 5, 5, 5]);
  assert.deepEqual(faultsByFrames(ref, 'LRU', 7), [12, 12, 10, 8, 5, 5, 5]);
  assert.deepEqual(faultsByFrames(ref, 'OPT', 7), [12, 9, 7, 6, 5, 5, 5]);
});
