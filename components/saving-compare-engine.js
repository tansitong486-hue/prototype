(function () {
  'use strict';

  const STEP = 300;
  const HOUR = 3600;
  const SLOTS_PER_HOUR = 12;
  const STUCK_WINDOW = 72; // 6 小时 = 72 个 5 分钟整点
  const STUCK_PAD = 6 * HOUR;
  const STUCK_UNITS = new Set(['℃', '%RH', 'W', 'kW', 'MW']);

  // 解析有限数或数字文本为十进制 (sign, digits, exp)，表示 sign * BigInt(digits) * 10^exp
  function parseDecimal(x) {
    let s = typeof x === 'string' ? x.trim() : String(x);
    let neg = false;
    if (s[0] === '-') {
      neg = true;
      s = s.slice(1);
    } else if (s[0] === '+') {
      s = s.slice(1);
    }
    let exp = 0;
    const eIdx = s.search(/[eE]/);
    if (eIdx !== -1) {
      exp = parseInt(s.slice(eIdx + 1), 10);
      s = s.slice(0, eIdx);
    }
    const dot = s.indexOf('.');
    let digits;
    if (dot !== -1) {
      exp -= s.length - dot - 1;
      digits = s.slice(0, dot) + s.slice(dot + 1);
    } else {
      digits = s;
    }
    digits = digits.replace(/^0+/, '') || '0';
    if (digits === '0') neg = false;
    return { neg, digits, exp };
  }

  // 十进制绝对值四舍五入到 d 位小数，返回带符号的放大整数 BigInt（实际值 = val * 10^-d）
  function roundDecScaledBig(v, d) {
    const { neg, digits, exp } = parseDecimal(v);
    if (digits === '0') return 0n;
    const shift = exp + d;
    let intVal;
    if (shift >= 0) {
      intVal = BigInt(digits + '0'.repeat(shift));
    } else {
      const cut = digits.length + shift;
      if (cut < 0) return 0n;
      const head = cut === 0 ? '0' : digits.slice(0, cut);
      intVal = BigInt(head);
      if (digits[cut] >= '5') intVal += 1n;
    }
    if (intVal === 0n) return 0n;
    return neg ? -intVal : intVal;
  }

  // 将十进制放大整数 BigInt 格式化为带千分位文本（d 位小数，0 不带负号）
  function formatScaledBig(val, d, thousands) {
    const neg = val < 0n;
    const absStr = (neg ? -val : val).toString();
    let intPart, fracPart;
    if (d === 0) {
      intPart = absStr;
      fracPart = '';
    } else {
      const padded = absStr.padStart(d + 1, '0');
      intPart = padded.slice(0, -d);
      fracPart = padded.slice(-d);
    }
    if (thousands) {
      intPart = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    }
    return (neg ? '-' : '') + intPart + (d > 0 ? '.' + fracPart : '');
  }

  function num(v, d) {
    if (v === null || v === undefined || typeof v !== 'number' || !Number.isFinite(v)) {
      return '—';
    }
    const dec = d | 0;
    return formatScaledBig(roundDecScaledBig(v, dec), dec, true);
  }

  function parseWidth(width) {
    const s = String(width).trim();
    const dot = s.indexOf('.');
    let d = 0;
    if (dot !== -1) {
      const frac = s.slice(dot + 1).replace(/0+$/, '');
      d = frac.length;
    }
    const scaled = roundDecScaledBig(s, d); // width * 10^d 的精确整数
    const w10000 = Number(roundDecScaledBig(s, 4)); // width 最多 2 位小数，乘 10000 必为安全整数
    return { d, scaled, w10000 };
  }

  function rangeText(n, width) {
    const { d, scaled } = parseWidth(width);
    const bn = BigInt(n);
    const lo = formatScaledBig(bn * scaled, d, true);
    const hi = formatScaledBig((bn + 1n) * scaled, d, true);
    return `${lo}～${hi}`;
  }

  // 分档：先按绝对值四舍五入到 4 位小数，乘 10000 取整后再向下整除
  function binIndex(v, w10000) {
    const absV = Math.abs(v);
    if (absV < 1e11) {
      const scaled = absV * 10000;
      const frac = scaled - Math.floor(scaled);
      // 避开 .5 附近浮点误差，其余走快速路径
      if (Math.abs(frac - 0.5) > 1e-6) {
        const a = (v < 0 ? -1 : 1) * Math.round(scaled);
        const r = a % w10000;
        return ((a - r) / w10000 - (a < 0 && r !== 0 ? 1 : 0)) || 0;
      }
    }
    const a = roundDecScaledBig(v, 4);
    const b = BigInt(w10000);
    let q = a / b;
    if (a < 0n && a % b !== 0n) q -= 1n;
    return Number(q) || 0;
  }

  // 十进制精确比较 a - b < 10^exp（a >= b），消除如 10.11 - 10.10 < 0.01 的浮点误差
  function decimalDiffLt(a, b, exp) {
    const thr = exp === 1 ? 10 : exp === -2 ? 0.01 : 1e-5;
    const diff = a - b;
    const tol = Math.max(thr * 1e-6, Math.abs(a) * 1e-12);
    if (diff > thr + tol) return false;
    if (diff < thr - tol) return true;
    const pa = parseDecimal(a);
    const pb = parseDecimal(b);
    const scale = Math.max(-pa.exp, -pb.exp, -exp);
    const toBig = (p) => {
      const val = BigInt(p.digits + '0'.repeat(p.exp + scale));
      return p.neg ? -val : val;
    };
    const bigThr = BigInt('1' + '0'.repeat(exp + scale));
    return toBig(pa) - toBig(pb) < bigThr;
  }

  // 按时间排序并合并同一类里首尾相接（或重叠）的有效段
  function mergeKindSegs(list, now) {
    if (!list || !list.length) return [];
    const clipped = [];
    for (let i = 0; i < list.length; i++) {
      const s = list[i][0];
      const rawEnd = list[i][1];
      const e = rawEnd === null || rawEnd === undefined ? now : Math.min(rawEnd, now);
      if (s < e) clipped.push([s, e]);
    }
    if (!clipped.length) return [];
    clipped.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const merged = [clipped[0]];
    for (let i = 1; i < clipped.length; i++) {
      const prev = merged[merged.length - 1];
      const cur = clipped[i];
      if (cur[0] <= prev[1]) {
        if (cur[1] > prev[1]) prev[1] = cur[1];
      } else {
        merged.push(cur);
      }
    }
    return merged;
  }

  function fetchRanges(segs, now) {
    const allMerged = [
      ...mergeKindSegs(segs && segs.base, now),
      ...mergeKindSegs(segs && segs.ai, now),
    ];
    const ranges = [];
    for (let i = 0; i < allMerged.length; i++) {
      const [s, e] = allMerged[i];
      const from = s - STUCK_PAD - STEP;
      const to = Math.min(e + STUCK_PAD, now);
      if (to > from) ranges.push([from, to]);
    }
    if (!ranges.length) return [];
    ranges.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    const out = [ranges[0]];
    for (let i = 1; i < ranges.length; i++) {
      const prev = out[out.length - 1];
      const cur = ranges[i];
      if (cur[0] <= prev[1]) {
        if (cur[1] > prev[1]) prev[1] = cur[1];
      } else {
        out.push(cur);
      }
    }
    return out;
  }

  // 从升序原始点中归整 [rangeStart, rangeEnd) 内的 5 分钟整点到 Float64Array（缺值为 NaN）
  function alignSeriesRange(raw, rangeStart, rangeEnd) {
    const n = (rangeEnd - rangeStart) / STEP;
    const vals = new Float64Array(n);
    vals.fill(NaN);
    if (!raw || !raw.length || n <= 0) return vals;

    const minSec = rangeStart - STEP; // 需要 sec > rangeStart - 300
    const maxSec = rangeEnd - STEP;   // 需要 sec <= rangeEnd - 300
    let lo = 0;
    let hi = raw.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (raw[mid][0] <= minSec) lo = mid + 1;
      else hi = mid;
    }

    for (let i = lo; i < raw.length; i++) {
      const pt = raw[i];
      const sec = pt[0];
      if (sec > maxSec) break;
      const v = pt[1];
      if (typeof v !== 'number' || !Number.isFinite(v)) continue;
      // 同一整点区间 (s-300, s] 按时间顺序覆盖，保留最后一个有效点
      const idx = Math.ceil((sec - rangeStart) / STEP) || 0;
      if (idx >= 0 && idx < n) vals[idx] = v;
    }
    return vals;
  }

  // 先标点再算均值，窗口覆盖重叠的点只扣一次。索引以 5 分钟为单位。
  function stuckMask(vals, unit, isPower) {
    const size = isPower ? 12 : STUCK_WINDOW;
    const required = isPower ? size : 36;
    const exp = unit === 'W' ? 1 : unit === 'MW' ? -5 : -2;
    const diff = new Int32Array(vals.length + 1);
    const minQ = [], maxQ = [], valid = [];
    for (let i = 0; i < vals.length; i++) {
      const start = i + 1 - size;
      if (valid[0] < start) valid.shift();
      if (minQ[0] < start) minQ.shift();
      if (maxQ[0] < start) maxQ.shift();
      const v = vals[i];
      if (Number.isFinite(v) && (!isPower || v > 0)) {
        valid.push(i);
        while (minQ.length && vals[minQ[minQ.length - 1]] >= v) minQ.pop();
        while (maxQ.length && vals[maxQ[maxQ.length - 1]] <= v) maxQ.pop();
        minQ.push(i);
        maxQ.push(i);
      }
      if (start < 0 || valid.length < required) continue;
      if (!isPower && valid[valid.length - 1] - valid[0] < 5 * SLOTS_PER_HOUR) continue;
      if (decimalDiffLt(vals[maxQ[0]], vals[minQ[0]], exp)) {
        diff[start]++;
        diff[i + 1]--;
      }
    }
    for (let i = 1; i < vals.length; i++) diff[i] += diff[i - 1];
    return diff;
  }

  function pointReason(v, isPower, frozen) {
    if (!Number.isFinite(v)) return '缺数';
    if (isPower && v <= 0) return '非正功率';
    return frozen ? '卡值' : '';
  }

  function checkStuckFor(c) {
    return STUCK_UNITS.has(c.unit) && !(c.name || '').includes('设定');
  }

  // 复核只读本次查询已有的原值。和小时均值使用相同的时间对齐、前后扩取和滑窗。
  function inspectHour({ now, power, conds, series }, t) {
    const start = t - STUCK_PAD, end = Math.min(t + HOUR + STUCK_PAD, now);
    return [power, ...conds].map((point, i) => {
      const vals = alignSeriesRange(series[point.id], start, end);
      const frozen = (!i || checkStuckFor(point)) && stuckMask(vals, point.unit, !i);
      return Array.from({ length: SLOTS_PER_HOUR }, (_, j) => {
        const idx = STUCK_PAD / STEP + j, v = vals[idx];
        return { value: Number.isFinite(v) ? v : null, why: pointReason(v, !i, frozen && frozen[idx]) };
      });
    });
  }

  function hourly(vals, lead, hours, unit, isPower, checkStuck) {
    // 常见的 6 位以内小数用整数累加，避免 180.05 的小时均值因浮点累加被显示为 180.0。
    // 只有能无损还原且累加安全时才走该路径，更高精度的输入保留原值。
    const scale = 1e6;
    const divisor = !isPower ? 1 : unit === 'W' ? 1000 : unit === 'MW' ? 0.001 : 1;
    const frozen = checkStuck ? stuckMask(vals, unit, isPower) : null;
    const avg = new Float64Array(hours).fill(NaN);
    const missing = new Uint8Array(hours), abnormal = new Uint8Array(hours);
    for (let h = 0; h < hours; h++) {
      let raw = 0, usable = 0, count = 0, sum = 0, scaledSum = 0;
      let exact = true;
      const first = lead + h * SLOTS_PER_HOUR;
      for (let i = first; i < first + SLOTS_PER_HOUR; i++) {
        const v = vals[i];
        const reason = pointReason(v, isPower, frozen && frozen[i]);
        if (reason === '缺数') continue;
        raw++;
        if (reason === '非正功率') continue;
        usable++;
        if (reason) continue;
        sum += v;
        const scaled = Math.round(v * scale);
        scaledSum += scaled;
        if (scaled / scale !== v || !Number.isSafeInteger(scaledSum)) exact = false;
        count++;
      }
      missing[h] = raw < 6;
      abnormal[h] = isPower && usable < 6;
      if (count < 6) continue;
      avg[h] = exact ? scaledSum / (scale * divisor * count) : sum / count / divisor;
    }
    return { avg, missing, abnormal };
  }

  function cleanSamples(input) {
    const { now, power, conds, segs, series } = input;
    const transitionHours = input.transitionHours ?? 2;
    if (![0, 1, 2, 3].includes(transitionHours)) throw new RangeError('请选择切换过渡时长');
    const samples = [];
    const kinds = ['base', 'ai'];
    for (let ki = 0; ki < kinds.length; ki++) {
      const kind = kinds[ki];
      const rawSegs = (segs && segs[kind]) || [];
      const merged = mergeKindSegs(rawSegs, now);

      // 只按所选时段的原边界认定切换，短段全部被扣也保留其结束边界。
      const oppositeEnds = new Set(mergeKindSegs(segs && segs[kinds[1 - ki]], now).map(s => s[1]));
      const mergedData = merged.map(([ms, me]) => {
        const segHours = (me - ms) / HOUR;
        const rangeStart = ms - STUCK_PAD;
        const rangeEnd = Math.min(me + STUCK_PAD, now);
        const leadSlots = (ms - rangeStart) / STEP;
        const read = id => alignSeriesRange(series && series[id], rangeStart, rangeEnd);
        const p = hourly(read(power.id), leadSlots, segHours, power.unit, true, true);
        const cs = conds.map(c => hourly(read(c.id), leadSlots, segHours, c.unit, false, checkStuckFor(c)));
        const keepFrom = oppositeEnds.has(ms) ? ms + transitionHours * HOUR : ms;
        return { start: ms, end: me, keepFrom, p, cs };
      });

      // samples 需按 input 段顺序（seg 从 1 起）和时间排
      for (let si = 0; si < rawSegs.length; si++) {
        const s = rawSegs[si][0];
        const rawEnd = rawSegs[si][1];
        const e = rawEnd === null || rawEnd === undefined ? now : Math.min(rawEnd, now);
        if (s >= e) continue;

        // 找到包含此段的合并段
        let md = null;
        for (let mi = 0; mi < mergedData.length; mi++) {
          if (mergedData[mi].start <= s && e <= mergedData[mi].end) {
            md = mergedData[mi];
            break;
          }
        }

        const segNo = si + 1;
        for (let t = s; t < e; t += HOUR) {
          const hIdx = (t - md.start) / HOUR;
          const value = point => Number.isFinite(point.avg[hIdx]) ? point.avg[hIdx] : null;
          const powerVal = value(md.p);
          const v = md.cs.map(value);
          let why = '';
          if (t < md.keepFrom) why = '切换过渡';
          else if (md.p.missing[hIdx] || md.cs.some(c => c.missing[hIdx])) why = '缺数';
          else if (md.p.abnormal[hIdx]) why = '功率异常';
          else if (powerVal === null || v.includes(null)) why = '测点卡值';

          samples.push({ kind, seg: segNo, t, power: powerVal, v, at: null, why });
        }
      }
    }
    return samples;
  }

  const indexes = (s, scales) => s.v.map((value, i) => binIndex(value, scales[i]));

  function compute(input) {
    return aggregate(cleanSamples(input), input.conds.map(c => c.width), input.transitionHours ?? 2);
  }

  // 指标、推荐预览共用一套分档与加权汇总。传入新样本，避免修改上次查询。
  function aggregate(samples, widths, transitionHours) {
    const numConds = widths.length, scales = widths.map(w => parseWidth(w).w10000);
    const drop = { '切换过渡': 0, '缺数': 0, '功率异常': 0, '测点卡值': 0 };
    const binMap = new Map();
    let baseHours = 0, aiHours = 0;
    for (const s of samples) {
      if (s.why) { drop[s.why]++; continue; }
      const at = s.at = indexes(s, scales);
      const key = at.join(',');
      let b = binMap.get(key);
      if (!b) {
        b = { at, h0: 0, h1: 0, p0Sum: 0, p1Sum: 0,
          c0Sum: new Float64Array(numConds), c1Sum: new Float64Array(numConds) };
        binMap.set(key, b);
      }
      if (s.kind === 'base') {
        baseHours++;
        b.h0++;
        b.p0Sum += s.power;
        for (let i = 0; i < numConds; i++) b.c0Sum[i] += s.v[i];
      } else {
        aiHours++;
        b.h1++;
        b.p1Sum += s.power;
        for (let i = 0; i < numConds; i++) b.c1Sum[i] += s.v[i];
      }
    }
    for (const s of samples) {
      const b = s.at && binMap.get(s.at.join(','));
      s.status = s.why ? '已剔除' : b.h0 && b.h1 ? '已参与' : b.h0 ? '节能无此工况' : '初始无此工况';
    }

    const rawBins = Array.from(binMap.values());
    rawBins.sort((a, b) => {
      for (let i = 0; i < numConds; i++) {
        if (a.at[i] !== b.at[i]) return a.at[i] - b.at[i];
      }
      return 0;
    });

    let hours = 0;
    let baseOk = 0;
    let wP0 = 0;
    let wP1 = 0;
    const wC0 = new Float64Array(numConds);
    const wC1 = new Float64Array(numConds);

    const bins = rawBins.map((b) => {
      const p0 = b.h0 > 0 ? b.p0Sum / b.h0 : null;
      const p1 = b.h1 > 0 ? b.p1Sum / b.h1 : null;
      const ok = b.h0 >= 1 && b.h1 >= 1;
      const status = ok ? '可比' : b.h0 === 0 ? '初始无此工况' : '节能无此工况';
      const save = ok ? p0 - p1 : null;
      const rate = ok ? (100 * save) / p0 : null;

      if (ok) {
        hours += b.h1;
        baseOk += b.h0;
        wP0 += p0 * b.h1;
        wP1 += p1 * b.h1;
        for (let ci = 0; ci < numConds; ci++) {
          wC0[ci] += (b.c0Sum[ci] / b.h0) * b.h1;
          wC1[ci] += (b.c1Sum[ci] / b.h1) * b.h1;
        }
      }
      return { at: b.at, h0: b.h0, h1: b.h1, p0, p1, ok, status, save, rate };
    });

    let p0 = null, p1 = null, save = null, rate = null, condAvg = null;
    if (hours > 0) {
      p0 = wP0 / hours;
      p1 = wP1 / hours;
      save = p0 - p1;
      rate = (100 * save) / p0;
      condAvg = new Array(numConds);
      for (let ci = 0; ci < numConds; ci++) {
        condAvg[ci] = [wC0[ci] / hours, wC1[ci] / hours];
      }
    }
    const coverage = aiHours > 0 ? (100 * hours) / aiHours : null;

    return {
      bins,
      hours,
      baseOk,
      transitionHours,
      matchedBins: bins.filter(b => b.ok).length,
      p0,
      p1,
      save,
      rate,
      condAvg,
      coverage,
      baseHours,
      aiHours,
      drop,
      samples,
    };
  }

  const GOOD = 50, GAIN = 10;
  const MAX_SEG = 10, MAX_HOURS = 8784, MAX_ADD = 7;
  const KW = new Set(['W', 'kW', 'MW']);

  // 取左闭右开区间的补集，保留当天已经结束的整小时。
  function freeSlots(start, end, busy) {
    const out = [];
    for (const [a, b] of mergeKindSegs(busy, end)) {
      if (start < a) out.push([start, a]);
      start = Math.max(start, b);
    }
    if (start < end) out.push([start, end]);
    return out;
  }

  function candidatePeriods({ segs, now }, clock) {
    const ai = mergeKindSegs(segs.ai, now);
    if (!ai.length) return [];
    const day = (t, n) => clock.addDay(clock.hourText(t).slice(0, 10), n);
    const midnight = d => clock.sec(d + 'T00:00');
    const first = day(ai[0][0], -30);
    const end = Math.min(now, midnight(day(ai[ai.length - 1][1] - 1, 31)));
    const gaps = freeSlots(midnight(first), end, segs.base.concat(segs.ai));
    const periods = [];
    for (let [a, b] of gaps) {
      while (a < b) {
        const stop = Math.min(b, midnight(day(a, 1)));
        periods.push([a, stop]);
        a = stop;
      }
    }
    return periods;
  }

  // 按 5%～20% 逐个百分点试，功率保留一位有效数字。四舍五入会越过 20% 时向下取。
  function widthSteps(conds, ai) {
    const means = conds.map((_, i) => Math.abs(ai.reduce((sum, s) => sum + s.v[i], 0) / ai.length));
    const steps = [conds.map(c => c.width)];
    for (let pct = 5; pct <= 20; pct++) {
      const prev = steps[steps.length - 1];
      const next = conds.map((c, i) => {
        let w = 0;
        if (c.unit === '℃') w = pct < 10 ? 1 : 2;
        if (c.unit === '%RH') w = pct < 10 ? 5 : 10;
        if (KW.has(c.unit) && means[i] > 0) {
          const limit = means[i] / 5;
          const step = Math.max(0.01, 10 ** Math.floor(Math.log10(means[i] * pct / 100)));
          const rounded = Math.round(means[i] * pct / (100 * step));
          const cap = Math.floor(limit / step + 1e-10);
          w = Number((Math.min(cap, Math.max(1, rounded)) * step).toFixed(2));
        }
        return w > Number(prev[i]) && String(w).length <= 9 ? String(w) : prev[i];
      });
      if (next.some((w, i) => w !== prev[i])) steps.push(next);
    }
    return steps;
  }

  // 每次只清洗一次补充范围。以日界、已选时段和无效小时分开，不按节电效果挑小时。
  function candidates(input, periods, ai, stats) {
    const { segs, now } = input;
    const cut = (input.transitionHours ?? 2) * HOUR;
    const merged = mergeKindSegs(segs.ai, now);
    const ends = new Set(merged.map(s => s[1]));
    const affected = new Map(merged.map(([a, b]) => [a, ai.filter(s => s.t >= a && s.t < Math.min(b, a + cut))]));
    const extra = cleanSamples({ ...input, segs: { base: periods, ai: [] } });
    const runs = [];
    for (const s of extra) {
      stats.free++;
      if (s.why) { stats.drop[s.why]++; continue; }
      const prev = runs[runs.length - 1];
      if (prev && prev.seg === s.seg && prev.end === s.t) {
        prev.end += HOUR;
        prev.rows.push(s);
      } else {
        runs.push({ seg: s.seg, start: s.t, end: s.t + HOUR, rows: [s] });
      }
    }
    const choices = [];
    for (const { start, end, rows } of runs) {
      const keep = ends.has(start) ? rows.slice(cut / HOUR) : rows;
      stats.drop['切换过渡'] += rows.length - keep.length;
      stats.valid += keep.length;
      if (keep.length) choices.push({ period: [start, end], keep, remove: affected.get(end) || [] });
    }
    return choices;
  }

  // 预先按档统计可匹配小时。每补一段，只需增添它的初始档并扣掉新触发的节能过渡。
  function tryWidths(input, widths, base, ai, choices, stats) {
    const scales = widths.map(w => parseWidth(w).w10000);
    const key = s => indexes(s, scales).join(',');
    const have = new Set(base.map(key)), counts = new Map();
    let matched = 0, total = ai.length;
    for (const s of ai) {
      const k = key(s);
      counts.set(k, (counts.get(k) || 0) + 1);
      if (have.has(k)) matched++;
    }
    const picked = [];
    const score = () => ({ widths, hours: matched, aiHours: total, coverage: 100 * matched / total, picked: picked.slice() });
    const plain = score();
    if (!choices.length || matched * 5 >= total * 4) return { plain };
    const list = choices.map(c => ({ ...c, keys: new Set(c.keep.map(key)), cuts: c.remove.map(key) }));
    let segments = input.segs.base;
    let duration = mergeKindSegs(segments, input.now).reduce((sum, [a,b]) => sum + (b-a) / HOUR, 0);
    while (picked.length < MAX_ADD && matched * 5 < total * 4) {
      let best, most = 0;
      for (const x of list) {
        if (picked.includes(x)) continue;
        let gain = 0;
        for (const k of x.keys) if (!have.has(k)) gain += counts.get(k) || 0;
        if (gain === 0) continue;
        for (const k of x.cuts) if (have.has(k) || x.keys.has(k)) gain--;
        if (gain <= 0) { stats.lostToTransition = true; continue; }
        const [a, b] = x.period;
        if (duration + (b-a) / HOUR > MAX_HOURS) { stats.tooLong = true; continue; }
        if (mergeKindSegs(segments.concat([x.period]), Infinity).length > MAX_SEG) { stats.tooMany = true; continue; }
        if (gain * 20 < total) { stats.smallGain = true; continue; }
        if (gain > most || (gain === most && a > best.period[0])) { best = x; most = gain; }
      }
      if (!best) break;
      picked.push(best);
      segments = segments.concat([best.period]);
      duration += (best.period[1] - best.period[0]) / HOUR;
      for (const k of best.keys) have.add(k);
      for (const k of best.cuts) counts.set(k, counts.get(k) - 1);
      matched += most;
      total -= best.cuts.length;
    }
    return { plain, added: picked.length ? score() : null };
  }

  // current 为页面本次查询的快照。传入快照时，series 只需包含候选时段及其前后扩取数据。
  function analyze(input, periods, current = compute(input)) {
    const stats = { free: 0, valid: 0, drop: { '切换过渡': 0, '缺数': 0, '功率异常': 0, '测点卡值': 0 } };
    const report = { stats, trials: [], suggestion: null, alternative: null };
    if (!current.aiHours || current.coverage >= GOOD) return report;
    const valid = kind => current.samples.filter(s => s.kind === kind && !s.why);
    const base = valid('base'), ai = valid('ai');
    const choices = candidates(input, periods, ai, stats);
    const steps = widthSteps(input.conds, ai);
    let best = null, plainBest = null;
    // 达到 50% 时保留最先到达的较窄档，否则取提升最大的方案。用整数比较 10 个百分点。
    function prefer(before, trial) {
      if (!trial || (before && before.coverage >= GOOD)) return before;
      if (100 * (trial.hours * current.aiHours - current.hours * trial.aiHours) < GAIN * current.aiHours * trial.aiHours) return before;
      return !before || trial.coverage > before.coverage ? trial : before;
    }
    for (const widths of steps) {
      const { plain, added } = tryWidths(input, widths, base, ai, choices, stats);
      const summary = x => x && ({ hours: x.hours, aiHours: x.aiHours, coverage: x.coverage,
        periods: mergeKindSegs(x.picked.map(p => p.period), input.now) });
      report.trials.push({ widths, plain: summary(plain), added: summary(added) });
      plainBest = prefer(plainBest, plain);
      best = prefer(prefer(best, plain), added);
    }

    // 用相同的分档、加权口径回算选中结果，给出可比档内负荷差，不将预览写入本次结果。
    function preview(plan) {
      if (!plan) return null;
      const { widths, picked } = plan;
      const days = mergeKindSegs(picked.map(p => p.period), input.now);
      const removed = new Set(picked.flatMap(p => p.remove));
      const rows = base.concat(picked.flatMap(p => p.keep), ai.filter(s => !removed.has(s)));
      const r = aggregate(rows.map(s => ({ ...s })), widths, current.transitionHours);
      const loads = [];
      input.conds.forEach((c, i) => {
        if (KW.has(c.unit)) {
          const [before, after] = r.condAvg[i];
          loads.push({ i, before, after, diff: before - after });
        }
      });
      return { widths, days, loads, hours: r.hours, aiHours: r.aiHours, coverage: r.coverage, baseOk: r.baseOk };
    }
    report.suggestion = preview(best);
    if (best && best.picked.length) report.alternative = preview(plainBest);
    // 无匹配时区分单个条件就不相交和多个条件无法同时满足。只描述本组实际试过的边界。
    if (!best && !current.hours && (base.length || stats.valid)) {
      const pool = base.concat(choices.flatMap(c => c.keep));
      stats.disjoint = [];
      steps[steps.length - 1].forEach((width, i) => {
        const scale = parseWidth(width).w10000;
        const seen = new Set(pool.map(s => binIndex(s.v[i], scale)));
        if (!ai.some(s => seen.has(binIndex(s.v[i], scale)))) stats.disjoint.push(i);
      });
    }
    return report;
  }

  const suggest = (input, periods) => analyze(input, periods).suggestion;
  const api = { compute, fetchRanges, inspectHour, freeSlots, candidatePeriods, analyze, suggest, GOOD, GAIN, num, rangeText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SavingEngine = api;
})();
