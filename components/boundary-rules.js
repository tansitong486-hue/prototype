/*
 * 安全边界 · 边界规则（v3.1 需求 6）：创建、编辑两页共用，含规则列表、添加 / 编辑弹窗、选测点弹窗、预览弹窗和 v3.1 批注。
 * 用法：页面放 <div id="boundaryRulesMount" data-mode="create|edit"></div>，再引用本文件。
 * 变量、硬边界、基础软边界直接读本页三个边界表，不另存一份；编辑页带示例规则。
 * window.BoundaryRules.check()：保存整页前调用，返回第一处问题，没问题返回 ''。
 */
(function () {
  'use strict';
  const mount = document.getElementById('boundaryRulesMount');
  if (!mount) return;
  const MODE = mount.dataset.mode;
  const MAX_RULE = 20, MAX_SEG = 5, MAX_POINT = 5;
  const WEEK = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  const OPS = { '≥': (a, b) => a >= b, '>': (a, b) => a > b, '≤': (a, b) => a <= b, '<': (a, b) => a < b };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clone = x => JSON.parse(JSON.stringify(x));
  const num = v => (v == null || String(v).trim() === '' || String(v).trim() === '—' ? null : Number(v));
  const pad = n => String(n).padStart(2, '0');
  const toast = msg => window.showToast && window.showToast(msg);

  // ---------- 样式 ----------
  const css = document.createElement('style');
  css.textContent = `
    .toast { z-index: 100010; }   /* 弹窗里的校验提示要盖在弹窗上 */
    .br-bar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 12px; }
    .br-table { min-width: 0; }
    .br-table tbody td { white-space: normal; line-height: 1.7; }
    .br-table th:first-child, .br-table td:first-child { width: 44px; }
    .br-table .br-ops, .br-table td:nth-child(2) { white-space: nowrap; }
    .br-off td { color: var(--text-hint); }
    .br-link { color: var(--primary); cursor: pointer; font-size: 13px; margin-right: 10px; }
    .br-link:last-child { margin-right: 0; }
    .br-link.is-off { color: var(--text-hint); cursor: not-allowed; }
    .br-link.is-danger { color: var(--danger); }
    .br-switch { position: relative; width: 34px; height: 18px; border-radius: 9px; background: #CBD5E1; cursor: pointer; vertical-align: middle; transition: background .2s; }
    .br-switch::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .2s; }
    .br-switch[aria-checked="true"] { background: var(--primary); }
    .br-switch[aria-checked="true"]::after { left: 18px; }
    .br-empty { padding: 28px 0 !important; text-align: center; color: var(--text-hint); }
    .br-warn { margin-top: 12px; padding: 8px 12px; border: 1px solid #FDE68A; border-radius: var(--radius); background: #FFFBEB; color: #92400E; font-size: 12.5px; line-height: 1.8; }
    .br-modal { max-width: 860px; }
    .br-sub { margin: 20px 0 12px; padding-top: 16px; border-top: 1px solid var(--border-light); font-size: 14px; font-weight: 700; }
    .br-line { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 10px; font-size: 13px; }
    .br-line > .br-label { width: 64px; flex-shrink: 0; line-height: 32px; color: var(--text-secondary); }
    .br-line > div { flex: 1; min-width: 0; }
    .br-line .radio-group { min-height: 32px; flex-wrap: wrap; row-gap: 4px; }
    .br-inline { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 4px; font-size: 13px; }
    .br-inline + .br-inline { margin-top: 8px; }
    .br-input { height: 32px; padding: 0 8px; border: 1px solid var(--border); border-radius: 6px; background: #fff; font: inherit; font-size: 13px; color: var(--text-primary); outline: none; }
    .br-input:focus-visible { border-color: var(--primary); box-shadow: 0 0 0 2px rgba(30, 64, 175, .1); }
    .br-input.is-num { width: 92px; }
    .br-checks { display: flex; flex-wrap: wrap; gap: 6px 14px; }
    .br-checks label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; white-space: nowrap; }
    .br-checks input { width: 14px; height: 14px; accent-color: var(--primary); }
    .br-point { flex: 0 1 240px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 32px; }
    .br-unit { width: 36px; color: var(--text-secondary); }
    .br-limits { min-width: 0; }
    .br-limits tbody td { vertical-align: top; white-space: normal; }
    .br-limits .br-checks { margin-top: 8px; font-size: 12px; }
    .br-limits select { max-width: 260px; }
    .br-next { font-size: 12px; color: var(--text-secondary); }
    .br-pick { max-width: 960px; max-height: 90vh; }
    .twin-select { display: flex; height: 560px; max-height: calc(90vh - 170px); border: 1px solid #D9DDE1; border-radius: 8px; color: #001833; font-size: 14px; }
    .twin-tree { position: relative; flex: 1; display: flex; flex-direction: column; min-width: 0; }
    .twin-view { flex-shrink: 0; padding: 12px; border-bottom: 1px solid #D9DDE1; }
    .twin-view-label { display: block; margin-bottom: 8px; line-height: 20px; color: #405266; }
    .twin-view-select { width: 100%; height: 32px; padding: 0 12px; border: 1px solid #D9DDE1; border-radius: 6px; font-size: 14px; color: #001833; background: #fff; outline: none; }
    .twin-search { flex-shrink: 0; position: relative; padding: 12px 16px 16px; }
    .twin-search input { width: 100%; height: 32px; padding: 0 34px; border: 1px solid #D9DDE1; border-radius: 100px; font-size: 14px; color: #001833; outline: none; }
    .twin-search input::placeholder { color: #B3BAC2; }
    .twin-search svg { position: absolute; left: 29px; top: 21px; width: 14px; height: 14px; }
    .twin-rows { flex: 1; min-height: 0; overflow: auto; padding: 0 16px 12px; }
    .twin-row { display: flex; align-items: center; height: 32px; padding-right: 8px; border-radius: 6px; white-space: nowrap; cursor: pointer; }
    .twin-row:hover, .twin-row.is-active { background: #D9EBFF; }
    .twin-row.is-active .twin-name { color: #007AFF; }
    .twin-caret { width: 24px; height: 32px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; }
    .twin-caret::before { content: ""; border: 4px solid transparent; border-left: 6px solid #001833; border-right: 0; }
    .twin-caret.is-open::before { border: 4px solid transparent; border-top: 6px solid #001833; border-bottom: 0; }
    .twin-caret.is-leaf::before { display: none; }
    .twin-cb { width: 14px; height: 14px; flex-shrink: 0; margin-right: 8px; border: 1px solid #D9DDE1; border-radius: 2px; background: #fff; }
    .twin-cb.is-on { border-color: #007AFF; background: #007AFF url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12'%3E%3Cpath d='M2.5 6.2 5 8.6l4.5-5' fill='none' stroke='%23fff' stroke-width='1.6'/%3E%3C/svg%3E") center / 12px no-repeat; }
    .twin-icon { width: 14px; height: 14px; flex-shrink: 0; margin-right: 6px; color: #007AFF; fill: currentColor; }
    .twin-name { overflow: hidden; text-overflow: ellipsis; }
    .twin-list { flex: 0 0 280px; max-width: 40%; display: flex; flex-direction: column; min-width: 0; border-left: 1px solid #D9DDE1; }
    .twin-list-head { display: flex; align-items: center; justify-content: space-between; height: 48px; padding: 0 16px; }
    .twin-list-head a { color: #007AFF; cursor: pointer; }
    .twin-list-body { flex: 1; overflow: auto; padding: 0 8px 8px 12px; }
    .twin-item { display: flex; align-items: center; gap: 6px; height: 32px; color: #405266; }
    .twin-item-type { flex-shrink: 0; padding: 0 8px; border-radius: 4px; background: #D9DDE1; line-height: 20px; }
    .twin-item-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .twin-item i { width: 32px; text-align: center; font-style: normal; font-size: 18px; line-height: 1; cursor: pointer; }
    @media (max-width: 760px) {
      .twin-select { flex-direction: column; height: auto; max-height: none; }
      .twin-rows { max-height: 260px; }
      .twin-list { flex: none; max-width: none; border-left: none; border-top: 1px solid #D9DDE1; }
    }`;
  document.head.appendChild(css);

  // ---------- 本页边界表里的变量 ----------
  const system = () => document.querySelector('input[name="boundaryType"]:checked').value;
  const typeOf = name => name.replace(/^[一二三四五六七八九十]+号/, '').replace(/[#＃]?\d+$/, '');
  /** 同类设备的同一变量合并成一项：{ key, group, label, short, unit, int, objects: [{ name, hard, base }] } */
  function variables() {
    const cap = system() === 'water' ? 'Water' : 'Terminal', map = new Map();
    const add = (group, type, name, unit, int, obj) => {
      const key = type + '|' + name;
      if (!map.has(key)) map.set(key, { key, group, label: type ? `${type} · ${name}` : name, short: name, unit, int, objects: [] });
      map.get(key).objects.push(obj);
    };
    document.querySelectorAll(`#sectionDevice${cap} .range-item`).forEach(item => {
      if (item.style.display === 'none') return;
      const i = item.querySelectorAll('.range-input');
      add('设备数量', '', item.querySelector('.range-label').textContent.trim(), '', true, { name: '', hard: [null, null], base: [num(i[0].value), num(i[1].value)] });
    });
    [['Control', '模拟控制变量'], ['Output', '被控变量']].forEach(([sec, group]) => {
      let owner = '';
      document.querySelectorAll(`#section${sec}${cap} .data-table tbody tr`).forEach(tr => {
        if (tr.cells.length !== 7) return;
        const text = i => tr.cells[i].textContent.trim(), soft = i => num((tr.cells[i].querySelector('input') || {}).value);
        if (text(0)) owner = text(0);
        const obj = { name: owner, hard: [num(text(3)), num(text(6))], base: [soft(4), soft(5)] };
        if (!tr.dataset.gcId) { add(group, typeOf(owner), text(1), text(2), false, obj); return; }
        const m = text(1).match(/^(\d+号制冷单元)-(.+)$/);   // 群控设定点：各制冷单元的同名点合并
        add('群控设定点', m ? '制冷单元' : '群控系统', m ? m[2] : text(1), text(2), false, Object.assign(obj, { name: m ? m[1] : owner }));
      });
    });
    return [...map.values()];
  }
  const objectsOf = (limit, v) => v.objects.filter(o => limit.objs === 'all' || limit.objs.includes(o.name));

  // ---------- 选测点用的示例对象树 ----------
  const POINT = {
    'sys.wb': { obj: '冷水系统 A', name: '室外湿球温度', unit: '℃', now: 27.2 },
    'sys.db': { obj: '冷水系统 A', name: '室外干球温度', unit: '℃', now: 31.5 },
    'sys.cool': { obj: '冷水系统 A', name: '实时制冷量', unit: 'kW', now: 2860 },
    'sys.sup': { obj: '冷水系统 A', name: '冷冻水总管供水温度', unit: '℃', now: 9.6, own: '水冷冷水系统|冷冻水总管供水温度' },
    'sys.ret': { obj: '冷水系统 A', name: '冷冻水总管回水温度', unit: '℃', now: 14.8, own: '水冷冷水系统|冷冻水总管回水温度' },
    'sys.mode': { obj: '冷水系统 A', name: '系统运行模式', unit: '', state: true },
    'chiller.out': { obj: '一号冷水机组', name: '冷冻水出水温度', unit: '℃', now: 9.5, own: '冷水机组|冷冻水出水温度' },
    'room.it': { obj: '1F-IT机房101', name: 'IT功率', unit: 'kW', now: 186 },
    's1.t': { obj: '冷通道温湿度传感器1', name: '温度', unit: '℃', now: 24.1, own: '冷通道温湿度传感器|温度' },
    's1.h': { obj: '冷通道温湿度传感器1', name: '湿度', unit: '%RH', now: 48, own: '冷通道温湿度传感器|湿度' }
  };
  const pointText = k => `${POINT[k].obj} · ${POINT[k].name}`;
  const station = { id: 'st', name: '1号冷站', icon: 'proj', kids: [{ id: 'sys', name: '冷水系统 A', icon: 'home', points: ['sys.wb', 'sys.db', 'sys.cool', 'sys.sup', 'sys.ret', 'sys.mode'],
    kids: [{ id: 'unit', name: '制冷单元_1', icon: 'group', kids: [{ id: 'chiller', name: '一号冷水机组', icon: 'dev', points: ['chiller.out'] }] }] }] };
  const room = { id: 'room', name: '1F-IT机房101', icon: 'group', points: ['room.it'], kids: [{ id: 's1', name: '冷通道温湿度传感器1', icon: 'dev', points: ['s1.t', 's1.h'] }] };
  const VIEWS = { space: [station, room], capacity: [room], energy: [station, room] };
  const ICON = {
    home: '<path d="M8 1.6 1.4 7.2H3v6.6h3.7V10h2.6v3.8H13V7.2h1.6z"/>',
    proj: '<path d="M1.5 2.2h13v3.2h-13zM1.5 6.6h6v3h-6zM8.7 6.6h5.8v3H8.7zM1.5 10.8h13V14h-13z"/>',
    group: '<path d="M1.5 2.5h3.2v3H1.5zM6 2.5h8.5v3H6zM1.5 6.6h3.2v3H1.5zM6 6.6h8.5v3H6zM1.5 10.7h3.2v3H1.5zM6 10.7h8.5v3H6z"/>',
    dev: '<path d="M1.5 2.4h13v3.2h-13zM1.5 6.5h13v3.2h-13zM1.5 10.6h13v3.2h-13z"/>',
    wave: '<path d="M1 12.5c2.4 0 1.8-9 4-9s1.6 9 3.6 9 1.6-9 3.6-9 1.4 9 2.8 9" fill="none" stroke="currentColor" stroke-width="1.6"/>'
  };

  // ---------- 规则 ----------
  const ALL_TIME = () => ({ date: { mode: 'all', from: '', to: '' }, week: { mode: 'all', days: [] }, time: { mode: 'all', segs: [] } });
  const make = r => Object.assign({ name: '', on: true, points: [], hold: '30', limits: [] }, ALL_TIME(), r);
  const limit = (v, lo, hi, objs) => ({ v, objs: objs || 'all', lo, hi });
  const SUMMER = { mode: 'yearly', from: '05-01', to: '10-31' };
  const rules = {
    water: MODE !== 'edit' ? [] : [
      make({ name: '夏季夜间', date: clone(SUMMER), time: { mode: 'segs', segs: [['22:00', '06:00']] }, limits: [limit('冷水机组|冷冻水出水温度', '', '9')] }),
      make({ name: '夏季', date: clone(SUMMER), limits: [limit('冷水机组|冷冻水出水温度', '', '8')] }),
      make({ name: '湿热天气多开', points: [{ key: 'sys.wb', op: '≥', val: '26' }], limits: [limit('|制冷单元数量', '3', ''), limit('|冷却塔数量', '3', '')] }),
      make({ name: '元旦重保', on: false, date: { mode: 'range', from: '2026-12-31', to: '2027-01-03' }, limits: [limit('|制冷单元数量', '4', '')] })
    ],
    terminal: MODE !== 'edit' ? [] : [
      make({ name: '工作日白天', week: { mode: 'work', days: [] }, time: { mode: 'segs', segs: [['08:00', '20:00']] }, limits: [limit('冷通道温湿度传感器|温度', '', '24')] }),
      make({ name: 'IT 负荷高', points: [{ key: 'room.it', op: '≥', val: '200' }], limits: [limit('|空调开启数量', '2', '')] })
    ]
  };
  const list = () => rules[system()];

  // ---------- 时间判断 ----------
  const minutes = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const nextDay = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  function dayHit(r, d) {
    const { date, week } = r, w = (d.getDay() + 6) % 7;
    if (date.mode === 'yearly') {
      const x = ymd(d).slice(5);
      if (date.from <= date.to ? x < date.from || x > date.to : x < date.from && x > date.to) return false;
    }
    if (date.mode === 'range' && (ymd(d) < date.from || ymd(d) > date.to)) return false;
    if (week.mode === 'work') return w < 5;   // 演示按周一到周五；真实产品用法定工作日日历
    return week.mode !== 'custom' || week.days.includes(w);
  }
  /** d 为当天零点，m 为当天第几分钟；跨零点的时段按开始那天判断日期和每周 */
  function timeHit(r, d, m) {
    if (r.time.mode === 'all') return dayHit(r, d);
    return r.time.segs.some(s => {
      const a = minutes(s[0]), b = minutes(s[1]);
      return a < b ? m >= a && m < b && dayHit(r, d) : (m >= a && dayHit(r, d)) || (m < b && dayHit(r, nextDay(d, -1)));
    });
  }
  /** 两条规则的时间条件有没有交集：逐天看零点和各时段的开始 */
  function timeCross(x, y) {
    const [a, b] = [x, y].map(r => (r.week.mode === 'work' ? Object.assign({}, r, { week: { mode: 'all', days: [] } }) : r));   // 法定工作日有调休，可能落在任意一天
    const marks = [0].concat(...[a, b].map(r => (r.time.mode === 'all' ? [] : r.time.segs.map(s => minutes(s[0])))));
    const start = [new Date(2026, 0, 1)].concat([a, b].filter(r => r.date.mode === 'range').map(r => new Date(r.date.from + 'T00:00')));
    return start.some(s => { for (let i = 0; i < 732; i++) { const d = nextDay(s, i); if (marks.some(m => timeHit(a, d, m) && timeHit(b, d, m))) return true; } return false; });
  }

  // ---------- 文案 ----------
  const num2 = v => (v == null ? '' : String(v));
  function rangeText(lo, hi, unit) {
    const u = unit ? '\u00a0' + unit : '';
    if (lo != null && hi != null) return `${lo}～${hi}${u}`;
    return hi != null ? `上限\u00a0${hi}${u}` : lo != null ? `下限\u00a0${lo}${u}` : '—';
  }
  function condText(r) {
    const out = [];
    if (r.date.mode === 'yearly') out.push(`每年 ${r.date.from}～${r.date.to}`);
    if (r.date.mode === 'range') out.push(`${r.date.from}～${r.date.to}`);
    if (r.week.mode === 'work') out.push('法定工作日');
    if (r.week.mode === 'custom') out.push(r.week.days.map(i => WEEK[i]).join('、'));
    if (r.time.mode === 'segs') out.push(r.time.segs.map(s => `${s[0]}～${s[1] < s[0] ? '次日 ' : ''}${s[1]}`).join('、'));
    r.points.forEach(p => out.push(`${pointText(p.key)}\u00a0${p.op}\u00a0${p.val}\u00a0${POINT[p.key].unit}`));
    return out.join('；') + (r.points.length && Number(r.hold) ? `，持续\u00a0${r.hold}\u00a0分钟` : '');
  }
  function limitText(l, vars) {
    const v = vars.find(x => x.key === l.v);
    return v ? `${v.label}${l.objs === 'all' ? '' : `（${l.objs.join('、')}）`}：${rangeText(num(l.lo), num(l.hi), v.unit)}` : '';
  }

  // ---------- 校验 ----------
  /** 规则值加上空侧的基础软边界，逐台检查 硬下 ≤ 软下 ≤ 软上 ≤ 硬上 */
  function limitError(r, vars) {
    for (const l of r.limits) {
      const v = vars.find(x => x.key === l.v);
      if (!v) continue;
      for (const o of objectsOf(l, v)) {
        const lo = num(l.lo) != null ? num(l.lo) : o.base[0], hi = num(l.hi) != null ? num(l.hi) : o.base[1], [hl, hh] = o.hard;
        const bad = (a, b) => a != null && b != null && a > b;
        if (bad(hl, lo) || bad(lo, hi) || bad(hi, hh) || bad(lo, hh) || bad(hl, hi)) {
          const hard = hl == null && hh == null ? '' : `，硬边界 ${rangeText(hl, hh, v.unit)}`;
          return `「${v.label}」超出硬边界，或下限高于上限；${o.name ? `「${o.name}」` : ''}当前为 ${rangeText(lo, hi, v.unit)}${hard}`;
        }
      }
    }
    return '';
  }
  function ruleError(r, vars, others) {
    if (!r.name.trim()) return '请填写规则名称';
    if (others.some(x => x.name === r.name.trim())) return '规则名称已存在';
    if (r.date.mode === 'all' && r.week.mode === 'all' && r.time.mode === 'all' && !r.points.length) return '请设置时间条件或测点条件';
    if (r.date.mode !== 'all' && (!r.date.from || !r.date.to)) return '请填写日期';
    if (r.date.mode === 'range' && r.date.to < r.date.from) return '结束日期不能早于开始日期';
    if (r.week.mode === 'custom' && !r.week.days.length) return '请选择每周哪几天';
    if (r.time.mode === 'segs') {
      const segs = r.time.segs, inside = (s, m) => { const a = minutes(s[0]), b = minutes(s[1]); return a < b ? m >= a && m < b : m >= a || m < b; };
      for (let i = 0; i < segs.length; i++) {
        if (!segs[i][0] || !segs[i][1]) return `请填写第 ${i + 1} 个时段`;
        if (segs[i][0] === segs[i][1]) return `第 ${i + 1} 个时段的开始和结束不能相同`;
        for (let j = 0; j < i; j++) if (inside(segs[i], minutes(segs[j][0])) || inside(segs[j], minutes(segs[i][0]))) return `第 ${j + 1} 个时段与第 ${i + 1} 个时段重叠`;
      }
    }
    for (let i = 0; i < r.points.length; i++) if (!/^-?\d+(\.\d{1,2})?$/.test(r.points[i].val.trim())) return `请填写第 ${i + 1} 个测点条件的数值，最多 2 位小数`;
    if (r.points.length && !(/^\d+$/.test(r.hold) && Number(r.hold) <= 1440)) return '持续时间须为 0～1440 的整数';
    if (!r.limits.length) return '请添加要调整的边界';
    const seen = {};
    for (const l of r.limits) {
      const v = vars.find(x => x.key === l.v);
      if (!v) return '请选择要调整的变量';
      if (l.objs !== 'all' && !l.objs.length) return `请选择「${v.label}」的适用对象`;
      if (num(l.lo) == null && num(l.hi) == null) return `「${v.label}」至少填一侧`;
      if ([l.lo, l.hi].some(x => x.trim() !== '' && !(v.int ? /^\d+$/ : /^-?\d+(\.\d+)?$/).test(x.trim()))) return `「${v.label}」须填${v.int ? '不小于 0 的整数' : '数值'}`;
      for (const o of objectsOf(l, v)) {
        const k = v.key + '#' + o.name;
        if (seen[k]) return `「${v.label}」重复添加${o.name ? `了「${o.name}」` : ''}`;
        seen[k] = true;
      }
    }
    return limitError(r, vars);
  }
  function overlaps(vars) {
    const on = list().filter(r => r.on), out = [];
    on.forEach((a, i) => on.slice(i + 1).forEach(b => {
      const same = vars.filter(v => {
        const of = r => r.limits.filter(l => l.v === v.key).flatMap(l => objectsOf(l, v).map(o => o.name));
        return of(a).some(n => of(b).includes(n));
      });
      if (same.length && timeCross(a, b)) out.push(`「${a.name}」和「${b.name}」可能同时生效，${same.map(v => `「${v.short}」`).join('、')}以排在前面的「${a.name}」为准`);
    }));
    return out;
  }

  // ---------- 批注 ----------
  const anno = (kind, tag, body) => `<div class="anno anno-${kind}" data-version="v3.1"><span class="anno-tag">${tag}</span><span class="anno-version">v3.1</span><span class="anno-source">需求文档 · 《安全边界按条件生效需求文档》</span><div class="anno-body">${body}</div></div>`;

  // ---------- 页面骨架 ----------
  mount.innerHTML = `
    <section class="section-card" id="sectionRules">
      <div class="section-head" onclick="toggleSection('sectionRules')">
        <div class="section-head-left"><span class="section-bar"></span><span class="section-title">边界规则</span></div>
        <span class="collapse-icon">▲</span>
      </div>
      <div class="section-body">
        ${anno('ux', '交互说明', `<p><b>关联模块：</b>边界规则</p><ul>
          <li>满足条件时，用规则里的值代替上方对应的软边界；没有规则命中时用上方的软边界。硬边界不受影响。</li>
          <li>多条规则同时命中、调整了同一个变量时，排在前面的生效。用「上移」「下移」改顺序，新规则排在最后，最多 20 条。</li>
          <li>两条启用的规则可能同时生效、又调整了同一对象的同一变量时，表格下方提示以哪条为准，不拦保存。时间没有交集的不提示。</li>
          <li>「删除」直接从列表移除，点页面底部「保存」后才真正生效；「复制」在最后生成一条停用的副本。</li>
          <li>切换安全边界类型或对象时清空规则并提示。</li>
          <li>从列表「查看」或寻优页的「安全边界」进来时，规则列表只读，可以预览。</li>
          <li>点页面「保存」时，按当前的软边界把全部规则再检查一遍，不通过时提示规则名称和原因。</li></ul>`)}
        <div class="br-bar">
          <button type="button" class="btn btn-ghost" id="brPreviewBtn">预览生效边界</button>
          <button type="button" class="btn btn-primary" id="brAddBtn">+ 添加规则</button>
        </div>
        <div class="table-wrap"><table class="data-table br-table">
          <thead><tr><th>顺序</th><th>规则名称</th><th>生效条件</th><th>调整的边界</th><th>启用</th><th>操作</th></tr></thead>
          <tbody id="brRows"></tbody>
        </table></div>
        <div class="br-warn hidden" id="brWarn"></div>
      </div>
    </section>`;
  const modals = document.createElement('div');
  modals.innerHTML = `
    <div class="modal-backdrop" id="brEditModal"><div class="modal br-modal" role="dialog" aria-modal="true" aria-labelledby="brEditTitle">
      <div class="modal-head"><span class="modal-title" id="brEditTitle"></span><button type="button" class="modal-close" data-br-close="brEditModal" aria-label="关闭">×</button></div>
      <div class="modal-body">
        ${anno('field', '字段说明', `<p><b>关联模块：</b>添加 / 编辑规则弹窗</p><table class="anno-table"><thead><tr><th>字段</th><th>必填</th><th>规则</th></tr></thead><tbody>
          <tr><td>规则名称</td><td>是</td><td>最多 20 字，本安全边界内不重复</td></tr>
          <tr><td>日期</td><td>是</td><td>全年 / 每年（月日，可跨年）/ 指定日期，含首尾两天</td></tr>
          <tr><td>每周</td><td>是</td><td>每天 / 法定工作日 / 自定义（至少一天）</td></tr>
          <tr><td>时间</td><td>是</td><td>全天 / 指定时段，最多 5 段，不能重叠；结束早于开始表示到次日，日期和每周按开始那天判断；结束填 00:00 表示到当天 24:00</td></tr>
          <tr><td>测点条件</td><td>否</td><td>最多 5 个，全部满足才命中</td></tr>
          <tr><td>持续时间</td><td>有测点时</td><td>0～1440 的整数，缺省 30 分钟；全部测点条件同时满足、连续满这个时间才生效，不再同时满足、连续满这个时间才退出</td></tr>
          <tr><td>要调整的边界</td><td>是</td><td>至少一行，上下限至少填一侧；空着的一侧沿用基础软边界，框内提示基础值</td></tr></tbody></table>`)}
        ${anno('ux', '交互说明', `<p><b>关联模块：</b>添加 / 编辑规则弹窗</p><ul>
          <li>时间条件和测点条件至少设置一个；日期、每周、时间、各测点都满足才命中。</li>
          <li>变量按设备数量、模拟控制变量、群控设定点、被控变量分组，同类设备合并成一项，要给不同设备填不同的值就加多行；冷冻泵、冷却泵数量跟随制冷单元，不列出。</li>
          <li>适用对象缺省「全部」，以后新增的同类设备也适用；选「部分」时勾选具体设备。系统级变量不显示适用对象。</li>
          <li>确定时从上到下检查，提示第一处问题，弹窗不关。</li></ul>`)}
        <div class="form-group"><label class="field-label" for="brName">规则名称<span class="required">*</span></label><input class="field-control" id="brName" maxlength="20" placeholder="请输入"></div>
        <div class="br-sub">时间条件</div>
        <div id="brTime"></div>
        <div class="br-sub">测点条件</div>
        <div id="brPoints"></div>
        <div class="br-sub">要调整的边界</div>
        <div class="table-wrap"><table class="data-table br-limits"><thead><tr><th>变量</th><th>适用对象</th><th>软边界下限</th><th>软边界上限</th><th>单位</th><th></th></tr></thead><tbody id="brLimits"></tbody></table></div>
        <div class="br-inline" style="margin-top:10px;"><span class="br-link" data-act="addLimit">+ 添加边界</span></div>
      </div>
      <div class="modal-foot"><button type="button" class="btn btn-ghost" data-br-close="brEditModal">取消</button><button type="button" class="btn btn-primary" id="brEditOk">确定</button></div>
    </div></div>
    <div class="modal-backdrop" id="brPickModal"><div class="modal br-pick" role="dialog" aria-modal="true" aria-labelledby="brPickTitle">
      <div class="modal-head"><span class="modal-title" id="brPickTitle">添加测点条件</span><button type="button" class="modal-close" data-br-close="brPickModal" aria-label="关闭">×</button></div>
      <div class="modal-body">
        ${anno('ux', '交互说明', `<p><b>关联模块：</b>选测点弹窗</p><ul>
          <li>直接用报表「参数查询 → 测点选择 → 按实例添加」的组件，打开时默认能效视图。</li>
          <li>要选 AI 调不了的量：本安全边界所属的冷水系统 / 机房及其设备上，只能选室外温湿度、制冷量、IT 功率；其他对象上的数值测点都能选。</li>
          <li>确定时检查，不通过就提示、弹窗不关：没勾「请选择数据项」；「测点条件最多 5 个，还能添加 N 个」；「「X」不是数值测点，不能做条件」；选了不能选的测点「「X」由 AI 调节或受 AI 影响，不能做条件」。</li></ul>`)}
        <div class="twin-select">
          <div class="twin-tree">
            <div class="twin-view"><label class="twin-view-label" for="brPickView">视图</label><select class="twin-view-select" id="brPickView"><option value="space">空间视图</option><option value="capacity">容量视图</option><option value="energy">能效视图</option></select></div>
            <div class="twin-search"><svg viewBox="0 0 16 16" fill="none" stroke="#405266" stroke-width="1.4"><circle cx="7" cy="7" r="5"/><path d="m11 11 3.5 3.5"/></svg><input placeholder="请输入关键字搜索" aria-label="搜索监控对象"></div>
            <div class="twin-rows" id="brPickTree"></div>
          </div>
          <div class="twin-list"><div class="twin-list-head"><span>已选择（<span id="brPickedCount">0</span>）</span><a id="brPickClear">清除全部</a></div><div class="twin-list-body" id="brPickedList"></div></div>
        </div>
      </div>
      <div class="modal-foot"><button type="button" class="btn btn-ghost" data-br-close="brPickModal">取消</button><button type="button" class="btn btn-primary" id="brPickOk">确定</button></div>
    </div></div>
    <div class="modal-backdrop" id="brPreviewModal"><div class="modal br-modal" role="dialog" aria-modal="true" aria-labelledby="brPreviewTitle">
      <div class="modal-head"><span class="modal-title" id="brPreviewTitle">预览生效边界</span><button type="button" class="modal-close" data-br-close="brPreviewModal" aria-label="关闭">×</button></div>
      <div class="modal-body">
        ${anno('ux', '交互说明', `<p><b>关联模块：</b>预览生效边界弹窗</p><ul>
          <li>时刻缺省为现在；启用的规则用到测点时，列出这些测点，预填当前值，可改。改完立即刷新结果。</li>
          <li>只列启用的规则调整到的变量。同类设备结果相同的合并成「全部」，不同的分行。</li>
          <li>「来源」写规则名称，没有规则命中的写「基础软边界」，上下限来源不同时分别写。没填软边界的显示「—」。</li>
          <li>按填的测点值直接判断，不看持续时间。</li></ul>`)}
        <div class="br-line"><span class="br-label">时刻</span><div><input type="datetime-local" class="br-input" id="brAt" aria-label="时刻"></div></div>
        <div id="brAtPoints"></div>
        <div class="table-wrap" style="margin-top:14px;"><table class="data-table br-limits"><thead><tr><th>变量</th><th>适用对象</th><th>软边界下限</th><th>软边界上限</th><th>单位</th><th>来源</th></tr></thead><tbody id="brEffective"></tbody></table></div>
      </div>
      <div class="modal-foot"><button type="button" class="btn btn-ghost" data-br-close="brPreviewModal">关闭</button></div>
    </div></div>`;
  while (modals.firstElementChild) document.body.appendChild(modals.firstElementChild);
  const show = (id, on) => $(id).classList.toggle('show', on !== false);
  document.querySelectorAll('[data-br-close]').forEach(b => b.addEventListener('click', () => show(b.dataset.brClose, false)));

  // ---------- 规则列表 ----------
  function render() {
    const vars = variables(), rs = list();
    $('brRows').innerHTML = rs.map((r, i) => `<tr class="${r.on ? '' : 'br-off'}" data-i="${i}">
      <td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(condText(r))}</td><td>${r.limits.map(l => esc(limitText(l, vars))).join('<br>')}</td>
      <td><button type="button" class="br-switch" role="switch" aria-checked="${r.on}" aria-label="启用${esc(r.name)}" data-act="toggle"></button></td>
      <td class="br-ops"><span class="br-link${i ? '' : ' is-off'}" data-act="up">上移</span><span class="br-link${i < rs.length - 1 ? '' : ' is-off'}" data-act="down">下移</span><br><span class="br-link" data-act="edit">编辑</span><span class="br-link" data-act="copy">复制</span><span class="br-link is-danger" data-act="del">删除</span></td>
    </tr>`).join('') || '<tr><td colspan="6" class="br-empty">暂无规则，全年使用上方的软边界</td></tr>';
    const warn = overlaps(vars);
    $('brWarn').classList.toggle('hidden', !warn.length);
    $('brWarn').innerHTML = warn.map(esc).join('<br>');
    $('brPreviewBtn').disabled = !rs.some(r => r.on);
  }
  const canAdd = () => { if (list().length < MAX_RULE) return true; toast(`边界规则最多 ${MAX_RULE} 条`); return false; };
  $('brRows').addEventListener('click', e => {
    const act = e.target.dataset.act, rs = list();
    if (!act || e.target.classList.contains('is-off')) return;
    const i = Number(e.target.closest('tr').dataset.i);
    if (act === 'edit') { openEdit(i); return; }
    if (act === 'toggle') rs[i].on = !rs[i].on;
    if (act === 'up') rs.splice(i - 1, 0, rs.splice(i, 1)[0]);
    if (act === 'down') rs.splice(i + 1, 0, rs.splice(i, 1)[0]);
    if (act === 'del') rs.splice(i, 1);
    if (act === 'copy') {
      if (!canAdd()) return;
      let n = 1, name;
      do { name = rs[i].name.slice(0, 15) + '-副本' + (n > 1 ? n : ''); n++; } while (rs.some(r => r.name === name));
      rs.push(Object.assign(clone(rs[i]), { name, on: false }));
    }
    render();
  });

  // ---------- 添加 / 编辑规则 ----------
  let draft = null, editing = -1;
  const radios = (name, value, options) => `<div class="radio-group">${options.map(([v, t]) => `<label><input type="radio" name="${name}" value="${v}"${v === value ? ' checked' : ''}>${t}</label>`).join('')}</div>`;
  function openEdit(i) {
    if (i < 0 && !canAdd()) return;
    editing = i;
    draft = i < 0 ? make({ limits: [limit('', '', '')] }) : clone(list()[i]);
    $('brEditTitle').textContent = i < 0 ? '添加规则' : '编辑规则';
    $('brName').value = draft.name;
    renderTime(); renderPoints(); renderLimits();
    show('brEditModal');
    $('brEditModal').querySelector('.modal-body').scrollTop = 0;
  }
  function monthDay(k) {
    const [m, d] = (draft.date[k] || '-').split('-'), last = m ? new Date(2024, Number(m), 0).getDate() : 31;
    const opts = (n, cur, t) => `<option value="">${t}</option>` + Array.from({ length: n }, (_, i) => pad(i + 1)).map(x => `<option value="${x}"${x === cur ? ' selected' : ''}>${Number(x)} ${t}</option>`).join('');
    return `<select class="br-input" data-md="${k}" data-p="0" aria-label="${k === 'from' ? '开始' : '结束'}月">${opts(12, m, '月')}</select><select class="br-input" data-md="${k}" data-p="1" aria-label="${k === 'from' ? '开始' : '结束'}日">${opts(last, d, '日')}</select>`;
  }
  function renderTime() {
    const { date, week, time } = draft;
    $('brTime').innerHTML = `
      <div class="br-line"><span class="br-label">日期</span><div>${radios('brDate', date.mode, [['all', '全年'], ['yearly', '每年'], ['range', '指定日期']])}
        ${date.mode === 'yearly' ? `<div class="br-inline">${monthDay('from')}<span>至</span>${monthDay('to')}${date.from && date.to && date.to < date.from ? '<span class="br-next">跨年，到次年</span>' : ''}</div>` : ''}
        ${date.mode === 'range' ? `<div class="br-inline"><input type="date" class="br-input" data-d="from" value="${date.from}" aria-label="开始日期"><span>至</span><input type="date" class="br-input" data-d="to" value="${date.to}" aria-label="结束日期"></div>` : ''}</div></div>
      <div class="br-line"><span class="br-label">每周</span><div>${radios('brWeek', week.mode, [['all', '每天'], ['work', '法定工作日'], ['custom', '自定义']])}
        ${week.mode === 'custom' ? `<div class="br-inline br-checks">${WEEK.map((t, i) => `<label><input type="checkbox" data-w="${i}"${week.days.includes(i) ? ' checked' : ''}>${t}</label>`).join('')}</div>` : ''}</div></div>
      <div class="br-line"><span class="br-label">时间</span><div>${radios('brClock', time.mode, [['all', '全天'], ['segs', '指定时段']])}
        ${time.mode === 'segs' ? time.segs.map((s, i) => `<div class="br-inline"><input type="time" class="br-input" data-s="${i}" data-p="0" value="${s[0]}" aria-label="第 ${i + 1} 段开始"><span>至</span><input type="time" class="br-input" data-s="${i}" data-p="1" value="${s[1]}" aria-label="第 ${i + 1} 段结束">${s[0] && s[1] && s[1] < s[0] ? '<span class="br-next">次日</span>' : ''}${time.segs.length > 1 ? `<span class="br-link is-danger" data-act="delSeg" data-i="${i}">删除</span>` : ''}${i === time.segs.length - 1 && i < MAX_SEG - 1 ? '<span class="br-link" data-act="addSeg">新增</span>' : ''}</div>`).join('') : ''}</div></div>`;
  }
  $('brTime').addEventListener('change', e => {
    const t = e.target, { date, week, time } = draft;
    if (t.name === 'brDate') Object.assign(date, { mode: t.value, from: '', to: '' });
    else if (t.name === 'brWeek') week.mode = t.value;
    else if (t.name === 'brClock') { time.mode = t.value; if (t.value === 'segs' && !time.segs.length) time.segs = [['', '']]; }
    else if (t.dataset.d) date[t.dataset.d] = t.value;
    else if (t.dataset.w) { const i = Number(t.dataset.w); week.days = t.checked ? week.days.concat(i).sort() : week.days.filter(x => x !== i); return; }
    else if (t.dataset.s) time.segs[t.dataset.s][t.dataset.p] = t.value;
    else if (t.dataset.md) {
      const box = [...$('brTime').querySelectorAll(`[data-md="${t.dataset.md}"]`)].map(x => x.value);
      if (box[0] && box[1]) box[1] = pad(Math.min(Number(box[1]), new Date(2024, Number(box[0]), 0).getDate()));   // 换到小月时收到月底
      date[t.dataset.md] = box[0] && box[1] ? box.join('-') : '';
      if (!date[t.dataset.md]) return;
    }
    renderTime();
  });
  function renderPoints() {
    $('brPoints').innerHTML = draft.points.map((p, i) => `<div class="br-inline"><span class="br-point" title="${esc(pointText(p.key))}">${esc(pointText(p.key))}</span>
        <select class="br-input" data-op="${i}" aria-label="比较符">${Object.keys(OPS).map(o => `<option${o === p.op ? ' selected' : ''}>${o}</option>`).join('')}</select>
        <input class="br-input is-num" data-val="${i}" value="${esc(p.val)}" inputmode="decimal" aria-label="数值"><span class="br-unit">${POINT[p.key].unit}</span>
        <span class="br-link is-danger" data-act="delPoint" data-i="${i}">删除</span></div>`).join('')
      + (draft.points.length ? `<div class="br-inline"><span>以上全部满足，持续</span><input class="br-input is-num" id="brHold" value="${esc(draft.hold)}" inputmode="numeric" aria-label="持续时间"><span>分钟后生效；不满足也要持续这么久才退出</span></div>` : '')
      + (draft.points.length < MAX_POINT ? '<div class="br-inline"><span class="br-link" data-act="addPoint">+ 添加测点条件</span></div>' : '');
  }
  $('brPoints').addEventListener('input', e => {
    const t = e.target;
    if (t.id === 'brHold') draft.hold = t.value.trim();
    if (t.dataset.val) draft.points[t.dataset.val].val = t.value;
    if (t.dataset.op) draft.points[t.dataset.op].op = t.value;
  });
  function renderLimits() {
    const vars = variables(), groups = [...new Set(vars.map(v => v.group))];
    $('brLimits').innerHTML = draft.limits.map((l, i) => {
      const v = vars.find(x => x.key === l.v), many = v && v.objects.length > 1;
      const hint = side => {
        if (!v) return '';
        const base = [...new Set(objectsOf(l, v).map(o => num2(o.base[side])))];
        return base.length === 1 ? (base[0] === '' ? '基础未填' : '基础 ' + base[0]) : base.length ? '基础值' : '';
      };
      return `<tr><td><select class="br-input" data-v="${i}" aria-label="变量"><option value="">请选择</option>${groups.map(g => `<optgroup label="${g}">${vars.filter(x => x.group === g).map(x => `<option value="${esc(x.key)}"${x.key === l.v ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>`).join('')}</select></td>
        <td>${many ? `<select class="br-input" data-scope="${i}" aria-label="适用对象"><option value="all">全部</option><option value="part"${l.objs === 'all' ? '' : ' selected'}>部分</option></select>${l.objs === 'all' ? '' : `<div class="br-checks">${v.objects.map(o => `<label><input type="checkbox" data-obj="${i}" value="${esc(o.name)}"${l.objs.includes(o.name) ? ' checked' : ''}>${esc(o.name)}</label>`).join('')}</div>`}` : ''}</td>
        <td><input class="table-input" data-lo="${i}" value="${esc(l.lo)}" placeholder="${hint(0)}" inputmode="decimal" aria-label="软边界下限"></td>
        <td><input class="table-input" data-hi="${i}" value="${esc(l.hi)}" placeholder="${hint(1)}" inputmode="decimal" aria-label="软边界上限"></td>
        <td>${v ? esc(v.unit) : ''}</td>
        <td>${draft.limits.length > 1 ? `<span class="br-link is-danger" data-act="delLimit" data-i="${i}">删除</span>` : ''}</td></tr>`;
    }).join('');
  }
  $('brLimits').addEventListener('input', e => {
    const d = e.target.dataset;
    if (d.lo) draft.limits[d.lo].lo = e.target.value;
    if (d.hi) draft.limits[d.hi].hi = e.target.value;
  });
  $('brLimits').addEventListener('change', e => {
    const d = e.target.dataset;
    if (d.v) draft.limits[d.v] = limit(e.target.value, '', '');
    else if (d.scope) draft.limits[d.scope].objs = e.target.value === 'all' ? 'all' : [];
    else if (d.obj) { const l = draft.limits[d.obj]; l.objs = e.target.checked ? l.objs.concat(e.target.value) : l.objs.filter(x => x !== e.target.value); }
    else return;
    renderLimits();
  });
  $('brEditModal').addEventListener('click', e => {
    const { act, i } = e.target.dataset;
    if (act === 'addSeg') { draft.time.segs.push(['', '']); renderTime(); }
    if (act === 'delSeg') { draft.time.segs.splice(i, 1); renderTime(); }
    if (act === 'delPoint') { draft.points.splice(i, 1); renderPoints(); }
    if (act === 'addPoint') openPick();
    if (act === 'addLimit') { draft.limits.push(limit('', '', '')); renderLimits(); }
    if (act === 'delLimit') { draft.limits.splice(i, 1); renderLimits(); }
  });
  $('brAddBtn').addEventListener('click', () => openEdit(-1));
  $('brEditOk').addEventListener('click', () => {
    draft.name = $('brName').value.trim();
    const err = ruleError(draft, variables(), list().filter((_, i) => i !== editing));
    if (err) { toast(err); return; }
    if (draft.time.mode === 'all') draft.time.segs = [];
    if (draft.week.mode !== 'custom') draft.week.days = [];
    if (editing < 0) list().push(draft); else list()[editing] = draft;
    show('brEditModal', false);
    render();
  });

  // ---------- 选测点 ----------
  let pick = null;
  function openPick() {
    pick = { view: 'energy', open: ['root', 'st', 'sys', 'room'], active: 'root', keys: [] };
    $('brPickView').value = pick.view;
    renderPick();
    show('brPickModal');
  }
  function renderPick() {
    const rows = [];
    const walk = (n, level) => {
      const kids = (n.kids || []).concat((n.points || []).map(k => ({ id: k, key: k, name: POINT[k].name, icon: 'wave' }))), opened = pick.open.includes(n.id);
      rows.push(`<div class="twin-row${n.id === pick.active ? ' is-active' : ''}" data-id="${n.id}" style="padding-left:${8 + level * 16}px"><span class="twin-caret${kids.length ? '' : ' is-leaf'}${opened ? ' is-open' : ''}"></span>${n.key ? `<span class="twin-cb${pick.keys.includes(n.key) ? ' is-on' : ''}"></span>` : ''}<svg class="twin-icon" viewBox="0 0 16 16">${ICON[n.icon]}</svg><span class="twin-name">${n.name}</span></div>`);
      if (opened) kids.forEach(k => walk(k, level + 1));
    };
    walk({ id: 'root', name: '示例园区', icon: 'home', kids: VIEWS[pick.view] }, 0);
    $('brPickTree').innerHTML = rows.join('');
    $('brPickedCount').textContent = pick.keys.length;
    $('brPickedList').innerHTML = pick.keys.map(k => `<div class="twin-item"><span class="twin-item-type">测点</span><span class="twin-item-name">${POINT[k].name}</span><i data-drop="${k}">×</i></div>`).join('');
  }
  $('brPickTree').addEventListener('click', e => {
    const row = e.target.closest('.twin-row');
    if (!row) return;
    const id = row.dataset.id, flip = a => (a.includes(id) ? a.filter(x => x !== id) : a.concat(id));
    if (e.target.classList.contains('twin-caret')) pick.open = flip(pick.open);
    else if (e.target.classList.contains('twin-cb')) pick.keys = flip(pick.keys);
    else pick.active = id;
    renderPick();
  });
  $('brPickView').addEventListener('change', () => { pick.view = $('brPickView').value; renderPick(); });
  $('brPickModal').querySelector('.twin-search input').addEventListener('keydown', e => {   // 回车定位到第一个匹配的对象
    const word = e.target.value.trim();
    if (e.key !== 'Enter' || !word) return;
    const find = (n, path) => (n.name.includes(word) ? path.concat(n.id) : (n.kids || []).map(k => find(k, path.concat(n.id))).find(Boolean));
    const path = VIEWS[pick.view].map(n => find(n, ['root'])).find(Boolean);
    if (!path) { toast('没有找到匹配的监控对象'); return; }
    pick.open = [...new Set(pick.open.concat(path))]; pick.active = path[path.length - 1];
    renderPick();
  });
  $('brPickClear').addEventListener('click', () => { pick.keys = []; renderPick(); });
  $('brPickedList').addEventListener('click', e => { if (e.target.dataset.drop) { pick.keys = pick.keys.filter(k => k !== e.target.dataset.drop); renderPick(); } });
  $('brPickOk').addEventListener('click', () => {
    const left = MAX_POINT - draft.points.length, vars = variables();
    const state = pick.keys.find(k => POINT[k].state), own = pick.keys.find(k => vars.some(v => v.key === POINT[k].own));
    const err = !pick.keys.length ? '请选择数据项' : pick.keys.length > left ? `测点条件最多 ${MAX_POINT} 个，还能添加 ${left} 个`
      : state ? `「${POINT[state].name}」不是数值测点，不能做条件` : own ? `「${POINT[own].name}」由 AI 调节或受 AI 影响，不能做条件` : '';
    if (err) { toast(err); return; }
    draft.points = draft.points.concat(pick.keys.map(key => ({ key, op: '≥', val: '' })));
    show('brPickModal', false);
    renderPoints();
  });

  // ---------- 预览 ----------
  const values = {};
  $('brPreviewBtn').addEventListener('click', () => {
    const now = new Date();
    $('brAt').value = `${ymd(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const keys = [...new Set(list().filter(r => r.on).flatMap(r => r.points.map(p => p.key)))];
    $('brAtPoints').innerHTML = keys.map(k => { values[k] = POINT[k].now; return `<div class="br-line"><span class="br-label">测点值</span><div class="br-inline" style="margin-top:0;"><span class="br-point">${esc(pointText(k))}</span><input class="br-input is-num" data-k="${k}" value="${POINT[k].now}" inputmode="decimal" aria-label="${esc(pointText(k))}"><span class="br-unit">${POINT[k].unit}</span></div></div>`; }).join('');
    renderEffective();
    show('brPreviewModal');
  });
  /** 某时刻命中的规则，按列表顺序 */
  function hits(at) {
    const d = nextDay(at, 0), m = at.getHours() * 60 + at.getMinutes();
    return list().filter(r => r.on && timeHit(r, d, m) && r.points.every(p => num(values[p.key]) != null && OPS[p.op](num(values[p.key]), Number(p.val))));
  }
  function renderEffective() {
    const at = new Date($('brAt').value), vars = variables();
    if (isNaN(at)) { $('brEffective').innerHTML = '<tr><td colspan="6" class="br-empty">请选择时刻</td></tr>'; return; }
    const on = hits(at), used = list().filter(r => r.on).flatMap(r => r.limits);
    $('brEffective').innerHTML = vars.filter(v => used.some(l => l.v === v.key)).map(v => {
      const groups = new Map();
      v.objects.forEach(o => {
        const r = on.find(x => x.limits.some(l => l.v === v.key && objectsOf(l, v).includes(o)));
        const l = r && r.limits.find(x => x.v === v.key && objectsOf(x, v).includes(o));
        const lo = l && num(l.lo) != null ? num(l.lo) : o.base[0], hi = l && num(l.hi) != null ? num(l.hi) : o.base[1];
        const from = side => (l && num(l[side]) != null ? r.name : '基础软边界');
        const src = lo == null ? from('hi') : hi == null || from('lo') === from('hi') ? from('lo') : `下限：${from('lo')}；上限：${from('hi')}`;
        const k = JSON.stringify([lo, hi, src]);
        groups.set(k, (groups.get(k) || []).concat(o.name));
      });
      return [...groups].map(([k, names], i) => {
        const [lo, hi, from] = JSON.parse(k), cell = x => (x == null ? '—' : x);
        return `<tr><td>${i ? '' : esc(v.label)}</td><td>${v.objects.length < 2 ? '' : groups.size < 2 ? '全部' : names.map(esc).join('、')}</td><td>${cell(lo)}</td><td>${cell(hi)}</td><td>${esc(v.unit)}</td><td>${esc(from)}</td></tr>`;
      }).join('');
    }).join('');
  }
  $('brPreviewModal').addEventListener('input', e => { if (e.target.dataset.k) values[e.target.dataset.k] = e.target.value; renderEffective(); });

  // ---------- 与页面其他部分联动 ----------
  if (MODE === 'create') {
    document.querySelectorAll('input[name="boundaryType"], #objectSelectWater, #objectSelectTerminal').forEach(el => el.addEventListener('change', () => {
      const had = rules.water.length + rules.terminal.length;
      rules.water = []; rules.terminal = [];
      render();
      if (had) toast('安全边界对象已切换，边界规则已清空');
    }));
  }
  document.querySelectorAll('.demo-switch-btn').forEach(b => b.addEventListener('click', render));   // 编辑页原型演示切换
  /* 群控设定点从边界表移除时，规则里对应的行一起移除；没有边界可调的规则停用 */
  const gcRows = $('gcRows');
  if (gcRows) new MutationObserver(() => {
    if (system() !== 'water') return;
    const keys = variables().map(v => v.key);
    rules.water.forEach(r => { r.limits = r.limits.filter(l => keys.includes(l.v)); if (!r.limits.length) r.on = false; });
    render();
  }).observe(gcRows, { childList: true });

  window.BoundaryRules = {
    check() {
      const vars = variables();
      for (const r of list()) {
        const err = r.limits.length ? limitError(r, vars) : r.on ? '请添加要调整的边界' : '';   // 停用的空规则不拦保存
        if (err) return `边界规则「${r.name}」：${err}`;
      }
      return '';
    }
  };
  $('saveBtn').addEventListener('click', e => {
    const err = window.BoundaryRules.check();
    if (err) { e.stopImmediatePropagation(); toast(err); }
  }, true);
  window.addEventListener('load', render);
  render();
})();
