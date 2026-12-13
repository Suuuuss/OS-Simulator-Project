/*
 * Task 3 — Page Replacement 演算法（純函式，不碰 DOM）
 *
 * 支援 FIFO、LRU。Frame 的位置固定：
 *  - 有空的 frame 時，放進編號最小的空格；
 *  - 沒有空格時，新頁面放進被換掉頁面原本的格子，不重新排序。
 * 空的 frame 以 null 表示（UI 顯示為 "-"）。
 */

var ALGORITHMS = ['FIFO', 'LRU'];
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
        for (var j = 1; j < frameCount; j++) {
          if (algorithm === 'FIFO' ? loadedAt[j] < loadedAt[pos] : lastUsed[j] < lastUsed[pos]) pos = j;
        }
        evicted = frames[pos];
        reason = algorithm === 'FIFO'
          ? evicted + ' 最早進入（第 ' + loadedAt[pos] + ' 步），換出 ' + evicted
          : evicted + ' 最久未使用（上次在第 ' + lastUsed[pos] + ' 步），換出 ' + evicted;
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

if (typeof module !== 'undefined') {
  module.exports = { simulate: simulate, parseRefString: parseRefString, ALGORITHMS: ALGORITHMS, MAX_FRAMES: MAX_FRAMES };
}
