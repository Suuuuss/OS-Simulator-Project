/*
 * Task 3 — Page Replacement 演算法（純函式，不碰 DOM）
 *
 * 支援 FIFO、LRU，以及理論最佳的 OPT（只當作參考線）。Frame 的位置固定：
 *  - 有空的 frame 時，放進編號最小的空格；
 *  - 沒有空格時，新頁面放進被換掉頁面原本的格子，不重新排序。
 * 空的 frame 以 null 表示（UI 顯示為 "-"）。
 */

var ALGORITHMS = ['FIFO', 'LRU', 'OPT'];
var MAX_FRAMES = 10;

// 把使用者輸入的字串（空白或逗號分隔）轉成非負整數陣列；格式錯誤時丟出 Error
function parseRefString(text) {
  var tokens = String(text).split(/[\s,]+/).filter(function (t) { return t !== ''; });
  if (tokens.length === 0) throw new Error('請輸入 Reference String');
  return tokens.map(function (t) {
    if (!/^\d+$/.test(t)) throw new Error('「' + t + '」不是有效的頁號，請只輸入非負整數（以空白或逗號分隔）');
    return parseInt(t, 10);
  });
}

function validate(refString, frameCount, algorithm) {
  if (!Array.isArray(refString) || refString.length === 0) {
    throw new Error('請輸入 Reference String');
  }
  refString.forEach(function (p) {
    if (!Number.isInteger(p) || p < 0) throw new Error('頁號必須是非負整數');
  });
  if (!Number.isInteger(frameCount) || frameCount < 1 || frameCount > MAX_FRAMES) {
    throw new Error('Frame 數量必須是 1–' + MAX_FRAMES + ' 的整數');
  }
  if (ALGORITHMS.indexOf(algorithm) === -1) {
    throw new Error('不支援的演算法：' + algorithm);
  }
}

/*
 * simulate(refString, frameCount, algorithm)
 * refString: 整數陣列（也接受字串，會先用 parseRefString 解析）
 * 回傳 {
 *   steps: [{ step, page, frames, hit, evicted, reason, lastUsed }],
 *   faults, hits, faultRate
 * }
 *   frames   ：該步結束後各 frame 的內容（null = 空）
 *   evicted  ：被換掉的頁面，沒有則為 null
 *   lastUsed ：與 frames 對齊，各頁最後一次被使用的步驟（1 起算；空格為 null）
 */
function simulate(refString, frameCount, algorithm) {
  if (typeof refString === 'string') refString = parseRefString(refString);
  validate(refString, frameCount, algorithm);

  var frames = [];
  var lastUsed = [];   // 與 frames 對齊：最後使用的步驟
  var loadedAt = [];   // 與 frames 對齊：進入 frame 的步驟（FIFO 用）
  for (var i = 0; i < frameCount; i++) { frames.push(null); lastUsed.push(null); loadedAt.push(null); }

  var steps = [];
  var faults = 0;
  var hits = 0;

  refString.forEach(function (page, idx) {
    var stepNo = idx + 1;
    var pos = frames.indexOf(page);
    var hit = pos !== -1;
    var evicted = null;
    var reason;

    if (hit) {
      hits++;
      lastUsed[pos] = stepNo;
      reason = page + ' 已經在記憶體中（Hit）';
    } else {
      faults++;
      var empty = frames.indexOf(null);
      if (empty !== -1) {
        pos = empty;
        reason = '有空的 frame，直接放入 ' + page;
      } else {
        pos = 0;
        var farthest = -1;
        for (var j = 0; j < frameCount; j++) {
          if (algorithm === 'OPT') {
            // 找「未來最久才會用到」的頁面；之後不再使用者視為無限遠，平手取編號小的格子
            var nextUse = refString.indexOf(frames[j], idx + 1);
            var distance = nextUse === -1 ? Infinity : nextUse;
            if (distance > farthest) { farthest = distance; pos = j; }
          } else if (j > 0 && (algorithm === 'FIFO' ? loadedAt[j] < loadedAt[pos] : lastUsed[j] < lastUsed[pos])) {
            pos = j;
          }
        }
        evicted = frames[pos];
        if (algorithm === 'FIFO') {
          reason = evicted + ' 最早進入（第 ' + loadedAt[pos] + ' 步），換出 ' + evicted;
        } else if (algorithm === 'LRU') {
          reason = evicted + ' 最久未使用（上次在第 ' + lastUsed[pos] + ' 步），換出 ' + evicted;
        } else {
          reason = farthest === Infinity
            ? evicted + ' 之後不會再被使用，換出 ' + evicted
            : evicted + ' 最晚才會再用到（第 ' + (farthest + 1) + ' 步），換出 ' + evicted;
        }
      }
      frames[pos] = page;
      loadedAt[pos] = stepNo;
      lastUsed[pos] = stepNo;
    }

    steps.push({
      step: stepNo,
      page: page,
      frames: frames.slice(),
      hit: hit,
      evicted: evicted,
      reason: reason,
      lastUsed: lastUsed.slice()
    });
  });

  return {
    steps: steps,
    faults: faults,
    hits: hits,
    faultRate: faults / refString.length
  };
}

// 同一組輸入跑 FIFO 與 LRU，並找出兩者「第一次不同」的步驟（frame 內容或 Hit/Fault 不同）；完全相同時為 null
function compareAlgorithms(refString, frameCount) {
  var fifo = simulate(refString, frameCount, 'FIFO');
  var lru = simulate(refString, frameCount, 'LRU');
  var firstDiff = null;
  for (var i = 0; i < fifo.steps.length; i++) {
    var a = fifo.steps[i];
    var b = lru.steps[i];
    if (a.hit !== b.hit || a.frames.join(',') !== b.frames.join(',')) { firstDiff = a.step; break; }
  }
  return { fifo: fifo, lru: lru, firstDiff: firstDiff };
}

// Frame 數 1..maxFrames 各自的 Page Fault 次數（畫 Belady's Anomaly 折線圖用）
function faultsByFrames(refString, algorithm, maxFrames) {
  var out = [];
  for (var f = 1; f <= maxFrames; f++) out.push(simulate(refString, f, algorithm).faults);
  return out;
}

if (typeof module !== 'undefined') {
  module.exports = {
    simulate: simulate,
    parseRefString: parseRefString,
    compareAlgorithms: compareAlgorithms,
    faultsByFrames: faultsByFrames,
    ALGORITHMS: ALGORITHMS,
    MAX_FRAMES: MAX_FRAMES
  };
}
