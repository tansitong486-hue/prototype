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

  // 线性单调队列检测卡值窗口，将落在 [segStart, segEnd) 内的卡值点所属小时标记到 hourStuck
  function markStuckHours(vals, leadSlots, segSlots, unit, hourStuck) {
    const n = vals.length;
    if (n < STUCK_WINDOW) return;

    // 按原单位与折算后 0.01 kW 的等价阈值比较，避免乘除 1000 引入浮点误差
    const exp = unit === 'W' ? 1 : unit === 'MW' ? -5 : -2;
    const minQ = new Int32Array(n);
    const maxQ = new Int32Array(n);
    const diff = new Int32Array(n + 1);
    let minH = 0, minT = 0;
    let maxH = 0, maxT = 0;
    let validCount = 0;

    for (let i = 0; i < n; i++) {
      const v = vals[i];
      if (v === v) { // !Number.isNaN(v)
        validCount++;
        while (minT > minH && vals[minQ[minT - 1]] >= v) minT--;
        minQ[minT++] = i;
        while (maxT > maxH && vals[maxQ[maxT - 1]] <= v) maxT--;
        maxQ[maxT++] = i;
      }
      if (i >= STUCK_WINDOW) {
        const out = i - STUCK_WINDOW;
        const ov = vals[out];
        if (ov === ov) validCount--;
        if (minH < minT && minQ[minH] === out) minH++;
        if (maxH < maxT && maxQ[maxH] === out) maxH++;
      }
      if (i >= STUCK_WINDOW - 1 && validCount >= 36) {
        const minV = vals[minQ[minH]];
        const maxV = vals[maxQ[maxH]];
        if (decimalDiffLt(maxV, minV, exp)) {
          diff[i - STUCK_WINDOW + 1]++;
          diff[i + 1]--;
        }
      }
    }

    let cover = 0;
    const endSlot = leadSlots + segSlots;
    for (let i = 0; i < endSlot; i++) {
      cover += diff[i];
      // 仅窗口内有值的点算卡值
      if (cover > 0 && i >= leadSlots && vals[i] === vals[i]) {
        hourStuck[((i - leadSlots) / SLOTS_PER_HOUR) | 0] = 1;
      }
    }
  }

  // 计算每小时均值（12 个整点中有效点 >= 6 才有效），返回 Float64Array（缺值为 NaN）
  function computeHourlyAvgs(vals, leadSlots, segHours, powerUnit) {
    const out = new Float64Array(segHours);
    for (let h = 0; h < segHours; h++) {
      const base = leadSlots + h * SLOTS_PER_HOUR;
      let sum = 0;
      let cnt = 0;
      for (let k = 0; k < SLOTS_PER_HOUR; k++) {
        const v = vals[base + k];
        if (v === v) {
          sum += v;
          cnt++;
        }
      }
      if (cnt < 6) {
        out[h] = NaN;
      } else {
        const avg = sum / cnt;
        // W 除以 1000 而非乘以 0.001，避免二进制小数误差
        out[h] = powerUnit === 'W' ? avg / 1000 : powerUnit === 'MW' ? avg * 1000 : avg;
      }
    }
    return out;
  }

  function compute(input) {
    const { now, power, conds, segs, series } = input;
    const numConds = conds.length;
    const condMeta = conds.map((c) => ({
      id: c.id,
      unit: c.unit,
      checkStuck: STUCK_UNITS.has(c.unit) && !(c.name && c.name.includes('设定')),
      w10000: parseWidth(c.width).w10000,
    }));

    const drop = { '切换过渡': 0, '缺数': 0, '功率异常': 0, '测点卡值': 0 };
    const samples = [];
    const binMap = new Map();
    let baseHours = 0;
    let aiHours = 0;

    const kinds = ['base', 'ai'];
    for (let ki = 0; ki < kinds.length; ki++) {
      const kind = kinds[ki];
      const rawSegs = (segs && segs[kind]) || [];
      const merged = mergeKindSegs(rawSegs, now);

      // 按合并后的段预计算小时均值与小时卡值标记
      const mergedData = merged.map(([ms, me]) => {
        const segHours = (me - ms) / HOUR;
        const segSlots = segHours * SLOTS_PER_HOUR;
        const rangeStart = ms - STUCK_PAD;
        const rangeEnd = Math.min(me + STUCK_PAD, now);
        const leadSlots = (ms - rangeStart) / STEP;
        const hourStuck = new Uint8Array(segHours);

        const pRaw = series && series[power.id];
        const pVals = alignSeriesRange(pRaw, rangeStart, rangeEnd);
        const powerAvg = computeHourlyAvgs(pVals, leadSlots, segHours, power.unit);
        markStuckHours(pVals, leadSlots, segSlots, power.unit, hourStuck);

        const condAvgs = new Array(numConds);
        for (let ci = 0; ci < numConds; ci++) {
          const cm = condMeta[ci];
          const cVals = alignSeriesRange(series && series[cm.id], rangeStart, rangeEnd);
          condAvgs[ci] = computeHourlyAvgs(cVals, leadSlots, segHours, null);
          if (cm.checkStuck) {
            markStuckHours(cVals, leadSlots, segSlots, cm.unit, hourStuck);
          }
        }
        return { start: ms, end: me, powerAvg, condAvgs, hourStuck };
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
          const pv = md.powerAvg[hIdx];
          const powerVal = pv === pv ? pv : null;
          const v = new Array(numConds);
          let hasMissing = powerVal === null;
          for (let ci = 0; ci < numConds; ci++) {
            const cv = md.condAvgs[ci][hIdx];
            if (cv === cv) {
              v[ci] = cv;
            } else {
              v[ci] = null;
              hasMissing = true;
            }
          }

          // 按规则顺序判定剔除原因，只记第一条
          let why = '';
          if (t < md.start + 2 * HOUR) {
            why = '切换过渡';
          } else if (hasMissing) {
            why = '缺数';
          } else if (powerVal <= 0) {
            why = '功率异常';
          } else if (md.hourStuck[hIdx]) {
            why = '测点卡值';
          }

          let at = null;
          if (why) {
            drop[why]++;
          } else {
            at = new Array(numConds);
            for (let ci = 0; ci < numConds; ci++) {
              at[ci] = binIndex(v[ci], condMeta[ci].w10000);
            }
            const key = at.join(',');
            let b = binMap.get(key);
            if (!b) {
              b = {
                at,
                h0: 0, h1: 0,
                p0Sum: 0, p1Sum: 0,
                c0Sum: new Float64Array(numConds),
                c1Sum: new Float64Array(numConds),
              };
              binMap.set(key, b);
            }
            if (kind === 'base') {
              baseHours++;
              b.h0++;
              b.p0Sum += powerVal;
              for (let ci = 0; ci < numConds; ci++) b.c0Sum[ci] += v[ci];
            } else {
              aiHours++;
              b.h1++;
              b.p1Sum += powerVal;
              for (let ci = 0; ci < numConds; ci++) b.c1Sum[ci] += v[ci];
            }
          }

          samples.push({ kind, seg: segNo, t, power: powerVal, v, at, why });
        }
      }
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

  // 匹配的时间太少时，找一个改动最小、能匹配上一半以上的设置
  const GOOD = 50;                    // 匹配覆盖率（%）到这个数就不再往下试
  const DAY_HOURS = 18;               // 一天里有效样本不到这么多小时的，不建议
  const MAX_SEG = 10, MAX_HOURS = 8784;   // 每类最多 10 段、合计 366 天，加完超过的不建议
  const GAIN = 10;                    // 匹配覆盖率提高不到这么多个百分点的，不值得改
  const KW = new Set(['W', 'kW', 'MW']);

  // 建议的档宽：第 1 级温度 1 ℃、相对湿度 5 %RH、功率类取节能工况平均值的 5%（1 位有效数字），第 2 级翻倍；比现在窄的不动
  function widerWidths(conds, avg, level) {
    return conds.map((c, i) => {
      const w = c.unit === '℃' ? level : c.unit === '%RH' ? 5 * level
        : KW.has(c.unit) ? Math.max(0.01, Math.round(Number((Math.abs(avg[i]) * 0.05 * level).toPrecision(1)) * 100) / 100) : 0;
      return w > Number(c.width) ? String(w) : c.width;
    });
  }

  /**
   * input 同 compute；days 为可以加进初始工况的整天 [[start, end], ...]，按时间从早到晚。
   * 返回 { widths, days, hours, aiHours, coverage }；没有明显更好的返回 null
   */
  function suggest(input, days) {
    const run = (widths, base) => compute({ ...input, conds: input.conds.map((c, i) => ({ ...c, width: widths[i] })), segs: { base, ai: input.segs.ai } });
    const current = input.conds.map((c) => c.width);
    const r0 = run(current, input.segs.base);
    if (!r0.aiHours) return null;
    const ai = r0.samples.filter((s) => s.kind === 'ai' && !s.why);
    const avg = current.map((_, i) => ai.reduce((t, s) => t + s.v[i], 0) / ai.length);

    // 每次挑能多匹配最多小时的一天，一样多时取晚的；匹配到八成、多不出 5% 或满 7 天就停
    function pickDays(widths) {
      const have = new Set(run(widths, input.segs.base).bins.filter((b) => b.h0).map((b) => b.at.join()));
      const all = run(widths, days);
      const need = new Map(all.bins.filter((b) => b.h1 && !have.has(b.at.join())).map((b) => [b.at.join(), b.h1]));
      let left = 0;
      need.forEach((h) => { left += h; });
      const list = days.map((d) => ({ d, keys: all.samples.filter((s) => s.kind === 'base' && !s.why && s.t >= d[0] && s.t < d[1]).map((s) => s.at.join()) }))
        .filter((x) => x.keys.length >= DAY_HOURS).map((x) => ({ d: x.d, keys: new Set(x.keys) }));
      const picked = [];
      while (picked.length < 7 && left > 0.2 * all.aiHours) {
        let best = null, most = 0;
        list.forEach((x) => {
          let h = 0;
          x.keys.forEach((k) => { h += need.get(k) || 0; });
          if (h >= most && h > 0) { best = x; most = h; }
        });
        if (!best || most < 0.05 * all.aiHours) break;
        picked.push(best.d);
        best.keys.forEach((k) => need.delete(k));
        left -= most;
      }
      return picked.sort((a, b) => a[0] - b[0]);
    }

    let best = null;
    const tried = new Set();
    for (const [level, more] of [[0, true], [1, false], [1, true], [2, false], [2, true]]) {
      const widths = level ? widerWidths(input.conds, avg, level) : current;
      const add = more ? pickDays(widths) : [];
      const key = widths.join() + '|' + add.join();
      if (tried.has(key) || (!add.length && widths.join() === current.join())) continue;
      tried.add(key);
      const base = input.segs.base.concat(add);
      const merged = mergeKindSegs(base, input.now);
      if (merged.length > MAX_SEG || merged.reduce((t, [a, b]) => t + b - a, 0) > MAX_HOURS * HOUR) continue;
      const r = run(widths, base);
      if (r.coverage < r0.coverage + GAIN) continue;
      if (!best || r.coverage > best.coverage) best = { widths, days: add, hours: r.hours, aiHours: r.aiHours, coverage: r.coverage };
      if (r.coverage >= GOOD) break;
    }
    return best;
  }

  const api = { compute, fetchRanges, suggest, GOOD, num, rangeText };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.SavingEngine = api;
})();
