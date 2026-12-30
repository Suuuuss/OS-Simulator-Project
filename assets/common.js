/* 共用小腳本：底部列的七段顯示器時鐘（例如 2:07 PM）與日期（例如 Fri 3/21）。
 * 純裝飾，沒有它也不影響任何功能。 */
(function () {
  'use strict';

  var SVG_NS = 'http://www.w3.org/2000/svg';
  var DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  // 七段顯示器：每個數字用哪些線段（a 上、b 右上、c 右下、d 下、e 左下、f 左上、g 中）
  var SEGMENTS = {
    '0': 'abcdef', '1': 'bc', '2': 'abdeg', '3': 'abcdg', '4': 'bcfg',
    '5': 'acdfg', '6': 'acdefg', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg'
  };

  // 在 40×68 的方格裡畫出一條線段（六邊形，兩端尖）
  function hexPoints(kind, x, y, len) {
    var t = 4; // 半個線寬
    var p;
    if (kind === 'h') {
      p = [[x + t, y], [x + len - t, y], [x + len, y + t], [x + len - t, y + 2 * t], [x + t, y + 2 * t], [x, y + t]];
    } else {
      p = [[x, y + t], [x + t, y], [x + 2 * t, y + t], [x + 2 * t, y + len - t], [x + t, y + len], [x, y + len - t]];
    }
    return p.map(function (q) { return q.join(','); }).join(' ');
  }

  var GEOMETRY = {
    a: ['h', 5, 2, 30],
    g: ['h', 5, 30, 30],
    d: ['h', 5, 58, 30],
    f: ['v', 1, 5, 27],
    b: ['v', 31, 5, 27],
    e: ['v', 1, 33, 27],
    c: ['v', 31, 33, 27]
  };

  function digitSvg(ch) {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 40 68');
    SEGMENTS[ch].split('').forEach(function (s) {
      var g = GEOMETRY[s];
      var poly = document.createElementNS(SVG_NS, 'polygon');
      poly.setAttribute('class', 'on');
      poly.setAttribute('points', hexPoints(g[0], g[1], g[2], g[3]));
      svg.appendChild(poly);
    });
    return svg;
  }

  function colonSvg() {
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 12 68');
    [20, 46].forEach(function (cy) {
      var c = document.createElementNS(SVG_NS, 'rect');
      c.setAttribute('class', 'colon');
      c.setAttribute('x', 2); c.setAttribute('y', cy - 4);
      c.setAttribute('width', 8); c.setAttribute('height', 8);
      c.setAttribute('rx', 2);
      svg.appendChild(c);
    });
    return svg;
  }

  // ---------- 時間校準（NTP 的概念） ----------
  // 瀏覽器無法直接使用 NTP（它走 UDP），所以改向「本站伺服器」要一次 HTTP 回應，
  // 讀取它的 Date 標頭（伺服器本身有對時），扣掉往返延遲後算出本機時鐘的誤差。
  // 只在 http(s) 下運作；用 file:// 開啟或連線失敗時，就沿用本機時間。
  // 精度約 ±1 秒，對只顯示到「分」的時鐘已足夠。
  var offset = 0; // 校準值（毫秒）：校準後的現在時間 = Date.now() + offset

  function sampleOnce() {
    var t0 = Date.now();
    return fetch(location.pathname + '?_sync=' + t0, { method: 'HEAD', cache: 'no-store' })
      .then(function (res) {
        var t1 = Date.now();
        var header = res.headers.get('Date');
        var server = header ? new Date(header).getTime() : NaN;
        if (isNaN(server)) return null;
        var rtt = t1 - t0;
        // Date 標頭只到整秒（真實時間落在 [server, server+1000)），取中間值 +500ms
        // 伺服器產生回應的時刻，約在送出請求後 rtt/2
        return { rtt: rtt, offset: server + 500 - (t0 + rtt / 2) };
      })
      .catch(function () { return null; });
  }

  function syncTime() {
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    var jobs = [];
    for (var i = 0; i < 4; i++) jobs.push(sampleOnce());
    Promise.all(jobs).then(function (samples) {
      var best = null;
      samples.forEach(function (x) { if (x && (!best || x.rtt < best.rtt)) best = x; });
      if (best && Math.abs(best.offset) < 24 * 3600 * 1000) {
        offset = best.offset;
        lastKey = '';
        tick();
      }
    });
  }

  var lastKey = '';
  function tick() {
    var now = new Date(Date.now() + offset);
    var h = now.getHours();
    var ampm = h >= 12 ? 'PM' : 'AM';
    var h12 = h % 12 === 0 ? 12 : h % 12;
    var text = String(h12) + String(now.getMinutes()).padStart(2, '0');
    var date = DAYS[now.getDay()] + ' ' + (now.getMonth() + 1) + '/' + now.getDate();

    var key = h12 + ':' + now.getMinutes() + ampm + date;
    if (key === lastKey) return; // 沒變就不重畫
    lastKey = key;

    Array.prototype.forEach.call(document.querySelectorAll('.seg-time'), function (box) {
      box.innerHTML = '';
      var hourDigits = String(h12);
      for (var i = 0; i < hourDigits.length; i++) box.appendChild(digitSvg(hourDigits[i]));
      box.appendChild(colonSvg());
      var mm = text.slice(hourDigits.length);
      for (var j = 0; j < mm.length; j++) box.appendChild(digitSvg(mm[j]));
    });
    Array.prototype.forEach.call(document.querySelectorAll('.ampm'), function (el) { el.textContent = ampm; });
    Array.prototype.forEach.call(document.querySelectorAll('.sb-date'), function (el) { el.textContent = date; });
  }

  tick();
  setInterval(tick, 1000);
  syncTime();
  setInterval(syncTime, 10 * 60 * 1000);
})();
