/* 节能对比与原型共用。两块明细均跟随最近一次成功查询，不读取尚未查询的表单。 */
window.SavingReview = (() => {
  'use strict';
  const E = window.SavingEngine, num = E.num;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const hours = trial => `${num(trial.hours, 0)}/${num(trial.aiHours, 0)} 小时（${num(trial.coverage, 1)}%）`;
  const label = p => esc(p.text || p.name) + (p.unit ? `（${esc(p.unit)}）` : '');

  function periodText(clock, [a,b]) {
    const start = clock.hourText(a), end = clock.hourText(b);
    return start.slice(0,10) === end.slice(0,10)
      ? `${start.replace('T',' ')}～${end.slice(11)}`
      : clock.segText([start, end]);
  }

  // 只在同一档内两组取值确实完全分离时指出方向，不能从总体极值推断联合工况。
  function mismatch(result, input, names) {
    const fallback = `${num(result.aiHours,0)} 个节能有效小时中，没有一个小时的全部条件与初始工况落在同一档。`;
    if (input.conds.length !== 2) return fallback;
    const ai = result.samples.filter(s => s.kind === 'ai' && s.at);
    for (const i of [0,1]) {
      const bin = ai[0].at[i];
      if (!ai.every(s => s.at[i] === bin)) continue;
      const base = result.samples.filter(s => s.kind === 'base' && s.at && s.at[i] === bin);
      if (!base.length) continue;
      const j = 1 - i, a = base.map(s => s.v[j]), b = ai.map(s => s.v[j]);
      const higher = Math.min(...a) > Math.max(...b);
      if (!higher && Math.max(...a) >= Math.min(...b)) continue;
      const edge = higher ? Math.min(...a) : Math.max(...a);
      const other = higher ? Math.max(...b) : Math.min(...b);
      if (num(edge,1) === num(other,1)) continue;
      const unit = esc(input.conds[j].unit);
      return `${names[i]}在 ${E.rangeText(bin,input.conds[i].width)} ${esc(input.conds[i].unit)} 时，初始工况的${names[j]}${higher ? '最低' : '最高'}为 ${num(edge,1)} ${unit}，${higher ? '高于' : '低于'}节能工况的${higher ? '最高' : '最低'}值 ${num(other,1)} ${unit}。`;
    }
    return fallback;
  }


  function noSampleReason(result) {
    return [['base','初始工况'],['ai','节能工况']].map(([kind, name]) => {
      if (result[kind + 'Hours']) return '';
      const rows = result.samples.filter(s => s.kind === kind);
      if (!rows.length) return '<p>' + name + '尚无已结束的小时。</p>';
      const causes = Object.keys(result.drop).map(why => {
        const n = rows.filter(s => s.why === why).length;
        return n ? why + ' ' + num(n,0) + ' 小时' : '';
      }).filter(Boolean);
      return '<p>' + name + '已剔除 ' + num(rows.length,0) + ' 小时（' + causes.join('，') + '）。</p>';
    }).join('');
  }

  function candidateText(stats, failure) {
    if (failure) return failure;
    if (!stats.free) return '节能时段前后 30 天内，没有未占用的完整小时。';
    const dropped = Object.entries(stats.drop).filter(([,n]) => n)
      .map(([why,n]) => `${why} ${num(n,0)} 小时`).join('，');
    return `未占用的 ${num(stats.free,0)} 小时中，${num(stats.valid,0)} 小时可补入${dropped ? '（' + dropped + '）' : ''}。`;
  }

  function noPlan(report, result, input, failure) {
    const {trials, stats} = report;
    const best = trials.flatMap(t => [t.plain, t.added]).filter(Boolean)
      .reduce((a,b) => b.coverage > a.coverage ? b : a);
    const gain = best.coverage - result.coverage;
    if (failure) return failure;
    if (gain > 0) return `最好能匹配 ${hours(best)}，提高了 ${num(gain,2)} 个百分点，未达到推荐所需的 ${E.GAIN} 个百分点。`;
    if (!result.baseHours && !stats.valid) return '没有可用的初始样本，请检查初始时段和测点数据。';
    if (stats.tooLong) return '补入相近时段会超过 366 天，请先缩短初始时段。';
    if (stats.tooMany) return '补入相近时段会超过 10 段，请先合并或减少初始时段。';
    if (stats.lostToTransition) return '补入时段后需要扣除切换过渡，可匹配的小时数没有增加。';
    if (stats.smallGain) return '补入单段新增的匹配小时不足节能有效小时的 5%。';
    if (stats.disjoint?.length) {
      const i = stats.disjoint[0], c = input.conds[i];
      return `按最宽试算档宽 ${trials[trials.length-1].widths[i]} ${c.unit}，${c.text || c.name}仍没有共同档位。请补充更接近的初始时段。`;
    }
    if (trials.length === 1 && !stats.valid) return '没有可补的有效小时，当前工况条件也没有可继续放宽的档宽。';
    return result.hours ? `已试 ${trials.length} 组档宽，匹配覆盖率没有提高。` :
      `已试 ${trials.length} 组档宽，仍没有同时满足所有条件的小时。请延长对比时段。`;
  }

  function planHtml(plan, index, input, clock, names, result) {
    const changes = [];
    const cut = result.aiHours - plan.aiHours;
    const transition = cut ? '扣除 ' + cut + ' 小时切换过渡后' : '';
    if (plan.days.length) changes.push('把 ' + plan.days.map(d => periodText(clock,d)).join('、') + ' 补入初始工况');
    input.conds.forEach((c,i) => {
      if (plan.widths[i] !== c.width) changes.push(`将${names[i]}档宽改为 ${esc(plan.widths[i])} ${esc(c.unit)}`);
    });
    const widened = plan.loads.some(({i}) => plan.widths[i] !== input.conds[i].width);
    return `<div class="sc-plan"><div>
      <b>${index ? '备选' : '建议'}${changes.join('，')}</b>，${transition}预计匹配 <strong>${hours(plan)}</strong>
      ${plan.days.length ? '<div class="sc-warn">请先确认补入时段未开 AI。</div>' : ''}
      ${widened ? '<div class="sc-warn">档宽放大后，负荷差异可能影响节能率。</div>' : ''}
      </div>
      <button type="button" class="btn btn-pill${index ? ' is-ghost' : ''}" data-plan="${index}">${index ? '只改档宽查询' : '按建议查询'}</button>
    </div>`;
  }

  function trialHtml(report, input, result, names, failure, clock) {
    const { trials, stats, suggestion, alternative } = report;
    const head = input.conds.map((c,i) => `<th>${names[i]}档宽 ${esc(c.unit)}</th>`).join('');
    const rows = trials.map(({widths,plain,added}) => `<tr>
      ${widths.map(w => '<td>' + esc(w) + '</td>').join('')}
      <td>${hours(plain)}</td><td>${added ? hours(added) : '—'}</td><td>${added ? added.periods.map(d => periodText(clock,d)).join('<br>') : '—'}</td></tr>`).join('');
    const means = plan => plan.loads.map(({i,before,after,diff}) =>
      `<p>${names[i]}均值（初始 / 节能） ${num(before,1)} / ${num(after,1)} ${esc(input.conds[i].unit)}，相差 ${num(Math.abs(diff),1)} ${esc(input.conds[i].unit)}</p>`).join('');
    const range = (kind,i) => {
      const values = result.samples.filter(s => s.kind === kind && !s.why).map(s => s.v[i]);
      return `${num(Math.min(...values),1)}～${num(Math.max(...values),1)}`;
    };
    const ranges = !result.hours && result.baseHours ? input.conds.map((c,i) =>
      `<p>${names[i]}　初始 ${range('base',i)} ${esc(c.unit)}，节能 ${range('ai',i)} ${esc(c.unit)}</p>`).join('') : '';
    return `<details class="sc-trials"><summary>${alternative ? '查看备选和试算明细' : '查看试算明细'}</summary>
      ${!result.hours ? '<p>本次参与对比的初始和节能小时数、可比档数均为 0。</p>' : ''}
      ${suggestion ? '<p>建议方案预计有 ' + num(suggestion.baseOk,0) + ' 个初始小时参与对比，按 ' + input.transitionHours + ' 小时过渡重算。</p>' + means(suggestion) : ''}
      ${alternative ? '<div class="sc-alt">' + planHtml(alternative,1,input,clock,names,result) + means(alternative) + '</div>' : ''}
      ${ranges}
      ${!failure ? '<p>' + candidateText(stats, '') + '</p>' : ''}
      <div class="sc-scroll"><table class="sc-table"><thead><tr>${head}<th>原时段</th><th>补时段后</th><th>试算补入的初始时段</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p>表中为可比小时 / 节能有效小时。— 表示本组未补时段。功率类最多放宽到节能有效样本均值绝对值的 20%，不缩小当前档宽。</p>
      <p>覆盖率至少提高 ${E.GAIN} 个百分点才推荐。优先采用第一组达到 50% 的档宽，均未达到时取覆盖率最高的一组。</p>
    </details>`;
  }

  async function advise({box, input, result, clock, names, load, active, apply, errorText}) {
    box.classList.toggle('is-hidden', !result.aiHours || result.coverage >= E.GOOD);
    if (box.classList.contains('is-hidden')) { box.replaceChildren(); return; }
    const lead = result.hours ? '<p>匹配的时间偏少，结果代表性不够。</p>' : '';
    box.innerHTML = lead + '<p>正在试算可补时段和档宽…</p>';
    try {
      let periods = E.candidatePeriods(input, clock), series, failure = '';
      if (periods.length) {
        try { series = await load(E.fetchRanges({base: periods}, input.now)); }
        catch (err) {
          failure = errorText(err, '补充时段取数失败，请重新查询。') + ' 本次仅试算原时段的档宽。';
          periods = [];
        }
      }
      if (!active()) return;
      const report = E.analyze({ ...input, series }, periods, result);
      const plans = [report.suggestion, report.alternative].filter(Boolean);
      const body = plans.length
        ? (failure ? '<p>' + esc(failure) + '</p>' : '') + planHtml(plans[0], 0, input, clock, names, result)
        : '<b>暂无可用建议</b>　' + esc(noPlan(report, result, input, failure));
      box.innerHTML = lead + body + trialHtml(report, input, result, names, failure, clock);
      box.querySelectorAll('[data-plan]').forEach(button => {
        button.onclick = () => {
          if (!active()) return;
          const plan = plans[Number(button.dataset.plan)];
          const base = plan.days.length ? mergeBase(input.segs.base, plan.days) : input.segs.base;
          apply(plan.widths.slice(), base.map(seg => seg.map(clock.hourText)));
        };
      });
    } catch (err) {
      console.error(err);
      if (active()) box.textContent = '推荐试算失败，请重新查询。当前对比结果仍可查看和导出。';
    }
  }

  function mergeBase(base, extra) {
    const out = [];
    for (const [a,b] of base.concat(extra).sort((x,y) => x[0] - y[0])) {
      const prev = out[out.length - 1];
      if (prev && prev[1] === a) prev[1] = b;
      else out.push([a,b]);
    }
    return out;
  }

  function hourText(clock, t) {
    const text = clock.hourText(t);
    return text.replace('T', ' ') + '–' + String(Number(text.slice(11,13)) + 1).padStart(2,'0') + ':00';
  }

  // 核对某小时的原单位归整点。点的去留和整小时是否参与是两层判断。
  function pointsHtml(input, sample) {
    const points = E.inspectHour(input, sample.t);
    const values = sample.at ? input.conds.map((c,i) =>
      esc(c.text || c.name) + ' ' + num(sample.v[i],4) + ' ' + esc(c.unit)).join('，') : '';
    const heads = [input.power, ...input.conds].map((p,i) =>
      `<th>${label(p)}<br>保留 ${points[i].filter(x => !x.why).length} / 12 点</th>`);
    const rows = points[0].map((_, j) => `<tr><th>${String(j * 5).padStart(2,'0')} 分</th>` +
      points.map(list => {
        const {value, why} = list[j];
        return `<td>${value ?? '—'}${why ? ' <span class="sc-warn">' + why + '</span>' : ''}</td>`;
      }).join('') + '</tr>');
    return `<div class="sc-points"><p>5 分钟归整值按测点原单位显示。标记的点不计入均值，每个测点至少保留 6 点。${sample.why ? '本小时已剔除，原因是' + sample.why + '。' : ''}</p>
      ${values ? '<p>分档取值（保留 4 位小数）　' + values + '</p>' : ''}
      <table class="sc-table"><thead><tr><th>时刻</th>${heads.join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
  }

  function history(node, input, result, clock) {
    const size = 24;
    const { samples, bins } = result;
    let page = 1, chosen = null;
    const find = id => node.querySelector('[data-' + id + ']');
    const unit = c => c.unit ? ' ' + esc(c.unit) : '';
    const heads = input.conds.map(c => `<th>${label(c)}<small>小时均值 · 所在档</small></th>`).join('');
    node.innerHTML = `<div class="sc-top"><h2>逐小时明细</h2><button type="button" class="sc-close" data-dismiss aria-label="关闭逐小时明细" autofocus>×</button></div>
      <div class="sc-top"><div class="sc-controls">
        <select aria-label="工况类别" data-kind><option value="">全部工况</option><option value="base">初始工况</option><option value="ai">节能工况</option></select>
        <select aria-label="参与状态" data-state><option value="">全部状态</option><option>已参与</option><option>未匹配</option><option>已剔除</option>
        ${Object.keys(result.drop).map(why => `<option value="${why}">剔除 · ${why}</option>`).join('')}</select>
        <input type="date" aria-label="筛选日期" data-date>
        <button type="button" class="sc-link" data-reset>重置筛选</button>
      </div><span class="sc-muted">数据截至 ${clock.hourText(input.now).replace('T',' ')}</span></div>
      <div data-bin-info></div>
      <div data-summary class="sc-summary"></div>
      <div data-viewport class="sc-scroll sc-hour-table"><table class="sc-table">
        <thead><tr><th>时间</th><th>所属时段</th><th>参与状态</th><th>${esc(input.power.text || input.power.name)}（kW）<small>对比功率</small></th>${heads}<th>5 分钟点</th></tr></thead>
        <tbody data-rows></tbody></table></div>
      <div class="sc-pages"><span class="sc-muted">筛选仅影响本表，导出包含全部小时。</span><span data-count></span><button type="button" class="sc-link" data-prev>上一页</button>
        <label>第 <input type="number" min="1" aria-label="页码" data-page> / <span data-pages></span> 页</label>
        <button type="button" class="sc-link" data-next>下一页</button></div>`;
    const kind = find('kind'), state = find('state'), date = find('date');
    let filtered = samples;
    const matches = s => s.status === '已参与';
    const key = s => s.at && s.at.join(',');
    function draw() {
      const pages = Math.max(1, Math.ceil(filtered.length / size));
      page = Math.min(Math.max(1, page), pages);
      const offset = (page - 1) * size;
      find('rows').innerHTML = filtered.slice(offset, offset + size).map((s,i) => {
        const cells = input.conds.map((c,j) => `<td>${num(s.v[j],2)}<small>${s.at ? E.rangeText(s.at[j],c.width) : '—'}</small></td>`).join('');
        const status = s.why ? '已剔除 · ' + s.why : matches(s) ? '已参与' : '未匹配 · ' + s.status;
        return `<tr><td>${hourText(clock,s.t)}</td><td>${s.kind === 'base' ? '初始' : '节能'}第 ${s.seg} 段</td>
          <td><span class="sc-badge ${s.why ? 'sc-out' : matches(s) ? 'sc-in' : ''}">${status}</span></td><td>${num(s.power,1)}</td>${cells}
          <td><button type="button" class="sc-link" aria-expanded="false" data-inspect="${offset+i}">核对</button></td></tr>`;
      }).join('') || `<tr><td class="sc-none" colspan="${input.conds.length + 5}">${samples.length ? '没有符合筛选条件的小时' : '所选时段尚无已结束的小时'}</td></tr>`;
      find('count').textContent = `共 ${num(filtered.length,0)} 小时`;
      find('pages').textContent = pages;
      find('page').max = pages;
      find('page').value = page;
      find('prev').disabled = page === 1;
      find('next').disabled = page === pages;
      find('viewport').scrollTop = 0;
    }
    function filter() {
      const info = find('bin-info');
      info.innerHTML = chosen ? `<div class="sc-bin">当前工况档　${input.conds.map((c,i) => esc(c.text || c.name) + ' ' + E.rangeText(chosen.at[i], c.width) + unit(c)).join('　')}
        <button type="button" class="sc-link" data-clear-bin>查看全部档</button></div>` : '';
      const matchKey = chosen && key(chosen);
      filtered = samples.filter(s => {
        if (chosen && key(s) !== matchKey) return false;
        if (kind.value && s.kind !== kind.value) return false;
        if (date.value && clock.hourText(s.t).slice(0,10) !== date.value) return false;
        if (state.value === '未匹配') return !s.why && !matches(s);
        return !state.value || state.value === s.status || state.value === s.why;
      });
      const used = filtered.filter(matches).length, dropped = filtered.filter(s => s.why).length;
      find('summary').textContent = `已参与 ${num(used,0)} 小时　未匹配 ${num(filtered.length-used-dropped,0)} 小时　已剔除 ${num(dropped,0)} 小时`;
      page = 1;
      draw();
    }
    function reset(bin) {
      chosen = bin;
      kind.value = state.value = date.value = '';
      filter();
    }
    for (const control of [kind,state,date]) control.onchange = filter;
    find('page').onchange = e => { page = Math.trunc(Number(e.target.value)) || 1; draw(); };
    node.onclick = e => {
      const button = e.target.closest('button');
      if (!button) return;
      const data = button.dataset;
      if ('dismiss' in data) node.close();
      if ('prev' in data || 'next' in data) { page += 'prev' in data ? -1 : 1; draw(); }
      if ('reset' in data) reset(null);
      if ('clearBin' in data) { chosen = null; filter(); }
      if ('inspect' in data) {
        const row = button.closest('tr'), expanded = button.getAttribute('aria-expanded') === 'true';
        if (expanded) row.nextElementSibling.remove();
        else {
          const sample = filtered[Number(data.inspect)];
          row.insertAdjacentHTML('afterend', `<tr><td colspan="${input.conds.length+5}" class="sc-expanded">${pointsHtml(input,sample)}</td></tr>`);
        }
        button.setAttribute('aria-expanded', String(!expanded));
        button.textContent = expanded ? '收起' : '核对';
      }
    };
    return binKey => {
      reset(bins.find(b => key(b) === binKey) || null);
      node.showModal();
      node.scrollTop = 0;
      find('viewport').scrollLeft = 0;
    };
  }

  return { advise, history, hourText, noSampleReason, mismatch };
})();
