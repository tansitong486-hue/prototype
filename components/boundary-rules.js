/*
 * 安全边界 · 边界规则（v3.1 需求 6）：创建、编辑两页共用，含规则列表、添加 / 编辑弹窗、选测点弹窗、预览弹窗和 v3.1 批注。
 * 用法：页面放 <div id="boundaryRulesMount" data-mode="create|edit"></div>，再引用本文件。
 * 变量、硬边界、基础软边界直接读本页三个边界表，不另存一份；编辑页带示例规则。
 * window.BoundaryRules.check()：保存整页前调用，返回第一处问题，没问题返回 ''。
 * window.BoundaryRules.setWater({ points, tree })：水冷冷水系统换成另一套对象树和测点，传 null 恢复示例（v3.2 液冷系统用）。
 */
(function () {
  'use strict';
  const mount = document.getElementById('boundaryRulesMount');
  if (!mount) return;
  const MODE = mount.dataset.mode;
  const MAX_RULE = 20, MAX_POINT = 5;
  const OPS = { '≥': (a, b) => a >= b, '>': (a, b) => a > b, '≤': (a, b) => a <= b, '<': (a, b) => a < b };
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const clone = x => JSON.parse(JSON.stringify(x));
  const num = v => (v == null || String(v).trim() === '' || String(v).trim() === '—' ? null : Number(v));
  const toast = msg => window.showToast && window.showToast(msg);

  // ---------- 样式 ----------
  const css = document.createElement('style');
  css.textContent = `
    .toast { z-index: 100010; }   /* 弹窗里的校验提示要盖在弹窗上 */
    .br-bar { display: flex; justify-content: flex-end; gap: 10px; margin-bottom: 12px; }
    .br-table { min-width: 0; }
    .br-table tbody td { white-space: normal; line-height: 1.7; }
    .br-table th:first-child, .br-table td:first-child { width: 15%; overflow-wrap: anywhere; }
    .br-table .br-ops { white-space: nowrap; }
    .br-off td { color: var(--text-hint); }
    .br-link { color: var(--primary); cursor: pointer; font-size: 13px; margin-right: 10px; }
    .br-link:last-child { margin-right: 0; }
    .br-link.is-danger { color: var(--danger); }
    .br-switch { position: relative; width: 34px; height: 18px; border-radius: 9px; background: #CBD5E1; cursor: pointer; vertical-align: middle; transition: background .2s; }
    .br-switch::after { content: ""; position: absolute; left: 2px; top: 2px; width: 14px; height: 14px; border-radius: 50%; background: #fff; transition: left .2s; }
    .br-switch[aria-checked="true"] { background: var(--primary); }
    .br-switch[aria-checked="true"]::after { left: 18px; }
    .br-empty { padding: 28px 0 !important; text-align: center; color: var(--text-hint); }
    #brConflict:not(:empty) { margin-top: 12px; padding: 10px 12px; border: 1px solid #fecaca; border-radius: 6px; background: #fef2f2; color: #991b1b; font-size: 13px; line-height: 1.6; }
    #brEffective .br-conflict td { color: #991b1b; background: #fef2f2; }
    #brEffective td:last-child { max-width: 280px; overflow-wrap: anywhere; }
    .br-modal { max-width: 860px; }
    .br-sub { margin: 20px 0 12px; padding-top: 16px; border-top: 1px solid var(--border-light); font-size: 14px; font-weight: 700; }
    .br-line { display: flex; align-items: flex-start; gap: 12px; margin-bottom: 10px; font-size: 13px; }
    .br-line > .br-label { width: 64px; flex-shrink: 0; line-height: 32px; color: var(--text-secondary); }
    .br-line > div { flex: 1; min-width: 0; }
    .br-inline { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-top: 4px; font-size: 13px; }
    .br-inline + .br-inline { margin-top: 8px; }
    .br-input { height: 32px; padding: 0 8px; border: 1px solid var(--border); border-radius: 6px; background: #fff; font: inherit; font-size: 13px; color: var(--text-primary); outline: none; }
    .br-input:focus-visible { border-color: var(--primary); box-shadow: 0 0 0 2px rgba(30, 64, 175, .1); }
    .br-input.is-num { width: 92px; }
    .br-point { flex: 0 1 240px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: 32px; }
    .br-unit { width: 36px; color: var(--text-secondary); }
    .br-limits { min-width: 0; }
    .br-limits tbody td { vertical-align: middle; white-space: normal; }
    #brEditModal .br-limits th:first-child { width: 47%; }
    .br-limits select { width: 100%; min-width: 240px; }
    .br-sub .required { color: #dc2626; margin-left: 3px; }
    .br-table th { white-space: nowrap; }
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
  // 每个选项对应基础表中的一行，预览和保存时重新读取该行上下限。
  function variables() {
    const cap = system() === 'water' ? 'Water' : 'Terminal', vars = [];
    document.querySelectorAll(`#sectionDevice${cap} .range-item`).forEach(item => {
      if (item.style.display === 'none') return;
      const i = item.querySelectorAll('.range-input');
      const label = item.querySelector('.range-label').textContent.trim();
      vars.push({ group: '设备数量', key: '数量|' + label, label, unit: '台', int: true,
        hard: [null, null], base: [num(i[0].value), num(i[1].value)] });
    });
    [['Control', '模拟控制变量'], ['Output', '被控变量']].forEach(([sec, group]) => {
      let owner = '';
      document.querySelectorAll(`#section${sec}${cap} .data-table tbody tr`).forEach(tr => {
        if (tr.cells.length !== 7) return;
        const text = i => tr.cells[i].textContent.trim(), soft = i => {
          const input = tr.cells[i].querySelector('input');
          return input ? num(input.value) ?? num(input.dataset.base) : null;   // data-base：留空时生效的产品默认值
        };
        if (text(0)) owner = text(0);
        const gc = tr.dataset.gcId, instance = tr.dataset.inst || owner;
        const key = gc ? 'gc|' + instance + '|' + gc : [sec, instance, text(1)].join('|');
        vars.push({ group: gc ? '群控设定点' : group, key, label: instance + ' · ' + text(1),
          unit: text(2), hard: [num(text(3)), num(text(6))], base: [soft(4), soft(5)] });
      });
    });
    // 原型的静态表没有实例 ID，重名项补充行号，群控行已有独立测点 ID。
    const labels = new Map();
    for (const v of vars) labels.set(v.label, (labels.get(v.label) || 0) + 1);
    vars.forEach((v, i) => {
      if (labels.get(v.label) > 1) {
        v.label += '（' + (i + 1) + '）';
        if (!v.key.startsWith('gc|')) v.key += '|' + i;
      }
    });
    return vars;
  }

  // ---------- 选测点用的示例对象树 ----------
  const POINT = {
    'sys.wb': { obj: '冷水系统 A', name: '室外湿球温度', unit: '℃', now: 27.2 },
    'sys.db': { obj: '冷水系统 A', name: '室外干球温度', unit: '℃', now: 31.5 },
    'sys.cool': { obj: '冷水系统 A', name: '实时制冷量', unit: 'kW', now: 2860 },
    'sys.sup': { obj: '冷水系统 A', name: '冷冻水总管供水温度', unit: '℃', now: 9.6, own: 'water' },
    'sys.ret': { obj: '冷水系统 A', name: '冷冻水总管回水温度', unit: '℃', now: 14.8, own: 'water' },
    'sys.mode': { obj: '冷水系统 A', name: '系统运行模式', unit: '', state: true },
    'chiller.out': { obj: '一号冷水机组', name: '冷冻水出水温度', unit: '℃', now: 9.5, own: 'water' },
    'room.it': { obj: '1F-IT机房101', name: 'IT功率', unit: 'kW', now: 186 },
    's1.t': { obj: '冷通道温湿度传感器1', name: '温度', unit: '℃', now: 24.1, own: 'terminal' },
    's1.h': { obj: '冷通道温湿度传感器1', name: '湿度', unit: '%RH', now: 48, own: 'terminal' }
  };
  const pointText = k => `${POINT[k].obj} · ${POINT[k].name}`;
  const station = { id: 'st', name: '1号冷站', icon: 'proj', kids: [{ id: 'sys', name: '冷水系统 A', icon: 'home', points: ['sys.wb', 'sys.db', 'sys.cool', 'sys.sup', 'sys.ret', 'sys.mode'],
    kids: [{ id: 'unit', name: '制冷单元_1', icon: 'group', kids: [{ id: 'chiller', name: '一号冷水机组', icon: 'dev', points: ['chiller.out'] }] }] }] };
  const room = { id: 'room', name: '1F-IT机房101', icon: 'group', points: ['room.it'], kids: [{ id: 's1', name: '冷通道温湿度传感器1', icon: 'dev', points: ['s1.t', 's1.h'] }] };
  const VIEWS = { space: [station, room], capacity: [room], energy: [station, room] };
  let waterTree = null;
  const viewRoots = view => VIEWS[view].map(n => (n === station && waterTree && system() === 'water' ? waterTree : n));
  const ICON = {
    home: '<path d="M8 1.6 1.4 7.2H3v6.6h3.7V10h2.6v3.8H13V7.2h1.6z"/>',
    proj: '<path d="M1.5 2.2h13v3.2h-13zM1.5 6.6h6v3h-6zM8.7 6.6h5.8v3H8.7zM1.5 10.8h13V14h-13z"/>',
    group: '<path d="M1.5 2.5h3.2v3H1.5zM6 2.5h8.5v3H6zM1.5 6.6h3.2v3H1.5zM6 6.6h8.5v3H6zM1.5 10.7h3.2v3H1.5zM6 10.7h8.5v3H6z"/>',
    dev: '<path d="M1.5 2.4h13v3.2h-13zM1.5 6.5h13v3.2h-13zM1.5 10.6h13v3.2h-13z"/>',
    wave: '<path d="M1 12.5c2.4 0 1.8-9 4-9s1.6 9 3.6 9 1.6-9 3.6-9 1.4 9 2.8 9" fill="none" stroke="currentColor" stroke-width="1.6"/>'
  };

  // ---------- 规则 ----------
  const make = r => ({ name: '', on: true, points: [], limits: [], ...r });
  const limit = (v, lo, hi) => ({ v, lo, hi });
  const threshold = (key, val) => ({ key, op: '≥', val });
  const chiller = 'Control|一号冷水机组|冷冻水出水温度';
  const rules = {
    water: MODE !== 'edit' ? [] : [
      make({ name: '偏湿', points: [threshold('sys.wb', '24')], limits: [limit(chiller, '', '9')] }),
      make({ name: '高湿', points: [threshold('sys.wb', '26')], limits: [limit(chiller, '', '8')] }),
      make({ name: '高负荷增开设备', points: [threshold('sys.cool', '3000')], limits: [limit('数量|制冷单元数量', '3', ''), limit('数量|冷却塔数量', '3', '')] })
    ],
    terminal: MODE !== 'edit' ? [] : [
      make({ name: 'IT 负荷高', points: [threshold('room.it', '200')], limits: [limit('数量|空调开启数量', '2', '')] })
    ]
  };
  const list = () => rules[system()];
  function rangeText(lo, hi, unit) {
    const u = unit ? '\u00a0' + unit : '';
    if (lo != null && hi != null) return `${lo}～${hi}${u}`;
    return hi != null ? `上限\u00a0${hi}${u}` : lo != null ? `下限\u00a0${lo}${u}` : '—';
  }
  function condText(r) {
    const out = [];
    r.points.forEach(p => out.push(`${pointText(p.key)}\u00a0${p.op}\u00a0${p.val}\u00a0${POINT[p.key].unit}`));
    return out.join(' 且 ');
  }
  function limitText(l, vars) {
    const v = vars.find(x => x.key === l.v);
    return v ? `${v.label}：${rangeText(num(l.lo), num(l.hi), v.unit)}` : '变量已移除';
  }

  // ---------- 校验 ----------
  /** 规则值加上空侧的基础软边界，逐台检查 硬下 ≤ 软下 ≤ 软上 ≤ 硬上 */
  function limitError(r, vars) {
    for (const l of r.limits) {
      const v = vars.find(x => x.key === l.v);
      if (!v) return '请选择要调整的变量';
      const lo = num(l.lo) ?? v.base[0], hi = num(l.hi) ?? v.base[1], [hl, hh] = v.hard;
      const bad = (a, b) => a != null && b != null && a > b;
      if (bad(hl, lo) || bad(lo, hi) || bad(hi, hh) || bad(lo, hh) || bad(hl, hi)) {
        const hard = hl == null && hh == null ? '' : `，硬边界 ${rangeText(hl, hh, v.unit)}`;
        return `「${v.label}」超出硬边界，或下限高于上限，当前为 ${rangeText(lo, hi, v.unit)}${hard}`;
      }
    }
    return '';
  }
  function ruleError(r, vars, others) {
    if (!r.name.trim()) return '请填写规则名称';
    if (others.some(x => x.name === r.name.trim())) return '规则名称已存在';
    if (!r.points.length) return '请至少添加一个测点条件';
    for (let i = 0; i < r.points.length; i++) if (!/^-?\d+(\.\d{1,2})?$/.test(r.points[i].val.trim())) return `请填写第 ${i + 1} 个测点条件的数值，最多 2 位小数`;
    if (!r.limits.length) return '请添加要调整的边界';
    const seen = new Set();
    for (const l of r.limits) {
      const v = vars.find(x => x.key === l.v);
      if (!v) return '请选择要调整的变量';
      if (num(l.lo) == null && num(l.hi) == null) return `「${v.label}」至少填一侧`;
      if ([l.lo, l.hi].some(x => x.trim() !== '' && !(v.int ? /^\d+$/ : /^-?\d+(\.\d+)?$/).test(x.trim()))) return `「${v.label}」须填${v.int ? '不小于 0 的整数' : '数值'}`;
      if (seen.has(v.key)) return `「${v.label}」重复添加`;
      seen.add(v.key);
    }
    return limitError(r, vars);
  }

  // ---------- 批注 ----------
  const anno = (kind, tag, body, version = 'v3.1', source = '《安全边界按条件生效需求文档》') => `<div class="anno anno-${kind}" data-version="${version}"><span class="anno-tag">${tag}</span><span class="anno-version">${version}</span><span class="anno-source">需求文档 · ${source}</span><div class="anno-body">${body}</div></div>`;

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
          <li>最多 20 条。同一实例的同一变量有多条规则命中时，每条先用基础软边界补齐空白侧，再取最大下限和最小上限。列表位置不影响结果。</li>
          <li>下限等于上限时只允许该值。下限高于上限时，本轮寻优失败，记录冲突变量、限值和来源，不下发。</li>
          <li>「删除」直接从列表移除，点页面底部「保存」后才真正生效；「复制」在最后生成一条停用的副本。</li>
          <li>切换安全边界类型或对象时清空规则并提示。</li>
          <li>从列表「查看」或寻优页的「安全边界」进来时，规则列表只读，可以预览。</li>
          <li>点页面「保存」时，按当前的软边界把全部规则再检查一遍，不通过时提示规则名称和原因。</li></ul>`)}
        ${anno('data', '数据逻辑', `<p><b>关联模块：</b>边界规则</p><p>每轮开始时读取当前实测值。缺数或超过 3 倍刷新周期的测点使对应规则失效，其余规则照常判断。长周期全部小时共用本轮边界，策略库候选通过校验后才能使用。</p>`)}
        <div class="br-bar">
          <button type="button" class="btn btn-ghost" id="brPreviewBtn">预览生效边界</button>
          <button type="button" class="btn btn-primary" id="brAddBtn">+ 添加规则</button>
        </div>
        <div class="table-wrap"><table class="data-table br-table">
          <thead><tr><th>规则名称</th><th>生效条件</th><th>调整的边界</th><th>启用</th><th>操作</th></tr></thead>
          <tbody id="brRows"></tbody>
        </table></div>
      </div>
    </section>`;
  const modals = document.createElement('div');
  modals.innerHTML = `
    <div class="modal-backdrop" id="brEditModal"><div class="modal br-modal" role="dialog" aria-modal="true" aria-labelledby="brEditTitle">
      <div class="modal-head"><span class="modal-title" id="brEditTitle"></span><button type="button" class="modal-close" data-br-close="brEditModal" aria-label="关闭">×</button></div>
      <div class="modal-body">
        ${anno('field', '字段说明', `<p><b>关联模块：</b>添加 / 编辑规则弹窗</p><table class="anno-table"><thead><tr><th>字段</th><th>必填</th><th>规则</th></tr></thead><tbody>
          <tr><td>规则名称</td><td>是</td><td>最多 20 字，本安全边界内不重复</td></tr>
          <tr><td>测点条件</td><td>是</td><td>1～5 个，选择数值测点和比较符，阈值最多两位小数。全部满足才生效。</td></tr>
          <tr><td>变量</td><td>是</td><td>直接选实例和变量，设备数量按系统选。同一实例的同一变量不能重复添加。</td></tr>
          <tr><td>要调整的边界</td><td>是</td><td>至少一行，上下限至少填一侧；空着的一侧沿用基础软边界，框内提示基础值</td></tr></tbody></table>`)}
        ${anno('ux', '交互说明', `<p><b>关联模块：</b>添加 / 编辑规则弹窗</p><ul>
          <li>从「添加规则」或「编辑」打开。每行选一个具体变量，不同设备分行设置。新设备不会自动套用规则。</li>
          <li>选择变量后显示该实例的基础值和单位，切换变量清空该行输入。取消不保存，确定后更新列表。</li>
          <li>确定时从上到下检查，提示第一处问题，弹窗不关。</li></ul>`)}
        <div class="form-group"><label class="field-label" for="brName">规则名称<span class="required">*</span></label><input class="field-control" id="brName" maxlength="20" placeholder="请输入"></div>
        <div class="br-sub">测点条件<span class="required">*</span><span id="brAnd" class="hidden" style="font-size:12px;font-weight:400;color:var(--text-secondary)">（全部满足）</span></div>
        <div id="brPoints"></div>
        <div class="br-sub">要调整的边界<span class="required">*</span></div>
        <div class="table-wrap"><table class="data-table br-limits"><thead><tr><th>变量</th><th>软边界下限</th><th>软边界上限</th><th>单位</th><th></th></tr></thead><tbody id="brLimits"></tbody></table></div>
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
        ${anno('field', '字段说明', `<p><b>关联模块：</b>选测点弹窗（液冷系统）</p><ul>
          <li>对象树列出所选液冷系统的冷源设备、末端水冷系统、并联 CDU 管路和每台 CDU。</li>
          <li>这些对象都属于所选冷水系统，只能选室外温湿度和制冷量：系统和单台 CDU 的实时制冷量、管路换热量。水温、流量、频率、功率不能选。</li>
          <li>机房 IT 功率和其他对象的数值测点可选。</li></ul>`, 'v3.2', '需求 02 §02.7')}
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
          <li>点「预览生效边界」打开，预填启用规则用到的测点值。同一测点只填一次，修改后立即刷新。</li>
          <li>只列启用规则调整的实例变量，逐行显示。</li>
          <li>同一变量取交集，分别标出决定上下限的来源，并列来源全部列出。未配置的软边界显示「—」。交集为空时标红并提示，不影响其他行的预览。</li>
          <li>测点留空或无效时对应规则不命中。模拟值不写回。</li></ul>`)}
        <div id="brAtPoints"></div>
        <div id="brConflict" role="status" aria-live="polite"></div>
        <div class="table-wrap" style="margin-top:14px;"><table class="data-table br-limits"><thead><tr><th>变量</th><th>软边界下限</th><th>软边界上限</th><th>单位</th><th>来源</th></tr></thead><tbody id="brEffective"></tbody></table></div>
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
      <td>${esc(r.name)}</td><td>${esc(condText(r))}</td><td>${r.limits.map(l => esc(limitText(l, vars))).join('<br>')}</td>
      <td><button type="button" class="br-switch" role="switch" aria-checked="${r.on}" aria-label="启用${esc(r.name)}" data-act="toggle"></button></td>
      <td class="br-ops"><span class="br-link" data-act="edit">编辑</span><span class="br-link" data-act="copy">复制</span><span class="br-link is-danger" data-act="del">删除</span></td>
    </tr>`).join('') || '<tr><td colspan="5" class="br-empty">暂无规则，使用上方的基础软边界</td></tr>';
    $('brPreviewBtn').disabled = !rs.some(r => r.on);
  }
  const canAdd = () => { if (list().length < MAX_RULE) return true; toast(`边界规则最多 ${MAX_RULE} 条`); return false; };
  $('brRows').addEventListener('click', e => {
    const act = e.target.dataset.act, rs = list();
    if (!act) return;
    const i = Number(e.target.closest('tr').dataset.i);
    if (act === 'edit') { openEdit(i); return; }
    if (act === 'toggle' && !rs[i].limits.length) { toast('请先编辑规则并添加边界'); return; }
    if (act === 'toggle') rs[i].on = !rs[i].on;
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
  function openEdit(i) {
    if (i < 0 && !canAdd()) return;
    editing = i;
    draft = i < 0 ? make({ limits: [limit('', '', '')] }) : clone(list()[i]);
    $('brEditTitle').textContent = i < 0 ? '添加规则' : '编辑规则';
    $('brName').value = draft.name;
    renderPoints(); renderLimits();
    show('brEditModal');
    $('brEditModal').querySelector('.modal-body').scrollTop = 0;
  }
  function renderPoints() {
    $('brAnd').classList.toggle('hidden', draft.points.length < 2);
    $('brPoints').innerHTML = draft.points.map((p, i) => `<div class="br-inline"><span class="br-point" title="${esc(pointText(p.key))}">${esc(pointText(p.key))}</span>
        <select class="br-input" data-op="${i}" aria-label="比较符">${Object.keys(OPS).map(o => `<option${o === p.op ? ' selected' : ''}>${o}</option>`).join('')}</select>
        <input class="br-input is-num" data-val="${i}" value="${esc(p.val)}" inputmode="decimal" aria-label="数值"><span class="br-unit">${POINT[p.key].unit}</span>
        <span class="br-link is-danger" data-act="delPoint" data-i="${i}">删除</span></div>`).join('')
      + (draft.points.length < MAX_POINT ? '<div class="br-inline"><span class="br-link" data-act="addPoint">+ 添加测点条件</span></div>' : '');
  }
  $('brPoints').addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.val) draft.points[t.dataset.val].val = t.value;
    if (t.dataset.op) draft.points[t.dataset.op].op = t.value;
  });
  function renderLimits() {
    const vars = variables(), groups = [...new Set(vars.map(v => v.group))];
    $('brLimits').innerHTML = draft.limits.map((l, i) => {
      const v = vars.find(x => x.key === l.v);
      const hint = side => !v ? '' : v.base[side] == null ? '基础未填' : '基础 ' + v.base[side];
      return `<tr><td><select class="br-input" data-v="${i}" aria-label="变量"><option value="">请选择</option>${groups.map(g => `<optgroup label="${g}">${vars.filter(x => x.group === g).map(x => `<option value="${esc(x.key)}"${x.key === l.v ? ' selected' : ''}>${esc(x.label)}</option>`).join('')}</optgroup>`).join('')}</select></td>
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
    else return;
    renderLimits();
  });
  $('brEditModal').addEventListener('click', e => {
    const { act, i } = e.target.dataset;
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
    walk({ id: 'root', name: '示例园区', icon: 'home', kids: viewRoots(pick.view) }, 0);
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
    const path = viewRoots(pick.view).map(n => find(n, ['root'])).find(Boolean);
    if (!path) { toast('没有找到匹配的监控对象'); return; }
    pick.open = [...new Set(pick.open.concat(path))]; pick.active = path[path.length - 1];
    renderPick();
  });
  $('brPickClear').addEventListener('click', () => { pick.keys = []; renderPick(); });
  $('brPickedList').addEventListener('click', e => { if (e.target.dataset.drop) { pick.keys = pick.keys.filter(k => k !== e.target.dataset.drop); renderPick(); } });
  $('brPickOk').addEventListener('click', () => {
    const left = MAX_POINT - draft.points.length;
    const state = pick.keys.find(k => POINT[k].state), own = pick.keys.find(k => POINT[k].own === system());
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
    const keys = [...new Set(list().filter(r => r.on).flatMap(r => r.points.map(p => p.key)))];
    $('brAtPoints').innerHTML = keys.map(k => { values[k] = POINT[k].now; return `<div class="br-line"><span class="br-label">测点值</span><div class="br-inline" style="margin-top:0;"><span class="br-point">${esc(pointText(k))}</span><input class="br-input is-num" data-k="${k}" value="${POINT[k].now}" inputmode="decimal" aria-label="${esc(pointText(k))}"><span class="br-unit">${POINT[k].unit}</span></div></div>`; }).join('');
    renderEffective();
    show('brPreviewModal');
  });
  // 只合并命中且调整该实例变量的规则。基础值只补空侧，避免阻止显式放宽。
  function intersectLimits(v, hits) {
    const rows = hits.flatMap(r => r.limits.filter(l => l.v === v.key)
      .map(l => ({ name: r.name, lo: num(l.lo), hi: num(l.hi) })));
    function side(key, base, pick) {
      const values = rows.map(row => row[key] ?? base).filter(x => x != null);
      const value = values.length ? pick(...values) : base;
      if (value == null) return { value, source: '—' };
      const sources = new Set();
      for (const row of rows) {
        if ((row[key] ?? base) === value) sources.add(row[key] == null ? '基础软边界' : row.name);
      }
      return { value, source: [...sources].join('、') || '基础软边界' };
    }
    const lo = side('lo', v.base[0], Math.max);
    const hi = side('hi', v.base[1], Math.min);
    return { lo, hi, conflict: lo.value != null && hi.value != null && lo.value > hi.value };
  }
  function renderEffective() {
    const enabled = list().filter(r => r.on);
    const hits = enabled.filter(r => r.points.length && r.points.every(p => {
      const value = String(values[p.key] ?? '').trim();
      return /^-?\d+(\.\d+)?$/.test(value) && OPS[p.op](Number(value), Number(p.val));
    }));
    const used = new Set(enabled.flatMap(r => r.limits.map(l => l.v)));
    const conflicts = [];
    $('brEffective').innerHTML = variables().filter(v => used.has(v.key)).map(v => {
      const { lo, hi, conflict } = intersectLimits(v, hits);
      const source = lo.source === hi.source ? esc(lo.source)
        : `下限：${esc(lo.source)}<br>上限：${esc(hi.source)}`;
      if (conflict) conflicts.push(`${v.label} 的下限 ${lo.value} ${v.unit}（${lo.source}）高于上限 ${hi.value} ${v.unit}（${hi.source}）`);
      return `<tr class="${conflict ? 'br-conflict' : ''}"><td>${esc(v.label)}</td><td>${lo.value ?? '—'}</td><td>${hi.value ?? '—'}</td><td>${esc(v.unit)}</td><td>${source}</td></tr>`;
    }).join('');
    $('brConflict').textContent = conflicts.length
      ? '边界冲突，按当前测点值寻优将失败，不会下发。' + conflicts.join('。') + '。' : '';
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
    setWater(own) {
      waterTree = own && own.tree;
      if (own) Object.assign(POINT, own.points);
    },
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
