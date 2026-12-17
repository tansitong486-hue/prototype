/* v3.1 需求 13.5。仅原型演示，来源取轮次标识，执行组和步骤均为示例数据。 */
window.DispatchTrace = (function () {
  'use strict';
  const css = document.createElement('style');
  css.textContent = `
    .gx .trace-link,.lpv .trace-link,.demo-bar .trace-link {color:#1e40af;font-size:13px;line-height:1.6;cursor:pointer;background:transparent;border:0;padding:2px 5px;font-weight:500}
    .trace-link:hover{text-decoration:underline}
    .trace-link:focus-visible,.trace-box summary:focus-visible{outline:2px solid #3154c5;outline-offset:1px}
    .gx .tb .trace-cell,.lpv .tb .trace-cell {padding:6px 0;height:auto;white-space:normal;text-align:left;overflow:visible}
    .trace-box {border:1px solid #dce4ef;border-radius:8px;background:#fff;overflow:hidden;font:13px/1.55 "PingFang SC","Microsoft YaHei",sans-serif;color:#192b40}
    .trace-box summary {display:flex;align-items:center;flex-wrap:wrap;gap:6px 14px;padding:11px 14px;background:#f6f8fb;cursor:pointer;list-style:none}
    .trace-box summary::-webkit-details-marker {display:none}
    .trace-box summary::before {content:'›';font-size:19px;line-height:16px;color:#526a89}
    .trace-box[open] summary::before {transform:rotate(90deg)}
    .trace-box small {font-size:12px;color:#53667c}
    .trace-box .trace-status {margin-left:auto;font-size:12px;background:#fff0ed;color:#b12d22;padding:2px 9px;border-radius:5px}
    .trace-box .ts-ok {color:#087751;background:#e8f7f0}
    .trace-box .ts-busy {color:#1e40af;background:#e9f1ff}
    .trace-meta {display:flex;align-items:center;flex-wrap:wrap;gap:6px 16px;padding:8px 14px;border-bottom:1px solid #edf1f6}
    .trace-meta .trace-link {margin-left:auto}
    .trace-step {display:grid;grid-template-columns:28px 90px minmax(128px,1fr) 65px minmax(190px,1.7fr);align-items:start;gap:8px;padding:10px 14px;border-bottom:1px solid #edf1f6}
    .trace-step:last-child {border-bottom:0}
    .trace-step time,.trace-box summary time {font-variant-numeric:tabular-nums;color:#50637a}
    .trace-step em {font-style:normal;font-weight:600}
    .trace-step .t-fail {color:#bf3024}.trace-step .t-ok {color:#087751}.trace-step .t-busy {color:#1e40af}
    .trace-step .t-idle {color:#7c8999}
    .trace-context {padding:8px 14px;background:#eef4ff;color:#29478b;display:flex;align-items:center;justify-content:space-between;border-radius:6px}
    .trace-note {font-size:12px;color:#637187;margin-left:10px}
    .trace-origin {outline:2px solid #5277d8;outline-offset:-2px;background:#eef4ff!important}
    @media(max-width:900px){.trace-step{grid-template-columns:22px 62px 1fr 62px}.trace-step small{grid-column:3/-1}}
  `;
  document.head.appendChild(css);
  const esc = s => String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
  const kind = { '失败':'fail', '成功':'ok', '执行中':'busy', '未执行':'idle' };
  function rows(group) {
    const g = group;
    const source = g.expired ? '<small>原寻优记录已不可用</small>' :
      '<button type="button" class="trace-link" data-trace-back="'+esc(g.source)+'">查看来源轮次 · '+esc(g.round)+'</button>';
    return '<tr><td class="trace-cell" colspan="3"><details class="trace-box" data-trace-id="'+esc(g.id)+'"'+(g.open ? ' open':'')+'>'+
      '<summary><b>'+esc(g.title)+'</b><time>'+esc(g.at)+'</time><small>'+esc(g.actor)+' · '+esc(g.id)+'<span class="switch-annotation"> · 演示数据</span></small>'+
      '<span class="trace-status ts-'+kind[g.status]+'">'+g.status+'</span></summary>'+
      '<div class="trace-meta"><span>'+esc(g.policy)+'</span><small>'+esc(g.limits)+'</small>'+source+'</div>'+
      (g.check ? '<div class="trace-extra">停机前复核 · '+esc(g.check)+'</div>':'')+
      (g.companions?.length ? '<div class="trace-extra">伴随动作 · '+g.companions.map(esc).join('；')+'</div>':'')+
      (g.tail?.length ? '<details class="trace-extra"><summary>计划参数（'+g.tail.length+' 项）</summary>'+g.tail.map(esc).join('<br>')+'</details>':'')+
      g.steps.map(([at,action,status,detail],i)=>'<div class="trace-step"><small>'+ (i+1) +'</small><time>'+esc(at || '—')+'</time><span>'+esc(action)+'</span><em class="t-'+kind[status]+'">'+status+'</em><small>'+esc(detail)+'</small></div>').join('')+
      '</details></td></tr>';
  }
  function jump(groups,id) {
    const matched = groups.filter(g=>g.source===id && !g.expired);
    return matched.length ? '<button type="button" data-trace-go="'+esc(id)+'" class="trace-link">查看下发记录（'+matched.length+' 次）</button>' : '';
  }
  function context(groups,id) {
    if (!id || !groups.length) return '';
    return '<tr><td colspan="3" class="trace-cell"><div class="trace-context"><b>'+esc(groups[0].round)+' 轮次 · '+groups.length+' 次下发</b><button type="button" class="trace-link" data-trace-all>全部下发记录</button></div></td></tr>';
  }
  function samples(long, round, prior) {
    const day = long ? '2026-11-05 ' : '2026-12-15 ';
    const prefix = long ? 'L' : 'G';
    const hour = long ? '12' : '21';
    const base = long ? 0 : 30;
    const time = m => String(+hour + Math.floor((base+m)/60)).padStart(2,'0')+':'+String((base+m)%60).padStart(2,'0');
    const timeout = long ? 20 : 30;
    const group = {source:round,round:day+time(0),policy:long?'长周期首时段 · 分步启停策略':'全局寻优 · 分步启停策略',
      title:'开启 CH03，停用 CH02',actor:'手动下发',limits:'到位上限 '+timeout+' 分钟 · 稳定 20 分钟 · 复核上限 30 分钟 · 最低功率 20%'};
    return [
      {...group,id:prefix+'-03',at:day+time(8),status:'失败',open:true,check:'新机 160 kW / 额定 500 kW，32%（要求 ≥ 20%） · 供水 9.1 ℃ ≤ 10 ℃ · 800 kW ≤ 剩余 1000 kW',steps:[
        [time(8),'CH03　停机 → 开机','成功',time(13)+' 已开启，'+time(33)+' 已稳定。出水温度设为 9 ℃。'],
        [time(33),'CH02　开机 → 停机','失败','停机前检查通过。'+time(33+timeout)+' 仍在运行，等待 '+timeout+' 分钟超时。'],
        [null,'冷冻泵频率　45 → 42 Hz','未执行','切机中止，未发出指令。']]},
      {...group,id:prefix+'-02',at:day+time(5),status:'失败',steps:[
        [time(5),'CH03　停机 → 开机','失败','首次写入失败，'+time(6)+' 自动重发仍失败。'],
        [null,'CH02　开机 → 停机','未执行','原机继续运行。'],
        [null,'冷冻泵频率　45 → 42 Hz','未执行','未发出指令。']]},
      {...group,source:prior,round:day+(long?'11:00':'20:23'),id:prefix+'-01',at:day+(long?'11:07':'20:30'),
        title:long?'调整冷冻泵频率':'加开 CT04',actor:'自动下发',status:'成功',limits:'单次下发',steps:[
        [long?'11:07':'20:30',long?'冷冻泵频率　45 → 42 Hz':'CT04　停机 → 开机','成功','写入成功。']]},
      {...group,source:null,expired:true,id:prefix+'-00',at:long?'2025-10-08 09:10':'2025-11-09 08:30',title:'调整冷冻泵频率',actor:'自动下发',status:'成功',limits:'历史下发',steps:[
        [long?'09:10':'08:30','冷冻泵频率　46 → 45 Hz','成功','写入成功。']]}
    ];
  }
  return { rows,jump,context,samples };
})();
