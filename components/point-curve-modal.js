/*
 * 测点历史数据弹窗（原型公共件 PointCurveModal）
 * 复用平台测点「曲线」弹窗的样式与交互（同能效视图测点列表的「曲线」）：标题「对象 · 测点名称」+ 测点 ID，
 * 时间范围、采集周期两个下拉，折线图悬停看时间和数值；可选参考线（如属性值）。不依赖外部资源，内网可用。
 *
 * PointCurveModal.init({ anno })        // 可选：页面批注（HTML 字符串），放在弹窗内容区顶部；页面加载时调用，批注筛选能找到它
 * PointCurveModal.open({
 *   title, id, unit, digits,             // 标题「对象 · 测点名称」、测点 ID、单位、小数位
 *   enumLabels,                          // 枚举测点的值 → 名称，如 {0:'关机',1:'开机'}；有则按阶梯线画
 *   end,                                 // 最新时刻（Date 或毫秒），曲线截止到这里
 *   range, interval,                     // 缺省时间范围 '1h' | '6h' | '24h' | '7d'，缺省采集周期（分钟）1 | 5 | 15 | 60
 *   sample,                              // function (tMs) → number | null：某一时刻的值，null 表示该时刻无数据
 *   refs                                 // [{ value, label }]：参考线
 * })
 * PointCurveModal.close()
 */
