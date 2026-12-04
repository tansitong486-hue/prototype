/*
 * 冷站寻优 · 模拟量寻优规则表（v3.0 需求 7：输出方式 + 最大偏差）
 * 冷站柔性 / 全局 / 长周期寻优三页共用：三页的行、两列新字段和校验完全一致，
 * 各页只传自己特有的列（柔性：寻优步长 / 寻优粒度；全局：寻优步长 / 寻优精度 / 默认值；长周期：寻优步长 / 默认值）。
 *
 * 用法：
 *   AnalogRuleTable.mount(tableEl, {
 *     system: 'water' | 'wind',
 *     cols: [{ key: 'step', label: '寻优步长', width: 72, values: { chwp: '1', ... } },
 *            { key: 'grid', label: '寻优粒度', grid: true, width: 72, values: {...} }]
 *   });
 *   没有粒度列的页面（长周期）传 fixedGrid: { Hz: 0.5, '℃': 0.1, '台': 1 }，最大偏差按单位的固定精度校验整数倍
 *   AnalogRuleTable.validate(tableEl)  // 保存前调用，返回 true / false
 */
(function (global) {
  'use strict';

  var ROWS = {
    water: [
      { key: 'chillerTemp', device: '水冷冷水机组', param: '冷冻水出水温度', unit: '℃', kind: 'chiller' },
      { key: 'chwp', device: '冷冻水泵', param: '频率反馈', unit: 'Hz', kind: 'pump' },
      { key: 'cwp', device: '冷却水泵', param: '频率反馈', unit: 'Hz', kind: 'pump' },
      { key: 'secp', device: '二次泵', param: '频率反馈', unit: 'Hz', kind: 'pump' },
      { key: 'ctFreq', device: '冷却塔', param: '风机频率反馈', unit: 'Hz', kind: 'tower' },
      { key: 'ctFan', device: '冷却塔', param: '风机开机数', unit: '台', kind: 'fan' }
    ],
    wind: [
      { key: 'chillerTemp', device: '风冷冷水机组', param: '冷冻水出水温度', unit: '℃', kind: 'chiller' },
      { key: 'chwp', device: '冷冻水泵', param: '频率反馈', unit: 'Hz', kind: 'pump' },
      { key: 'secp', device: '二次泵', param: '频率反馈', unit: 'Hz', kind: 'pump' }
    ]
  };

  /* 切到「不同输出」时预填的最大偏差缺省值 */
  var DEFAULT_DEV = { chiller: '1', pump: '5', tower: '10', fan: '1' };

  /* 演示状态：存量升级后的样子（水泵全部相同；冷机、冷却塔不同输出且不限），
     再演示实施改过的两行：冷却水泵改为不同输出 5 Hz，二次泵改为组内相同 */
  var DEMO_STATE = {
    chillerTemp: { on: true, mode: 'diff', dev: '' },
    chwp: { on: true, mode: 'same', dev: '' },
    cwp: { on: true, mode: 'diff', dev: '5' },
    secp: { on: true, mode: 'group', dev: '' },
    ctFreq: { on: true, mode: 'diff', dev: '' },
    ctFan: { on: true, mode: 'diff', dev: '' }
  };

  var MODE_OPTIONS = [
    { v: 'same', t: '全部相同' },
    { v: 'group', t: '组内相同' },
    { v: 'diff', t: '不同输出' }
  ];

  function injectStyle() {
    if (document.getElementById('analog-rule-table-style')) return;
    var css = [
      '.ar-table { width:100%; border-collapse:collapse; table-layout:auto; }',
      '.ar-table th { background:#F8FAFC; padding:6px 8px; text-align:left; font-size:11px; font-weight:600;',
      '  color:var(--text-secondary); border-bottom:1px solid var(--border); white-space:nowrap; }',
      '.ar-table td { padding:6px 8px; font-size:12px; border-bottom:1px solid var(--border-light); vertical-align:top; }',
      '.ar-table tr:last-child td { border-bottom:none; }',
      '.ar-table tbody tr:hover td { background:#FAFCFF; }',
      '.ar-table .rule-device { display:block; font-size:12px; font-weight:600; color:var(--text-primary); white-space:nowrap; }',
      '.ar-table .rule-param { display:block; font-size:11px; color:var(--text-secondary); margin-top:1px; white-space:nowrap; }',
      '.ar-table td.ar-cell-mid { padding-top:9px; }',
      '.ar-table select.ar-mode { width:96px; height:28px; padding:0 6px; font-size:12px; }',
      '.ar-table input.ar-num { width:60px; height:28px; padding:0 6px; font-size:12px; text-align:center; }',
      '.ar-dev { display:flex; align-items:center; gap:4px; flex-wrap:wrap; max-width:104px; }',
      '.ar-dev .ar-unit { font-size:11px; color:var(--text-secondary); }',
      '.ar-dev .ar-dash { color:var(--text-hint); padding-left:4px; line-height:28px; }',
      'tr[data-mode="same"] .ar-dev .ar-edit, tr[data-mode="group"] .ar-dev .ar-edit { display:none; }',
      'tr[data-mode="diff"] .ar-dev .ar-dash { display:none; }',
      '.ar-dev input.ar-invalid { border-color:var(--danger); color:var(--danger); }',
      '.ar-dev .ar-err { flex-basis:100%; font-size:10.5px; color:var(--danger); line-height:1.4; }',
      '.ar-dev .ar-err:empty { display:none; }',
      '.ar-edit { display:inline-flex; align-items:center; gap:4px; }'
    ].join('\n');
    var style = document.createElement('style');
    style.id = 'analog-rule-table-style';
    style.textContent = css;
    document.head.appendChild(style);
  }

  function esc(s) {
    return String(s === undefined || s === null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stepOf(unit) { return unit === '℃' ? '0.1' : (unit === '台' ? '1' : '0.5'); }

  function rowHtml(row, cols, state) {
    var st = state[row.key] || { on: true, mode: 'same', dev: '' };
    var opts = MODE_OPTIONS.filter(function (o) { return !(row.kind === 'chiller' && o.v === 'group'); });
    var modeSel = '<select class="form-control ar-mode" aria-label="' + esc(row.device + row.param) + ' 输出方式">' +
      opts.map(function (o) { return '<option value="' + o.v + '"' + (o.v === st.mode ? ' selected' : '') + '>' + o.t + '</option>'; }).join('') +
      '</select>';
    var dev = '<div class="ar-dev">' +
      '<span class="ar-dash">—</span>' +
      '<span class="ar-edit"><input type="number" class="form-control ar-num ar-dev-input" min="0" step="' + stepOf(row.unit) + '" placeholder="不限" value="' + esc(st.dev) + '" aria-label="最大偏差">' +
      '<span class="ar-unit">' + row.unit + '</span></span>' +
      '<span class="ar-err"></span></div>';
    var extra = cols.map(function (c) {
      var v = c.values && c.values[row.key] !== undefined ? c.values[row.key] : '';
      return '<td class="ar-cell-mid"><input type="number" class="form-control ar-num' + (c.grid ? ' ar-grid' : '') + '" value="' + esc(v) + '" aria-label="' + esc(c.label) + '"></td>';
    }).join('');
    return '<tr data-row="' + row.key + '" data-kind="' + row.kind + '" data-unit="' + row.unit + '" data-mode="' + st.mode + '">' +
      '<td><span class="rule-device">' + row.device + '</span><span class="rule-param">' + row.param + '</span></td>' +
      '<td class="ar-cell-mid"><label class="toggle-switch"><input type="checkbox"' + (st.on ? ' checked' : '') + '><span class="toggle-slider"></span></label></td>' +
      '<td class="ar-cell-mid">' + modeSel + '</td>' +
      '<td class="ar-cell-mid">' + dev + '</td>' +
      extra +
      '</tr>';
  }

  function gridLabel(table) { return table.getAttribute('data-grid-label') || '寻优粒度'; }

  function validateRow(table, tr) {
    var inp = tr.querySelector('.ar-dev-input');
    var err = tr.querySelector('.ar-err');
    if (!inp || !err) return true;
    var msg = '';
    if (tr.getAttribute('data-mode') === 'diff') {
      var raw = inp.value.trim();
      if (raw !== '') {
        var n = Number(raw);
        if (!(n > 0)) {
          msg = '须大于 0';
        } else {
          var g = tr.querySelector('.ar-grid');
          var unit = tr.getAttribute('data-unit') || '';
          var gv = NaN, glabel = gridLabel(table), gtext = '';
          if (g) {
            gv = Number(g.value); gtext = g.value;
          } else if (table.__fixedGrid && table.__fixedGrid[unit]) {
            /* 长周期页没有粒度列：按单位的固定精度校验 */
            gv = table.__fixedGrid[unit]; glabel = '精度'; gtext = String(gv);
          }
          if (gv > 0) {
            var k = n / gv;
            if (Math.abs(k - Math.round(k)) > 1e-6) msg = '须为' + glabel + ' ' + gtext + ' ' + unit + ' 的整数倍';
          }
        }
      }
    }
    inp.classList.toggle('ar-invalid', !!msg);
    err.textContent = msg;
    return !msg;
  }

  function bind(table) {
    if (table.__arBound) return;
    table.__arBound = true;
    table.addEventListener('change', function (e) {
      var tr = e.target.closest('tr[data-row]');
      if (!tr) return;
      if (e.target.classList.contains('ar-mode')) {
        var mode = e.target.value;
        tr.setAttribute('data-mode', mode);
        var inp = tr.querySelector('.ar-dev-input');
        if (mode === 'diff' && inp && inp.value.trim() === '' && !inp.__cleared) {
          inp.value = DEFAULT_DEV[tr.getAttribute('data-kind')] || '';
        }
      }
      validateRow(table, tr);
    });
    table.addEventListener('input', function (e) {
      var tr = e.target.closest('tr[data-row]');
      if (!tr) return;
      if (e.target.classList.contains('ar-dev-input')) e.target.__cleared = e.target.value.trim() === '';
      validateRow(table, tr);
    });
  }

  function mount(table, opts) {
    if (!table) return;
    injectStyle();
    opts = opts || {};
    var system = opts.system === 'wind' ? 'wind' : 'water';
    var cols = opts.cols || [];
    var state = opts.state || DEMO_STATE;
    var gridCol = cols.filter(function (c) { return c.grid; })[0];
    if (gridCol) table.setAttribute('data-grid-label', gridCol.label);
    table.__fixedGrid = gridCol ? null : (opts.fixedGrid || null);
    table.classList.add('ar-table');
    var head = '<thead><tr><th>规则名称</th><th style="width:56px;">启用开关</th>' +
      '<th style="width:104px;">输出方式</th><th style="width:112px;">最大偏差</th>' +
      cols.map(function (c) {
        return '<th' + (c.width ? ' style="width:' + c.width + 'px;"' : '') + '>' + esc(c.label) + '<span class="required">*</span></th>';
      }).join('') +
      '</tr></thead>';
    var body = '<tbody>' + ROWS[system].map(function (r) { return rowHtml(r, cols, state); }).join('') + '</tbody>';
    table.innerHTML = head + body;
    bind(table);
  }

  function validate(table) {
    if (!table) return true;
    var ok = true;
    table.querySelectorAll('tr[data-row]').forEach(function (tr) {
      if (!validateRow(table, tr)) ok = false;
    });
    if (!ok) {
      var first = table.querySelector('.ar-invalid');
      if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }
    return ok;
  }

  global.AnalogRuleTable = { mount: mount, validate: validate, ROWS: ROWS, DEFAULT_DEV: DEFAULT_DEV, DEMO_STATE: DEMO_STATE };
})(window);
