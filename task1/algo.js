/*
 * Task 1 — CPU Scheduling 演算法（純函式，不碰 DOM）
 *
 * 平手規則：
 *  - FCFS：Arrival 相同時，PID 小的先執行。
 *  - SJF（非搶先）：Burst 相同時 Arrival 早的先；兩者都相同時 PID 小的先。
 *  - RR：同一個時間點，新到達的程序先進 ready queue，被搶走 CPU 的程序後進。
 *  - 沒有程序可執行時插入 IDLE 區段，直到下一個程序到達。
 *
 * PID 比較採「自然排序」：P2 < P10。
 */

var ALGORITHMS = ['FCFS', 'SJF', 'RR'];

// 取出 PID 中的數字部分；沒有數字時退回字串比較
function comparePid(a, b) {
  var na = parseInt(String(a).replace(/\D+/g, ''), 10);
  var nb = parseInt(String(b).replace(/\D+/g, ''), 10);
  if (!isNaN(na) && !isNaN(nb) && na !== nb) return na - nb;
  return String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0;
}

function validate(processes, algorithm, quantum) {
  if (!Array.isArray(processes) || processes.length === 0) {
    throw new Error('請至少輸入一個程序');
  }
  if (ALGORITHMS.indexOf(algorithm) === -1) {
    throw new Error('不支援的演算法：' + algorithm);
  }
  var seen = {};
  processes.forEach(function (p) {
    if (seen[p.pid]) throw new Error('PID 重複：' + p.pid);
    seen[p.pid] = true;
    if (typeof p.arrival !== 'number' || !Number.isInteger(p.arrival) || p.arrival < 0) {
      throw new Error(p.pid + ' 的 Arrival Time 必須是大於等於 0 的整數');
    }
    if (typeof p.burst !== 'number' || !Number.isInteger(p.burst) || p.burst < 1) {
      throw new Error(p.pid + ' 的 Burst Time 必須是大於等於 1 的整數');
    }
  });
  if (algorithm === 'RR' && (typeof quantum !== 'number' || !Number.isInteger(quantum) || quantum < 1)) {
    throw new Error('Time Quantum 必須是大於等於 1 的整數');
  }
}

function round2(x) {
  return Math.round(x * 100) / 100;
}

// 依 pid 順序加入 gantt，相鄰且相同的區段合併
function pushSegment(gantt, pid, start, end) {
  var last = gantt[gantt.length - 1];
  if (last && last.pid === pid && last.end === start) {
    last.end = end;
  } else {
    gantt.push({ pid: pid, start: start, end: end });
  }
}

function byArrivalThenPid(a, b) {
  return a.arrival - b.arrival || comparePid(a.pid, b.pid);
}

function bySjf(a, b) {
  return a.burst - b.burst || a.arrival - b.arrival || comparePid(a.pid, b.pid);
}

/*
 * 非搶先式排程（FCFS / SJF 共用）
 * cmp 決定「在已到達的程序中，下一個該跑誰」
 */
function scheduleNonPreemptive(procs, cmp) {
  var gantt = [];
  var steps = [];
  var completion = {};
  var done = {};
  var remaining = procs.length;
  var time = 0;

  while (remaining > 0) {
    var ready = procs.filter(function (p) { return !done[p.pid] && p.arrival <= time; });
    if (ready.length === 0) {
      // CPU 閒置到下一個程序到達
      var next = Math.min.apply(null, procs.filter(function (p) { return !done[p.pid]; })
        .map(function (p) { return p.arrival; }));
      pushSegment(gantt, 'IDLE', time, next);
      for (var t = time; t < next; t++) {
        steps.push({ time: t, running: 'IDLE', readyQueue: [] });
      }
      time = next;
      continue;
    }
    ready.sort(cmp);
    var cur = ready[0];
    var end = time + cur.burst;
    pushSegment(gantt, cur.pid, time, end);
    for (var u = time; u < end; u++) {
      var queue = procs.filter(function (p) {
        return !done[p.pid] && p.pid !== cur.pid && p.arrival <= u;
      }).sort(cmp).map(function (p) { return p.pid; });
      steps.push({ time: u, running: cur.pid, readyQueue: queue });
    }
    completion[cur.pid] = end;
    done[cur.pid] = true;
    remaining--;
    time = end;
  }
  return { gantt: gantt, steps: steps, completion: completion };
}