(function (global) {
  'use strict';
  var RANGES = [['1h', '近 1 小时', 1], ['6h', '近 6 小时', 6], ['24h', '近 24 小时', 24], ['7d', '近 7 天', 168]];
  var INTERVALS = [[1, '1 分钟'], [5, '5 分钟'], [15, '15 分钟'], [60, '1 小时']];
  var TICK_STEPS = [10, 15, 30, 60, 120, 180, 240, 360, 720, 1440].map(function (m) { return m * 60000; });
  var CSS = [
    '.pcm-mask{position:fixed;inset:0;z-index:1100;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(15,23,42,.45)}',
    '.pcm-mask[hidden]{display:none}',
    '.pcm-modal{width:960px;max-width:96vw;max-height:88vh;display:flex;flex-direction:column;overflow:hidden;background:#fff;border-radius:12px;box-shadow:0 24px 48px rgba(15,23,42,.18)}',
    '.pcm-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:15px 20px;border-bottom:1px solid #EEF2F6}',
    '.pcm-title{min-width:0;font-size:15px;font-weight:700;color:#0F172A;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
    '.pcm-id{margin-left:10px;font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;font-weight:400;color:#94A3B8}',
    '.pcm-close{flex-shrink:0;width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;border:0;border-radius:6px;background:none;color:#94A3B8;font-size:16px;cursor:pointer}',
    '.pcm-close:hover{background:#F1F5F9;color:#0F172A}',
    '.pcm-body{padding:16px 20px 20px;overflow:auto}',
    '.pcm-body>.anno{margin:0 0 12px}',
    '.pcm-toolbar{display:flex;align-items:center;flex-wrap:wrap;gap:16px 24px;margin-bottom:14px}',
    '.pcm-field{display:inline-flex;align-items:center;gap:8px;font-size:13px;color:#475569}',
    '.pcm-field label{font-weight:600}',
    '.pcm-field select{height:34px;min-width:120px;padding:0 28px 0 10px;border:1px solid #E2E8F0;border-radius:8px;background:#fff url("data:image/svg+xml,%3Csvg xmlns=\'http://www.w3.org/2000/svg\' width=\'12\' height=\'12\' viewBox=\'0 0 24 24\' fill=\'none\' stroke=\'%2394A3B8\' stroke-width=\'2\'%3E%3Cpath d=\'M6 9l6 6 6-6\'/%3E%3C/svg%3E") no-repeat right 10px center;color:#0F172A;font:inherit;font-size:13px;-webkit-appearance:none;appearance:none}',
    '.pcm-chart{position:relative;height:360px;border:1px solid #EEF2F6;border-radius:8px;background:#fff;padding:8px 12px 4px}',
    '.pcm-chart canvas{display:block;width:100%;height:100%}',
    '.pcm-tip{position:absolute;z-index:2;pointer-events:none;padding:6px 9px;border-radius:6px;background:rgba(15,23,42,.9);color:#fff;font-size:12px;line-height:1.6;white-space:nowrap}',
    '.pcm-empty{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:13px;color:#94A3B8}'
  ].join('\n');

  var root = null, canvas = null, tip = null, empty = null, rangeSel = null, intervalSel = null, titleEl = null, idEl = null, annoSlot = null;
  var state = null, lastFocus = null, hoverX = null;

  function el(tag, cls, html) { var n = document.createElement(tag); if (cls) n.className = cls; if (html != null) n.innerHTML = html; return n; }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function timeText(ms, withDate) { var d = new Date(ms); return (withDate ? pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + ' ' : '') + pad2(d.getHours()) + ':' + pad2(d.getMinutes()); }
  function fullTime(ms) { var d = new Date(ms); return d.getFullYear() + '-' + timeText(ms, true); }

  function ensure() {
    if (root) return;
    var style = el('style'); style.textContent = CSS; document.head.appendChild(style);
    root = el('div', 'pcm-mask'); root.hidden = true;
    root.innerHTML = '<div class="pcm-modal" role="dialog" aria-modal="true" aria-labelledby="pcmTitle">'
      + '<div class="pcm-head"><div class="pcm-title"><span id="pcmTitle">曲线</span><span class="pcm-id" id="pcmId"></span></div>'
      + '<button type="button" class="pcm-close" aria-label="关闭">✕</button></div>'
      + '<div class="pcm-body"><div id="pcmAnno"></div><div class="pcm-toolbar">'
      + '<div class="pcm-field"><label for="pcmRange">时间范围</label><select id="pcmRange" aria-label="时间范围">' + RANGES.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('') + '</select></div>'
      + '<div class="pcm-field"><label for="pcmInterval">采集周期</label><select id="pcmInterval" aria-label="采集周期">' + INTERVALS.map(function (r) { return '<option value="' + r[0] + '">' + r[1] + '</option>'; }).join('') + '</select></div>'
      + '</div><div class="pcm-chart"><canvas role="img" aria-label="历史曲线"></canvas><div class="pcm-tip" hidden></div><div class="pcm-empty" hidden>所选时间范围内无数据</div></div></div></div>';
    document.body.appendChild(root);
    canvas = root.querySelector('canvas'); tip = root.querySelector('.pcm-tip'); empty = root.querySelector('.pcm-empty');
    rangeSel = root.querySelector('#pcmRange'); intervalSel = root.querySelector('#pcmInterval');
    titleEl = root.querySelector('#pcmTitle'); idEl = root.querySelector('#pcmId'); annoSlot = root.querySelector('#pcmAnno');
    root.querySelector('.pcm-close').addEventListener('click', close);
    root.addEventListener('click', function (e) { if (e.target === root) close(); });
    rangeSel.addEventListener('change', function () { if (state) { state.range = rangeSel.value; build(); draw(); } });
    intervalSel.addEventListener('change', function () { if (state) { state.interval = Number(intervalSel.value); build(); draw(); } });
    canvas.addEventListener('mousemove', function (e) { var r = canvas.getBoundingClientRect(); hoverX = e.clientX - r.left; draw(); });
    canvas.addEventListener('mouseleave', function () { hoverX = null; tip.hidden = true; draw(); });
    document.addEventListener('keydown', function (e) {
      if (root.hidden) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (e.key === 'Tab') {
        var els = Array.prototype.slice.call(root.querySelectorAll('button,select')); var first = els[0], last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
      }
    }, true);
    global.addEventListener('resize', function () { if (!root.hidden) draw(); });
  }

  function init(opts) { ensure(); if (opts && opts.anno) annoSlot.innerHTML = opts.anno; }

  function hoursOf(range) { var r = RANGES.find(function (x) { return x[0] === range; }); return r ? r[2] : 168; }
  function build() {
    var end = state.end, step = state.interval * 60000, start = end - hoursOf(state.range) * 3600000, data = [];
    for (var t = start + step; t <= end + 1; t += step) { var v = state.sample(t); data.push({ t: t, v: (v == null || !isFinite(v)) ? null : Number(v) }); }
    state.data = data;
  }

  function niceStep(raw) { var p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; }
  function fmt(v) { if (state.enumLabels && state.enumLabels[v] != null) return v + '（' + state.enumLabels[v] + '）'; return Number(v).toFixed(state.digits) + (state.unit ? ' ' + state.unit : ''); }

  function draw() {
    if (!state) return;
    var box = canvas.parentElement, w = box.clientWidth - 24, h = box.clientHeight - 12, dpr = global.devicePixelRatio || 1;
    if (w <= 0 || h <= 0) return;
    canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); canvas.style.width = w + 'px'; canvas.style.height = h + 'px';
    var ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, w, h);
    var data = state.data, vals = data.filter(function (d) { return d.v != null; }).map(function (d) { return d.v; });
    empty.hidden = !!vals.length; if (!vals.length) { tip.hidden = true; return; }
    var refs = (state.refs || []).filter(function (r) { return r && isFinite(r.value); }), isEnum = !!state.enumLabels;
    var lo = Math.min.apply(null, vals.concat(refs.map(function (r) { return r.value; }))), hi = Math.max.apply(null, vals.concat(refs.map(function (r) { return r.value; })));
    var ticks = [];
    if (isEnum) { ticks = Object.keys(state.enumLabels).map(Number).sort(function (a, b) { return a - b; }); lo = ticks[0] - 0.25; hi = ticks[ticks.length - 1] + 0.25; }
    else {
      if (hi - lo < 1e-9) { var c = Math.abs(lo) > 1 ? Math.abs(lo) * 0.05 : 1; lo -= c; hi += c; }
      var stepY = niceStep((hi - lo) / 5); lo = Math.floor(lo / stepY) * stepY; hi = Math.ceil(hi / stepY) * stepY;
      for (var v = lo; v <= hi + stepY / 2; v += stepY) ticks.push(Number(v.toFixed(6)));
    }
    var L = 64, R = w - 18, T = 16, B = h - 30, t0 = data[0].t, t1 = data[data.length - 1].t;
    var x = function (t) { return t1 === t0 ? (L + R) / 2 : L + (t - t0) / (t1 - t0) * (R - L); };
    var y = function (v) { return B - (v - lo) / (hi - lo) * (B - T); };
    ctx.font = '11px -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif'; ctx.lineWidth = 1;
    // 纵轴网格与刻度
    ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
    ticks.forEach(function (v) { var yy = Math.round(y(v)) + 0.5; ctx.strokeStyle = 'rgba(148,163,184,.18)'; ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke(); ctx.fillStyle = '#64748B'; ctx.fillText(isEnum ? state.enumLabels[v] : (Math.abs(v) >= 100 ? v.toFixed(0) : String(Number(v.toFixed(2)))), L - 8, yy); });
    // 横轴时间刻度：按整天 / 整点 / 整 10 分钟对齐本地时间
    var span = t1 - t0, stepT = TICK_STEPS.find(function (s) { return span / s <= 7; }) || 86400000, tz = new Date().getTimezoneOffset() * 60000;
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    for (var tt = Math.ceil((t0 - tz) / stepT) * stepT + tz; tt <= t1; tt += stepT) {
      var xx = Math.round(x(tt)) + 0.5, d0 = new Date(tt);
      var label = stepT >= 86400000 ? pad2(d0.getMonth() + 1) + '-' + pad2(d0.getDate()) : timeText(tt, span >= 86400000);
      ctx.strokeStyle = 'rgba(148,163,184,.12)'; ctx.beginPath(); ctx.moveTo(xx, T); ctx.lineTo(xx, B); ctx.stroke(); ctx.fillStyle = '#94A3B8'; ctx.fillText(label, xx, B + 8);
    }
    // 参考线
    refs.forEach(function (r) {
      var yy = Math.round(y(r.value)) + 0.5; ctx.save(); ctx.strokeStyle = '#F59E0B'; ctx.setLineDash([6, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(L, yy); ctx.lineTo(R, yy); ctx.stroke(); ctx.restore();
      var label = r.label || '', tw = ctx.measureText(label).width; ctx.fillStyle = 'rgba(255,255,255,.92)'; ctx.fillRect(R - tw - 10, yy - 18, tw + 8, 15); ctx.fillStyle = '#B45309'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'; ctx.fillText(label, R - 6, yy - 10);
    });
    // 曲线（无数据处断开；枚举测点画阶梯线）
    ctx.strokeStyle = '#3B82F6'; ctx.lineWidth = 2; ctx.lineJoin = 'round'; ctx.beginPath();
    var open = false, prev = null;
    data.forEach(function (d) {
      if (d.v == null) { open = false; prev = null; return; }
      var xx = x(d.t), yy = y(d.v);
      if (!open) { ctx.moveTo(xx, yy); open = true; } else { if (isEnum && prev) ctx.lineTo(xx, prev.y); ctx.lineTo(xx, yy); }
      prev = { x: xx, y: yy };
    });
    ctx.stroke();
    // 窗口内只有一条有效记录时没有可连的线段，保留这条记录的标记。
    if (vals.length === 1) {
      var only = data.find(function (d) { return d.v != null; });
      ctx.save(); ctx.beginPath(); ctx.arc(x(only.t), y(only.v), 4, 0, Math.PI * 2);
      ctx.fillStyle = '#2563EB'; ctx.fill(); ctx.restore();
    }
    // 悬停：竖线 + 圆点 + 提示
    if (hoverX == null || hoverX < L || hoverX > R) { tip.hidden = true; return; }
    var idx = Math.round((hoverX - L) / (R - L) * (data.length - 1)); idx = Math.max(0, Math.min(data.length - 1, idx));
    var p = data[idx], px = x(p.t);
    ctx.strokeStyle = 'rgba(100,116,139,.45)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(Math.round(px) + 0.5, T); ctx.lineTo(Math.round(px) + 0.5, B); ctx.stroke();
    if (p.v != null) { ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3B82F6'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(px, y(p.v), 4, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
    tip.innerHTML = fullTime(p.t) + '<br>' + state.pointName + '：' + (p.v == null ? '无数据' : fmt(p.v));
    tip.hidden = false;
    var tx = px + 12 + 12, maxX = box.clientWidth - tip.offsetWidth - 8; if (tx > maxX) tx = px + 12 - tip.offsetWidth - 12;
    tip.style.left = Math.max(8, tx) + 'px'; tip.style.top = (p.v != null ? Math.max(8, Math.min(y(p.v) - 10, box.clientHeight - tip.offsetHeight - 8)) : T + 8) + 'px';
  }

  function open(opts) {
    ensure();
    var end = opts.end instanceof Date ? opts.end.getTime() : Number(opts.end || Date.now());
    state = { end: end, range: opts.range || '7d', interval: Number(opts.interval || 5), sample: opts.sample || function () { return null; }, refs: opts.refs || [], unit: opts.unit || '', digits: opts.digits == null ? 1 : opts.digits, enumLabels: opts.enumLabels || null, pointName: opts.pointName || String(opts.title || '').split(' · ').pop() };
    titleEl.textContent = opts.title || '曲线'; idEl.textContent = opts.id || '';
    rangeSel.value = state.range; intervalSel.value = String(state.interval);
    lastFocus = document.activeElement; hoverX = null; tip.hidden = true;
    root.hidden = false; build(); draw();
    root.querySelector('.pcm-close').focus();
  }
  function close() { if (!root || root.hidden) return; root.hidden = true; state = null; if (lastFocus && lastFocus.isConnected) lastFocus.focus(); }

  global.PointCurveModal = Object.freeze({ init: init, open: open, close: close });
})(window);
