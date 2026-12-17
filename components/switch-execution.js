/* v3.1 交互原型，按冷站隔离的离线流程。 */
window.SwitchRun = (function(){
'use strict';
const prefix='cs-13.5/v1/',cache=new Map();
const style=document.createElement('style');
style.textContent=`
body:not(.annotation-mode) .switch-lab,body:not(.annotation-mode) .proto-scene-bar,body:not(.annotation-mode) .trace-note,body:not(.annotation-mode) .switch-annotation{display:none!important}
.switch-lab{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:10px 14px;background:#f5f8ff;border-radius:8px;font:13px/1.6 "PingFang SC",sans-serif;color:#355279}
.switch-lab button,.switch-lab select{border:1px solid #c8d5ee;background:white;border-radius:5px;color:#1d44a3;padding:5px 9px;font:inherit;cursor:pointer}
.run-status,.gx .card.res{margin:8px 0 0;border:0;border-radius:8px;background:#fff;box-shadow:0 2px 8px rgba(31,37,77,.08);color:#001833;font-family:"微软雅黑","Microsoft YaHei",Arial,sans-serif}
.run-status,.gx .res .rb{box-sizing:border-box;display:flex;align-items:center;gap:12px 28px;min-height:48px;padding:9px 16px;flex:none}
.run-status[hidden],.run-skip[hidden]{display:none!important}
.run-status strong,.gx .res .rb .h{font-size:18px;font-weight:600;line-height:26px;color:#001833}
.run-status span,.gx .res .rb .y{font-size:13px;line-height:21px;color:#5c6b7c;min-width:0;flex:1}
/* 内描边让三页的结论卡在状态切换时保持原有尺寸。 */
.run-status:not(.done):not(.failed),.gx .card.res.switch-proposal,.run-skip{
  background:#eef5ff;box-shadow:inset 0 0 0 1px #9bbff6;color:#214f8f;
}
.run-status:not(.done):not(.failed) strong,.gx .res.switch-proposal .rb .h{color:#103f88}
.run-status:not(.done):not(.failed) span,.gx .res.switch-proposal .rb .y{color:#26548e}
.run-status.failed,.gx .card.res.switch-error{background:#fff3f2;box-shadow:inset 0 0 0 1px #f0bbb6}
.run-status.failed strong,.gx .res.switch-error .rb .h{color:#b42323}
.run-status.done strong{color:#0b7a41}
.run-status button{flex:none;margin-left:auto;border:none;background:none;color:#104fab;font-size:13px;font-weight:600;cursor:pointer}
.run-status button:hover{text-decoration:underline}
#flexBlock{margin-left:16px;margin-right:16px}
#runStatus:not([hidden]) ~ #res:not(:has(.cs)){display:none}
@media(max-width:960px){.run-status,.gx .res .rb{flex-wrap:wrap;gap:4px 16px}.run-status span{flex-basis:100%;order:3}}
.run-skip{font:13px/1.6 "PingFang SC",sans-serif;padding:8px 14px;box-sizing:border-box;border-radius:6px;margin:4px 12px}
.run-preview{padding:10px 12px;background:#f4f7fc;color:#294568;font:13px/1.6 "PingFang SC",sans-serif;margin:6px 0 12px;border-radius:6px}
.trace-box .trace-step small,.trace-box .trace-meta,.trace-extra{white-space:normal;overflow-wrap:anywhere;text-align:left}
.trace-box .trace-extra{padding:7px 14px;color:#526580;line-height:1.65;font-size:12px}
.trace-box .trace-extra summary{background:transparent;color:#2454ac;padding:4px 0}`;
document.head.appendChild(style);
function get(key){try{return JSON.parse(localStorage.getItem(prefix+key))}catch{return cache.get(key)}}
function put(key,v){cache.set(key,v);try{localStorage.setItem(prefix+key,JSON.stringify(v))}catch{}}
const origin=()=>document.getElementById('coldStationSelect')?.value||document.getElementById('sys')?.value||'';
const esc=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
const pad=n=>String(n).padStart(2,'0');
const stamp=d=>`${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
function settings(policy){
 let st;try{st=JSON.parse(sessionStorage.getItem('v31.switchDemo.'+policy))}catch{}
 const p={arrivalTimeout:30,settleMinutes:20,minPowerPct:20,reviewTimeout:30};
 for(const k in p)if(Number(st?.values?.[k])>0)p[k]=Number(st.values[k]);
 p.ba=!!(st?.groupOn&&st.map==='rule'&&st.way==='ba');return p;
}
// 独立的本地演示时间线。每个快照只包含这一步已经发生的事。
function build(job){
 const {mode,params:p,moves,tail,ba}=job;
 const timeout=p.arrivalTimeout,wait=p.settleMinutes,review=p.reviewTimeout;
 const limits=`到位上限 ${timeout} 分钟 · 稳定 ${wait} 分钟`+(ba?'':` · 复核上限 ${review} 分钟 · 最低功率 ${p.minPowerPct}%`);
 const phases=[],steps=moves.map(m=>[null,m.name+'　'+(m.open?'停机 → 开机':'开机 → 停机'),'未执行','等待前置步骤']);
 const title=ba?`群控调至 ${job.target} 台`:moves.map(m=>(m.open?'开 ':'停 ')+m.name).join('，')||'调整运行参数';
 if(ba)steps.splice(0,steps.length,[null,`群控目标　${job.before} → ${job.target} 台`,'未执行','等待写入']);
 if(tail.length||ba)steps.push([null,ba?'恢复群控阈值':'下发运行参数','未执行','等待前置步骤']);
 let min=0,last=-100,check='',opened=false;
 const clock=()=>stamp(new Date(job.started+min*60000)).slice(11,16);
 function frame(message,status='执行中'){
   const done=status!=='执行中';
   const frozen=steps.map(([t,a,s,h])=>[t,a,s,done&&s==='未执行'?'未发送，执行已中止。':h]);
   phases.push({message,status,steps:frozen,limits:ba||moves.length?limits:'单次下发',check,title,clock:clock(),min,block:done?Math.max(0,last+20-min):0});
 }
 function fail(i,why){
   steps[i][2]='失败';steps[i][3]=clock()+' '+why;
   frame('切机未完成 · '+why,'失败');
 }
 if(ba){
   const diff=Math.abs(job.target-job.before),sign=Math.sign(job.target-job.before);
   const state=n=>`群控执行中 · 当前 ${n} 台，目标 ${job.target} 台`;
   steps[0]=[clock(),steps[0][1],'执行中',state(job.before)];frame(state(job.before));
   if(mode==='groupFail'){
     min+=timeout;steps[1]=[clock(),'恢复群控阈值','成功','按实际台数恢复维持当前组合的设定。'];
     fail(0,`连续 ${timeout} 分钟无进展，保留当前 ${job.before} 台。`);return phases;
   }
   for(let n=1;n<=diff;n++){
     min+=5;last=min;
     const msg=state(job.before+sign*n)+(n===diff?' · 等待稳定':' · 已重新计时');
     steps[0][3]+='。'+clock()+' '+msg;frame(msg);
   }
   min+=wait;steps[0][2]='成功';steps[0][3]+='。'+clock()+' 已稳定。';
   steps[1]=[clock(),'恢复群控阈值','成功','按实际台数恢复维持当前组合的设定。'];
   frame('群控执行完成 · 已稳定在 '+job.target+' 台','成功');return phases;
 }
 for(const [i,m] of moves.entries()){
   const row=steps[i],pre=`切机中（${i+1}/${moves.length}） · `;
   if(!m.open){
     const ratio=mode==='power'?p.minPowerPct-1:Math.max(32,p.minPowerPct);
     const power=!opened?'':mode==='missing'?'新机功率未核验（无有效读数）':`新机实测 ${ratio*5} kW / 额定 500 kW，${ratio}%（要求 ≥ ${p.minPowerPct}%）`;
     const temp=['temp','missing'].includes(mode)?'供水 10.8 ℃ > 上限 10 ℃':'供水 9.1 ℃ ≤ 上限 10 ℃';
     const capacity=mode==='load'?'实时冷量 950 kW > 允许 900 kW（寻优时 800 kW，剩余 1000 kW）':'实时冷量 800 kW ≤ 剩余 1000 kW';
     const why=mode==='power'&&opened?'带载不足':['temp','missing'].includes(mode)?'供水温度超限':mode==='load'||job.unsafe?'剩余供冷能力不足':'';
     check=[power,temp,job.unsafe?'新机未启动，当前冷量超过停机后的剩余供冷能力':capacity].filter(Boolean).join('；');
     row[2]='执行中';row[3]=clock()+' 停机前复核 · '+check;
     frame(pre+(why?why+'，暂不停 '+m.name:'复核 '+m.name+' 的停机条件'));
     
     if(why){
       min+=review;fail(i,`复核 ${review} 分钟仍未通过，${why}，未发停机指令，${m.name} 继续运行。`);return phases;
     }
   }
   const action=m.open?'开机':'停机';
   row[0]=clock();row[2]='执行中';
   let info=(m.open?'':clock()+' 停机检查通过。')+(m.open&&m.set?`同步设定出水温度 ${m.set} ℃。`:'');
   if(mode==='retry'&&!i){row[3]='首次写入失败，正在重发。';frame(pre+'首次写入失败，正在重发');min++;info+=clock()+' 自动重发成功。';}
   row[3]=info+'指令已写入，等待设备反馈。';frame(pre+'等待 '+m.name+' '+action+'反馈');
   if((m.open&&mode==='openFail')||(!m.open&&mode==='stopFail')){
     min+=timeout;fail(i,`${m.name} ${timeout} 分钟内${m.open?'未开机，原机继续运行':'未停机，确认仍在运行'}。`);return phases;
   }
   min+=m.open?5:3;last=min;
   row[3]=info+clock()+' 已'+action+`，等待稳定 ${wait} 分钟。`;frame(pre+m.name+' 已'+action+`，等待稳定 ${wait} 分钟`);
   if(mode==='manual'){
     min+=2;row[3]+=clock()+' 检测到人工干预。';frame(pre+'现场开停发生变化，暂停后续动作');min+=11;fail(i,'人工干预超过 10 分钟，后续指令未发出。');return phases;
   }
   min+=wait;row[2]='成功';row[3]+=clock()+' 已稳定。';if(m.open)opened=true;
 }
 if(tail.length){
   const row=steps.at(-1);row[0]=clock();row[2]='执行中';row[3]='正在写入选定参数。';frame('正在下发运行参数');row[2]='成功';row[3]=clock()+' 参数写入成功。';
 }
 frame(moves.length?'切机完成 · 启停和参数均已执行':'参数下发成功','成功');return phases;
}
const jobs=site=>get('runs/'+site)||[];
function project(job){
 const now=Date.now(),index=job.pin??Math.min(job.phases.length-1,Math.max(0,Math.floor((now-(job.progressFrom||job.started))/2600)));
 const snap=job.phases[index],active=snap.status==='执行中';
 const left=Math.max(0,Math.ceil(snap.block-(now-(job.pinnedAt||(job.progressFrom||job.started)+index*2600))/300));
 return {...job,...snap,phases:undefined,index,at:stamp(new Date(job.started)),active,open:true,
   reason:active&&(job.moves.length||job.ba)?snap.message:left?`设备刚启停，等待运行稳定（剩余 ${left} 分钟）`:''};
}
function state(site=origin()){
 const all=jobs(site).map(project),latest=all[0],external=get('external/'+site)>Date.now();
 return {all,latest,external,reason:latest?.reason||(external?'切机中 · BA 或人工刚启停主机，等待运行稳定':'')};
}
function start(site,args){
 if(!site||state(site).reason||state(site).latest?.active)return false;
 try {localStorage.setItem('coldStationOptimizeSelected',site);}catch{}
 const job={moves:[],tail:[],mode:'normal',...args,id:(args.page==='long'?'L':'G')+'-'+Date.now().toString(36).toUpperCase(),started:Date.now()};
 job.params={...settings(job.policy),...args.params};
 job.phases=build(job);
 if(!job.ba&&!job.moves.length)job.phases=job.phases.slice(-1);
 if(args.freeze!=null){job.pin=Math.min(job.phases.length-1,args.freeze);job.pinnedAt=Date.now();}
 put('runs/'+site,[job,...jobs(site)]);return true;
}
function abort(site,reason){
 const all=jobs(site),job=all[0];
 if(!job)return;
 const j=project(job);if(!j.active)return;
 const steps=j.steps.map(([t,a,s,h])=>[t,a,s==='执行中'?'失败':s,s==='执行中'?reason:s==='未执行'?'已中止，未发送。':h]);
 job.phases=[{...job.phases[j.index],message:'切机中止 · '+reason,status:'失败',steps,block:0}];job.pin=0;put('runs/'+site,all);
}
function reset(site){put('runs/'+site,[]);put('external/'+site,0);put('skipFlex/'+site,null);put('skipGlobal/'+site,null);}
function watch(site,callback){
 let before='';
 function update(){
   const key=site();if(!key)return;
   const snap=state(key),j=snap.latest;
   const sig=[key,j?.id,j?.index,j?.status,snap.reason].join('|');
   if(sig===before)return;
   before=sig;callback(snap);
 }
 window.addEventListener('storage',update);window.addEventListener('pageshow',update);
 setInterval(update,400);update();return update;
}
const modes={normal:'正常完成',retry:'写入重发后成功',openFail:'开机超时',power:'新机带载不足',temp:'供水温度过高',load:'剩余冷量不足',manual:'人工干预',stopFail:'停机超时',missing:'功率未核验且供水超限',group:'群控加机',groupFail:'群控无进展',external:'BA 或人工刚启停'};
function panel(parent,site,refresh,selectMode){
 const el=document.createElement('div');el.className='switch-lab';
 el.innerHTML='<b>切机演示</b>'+(selectMode?'<select aria-label="切机场景">'+Object.entries(modes).map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select><button type="button" data-play>自动执行</button><button type="button" data-next>单步查看</button><button type="button" data-resume>继续执行</button>':'<button type="button" data-busy>模拟切机中</button>')+'<button type="button" data-reset>重置本冷站演示</button><span>仅本地数据，按步骤加速</span>';
 parent.before(el);
 el.addEventListener('click',e=>{
   if(!document.body.classList.contains('annotation-mode')||!e.target.matches('button'))return;
   const key=site(),d=e.target.dataset;if(!key)return;
   if('reset' in d){el.lastElementChild.textContent='已重置当前冷站';reset(key);if(selectMode)selectMode('reset');}
   if('busy' in d||'play' in d){
     if(state(key).reason){el.lastElementChild.textContent='本冷站仍在切机或等待稳定，可先重置演示';return;}
     el.lastElementChild.textContent='仅本地数据，按步骤加速';
     if(!selectMode||el.querySelector('select').value==='external')put('external/'+key,Date.now()+15000);
     else selectMode(el.querySelector('select').value);
   }
   if('resume' in d){
     const all=jobs(key),j=all[0];
     if(j&&j.pin!=null&&project(j).active){j.progressFrom=Date.now()-2600*j.pin;delete j.pin;delete j.pinnedAt;put('runs/'+key,all);}
   }
   if('next' in d){
     const all=jobs(key),j=all[0];
     if(j&&project(j).active){j.pin=Math.min(j.phases.length-1,project(j).index+1);j.pinnedAt=Date.now();put('runs/'+key,all);}
   }
   refresh();
 });
 return el;
}
function notice(bar,title,detail,tone=''){
 bar.className='run-status '+tone;
 bar.hidden=!title;
 bar.replaceChildren();
 if(!title)return;
 const heading=document.createElement('strong'),text=document.createElement('span');
 heading.textContent=title;text.textContent=detail;
 bar.append(heading,text);
}
function counts(site,base){
 const {all,latest}=state(site),r={...base},now=stamp(new Date());
 for(const [k,n] of [['today',10],['month',7],['year',4]])r[k]=base[k]+all.filter(g=>g.status==='成功'&&g.at.slice(0,n)===now.slice(0,n)).length;
 if(latest){
  const page=latest.page==='long'?'冷站长周期寻优.html':latest.page==='flex'?'冷站柔性调优.html':'冷站全局寻优.html';
  const items=latest.steps.filter(x=>x[0]&&x[1].includes('　')).map(x=>x[1]);
  if (latest.steps.some(x=>x[0]&&x[1]==='下发运行参数'))items.push(...latest.tail);
  const params=items.map(x=>[x.split('　')[0],...(x.split('　')[1]||'').split(' → ')]);
  r.latest={time:latest.at,src:latest.page==='long'?'长周期寻优':latest.page==='flex'?'柔性寻优':'全局寻优',page,id:latest.id,status:latest.status,ok:latest.status==='成功',params:params.slice(0,3),n:items.length,message:latest.message};
 }
 return r;
}
return {get,put,settings,state,start,abort,reset,watch,panel,counts,notice,esc,origin,stamp};
})();
