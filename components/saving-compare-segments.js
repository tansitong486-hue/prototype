/* 时段的规则和日历选择，节能对比、对比方案两页共用；原型的 components/saving-compare-segments.js 是同一份
   一段时间为 [开始, 结束)，用「YYYY-MM-DDTHH:00」文本存，节能工况结束为空表示一直到现在 */
window.SavingSegments = nowHour => {   // nowHour：取服务器当前整点，秒
  const KINDS = ['base', 'ai'], SEG_NAME = { base: '初始工况', ai: '节能工况' }, MAX_SEG = 10, HOUR = 3600;
  const pad = n => String(n).padStart(2, '0');
  const sec = v => new Date(v).getTime() / 1000;
  const dayText = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const hourText = s => { const d = new Date(s * 1000); return `${dayText(d)}T${pad(d.getHours())}:00`; };
  const addDay = (day, n) => { const d = new Date(day + 'T00:00'); d.setDate(d.getDate() + n); return dayText(d); };
  const today = () => hourText(nowHour()).slice(0, 10);
  const clone = x => JSON.parse(JSON.stringify(x));
  const isBlank = s => !s[0];
  const filled = segs => ({ base: segs.base.filter(s => !isBlank(s)), ai: segs.ai.filter(s => !isBlank(s)) });
  const segEnd = s => (s[1] ? sec(s[1]) : Infinity);

  // 选择时按「日期 + 小时」想：结束在整天末尾的是当天 24 点，存成第二天 0 点
  const split = s => {
    const whole = s[1].endsWith('T00:00');
    return { d0: s[0].slice(0, 10), h0: Number(s[0].slice(11, 13)), d1: whole ? addDay(s[1].slice(0, 10), -1) : s[1].slice(0, 10), h1: whole || !s[1] ? 24 : Number(s[1].slice(11, 13)) };
  };
  const join = p => [`${p.d0}T${pad(p.h0)}:00`, !p.d1 ? '' : p.h1 === 24 ? `${addDay(p.d1, 1)}T00:00` : `${p.d1}T${pad(p.h1)}:00`];
  /** 2026-11-20 00:00～11-26 24:00，跨年时结束也写年 */
  function segText(s) {
    const p = split(s), end = p.d1.slice(0, 4) === p.d0.slice(0, 4) ? p.d1.slice(5) : p.d1;
    return `${p.d0} ${pad(p.h0)}:00～${p.d1 ? `${end} ${pad(p.h1)}:00` : '至今'}`;
  }
  /** 有多长；还没到的「至今」不写 */
  function segLong(s) {
    const h = Math.round(((s[1] ? segEnd(s) : nowHour()) - sec(s[0])) / HOUR);
    return h > 0 ? [h >= 24 && `${Math.floor(h / 24)} 天`, h % 24 && `${h % 24} 小时`].filter(Boolean).join(' ') : '';
  }
  /** 时段校验，返回第一处问题；need 为查询时用：两类都至少要有一段 */
  function segError(segs, need) {
    if (need) for (const k of KINDS) if (segs[k].every(isBlank)) return `请选择${SEG_NAME[k]}时段`;
    const hit = (x, y) => !isBlank(x) && !isBlank(y) && sec(x[0]) < segEnd(y) && sec(y[0]) < segEnd(x);
    for (const k of KINDS) for (let i = 0; i < segs[k].length; i++) for (let j = i + 1; j < segs[k].length; j++) {
      if (hit(segs[k][i], segs[k][j])) return `${SEG_NAME[k]}第 ${i + 1} 段与第 ${j + 1} 段重叠`;
    }
    for (const x of segs.base) for (const y of segs.ai) if (hit(x, y)) return '初始工况和节能工况时段有重叠';
    const hours = k => filled(segs)[k].reduce((t, s) => t + Math.max(0, Math.min(segEnd(s), nowHour()) - sec(s[0])), 0) / HOUR;
    return KINDS.some(k => hours(k) > 8784) ? '每类时段合计不能超过 366 天' : '';
  }
  /** 添加时段：两类都选好、都有结束时接着往下排，从最晚的结束时间开始、时长同这一类上一段；否则留空 */
  function nextSeg(segs, kind) {
    const all = segs.base.concat(segs.ai), last = segs[kind][segs[kind].length - 1];
    if (all.some(s => !s[0] || !s[1])) return ['', ''];
    const from = Math.max(...all.map(segEnd));
    return [hourText(from), hourText(from + segEnd(last) - sec(last[0]))];
  }

  if (!document.getElementById('segStyle')) document.head.insertAdjacentHTML('beforeend', `<style id="segStyle">
.seg-list { display: flex; flex-direction: column; gap: 8px; }
.seg-row { display: flex; align-items: center; gap: 8px; }
.seg-no { flex-shrink: 0; width: 18px; text-align: right; font-size: 12px; color: #8B98A8; }
.seg-box { flex: 1; display: flex; align-items: center; gap: 12px; min-width: 0; height: 32px; padding: 0 10px; border: 1px solid #D9DDE1; border-radius: 4px; background: #fff; color: #001833; font: inherit; font-size: 13px; text-align: left; white-space: nowrap; cursor: pointer; }
.seg-box:hover, .seg-box.is-open { border-color: #007AFF; }
.seg-box:focus-visible { outline: none; border-color: #007AFF; box-shadow: 0 0 0 2px rgba(0, 122, 255, .22); }
.seg-box span { overflow: hidden; text-overflow: ellipsis; font-variant-numeric: tabular-nums; }
.seg-box.is-blank span { color: #8B98A8; }
.seg-box small { margin-left: auto; font-size: 12px; color: #667485; }
.seg-box svg { flex-shrink: 0; width: 14px; height: 14px; color: #667485; }
.seg-box.is-blank svg { margin-left: auto; }
.seg-del { flex-shrink: 0; width: 28px; height: 28px; border: 0; border-radius: 4px; background: none; font-size: 16px; line-height: 1; color: #8B98A8; cursor: pointer; }
.seg-del:hover { color: #DC2626; background: #FEF2F2; }
.seg-add { align-self: flex-start; display: inline-block; margin-left: 26px; font-size: 13px; color: #007AFF; cursor: pointer; user-select: none; }
.seg-add.is-disabled { color: #8B98A8; cursor: not-allowed; }
.seg-pop { position: fixed; z-index: 1300; display: flex; max-width: calc(100vw - 16px); max-height: calc(100vh - 16px); overflow: auto; border-radius: 8px; background: #fff; box-shadow: 0 4px 24px rgba(0, 24, 51, .18); font-size: 14px; color: #001833; user-select: none; }
.seg-pop[hidden] { display: none; }
.seg-pop button { border: 0; background: none; font: inherit; color: inherit; cursor: pointer; }
.seg-quick { flex-shrink: 0; padding: 10px 0; border-right: 1px solid #E5EAF0; }
.seg-quick button { display: block; width: 100%; height: 32px; padding: 0 14px; text-align: left; white-space: nowrap; }
.seg-quick button:hover { color: #007AFF; background: #F4F9FF; }
.seg-time { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 48px; padding: 8px 16px; border-bottom: 1px solid #E5EAF0; font-variant-numeric: tabular-nums; }
.seg-time select { height: 28px; padding: 0 4px; border: 1px solid #D9DDE1; border-radius: 4px; background: #fff; font: inherit; font-size: 13px; color: inherit; cursor: pointer; }
.seg-time label { display: inline-flex; align-items: center; gap: 6px; margin-left: auto; cursor: pointer; }
.seg-time em { color: #8B98A8; font-style: normal; }
.seg-cals { display: flex; }
.seg-cal { padding: 10px 14px 12px; }
.seg-cal + .seg-cal { border-left: 1px solid #E5EAF0; }
.seg-cal header { display: flex; align-items: center; justify-content: space-between; height: 28px; margin-bottom: 4px; font-weight: 600; }
.seg-cal header button { width: 28px; height: 28px; border-radius: 4px; font-size: 18px; line-height: 1; color: #667485; }
.seg-cal header button:hover { color: #007AFF; background: #F4F9FF; }
.seg-cal header i { width: 28px; }
.seg-grid { display: grid; grid-template-columns: repeat(7, 38px); text-align: center; }
.seg-grid b { height: 28px; line-height: 28px; font-size: 12px; font-weight: 400; color: #667485; }
.seg-grid button { position: relative; height: 34px; padding: 0; }
.seg-grid button span { display: block; width: 26px; height: 26px; margin: 0 auto; border-radius: 4px; line-height: 26px; }
.seg-grid button:hover span { color: #007AFF; }
.seg-grid .is-today span { font-weight: 700; color: #007AFF; }
.seg-grid .is-in { background: linear-gradient(#D9EBFF, #D9EBFF) center / 100% 26px no-repeat; }
.seg-grid .is-first { background-position: right; background-size: 50% 26px; }
.seg-grid .is-last { background-position: left; background-size: 50% 26px; }
.seg-grid .is-first.is-last { background: none; }
.seg-grid .is-first span, .seg-grid .is-last span { background: #007AFF; color: #fff; }
.seg-grid u { position: absolute; left: 9px; right: 9px; bottom: 0; height: 3px; border-radius: 2px; }
.seg-grid .has-base u, .seg-key .k-base { background: #8FA3B8; }
.seg-grid .has-ai u, .seg-key .k-ai { background: #40B06E; }
.seg-grid .has-base.has-ai u { background: linear-gradient(90deg, #8FA3B8 50%, #40B06E 50%); }
.seg-foot { display: flex; align-items: center; gap: 12px; padding: 8px 16px; border-top: 1px solid #E5EAF0; font-size: 12px; color: #667485; }
.seg-key { display: inline-flex; align-items: center; gap: 6px; }
.seg-key i { width: 14px; height: 3px; border-radius: 2px; }
.seg-foot button { height: 28px; margin-left: auto; padding: 0 16px; border-radius: 20px; background: #007AFF; color: #fff; font-size: 13px; }
.seg-foot button:hover { background: #0066D6; }
@media (max-width: 760px) { .seg-pop { flex-direction: column; } .seg-quick { display: flex; flex-wrap: wrap; padding: 4px; border-right: 0; border-bottom: 1px solid #E5EAF0; } .seg-quick button { width: auto; padding: 0 10px; } .seg-cal + .seg-cal { display: none; } }
</style>`);
  const ICON = '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.2 1.5v3M10.8 1.5v3"/></svg>';

  /** 时段编辑：root 里放 .seg-list[data-kind] 和 .seg-add[data-kind]，一段一个框，点开日历选 */
  function segEditor(root, onChange) {
    const segs = { base: [['', '']], ai: [['', '']] };
    const pop = document.body.appendChild(document.createElement('div'));
    pop.className = 'seg-pop'; pop.hidden = true;
    let cur = null;   // 正在选的：{ kind, i, month 左边月份, half 只点了一下时的那天 }
    const box = (cls, k) => root.querySelector(`.${cls}[data-kind="${k}"]`);
    const seg = () => segs[cur.kind][cur.i];
    const trigger = () => root.querySelector(`.seg-box[data-kind="${cur.kind}"][data-i="${cur.i}"]`);

    const render = () => KINDS.forEach(k => {
      box('seg-list', k).innerHTML = segs[k].map((s, i) => `<div class="seg-row"><span class="seg-no">${i + 1}</span><button type="button" class="seg-box${isBlank(s) ? ' is-blank' : ''}${cur && cur.kind === k && cur.i === i ? ' is-open' : ''}" data-kind="${k}" data-i="${i}" aria-label="${SEG_NAME[k]}第 ${i + 1} 段"><span>${isBlank(s) ? '选择时段' : segText(s).replace('～', ' ～ ')}</span>${isBlank(s) ? '' : `<small>${segLong(s)}</small>`}${ICON}</button><button type="button" class="seg-del" data-kind="${k}" data-i="${i}" title="删除">×</button></div>`).join('');
      box('seg-add', k).classList.toggle('is-disabled', segs[k].length >= MAX_SEG);
    });
    function put(p) { segs[cur.kind][cur.i] = join(p); render(); onChange(); }

    // ---------- 日历 ----------
    /** 常用的几种：初始工况取节能工况开始前的几天，节能工况从某天到现在 */
    function quick() {
      if (cur.kind === 'ai') return [['今天到现在', 0], ['昨天到现在', 1], ['近 3 天到现在', 2], ['近 7 天到现在', 6]].map(([t, n]) => [t, { d0: addDay(today(), -n), h0: 0, d1: '', h1: 24 }]);
      const first = segs.ai.filter(s => s[0]).map(s => s[0].slice(0, 10)).sort()[0], end = first || today();
      return [3, 7, 14].map(n => [`${first ? '开 AI 前' : '最近'} ${n} 天`, { d0: addDay(end, -n), h0: 0, d1: addDay(end, -1), h1: 24 }]);
    }
    const hours = (from, to, v) => Array.from({ length: to - from + 1 }, (_, i) => `<option value="${from + i}"${from + i === v ? ' selected' : ''}>${pad(from + i)}:00</option>`).join('');
    function month(first, side) {
      const d = new Date(first + 'T00:00'), start = addDay(first, -d.getDay()), n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      const cells = Array.from({ length: 42 }, (_, i) => addDay(start, i)).map(x => (x.slice(0, 7) === first.slice(0, 7) ? `<button type="button" data-day="${x}"><span>${Number(x.slice(8))}</span><u></u></button>` : '<i></i>'));
      return `<div class="seg-cal"><header>${side ? '<i></i>' : '<button type="button" data-go="-1" aria-label="上个月">‹</button>'}${d.getFullYear()} 年 ${d.getMonth() + 1} 月${side ? '<button type="button" data-go="1" aria-label="下个月">›</button>' : '<i></i>'}</header><div class="seg-grid">${'日一二三四五六'.split('').map(w => `<b>${w}</b>`).join('')}${cells.slice(0, Math.ceil((d.getDay() + n) / 7) * 7).join('')}</div></div>`;
    }
    const monthOf = (day, n) => { const d = new Date(day.slice(0, 7) + '-01T00:00'); d.setMonth(d.getMonth() + n); return dayText(d); };
    function draw() {
      const s = seg(), p = isBlank(s) ? null : split(s), ai = cur.kind === 'ai';
      const time = !p ? `<em>${ai ? '点开 AI 的那天；还开着的话，点一下就好' : '点开始那天，再点结束那天'}</em>`
        : `${p.d0}<select data-h="0" aria-label="开始时间">${hours(0, 23, p.h0)}</select><em>～</em>${p.d1 ? `${p.d1}<select data-h="1" aria-label="结束时间">${hours(p.d0 === p.d1 ? p.h0 + 1 : 1, 24, p.h1)}</select>` : '至今'}`
          + (ai ? `<label><input type="checkbox" data-now${p.d1 ? '' : ' checked'}>一直到现在</label>` : '');
      pop.innerHTML = `<div class="seg-quick">${quick().map(([t], i) => `<button type="button" data-quick="${i}">${t}</button>`).join('')}</div>
        <div><div class="seg-time">${time}</div><div class="seg-cals">${month(cur.month, 0)}${month(monthOf(cur.month, 1), 1)}</div>
        <div class="seg-foot"><span class="seg-key"><i class="k-base"></i>已选的初始工况</span><span class="seg-key"><i class="k-ai"></i>已选的节能工况</span><button type="button" data-ok>确定</button></div></div>`;
      paint();
    }
    /** 标出选中范围、已被其他段占用的日期；只点了一下时，跟着鼠标预览 */
    function paint(hover) {
      const s = seg(), p = isBlank(s) ? null : split(s), now = today();
      let a = p && p.d0, b = p && (p.d1 || (p.d0 > now ? p.d0 : now));
      if (cur.half && hover) [a, b] = [cur.half, hover].sort();
      const used = k => segs[k].filter((x, i) => !isBlank(x) && !(k === cur.kind && i === cur.i)).map(split);
      const others = { base: used('base'), ai: used('ai') };
      pop.querySelectorAll('[data-day]').forEach(el => {
        const x = el.dataset.day, has = k => others[k].some(o => x >= o.d0 && x <= (o.d1 || now));
        el.className = [x === now && 'is-today', a && x >= a && x <= b && 'is-in', x === a && 'is-first', x === b && 'is-last', has('base') && 'has-base', has('ai') && 'has-ai'].filter(Boolean).join(' ');
      });
    }
    function place() {
      const r = trigger().getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
      pop.style.left = `${Math.max(8, Math.min(r.left, innerWidth - w - 8))}px`;
      pop.style.top = `${Math.max(8, r.bottom + 6 + h <= innerHeight - 8 ? r.bottom + 6 : r.top - 6 - h >= 8 ? r.top - 6 - h : innerHeight - h - 8)}px`;
    }
    function open(kind, i) {
      const s = segs[kind][i], at = isBlank(s) ? today() : (s[1] ? split(s).d1 : s[0].slice(0, 10) > today() ? s[0] : today());
      cur = { kind, i, month: monthOf(at, -1), half: '' };
      render(); pop.hidden = false; draw(); place();
    }
    function close() { if (!cur) return; const t = trigger(); cur = null; pop.hidden = true; render(); if (t) { const n = root.querySelector(`.seg-box[data-kind="${t.dataset.kind}"][data-i="${t.dataset.i}"]`); if (n) n.focus({ preventScroll: true }); } }
    function pickDay(day) {
      const ai = cur.kind === 'ai', first = !cur.half, [a, b] = first ? [day, day] : [cur.half, day].sort();
      cur.half = first ? day : '';
      // 点一下：初始工况先选中这一天，节能工况先当作从这天到现在；再点一下定另一头，点今天仍算到现在，点以后的就到那天为止
      put({ d0: a, h0: 0, d1: ai && (first || b === today()) && a <= today() ? '' : b, h1: 24 });
      draw();
    }
    pop.addEventListener('click', e => {
      const t = e.target.closest('button');
      if (!t) return;
      if (t.dataset.day) pickDay(t.dataset.day);
      else if (t.dataset.go) { cur.month = monthOf(cur.month, Number(t.dataset.go)); draw(); }
      else if (t.dataset.quick) { put(quick()[t.dataset.quick][1]); close(); }
      else close();
    });
    pop.addEventListener('change', e => {
      const p = split(seg()), el = e.target;
      if (el.dataset.h === '0') { p.h0 = Number(el.value); if (p.d1 === p.d0 && p.h1 <= p.h0) p.h1 = p.h0 + 1; } else if (el.dataset.h === '1') p.h1 = Number(el.value);
      else if (el.checked) Object.assign(p, { d1: '', h1: 24 });
      else Object.assign(p, sec(seg()[0]) < nowHour() ? split([seg()[0], hourText(nowHour())]) : { d1: p.d0, h1: 24 });   // 不到现在了，先停在当前整点；还没开始的先当作那一整天
      cur.half = '';   // 动过时间，再点日期就重新选
      put(p); draw();
    });
    pop.addEventListener('mouseover', e => { const t = e.target.closest('[data-day]'); if (cur && cur.half && t) paint(t.dataset.day); });
    document.addEventListener('pointerdown', e => { if (cur && !pop.contains(e.target) && !e.target.closest('.seg-box')) close(); }, true);
    document.addEventListener('keydown', e => { if (cur && e.key === 'Escape') { e.stopImmediatePropagation(); close(); } }, true);
    addEventListener('resize', () => cur && place());
    addEventListener('scroll', e => { if (cur && !pop.contains(e.target)) place(); }, true);

    root.addEventListener('click', e => {
      const b = e.target.closest('.seg-box'), del = e.target.closest('.seg-del'), add = e.target.closest('.seg-add');
      if (b) {
        const same = cur && cur.kind === b.dataset.kind && cur.i === Number(b.dataset.i);
        close();
        if (!same) open(b.dataset.kind, Number(b.dataset.i));
      } else if (del) {
        const l = segs[del.dataset.kind];
        close();
        if (l.length > 1) l.splice(Number(del.dataset.i), 1); else l[0] = ['', ''];   // 只剩一行时清空
        render(); onChange();
      } else if (add && segs[add.dataset.kind].length < MAX_SEG) {
        const k = add.dataset.kind;
        close();
        segs[k].push(nextSeg(segs, k));
        render(); onChange();
        box('seg-list', k).scrollTop = 9999;
        if (isBlank(segs[k][segs[k].length - 1])) open(k, segs[k].length - 1);
      }
    });
    return {
      get: () => clone(segs),
      set(v) { if (cur) { cur = null; pop.hidden = true; } KINDS.forEach(k => { segs[k] = v[k].length ? clone(v[k]) : [['', '']]; }); render(); }
    };
  }
  return { KINDS, SEG_NAME, sec, hourText, addDay, isBlank, filled, segEnd, segText, segError, segEditor };
};
