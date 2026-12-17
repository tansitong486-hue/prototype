/* 节能对比、对比方案两页共用：演示对象树、方案存取、演示数据（真实产品取所选测点的 5 分钟数据）
   时段选择在 saving-compare-segments.js，计算在 saving-compare-engine.js，使用 v3.1 讨论稿规则 */
window.SavingCompare = (function () {
  const HALF = 1800000, HOUR = 3600000;
  const DAY0 = new Date(2026, 10, 1).getTime();
  const SYS_CACHE_KEY = 'energySavingAnalysisSystem';   // 与节能分析、核算方案共用
  const MAX_COND = 5;

  // 测点：名称、标识、单位按标准物模型
  const PT = {
    pw: { name: '总功率', code: '1_167_0', unit: 'kW' },
    ap: { name: '有功功率', code: '1_627_0', unit: 'kW' },
    cool: { name: '实时制冷量', code: '1_1300_0', unit: 'kW' },
    it: { name: 'IT功率', code: '1_105_0', unit: 'kW' },
    wb: { name: '室外湿球温度', code: '1_63_0', unit: '℃' },
    db: { name: '室外干球温度', code: '1_62_0', unit: '℃' },
    rh: { name: '室外相对湿度', code: '1_1903_0', unit: '%RH' },
    sup: { name: '冷冻水总管供水温度', code: '1_26_0', unit: '℃' },
    ret: { name: '冷冻水总管回水温度', code: '1_25_0', unit: '℃' },
    out: { name: '冷冻水出水温度', code: '1_24_0', unit: '℃' },
    ais: { name: '平均冷通道温度', code: '1_1415_0', unit: '℃' },
    env: { name: '室外环境温度', code: '1_2987_0', unit: '℃' },
    hp: { name: '制冷功率', code: '1_113_0', unit: 'kW' },
    tp: { name: '末端空调功率', code: '1_158_0', unit: 'kW' },
    cnt: { name: '冷水机组运行数量', code: '1_146_0', unit: '' },
    mode: { name: '系统运行模式', code: '2_295_0', unit: '', state: true }
  };
  const isPower = k => ['W', 'kW', 'MW'].includes(PT[k].unit);
  const isNumeric = k => !PT[k].state;

  const SYSTEMS = {
    G11: {
      name: 'G11暖通空调系统',
      objects: [
        { id: 'hvac', gid: '0_61', icon: 'sys', name: 'G11暖通空调系统', type: '暖通空调系统', items: ['hp', 'tp', 'pw'] },
        { id: 'c1', gid: '0_62', icon: 'home', name: '1# 冷水系统', type: '冷水系统', items: ['ret', 'sup', 'db', 'wb', 'cnt', 'pw', 'cool', 'rh', 'mode'], qShare: 0.6, eff: 1.03, ai: 1.12 },
        { id: 'h1', gid: '0_71', icon: 'dev', name: '1# 冷水主机', type: '冷水主机', items: ['out', 'ap', 'cool'], of: 'c1' },
        { id: 'c2', gid: '0_63', icon: 'home', name: '2# 冷水系统', type: '冷水系统', items: ['ret', 'sup', 'db', 'wb', 'cnt', 'pw', 'cool', 'rh', 'mode'], qShare: 0.4, eff: 0.96, ai: 1.07 },
        { id: 'e1', gid: '0_64', icon: 'home', name: '1# 末端水冷系统', type: '末端系统', items: ['it', 'pw'], rooms: ['r1', 'r2'] },
        { id: 'r1', gid: '0_65', icon: 'group', name: '1F-1 机房', type: '机房', items: ['it', 'pw', 'ais'], itShare: 0.55, ai: 0.87 },
        { id: 'r2', gid: '0_66', icon: 'group', name: '2F-1 机房', type: '机房', items: ['it', 'pw', 'ais'], itShare: 0.45, ai: 0.88 }
      ],
      views: {
        energy: [{ gid: '0_60', name: 'G11 厂区', icon: 'proj', kids: [
          { o: 'hvac', kids: [
            { o: 'c1', kids: [{ gid: '0_70', name: '制冷单元_1', icon: 'group', kids: [{ o: 'h1' }] }] },
            { o: 'c2' }, { o: 'e1', kids: [{ o: 'r1' }, { o: 'r2' }] }] }] }],
        capacity: [{ gid: '0_60', name: 'G11 厂区', icon: 'proj', kids: [{ o: 'r1' }, { o: 'r2' }] }],
        space: [{ gid: '0_80', name: 'G11 厂房', icon: 'bld', kids: [{ gid: '0_81', name: '动力站', icon: 'proj', kids: [{ o: 'h1' }] }] }]
      },
      schemes: [
        { id: 's1', name: '整个空调系统', power: 'hvac.pw', conds: [{ key: 'c1.wb', w: 1 }, { key: 'c1.cool', w: 100 }, { key: 'c2.cool', w: 100 }] },
        { id: 's6', name: '整个空调系统（5 个条件）', power: 'hvac.pw', conds: [{ key: 'c1.wb', w: 2 }, { key: 'c1.rh', w: 10 }, { key: 'c1.cool', w: 150 }, { key: 'c2.cool', w: 150 }, { key: 'e1.it', w: 20 }] },
        { id: 's2', name: '1# 冷水系统', power: 'c1.pw', conds: [{ key: 'c1.wb', w: 1 }, { key: 'c1.cool', w: 50 }] },
        { id: 's3', name: '2# 冷水系统', power: 'c2.pw', conds: [{ key: 'c2.wb', w: 1 }, { key: 'c2.cool', w: 50 }] },
        { id: 's4', name: '末端空调', power: 'e1.pw', conds: [{ key: 'c1.db', w: 1 }, { key: 'e1.it', w: 20 }] },
        { id: 's5', name: '1F-1 机房', power: 'r1.pw', conds: [{ key: 'c1.db', w: 1 }, { key: 'r1.it', w: 10 }] }
      ],
      // 演示方案共用的时段：开 AI 前一周，对开 AI 后到现在
      segs: { base: [['2026-11-20T00:00', '2026-11-27T00:00']], ai: [['2026-11-28T00:00', '']] }
    },
    G12: {
      name: 'G12暖通空调系统', dc: true,
      objects: [
        { id: 'its', gid: '0_31', icon: 'sys', name: 'A 栋 IT 系统', type: 'IT 系统', items: ['pw'] },
        { id: 'hvac', gid: '0_32', icon: 'sys', name: 'G12暖通空调系统', type: '暖通空调系统', items: ['hp', 'tp', 'pw'] },
        { id: 'c1', gid: '0_33', icon: 'home', name: '1# 冷水系统', type: '冷水系统', items: ['ret', 'sup', 'db', 'wb', 'cnt', 'pw', 'cool', 'rh', 'mode'] },
        { id: 'h1', gid: '0_51', icon: 'dev', name: '1# 冷水主机', type: '冷水主机', items: ['out', 'ap', 'cool'], of: 'c1' },
        { id: 'e1', gid: '0_34', icon: 'home', name: '1# 末端水冷系统', type: '末端系统', items: ['it', 'pw'], rooms: ['r1', 'r3'] },
        { id: 'r1', gid: '0_35', icon: 'group', name: '1F-A 机房', type: '机房', items: ['it', 'pw', 'ais'], itShare: 0.30, ai: 0.85 },
        { id: 'r3', gid: '0_36', icon: 'group', name: '1F-B 机房', type: '机房', items: ['it', 'pw', 'ais'], itShare: 0.25, ai: 0.87 },
        { id: 'r2', gid: '0_37', icon: 'group', name: '2F-B 机房（风冷）', type: '机房', items: ['it', 'pw', 'ais'], itShare: 0.45, air: true, ai: 0.90 },
        { id: 'a1', gid: '0_52', icon: 'dev', name: '1# 风冷空调', type: '风冷空调', items: ['ap', 'env'], of: 'r2' }
      ],
      views: {
        energy: [{ gid: '0_30', name: 'A 栋数据中心', icon: 'proj', kids: [
          { o: 'its' },
          { o: 'hvac', kids: [
            { o: 'c1', kids: [{ gid: '0_40', name: '制冷单元_1', icon: 'group', kids: [{ o: 'h1' }] }] },
            { o: 'e1', kids: [{ o: 'r1' }, { o: 'r3' }] }, { o: 'r2', kids: [{ o: 'a1' }] }] }] }],
        capacity: [{ gid: '0_30', name: 'A 栋数据中心', icon: 'proj', kids: [{ o: 'r1' }, { o: 'r3' }, { o: 'r2' }] }],
        space: [{ gid: '0_20', name: 'A 栋', icon: 'bld', kids: [
          { gid: '0_21', name: '1F 冷站', icon: 'proj', kids: [{ o: 'h1' }] },
          { gid: '0_22', name: '2F-B 机房', icon: 'proj', kids: [{ o: 'a1' }] }] }]
      },
      schemes: [
        { id: 's1', name: '整个空调系统', power: 'hvac.pw', conds: [{ key: 'c1.wb', w: 1 }, { key: 'its.pw', w: 100 }] },
        { id: 's2', name: '1# 冷水系统', power: 'c1.pw', conds: [{ key: 'c1.wb', w: 1 }, { key: 'c1.cool', w: 50 }] },
        { id: 's3', name: '1# 末端水冷系统', power: 'e1.pw', conds: [{ key: 'c1.db', w: 1 }, { key: 'e1.it', w: 20 }] },
        { id: 's4', name: '1F-A 机房', power: 'r1.pw', conds: [{ key: 'c1.db', w: 1 }, { key: 'r1.it', w: 10 }] },
        { id: 's5', name: '2F-B 风冷机房', power: 'r2.pw', conds: [{ key: 'a1.env', w: 1 }, { key: 'r2.it', w: 20 }] }
      ],
      // 演示方案共用的时段：一天开 AI、一天不开的交替测试
      segs: {
        base: [['2026-12-01T00:00', '2026-12-02T00:00'], ['2026-12-03T00:00', '2026-12-04T00:00'], ['2026-12-05T00:00', '2026-12-06T00:00']],
        ai: [['2026-12-02T00:00', '2026-12-03T00:00'], ['2026-12-04T00:00', '2026-12-05T00:00'], ['2026-12-06T00:00', '2026-12-07T00:00']]
      }
    }
  };

  /** 'c1.wb' → { o, k, item }；对象或测点不在了返回 null */
  function parse(sys, key) {
    const [id, k] = String(key || '').split('.');
    const o = SYSTEMS[sys].objects.find(x => x.id === id);
    return o && o.items.includes(k) ? { o, k, item: PT[k] } : null;
  }
  /** 「对象 · 测点」 */
  function keyText(sys, key) {
    const p = parse(sys, key);
    return p ? `${p.o.name} · ${p.item.name}` : '取数失效';
  }
  const unitOf = (sys, key) => { const p = parse(sys, key); return p ? p.item.unit : ''; };

  // ---------- 方案存取 ----------
  const schemeKey = sys => 'savingCompareSchemes_v3_' + sys;
  const lastKey = sys => 'savingCompareScheme_' + sys;   // 上次选的方案
  const clone = x => JSON.parse(JSON.stringify(x));
  function readStore(key) { try { const v = localStorage.getItem(key); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function writeStore(key, v) { try { v == null ? localStorage.removeItem(key) : localStorage.setItem(key, JSON.stringify(v)); } catch (e) { /* 无存储时只在本页生效 */ } }
  const loadSchemes = sys => readStore(schemeKey(sys)) || clone(SYSTEMS[sys].schemes.map(s => Object.assign({}, s, SYSTEMS[sys].segs)));
  const saveSchemes = (sys, list) => writeStore(schemeKey(sys), list);
  const cachedScheme = sys => readStore(lastKey(sys));
  const cacheScheme = (sys, id) => writeStore(lastKey(sys), id);
  const isBroken = (sys, s) => [s.power].concat(s.conds.map(c => c.key)).some(k => !parse(sys, k));

  /** 档宽：大于 0、最多 2 位小数；合格返回 '' */
  function widthError(text) {
    const t = String(text).trim();
    if (t === '') return 'empty';
    return /^\d+(\.\d{1,2})?$/.test(t) && Number(t) > 0 ? '' : 'bad';
  }

  // ---------- 时段的规则和日历选择，和现场页面同一份 ----------
  const nowHour = () => Math.floor(Date.now() / HOUR) * 3600;   // 当前整点，秒
  const Seg = window.SavingSegments(nowHour);

  // ---------- 演示样本：按时间确定性生成 ----------
  const noise = s => { const x = Math.sin(s * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x) - 0.5; };
  const inRange = (t, a, b) => t >= new Date(a).getTime() && t < new Date(b).getTime();
  function rawSample(sys, t, kind) {
    const dc = !!SYSTEMS[sys].dc;
    const idx = Math.round(t / HALF);
    const d = new Date(t);
    const hh = d.getHours() + d.getMinutes() / 60;
    const dayN = (t - DAY0) / 86400000;
    const s = { sys, t, idx, ai: kind === 'ai', missing: false };
    s.wb = 17.6 - 0.11 * Math.min(dayN, 50) + 2.2 * Math.sin(2 * Math.PI * (hh - 9) / 24) + 1.1 * Math.sin(dayN * 1.3) + noise(idx) * 0.6;
    // 演示异常：室外温度测点卡值 8 小时
    s.stuck = dc ? inRange(t, '2026-12-03T02:00', '2026-12-03T10:00') : inRange(t, '2026-11-23T02:00', '2026-11-23T10:00');
    if (s.stuck) s.wb = 17.1;
    if (dc) {
      s.itKw = 1800 + 40 * Math.sin(2 * Math.PI * (hh - 14) / 24) + 30 * Math.sin(dayN * 0.8) + noise(idx + 5) * 40;
      s.cool = s.itKw * 0.55 * 1.06;
      s.cop = (4.6 - 0.10 * (s.wb - 15)) * (1 + noise(idx + 3) * 0.03);
    } else {
      const weekend = d.getDay() === 0 || d.getDay() === 6;
      s.cool = 1080 + 280 * Math.sin(2 * Math.PI * (hh - 10) / 24) + 110 * Math.sin(dayN * 0.9) - (weekend ? 160 : 0) + noise(idx + 7) * 90;
      s.cop = (5.6 - 0.13 * (s.wb - 15) + 0.9 * (s.cool / 2000 - 0.4)) * (1 + noise(idx + 3) * 0.04);
      s.itKw = 300 + 10 * Math.sin(2 * Math.PI * (hh - 14) / 24) + 8 * Math.sin(dayN * 0.7) + noise(idx + 5) * 10;
      s.missing = inRange(t, '2026-12-01T13:00', '2026-12-01T14:00');   // 演示异常：缺数 1 小时
    }
    return s;
  }
  const sum = a => a.reduce((t, v) => t + v, 0);
  /** 测点的半小时均值 */
  function value(s, key) {
    const { o, k } = parse(s.sys, key);
    const seedN = o.id.charCodeAt(0) * 7 + o.id.charCodeAt(o.id.length - 1);
    if (o.type === 'IT 系统') return s.itKw;
    if (o.type === '冷水系统') {
      const cool = s.cool * (o.qShare || 1);
      if (k === 'cool') return cool;
      if (k === 'pw') return cool / (s.cop * (o.eff || 1) * (1 + noise(s.idx + seedN) * 0.02) * (s.ai ? (o.ai || 1.10) : 1));
      if (k === 'wb') return s.wb;
      if (k === 'db') return s.wb + 5;
      if (k === 'cnt') return Math.max(1, Math.ceil(cool / 600));
      if (k === 'mode') return 0;
      if (k === 'rh') return 62 - 6 * Math.sin(s.idx / 8) + noise(s.idx + 2) * 4;
      const sup = (SYSTEMS[s.sys].dc ? 13.0 : 10.0) + (s.ai ? 0.6 : 0) + noise(s.idx + 11) * 0.3;
      return k === 'sup' ? sup : sup + 4.8;
    }
    if (o.type === '冷水主机') {
      if (k === 'out') return value(s, o.of + '.sup') - 0.2;
      return value(s, o.of + '.' + (k === 'cool' ? 'cool' : 'pw')) * (k === 'cool' ? 0.5 : 0.34);
    }
    if (o.type === '风冷空调') return k === 'env' ? s.wb + 5.4 : value(s, o.of + '.pw') / 4;
    if (o.type === '机房') {
      const kw = s.itKw * o.itShare;
      if (k === 'it') return kw;
      if (k === 'ais') return (s.ai ? 24.0 : 23.4) + noise(s.idx + seedN) * 0.3;
      const r = o.air ? (0.30 + 0.008 * (s.wb - 13)) : 0.07;
      return kw * r * (1 + noise(s.idx + seedN) * 0.03) * (s.ai ? o.ai : 1);
    }
    if (o.type === '末端系统') return sum(o.rooms.map(r => value(s, r + '.' + k)));
    // 暖通空调系统：制冷功率 = 各冷水系统，末端空调功率 = 各机房，总功率 = 两者之和
    const types = { hp: ['冷水系统'], tp: ['机房'], pw: ['冷水系统', '机房'] }[k];
    return sum(SYSTEMS[s.sys].objects.filter(x => types.includes(x.type)).map(x => value(s, x.id + '.pw')));
  }
  /** 按方案取一个小时的样本：power 为 kW，v 为各工况条件的值，都取前后两个半小时的平均 */
  function schemeSample(sys, scheme, t, kind) {
    const two = [rawSample(sys, t, kind), rawSample(sys, t + HALF, kind)];
    const mean = key => (value(two[0], key) + value(two[1], key)) / 2;
    return {
      t, kind, missing: two.some(s => s.missing),
      stuck: two.some(s => s.stuck) && scheme.conds.some(c => ['wb', 'db', 'env'].includes(c.key.split('.')[1])),
      power: mean(scheme.power),
      v: scheme.conds.map(c => mean(c.key))
    };
  }
  /** 演示用的 5 分钟数据：每小时 12 个点，包含功率冻结和零值示例；ranges、segs 都是秒 */
  function series(sys, scheme, segs, ranges) {
    const keys = [scheme.power].concat(scheme.conds.map(c => c.key)), out = {};
    keys.forEach(k => { out[k] = []; });
    const inAi = t => segs.ai.some(([a, b]) => t >= a && (b === null || t < b));
    ranges.forEach(([from, to]) => {
      for (let t = Math.ceil(from / 3600) * 3600; t < to; t += 3600) {
        const x = schemeSample(sys, scheme, t * 1000, inAi(t) ? 'ai' : 'base');
        if (x.missing) continue;
        [x.power].concat(x.v).forEach((v, i) => {
          const still = x.stuck && ['wb', 'db', 'env'].includes(keys[i].split('.')[1]);   // 卡值时段里数值不动，其余时候小幅波动
          const demo = i === 0 && sys === 'G12' && scheme.power === 'hvac.pw' && Seg.hourText(t).startsWith('2026-12-05');
          for (let k = 0; k < 12; k++) {
            const time = t + k * 300;
            let reading = still ? v : v + (k % 2 ? 0.02 : -0.02);
            if (demo) {
              const minute = new Date(t * 1000).getHours() * 60 + k * 5;
              if (minute >= 650 && minute <= 725) reading = 530;
              if (minute === 765 || minute === 770) reading = 0;
            }
            out[keys[i]].push([time, reading]);
          }
        });
      }
    });
    return out;
  }
  function cachedSystem() {
    const q = new URLSearchParams(location.search).get('sys');
    if (SYSTEMS[q]) return q;
    try { const c = localStorage.getItem(SYS_CACHE_KEY); if (SYSTEMS[c]) return c; } catch (e) { /* 无存储时用 G11 */ }
    return 'G11';
  }
  function cacheSystem(sys) { try { localStorage.setItem(SYS_CACHE_KEY, sys); } catch (e) { /* 无存储时不缓存 */ } }

  return {
    ...Seg, MAX_COND, SYSTEMS, PT, isPower, isNumeric, parse, keyText, unitOf, loadSchemes, saveSchemes, cachedScheme, cacheScheme,
    isBroken, widthError, clone, nowHour, series, cachedSystem, cacheSystem
  };
})();