function scheduleRR(procs, quantum) {
  var gantt = [];
  var steps = [];
  var completion = {};
  var remainingTime = {};
  procs.forEach(function (p) { remainingTime[p.pid] = p.burst; });

  var pending = procs.slice().sort(byArrivalThenPid); // 尚未進過 queue 的程序
  var queue = [];
  var time = 0;
  var finished = 0;

  // 把 arrival <= limit 的程序依序放進 queue
  function admit(limit) {
    while (pending.length && pending[0].arrival <= limit) {
      queue.push(pending.shift());
    }
  }

  admit(time);
  while (finished < procs.length) {
    if (queue.length === 0) {
      var nextArrival = pending[0].arrival;
      pushSegment(gantt, 'IDLE', time, nextArrival);
      for (var t = time; t < nextArrival; t++) {
        steps.push({ time: t, running: 'IDLE', readyQueue: [] });
      }
      time = nextArrival;
      admit(time);
      continue;
    }
    var cur = queue.shift();
    var run = Math.min(quantum, remainingTime[cur.pid]);
    var end = time + run;
    pushSegment(gantt, cur.pid, time, end);

    // 這段時間內，每個時間單位的 ready queue 快照（含途中到達者）
    var snapshotBase = queue.map(function (p) { return p.pid; });
    for (var u = time; u < end; u++) {
      var arrived = pending.filter(function (p) { return p.arrival <= u; })
        .map(function (p) { return p.pid; });
      steps.push({ time: u, running: cur.pid, readyQueue: snapshotBase.concat(arrived) });
    }

    remainingTime[cur.pid] -= run;
    time = end;
    admit(time); // 先讓同一時間點新到達的進 queue
    if (remainingTime[cur.pid] > 0) {
      queue.push(cur); // 被搶走的後進
    } else {
      completion[cur.pid] = time;
      finished++;
    }
  }
  return { gantt: gantt, steps: steps, completion: completion };
}

/*
 * schedule(processes, algorithm, quantum)
 * processes: [{pid, arrival, burst}]
 * algorithm: 'FCFS' | 'SJF' | 'RR'
 * 回傳 { gantt, stats, avgWaiting, avgTurnaround, steps }
 *   steps 每個時間單位一筆：{ time, running, readyQueue }
 */
function schedule(processes, algorithm, quantum) {
  validate(processes, algorithm, quantum);
  var procs = processes.map(function (p) {
    return { pid: p.pid, arrival: p.arrival, burst: p.burst };
  });

  var result;
  if (algorithm === 'FCFS') result = scheduleNonPreemptive(procs, byArrivalThenPid);
  else if (algorithm === 'SJF') result = scheduleNonPreemptive(procs, bySjf);
  else result = scheduleRR(procs, quantum);

  var stats = procs.map(function (p) {
    var completion = result.completion[p.pid];
    var turnaround = completion - p.arrival;
    return {
      pid: p.pid,
      arrival: p.arrival,
      burst: p.burst,
      completion: completion,
      turnaround: turnaround,
      waiting: turnaround - p.burst
    };
  });

  var n = stats.length;
  var sumW = 0, sumT = 0;
  stats.forEach(function (s) { sumW += s.waiting; sumT += s.turnaround; });

  return {
    gantt: result.gantt,
    stats: stats,
    avgWaiting: round2(sumW / n),
    avgTurnaround: round2(sumT / n),
    steps: result.steps
  };
}

if (typeof module !== 'undefined') module.exports = { schedule: schedule, comparePid: comparePid, ALGORITHMS: ALGORITHMS };
