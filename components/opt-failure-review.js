/* v3.2 需求 05。仅格式化原有文字位。模拟输入示范记录接口，不重算设备约束或执行状态。 */
(function () {
  'use strict';
  const catalog = window.OptFailureExamples.rows;
  // 用只读样例核对已有入口按权限隐藏。正式权限由原页面提供。
  const noConfig=new URLSearchParams(location.search).get('view05')==='readonly';
  const eligible=id=>!(id>=164&&id<=186 || id>=220&&id<=231);
  const anchor = /^#failure05-(\d{1,3})$/.exec(location.hash);
  const requested = anchor ? Number(anchor[1]) : 0;
  const escape = s => String(s ?? '').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  function sample(id, overrides) {
    const base = catalog[id - 1];
    const row=Object.assign({},base && base.id===id && eligible(id) ? base : catalog[218],overrides);
    if(noConfig && row.id===232)row.advice='联系配置负责人，提供 AC2 和本轮时间。';
    return row;
  }

  // 只在同一轮、同一判断范围内汇总。没有完整统计时不从若干示例外推。
  function prioritise(data, coverage = {}) {
    const result = new Map();
    const ids=coverage.evaluated || [];
    const universe = new Set(coverage.complete===true && ids.every(id=>id!=null && id!=='') ? ids : []);
    const records = data.map(v=>typeof v==='number'?sample(v):v).filter(v=>v && v.problem);
    if (!records.length) records.push(sample(219));
    for(const [index,input] of records.entries()){
      const r={...input,object:input.object||input.device,objectId:input.objectId||input.deviceId};
      const urgent=r.risk===true||r.level==='risk';
      const key=JSON.stringify([r.round,r.range,r.period,r.scheme,r.at,r.evidence,r.objectId||r.object,r.param,
        r.source,r.direction,r.code||r.id||r.problem,r.value,r.limit,r.unit,r.problem,r.advice]);
      if(!result.has(key))result.set(key,{...r,order:index,hits:new Set()});
      const it=result.get(key);
      it.urgent=it.urgent||urgent;
      it.blocking=it.blocking||r.blocking===true;
      for (const id of r.affected || []) if(universe.has(id))it.hits.add(id);
    }
    const groups=new Map();
    for (const it of result.values()){
      const rank=it.urgent ? 1 : it.blocking ? 2 : it.hits.size && it.hits.size===universe.size ? 3 :
        it.hits.size ? 4 : 5;
      const merge=it.objectId && it.object && it.code && it.param && it.problem.includes('{设备}') && !it.urgent;
      const key=merge ? JSON.stringify([rank,it.round,it.period,it.range,it.scheme,it.at,it.evidence,it.code,it.param,
        it.source,it.direction,it.value,it.limit,it.unit,it.problem,it.advice]) : it.order;
      if(!groups.has(key))groups.set(key,{...it,rank,names:new Map(),hits:new Set()});
      const g=groups.get(key);
      if(it.object)g.names.set(it.objectId||it.object,it.object);
      it.hits.forEach(id=>g.hits.add(id));
    }
    return Array.from(groups.values(),v=>{
      const named=Array.from(v.names.values());
      const names=Array.from(v.names.entries(),([id,name])=>named.indexOf(name)===named.lastIndexOf(name)?name:name+'（'+id+'）');
      const devices=names.join('、');
      const fill=text=>{
        const s=String(text||'');
        if(s.includes('{设备}'))return s.replaceAll('{设备}',devices||'相关设备');
        if(s===v.problem && devices && !s.includes(devices))return devices+' · '+s;
        return s;
      };
      return {...v,problem:fill(v.problem),advice:fill(v.advice||sample(219).advice)};
    }).sort((a,b)=>a.rank-b.rank || (a.rank===4 ? b.hits.size-a.hits.size : 0) || a.order-b.order);
  }
  function lines(item,extra=item?.others||[],coverage=item?.coverage){
    const list=prioritise([item,...extra],coverage);
    const pair = y => '<span class="opt05'+(y.urgent?' opt05-risk':'')+'"><span><strong>问题</strong>'+
       escape(y.problem)+'</span><span><strong>处理建议</strong>'+escape(y.advice)+'</span></span>';
    // 风险始终逐条显示，普通问题仅在没有风险时展开首项。
    const visible=list.filter((v,i)=>i===0||v.urgent);
    const rest=list.slice(visible.length);
    return visible.map(pair).join('')+(rest.length?'<details class="opt05-more"><summary>查看其他 '+
       rest.length+' 个问题</summary>'+rest.map(pair).join('')+'</details>':'');
  }

  // 机房两种视图共用同一轮次口径。保留原安全恢复动作，统计不读调整项数、下发或回读状态。
  function roomOutcome(r) {
    const status=r.status||r.tag;
    const kind=r.recoveryKind;
    if(kind==='partial'||r.shot?.rooms?.state==='部分恢复'||status==='部分恢复')return 'other';
    // 上一轮未算完而未启动的轮次不计失败，也不中断连续失败次数，补写的跳过记录相同。
    if([status,r.tag].includes('本轮未启动'))return 'pending';
    // 既有算法的计算异常、无可行方案与正式返回的寻优失败同样计入。
    if([status,r.tag,r.result_code].some(v=>['寻优失败','ERROR','计算异常','无可行方案','NO_FEASIBLE'].includes(v)))return 'fail';
    if(status==='安全恢复'||status==='SAFETY_RECOVERY'||kind==='full'){
      return kind==='full' && r.formalSuccess===true ? 'ok' : 'other';
    }
    if(r.failed||r.issue05||r.formalSuccess===false)return 'other';
    return ['节能调优','ACCEPT','SUCCESS'].includes(status)?'ok':'other';
  }

  // 由各页传入同一系统/机房、同类型、同策略的原始轮次，按本轮时间倒序。
  // 生产接口直接返回历史摘要。演示在内存内从模拟轮次计算，不能从页面筛选结果或下发记录推断。
  function history(rows,selected,complete=false) {
    const head=rows[selected];
    if(!head)return null;
    const seen=new Set([head.key || head.at]);
    let count=head.state==='fail'?1:0, counting=count>0, previous=null, gap=false;
    let last=head;
    for(let i=selected+1;i<rows.length;i++){
      const r=rows[i];
      if(!r){gap=true;break;}
      if(r.scope!==head.scope || r.strategy!==head.strategy || r.mode!==head.mode || seen.has(r.key || r.at))continue;
      if(r.state==='pending' && !r.gap)continue;
      seen.add(r.key||r.at);
      if(last.gap || !r.at || !head.at || r.at>=last.at || !['ok','fail','other'].includes(r.state)){
        gap=true;break;
      }
      if (counting && r.state==='fail')count++;
      else counting=false;
      if (r.state==='ok'){previous={...r,index:i};break;}
      last=r;
    }
    const unknown=!previous&&(gap||!!last.gap||!complete);
    const uncertain=counting&&unknown;
    let time='';
    if(previous){
      time=previous.at.slice(0,10)===head.at.slice(0,10) ? previous.at.slice(11,16)
        : previous.at.slice(0,4)===head.at.slice(0,4) ? previous.at.slice(5,16) : previous.at.slice(0,16);
    }
    return {count,uncertain,previous,time,unknown};
  }
  function summary(h,onlyLast=false){
    if(!h)return '';
    const n=(!onlyLast && h.count) ? '连续失败'+(h.uncertain?'至少 ':' ')+h.count+' 轮' : '';
    const t=h.time ? '最近成功 '+h.time : h.unknown?'最近成功时间未知':'当前策略暂无成功记录';
    return '<span class="opt05-meta">'+(n?'<strong>'+n+'</strong> · ':'')+escape(t)+'</span>';
  }
  // 评审样例：覆盖对象为每个独立试算的方案，不按试算次数累计。
  function globalExamples(x) {
    if(x.id!==85 || !x.fullScope)return lines(x);
    const compared=['a','b','c','d'];
    return lines(sample(83,{affected:['d']}),
      [sample(69,{affected:['b','c','c']}),{...x,affected:compared}],
      {complete:true,evaluated:compared});
  }
  function pumpConflict(){
    const issue=object=>({objectId:object,object,code:'frequency-range',param:'频率',
      value:35,limit:32,unit:'Hz',direction:'冲突',source:'低负荷、夜间',blocking:true,
      problem:'{设备} 的频率下限 35 Hz 高于上限 32 Hz。',
      advice:sample(30).advice});
    return lines(issue('P01'),[issue('P01'),issue('P02')]);
  }
  // 机房原二维时间选择器。历史只读与“是否有问题”独立，旧轮的变量仍允许查看。
  function bindRecordTime(rounds,index,move,active=()=>true){
    const day=document.querySelector('#optRecordsTimeBar input[type=date]');
    const time=document.getElementById('optRoundTimeInput');
    const onTime=()=>{
      if(!active())return;
      const t=time.value.length===5 ? time.value+':00' : time.value;
      const target=day.value===day.defaultValue?rounds.findIndex(r=>r.time===t):-1;
      if(target>=0){move(target-index());return;}
      day.value=day.defaultValue;
      time.value=rounds[index()].time;
      time.setCustomValidity('该时刻没有记录，已保留原轮次。');
      time.reportValidity();time.setCustomValidity('');
    };
    day.addEventListener('change',onTime);
    time.addEventListener('change',onTime);
  }
  function roomActions(reason,historical){
    const title=document.querySelector('#optExplainBar .oe-kicker');
    if(title)title.textContent=historical?'历史寻优结论 · 只读':'本轮寻优结论';
    const actions=document.querySelectorAll('#btnManualDeliver,button[onclick^="openModal"][onclick*="modalPwdConfirm"]');
    for(const btn of actions){
      if(reason){
        if(!btn.hasAttribute('data-blocked05')){
          btn.dataset.blocked05=btn.disabled?'1':'0';btn.dataset.title05=btn.title;
        }
        btn.disabled=true;btn.title=reason;
      }else if(btn.hasAttribute('data-blocked05')){
        btn.disabled=btn.dataset.blocked05==='1';btn.title=btn.dataset.title05;
        delete btn.dataset.blocked05; delete btn.dataset.title05;
      }
    }
    const order=document.getElementById('modalPwdConfirm');
    if(order)order.inert=!!reason;
    if(reason){
      order?.classList.remove('show');
      const panel=document.getElementById('modalDispatch');
      if(panel && document.getElementById('dispatchConfirmBtn')?.textContent!=='确认回退'){
        panel.inert=true;
        panel.classList.remove('show');
        document.getElementById('dispatchModalBody').replaceChildren();
      }
    }
  }
  // 仅为原型已绑定策略的独立模拟回退目标，不能作为现场默认值。
  // 每行对应策略保存的对象、控制点、值。当前值只读设备反馈，不看选中轮次或 AI 建议。
  function roomRollback(devices){
    const policies={
      '末端机房回退':[['AC2','V1',19],['AC6','V2',100]],
      '温度超限紧急增冷回退策略':[['AC2','V1',19],['AC2','V2',100],['AC6','V2',100]],
      '全量回退策略':[['AC2','V1',21],['AC2','V2',100],['AC6','V1',21],['AC6','V2',100]],
      '最小干预回退策略':[['AC2','V1',21]],
      '水泵、冷水主机故障安全回退策略':[['AC2','V2',100],['AC6','V2',100]],
      '阈值回退策略':[['AC2','V1',19],['AC6','V1',19]]
    };
    const policy=document.querySelector('.status-item .value[onclick*="modalSafetySelect"]')?.textContent.trim();
    const planned=Object.hasOwn(policies,policy)?policies[policy]:[];
    const rows=planned.map(([id,point,target])=>{
      const ac=devices.find(v=>v.id===id);
      if(!ac || (point==='V1'&&ac.controlVar!=='送风温度设定') || ac[point]==null || ac[point]==='-' || !Number.isFinite(Number(ac[point])))return '';
      const label=point==='V1'?'送风温度设定':'水阀最大开度',unit=point==='V1'?'℃':'%';
      return '<tr><td>'+id+'</td><td>'+label+'</td><td>'+escape(ac[point])+unit+'</td><td>'+target+unit+
        '</td><td><input class="dispatch-val" type="text" value="'+target+'"></td></tr>';
    });
    const valid=rows.length>0 && rows.every(Boolean);
    document.getElementById('dispatchConfirmBtn').disabled=!valid;
    document.getElementById('dispatchModalBody').innerHTML=valid?
      '<div class="dispatch-section">'+escape(policy)+' · 策略回退值（示例）</div><table class="dispatch-table"><thead><tr><th>设备</th><th>下发属性</th><th>当前值</th><th>策略回退值</th><th>下发值</th></tr></thead><tbody>'+
        rows.join('')+'</tbody></table>':'未取得完整回退目标，请核对当前绑定的安全回退策略。';
  }
  window.OptIssue=Object.freeze({sample,lines,requested,prioritise,history,roomOutcome,summary,globalExamples,pumpConflict,bindRecordTime,roomActions,roomRollback,noConfig});
})();
