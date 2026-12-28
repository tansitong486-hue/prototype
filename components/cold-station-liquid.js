/* 需求 02 · 原冷站配置页共用的液冷本地数据。复用 ColdStationStore 的设备、分组、差异及供水校验。 */
(function (w) {
'use strict'
const base=w.ColdStationStore
if(w.readLiquidExamples&&base){
 w.liquidStationRows=()=>w.readLiquidExamples().map(example=>configure(example,true))
 return
}
configure(w.LiquidWizardData,false)

function configure(data,forList){
if(!data||!base)return
const {arch,page,attr,cn,mediums,deviceChoices}=data
const cp=x=>structuredClone(x)
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const isDirect=arch==='A', params=new URLSearchParams(location.search)
const routeId=forList?'LQ-'+arch:(params.get('id')||'A'), view=params.get('mode')==='view'
const annotate=(module,description,type='field')=>'<div class="anno anno-'+type+'" data-version="v3.2"><span class="anno-tag">'+({field:'字段说明',ux:'交互说明',data:'数据逻辑',edge:'边界与异常'}[type]||'交互说明')+'</span><span class="anno-version">v3.2</span><span class="anno-source">需求文档 · 需求 02 §02.3</span><div class="anno-body"><p><b>关联模块：</b>'+module+'</p><p>'+description+'</p></div></div>'
const solution=v=>['2','3'].includes(String(v))
const mediumName=id=>id==null||id===''?'未设置':mediums[+id]||'未设置'
const basisNames=['质量分数','体积分数']
const code=(vs,v)=>vs.includes(v)?String(vs.indexOf(v)):''
const options=arr=>arr.map((x,i)=>[String(i),x])
const field=(id,name,unit='',required=true,extra={})=>({id,name,unit,required,...extra})
const fluidProps=(prefix,title)=>[
 field(prefix+'FluidType',title+'介质类型','',true,{options:options(mediums)}),
 field(prefix+'FluidConcentration',title+'介质浓度','%',true,{min:0,max:100}),
 field(prefix+'ConcentrationBasis',title+'浓度基准','',true,{options:options(basisNames)})]
function packFluid(p,obj){
 return {[p+'FluidType']:code(mediums,obj.medium),[p+'FluidConcentration']:obj.concentration||'',[p+'ConcentrationBasis']:code(basisNames,obj.basis)}
}
function unpackFluid(p,a){
 const typ=a[p+'FluidType']
 return {medium:mediumName(typ),concentration:solution(typ)?a[p+'FluidConcentration']:'',basis:solution(typ)&&a[p+'ConcentrationBasis']!==''?basisNames[+a[p+'ConcentrationBasis']]||'':''}
}
// 配置可以保存，本版不能寻优的介质和浓度在填写处直接说明。
function fluidNote(a,side){
 const o=unpackFluid(side,a),text=a[side+'FluidType']===''||a[side+'FluidType']==null?'':data.fluidIssue(o,side==='primary'?'一次侧':'二次侧')
 return /暂不支持|超出/.test(text)?'<div class="field full fluid-note" role="status" style="grid-column:1/-1;color:#a45a06;font-size:13px">'+esc(text)+(text.includes('暂不支持')?'。可保存配置并查看诊断。':'。')+'</div>':''
}
function showProps(ps,o){
 const a=o.attrs||o.attributes||{}
 return ps.filter(p=>!(/^(primary|secondary)(FluidConcentration|ConcentrationBasis)$/.test(p.id)&&!solution(a[p.id.startsWith('primary')?'primaryFluidType':'secondaryFluidType'])))
}
function activeSystem(s){
 const a=s.attributes
 return showProps(DEFS['水冷冷水系统'],s).filter(p=>
  (p.id!=='cool_pressure_diff'||s.systemType!=='air')&&p.id!=='maxEndAcSupplyTemp')
}
const terminalModel='冷却液分配单元CDU',lineModel='并联CDU管路'
const api={arch,isDirect,terminalModel,lineModel,annotate,activeSystem,showProps,mediumName,solution,renderFirst,drawRows,groupEdit,descriptor,pointDefs,fluidNote}
if(!forList)w.ColdStationLiquid=api
const linkArch=a=>{
 const u=new URL(location.href)
 if(a){
  u.searchParams.set('liquid',a)
  if(!u.searchParams.has('id')||/^LQ-[ABC]$/.test(routeId))u.searchParams.set('id','LQ-'+a)
 }
 else{
  u.searchParams.delete('liquid')
  if(/^LQ-[ABC]$/.test(routeId)){u.searchParams.delete('id');u.searchParams.delete('mode')}
 }
 return u.href
}
function renderFirst(d,onEdit,refresh,guard){
 let block=document.querySelector('#liquidForm')
 if(!block){
  block=document.createElement('div');block.id='liquidForm';block.style.display='contents'
  const type=document.querySelector('#systemTypes').closest('.field')
  type.after(block)
 }
 const row=(id,title,choices,active,note)=>'<div class="field full">'+annotate('系统信息 · '+title,note)+'<span class="field-label">'+title+'</span><div class="pills" role="group" aria-label="'+title+'">'+choices.map(([v,t])=>'<label class="pill '+(v===active?'selected':'')+'"><input type="radio" name="'+id+'" value="'+v+'" '+(v===active?'checked':'')+(view?' disabled':'')+'>'+esc(t)+'</label>').join('')+'</div></div>'
 block.innerHTML=row('terminalType','末端类型',[['0','常规空调'],['1','液冷 CDU']],arch?'1':'0','常规空调使用原冷站配置。液冷按实际供冷路径显示系统包含项与设备。')+
  (arch?row('supplyPath','供冷路径',Object.entries(data.architectures).map(([id,label])=>[id,id+'　'+label]),arch,'A 闭式塔直供，B 使用站房板换，C 包含冷机。三种路径的示例分别保留本地配置。')+
   (arch==='C'?row('cduConnect','冷机接管方式',modes.map(x=>[x,x]),d.attributes.cduConnect,'区分冷机独供、串联预冷后补冷、并联分流和风冷独供。串联时，冷却水串流指先经板换再进冷凝器，分开指板换和冷凝器各自接冷却水。按接管方式带出系统类型及站房板换。'):'')+
   row('cduWall','末端供冷范围',[['0','仅 CDU'],['2','风墙冷源独立'],['1','CDU 与风墙共用冷源'],['3','待核实']],d.attributes.cduWall,'根据供水关系及调试记录选择。风墙与液冷的冷源、输配及控制均独立时可单独优化液冷。共用可调设备或范围未核实时允许保存和诊断，暂停冷源寻优。')+
   (['1','3'].includes(d.attributes.cduWall)?'<div class="field full" role="status">'+(d.attributes.cduWall==='1'?'共用冷源暂不支持寻优，可保存配置并查看诊断。':'请核实供水关系。确认范围前仅可查看诊断。')+'</div>':''):'')
 block.onchange=e=>{
  const el=e.target
  if(view||el.type!=='radio')return
  if(el.name==='terminalType'||el.name==='supplyPath'){
   const target=el.name==='supplyPath'?el.value:el.value==='1'?'A':''
   guard(linkArch(target));renderFirst(d,onEdit,refresh,guard);return
  }
  d.attributes[el.name]=el.value
  if(el.name==='cduConnect')applyMode(d)
  onEdit();refresh()
 }
 if(!arch)return
 const include=document.querySelector('#includes')
 document.querySelectorAll('#systemTypes input').forEach(el=>el.disabled=true)
 document.querySelector('#systemTypes').title='由供冷路径与冷机接管方式确定'
 for(const el of include.querySelectorAll('input')){
  if(el.value==='板换')el.disabled=true
  if(el.value==='二次泵'&&isDirect)el.closest('label').hidden=true
  el.nextSibling.textContent=el.value==='板换'?'站房板换':el.value==='二次泵'?'站房二次泵':el.value
 }
 if(isDirect)include.closest('.field').hidden=true
 const hidden=new Set(['typeAnno','includeAnno','attributeAnno'])
 for(const id of hidden){const old=document.getElementById(id);if(old)old.hidden=true}
}
if(!forList)document.addEventListener('DOMContentLoaded',()=>{
 const selector=document.getElementById('annoVersion')
 const bar=document.getElementById('annoFilterBar')
 if(!bar||(!arch&&page!==0))return
 if(selector){
  if(!selector.querySelector('option[value="v3.2"]'))selector.add(new Option('v3.2','v3.2'))
  const note=bar.querySelector('span')
  if(note)note.textContent=''
 }
 if(page===3)document.getElementById('annoFilterTags')?.insertAdjacentHTML('beforeend','<button class="anno-filter-tag" data-action="anno-v32">v3.2</button>')
 const intro=['按末端类型确定供冷路径，系统一次侧介质只配置一次。','保留站内分组、群控和供水矩阵。末端供水按一条公共供回水回路配置。','塔、泵、板换和冷机按实际配置展示，CDU 二次侧介质按所属管路设置。','在原测点模板中选择并联 CDU 管路或单台 CDU，导出后按原流程预检、导入。'][page]
 if(page!==1)bar.insertAdjacentHTML('afterend',annotate('冷站配置 · '+['系统信息','系统拓扑','属性配置','测点表达式'][page],intro,'ux').replace('anno-ux','anno-version-header').replace('交互说明','版本信息').replace(intro,'2026-12-23　'+intro))
 if(!arch)return
 if(page===1){
   document.getElementById('groupsAnno').innerHTML=annotate('分组配置',isDirect?'按实际数量配置并联冷却塔和并联冷却水泵管路。直供没有制冷单元和冷冻水泵。':'制冷单元按实际接管关联板换或冷机。独立站房二次泵仅用一条共用管路。','ux')
   document.getElementById('terminalSupply').querySelector('.anno').outerHTML=annotate('末端供水关系','选择同一暖通系统下的末端水冷系统，供水来源自动带出。按二次共回液回路核对并联 CDU 管路及成员。解除只清除系统间供水关系。')
 }
 if(page===3)document.getElementById('objectFilter').closest('.form-row')?.insertAdjacentHTML('beforebegin',annotate('测点表达式 · 模板对象','单台 CDU 的低流量和过滤器压差高告警各区分两侧。管路汇总点不能替代单机点。'+(isDirect?'闭式塔固定显示喷淋泵运行状态，没有喷淋泵时表达式填 0。':''),'data'))
}, {once:true})
const modes=data.modes
function applyMode(s){
 const mode=s.attributes.cduConnect
 const withHx=arch==='B'||arch==='C'&&/^(串联|并联)/.test(mode)
 s.systemType=arch==='C'&&mode==='风冷冷机独供'?'air':'water';s.type=s.systemType
 s.includes=[...(withHx?['板换']:[]),...s.includes.filter(x=>x!=='板换'&&!isDirect)]
 s.systemIncludes=cp(s.includes)
 s.attributes.coolmode=arch==='C'?(withHx?['0','2']:['0']):['1']
}
if(!arch)return
const DEFS=cp(base.DEFS)
DEFS['水冷冷水系统'].push(...fluidProps('primary','一次侧'))
DEFS['水泵'].push(field('shutoffHead','关断扬程','m',false,{min:0}))
DEFS['冷却塔'].unshift(field('towerType','冷却塔类型','',true,{options:options(['开式','闭式'])}))
if(isDirect){
 const names={end_diff:'CDU 一次侧设计压差',min_adcerse_diff:'最不利点最小压差',max_cold_pressure_diff:'一次侧主管最大压差',max_cold_return_temp:'最高一次侧回水温度',max_cold_supply_temp:'最高一次侧供水温度',cool_pressure_diff:'一次侧主管设计压差',MaxColdWaterTpDiff:'最大一次侧供回水温差'}
 for(const p of DEFS['水冷冷水系统'])p.name=names[p.id]||p.name
}
DEFS[lineModel]=[...fluidProps('secondary','二次侧'),field('minRunningCount','最少运行台数','台',true,{integer:true,min:1}),field('minStandbyCount','最少备用台数','台',true,{integer:true,min:0})]
const notes={
 secondaryPumpMode:'按厂家控制器设置选择，会自动切换控制方式的选「其他」。没有绑定模式反馈时，本轮按此项判断。有反馈时以反馈为准，不一致时在配置校验提示核对。',
 secondaryTempMode:'选「固定设定」且现场没有供液温度设定值测点时，在第 4 步该测点的来源里填固定值。「动态设定」须绑定测点。'
}
DEFS[terminalModel]=attr.map(([id,name,unit],i)=>field(id,name,unit,i<9||i===14||i===15||i>=17,{...(deviceChoices[id]?{options:options(deviceChoices[id])}:i<3?{min:0.001}:[9,10,11,16].includes(i)?{min:0}:{}),...(notes[id]?{note:notes[id]}:{})}))
const modelKeys={key:'CDU',kind:'cdu',name:terminalModel,model:terminalModel,points:32}
const ids=i=>'CDU'+(i+1)
const activeEnd=(d,i)=>data.catalog().find(t=>t.groups.includes(i)&&d.terminalSupply.some(r=>r.end===t.id))
const cduName=i=>'并联 CDU 管路 '+String(i+1).padStart(2,'0')
function deviceGroups(d){
 const types=base.deviceGroups(d).filter(g=>!(arch!=='C'&&g.key==='CH')&&!(isDirect&&g.key==='CHWP'))
 if(page>=2)types.push(modelKeys)
 return types
}
function makeDevice(s,t,i){
 const d=base.makeDevice(s,t,i)
 d.position=base.positionOf({id:"liquid",hvac:s.hvac},t.key)
 if(t.key==='CT')d.attrs.towerType=isDirect?'1':'0'
 Object.assign(d.attrs,data.plant?.[t.key])
 if(t.key==='HX')Object.assign(d.attrs,{ratedColdSideInTemp:'27',ratedColdSideOutTemp:'32',ratedHotSideInTemp:'39',ratedHotSideOutTemp:'33'})
 d.initial=cp(d.attrs)
 return d
}

const shape=s=>[arch,s.attributes.cduConnect,...s.includes.slice().sort()].join('|')
function seed(c){
 const s={id:routeId,name:c.label,arch,hvac:'液冷示例 / 暖通空调系统',includes:c.secondary?['二次泵']:[],
 attributes:{...base.valuesFor('水冷冷水系统'),...packFluid('primary',c),cduConnect:c.mode,cduWall:c.scope??(c.wall?'1':'0'),...data.plant?.system},devices:[]}
 applyMode(s)
 return build(s)
}
function build(s){
 const old=s.devices||[],devices=[],groups=[],relations=[]
 const types=base.deviceGroups(s),defs=base.groupDefs()
 function addDevice(k,n=1){
  const t=types.find(t=>t.key===k)
  const d=old.find(d=>d.id===k+n&&d.model===t.model)||makeDevice(s,t,n)
  devices.push(d);return d.id
 }
 function add(type,n,members){
  const id=type+'-'+n
  const exist=s.topology?.groups.find(g=>g.id===id)
  const label={tower:'并联冷却塔管路',cool:'并联冷却水泵管路',unit:'制冷单元',freeze:'并联冷冻水泵管路',second:'并联二次泵管路',tank:'蓄冷罐组'}[type]
  const attrs=exist?.attrs||Object.fromEntries((defs[type]||[]).map(p=>[p.key,cp(p.value)]))
  groups.push({id,type,slot:String(n),name:exist?.name||label+' '+n,members,attrs,originalAttrs:cp(attrs)})
  return id
 }
 if(s.systemType==='water'){
  add('tower',1,[addDevice('CT'),addDevice('CT',2)])
  add('cool',1,[addDevice('CWP'),addDevice('CWP',2)])
  // 存储沿用原页面反向邻接表。编辑矩阵按实际供水方向显示。
  relations.push({key:'tower',from:'cool-1',to:['tower-1']})
 }
 if(!isDirect){
  const units=[],parallel=arch==='C'&&s.attributes.cduConnect==='并联分流'
  const first=arch==='C'?[addDevice('CH')]:[]
  if(s.includes.includes('板换')&&!parallel)first.push(addDevice('HX'))
  units.push(add('unit',1,first))
  if(parallel)units.push(add('unit',2,[addDevice('HX')]))
  add('freeze',1,[addDevice('CHWP'),addDevice('CHWP',2)])
  relations.push({key:'freeze',from:'freeze-1',to:units})
  if(s.systemType==='water')for(const u of units)relations.push({key:'cool',from:u,to:['cool-1']})
  if(s.includes.includes('二次泵'))add('second',1,[addDevice('SWP'),addDevice('SWP',2)])
  if(s.includes.includes('蓄冷罐'))add('tank',1,[addDevice('TK')])
 }
 devices.push(old.find(d=>d.kind==='gc')||{id:'GCL',kind:'gc',group:'GC',name:'冷站群控系统',model:'群控系统',position:s.hvac,attrs:{InputOrOutput:'0'},initial:{InputOrOutput:'0'}})
 return {...s,devices,units:groups.filter(g=>g.type==='unit').length,topology:{groups,relations,systemId:s.id,outletCount:1}}
}
function toDraft(c){
 const d=c.station?cp(c.station):seed(c)
 d.id=routeId;d.rev=c.rev;d.name=c.label;d.arch=arch
 d.attributes.cduWall=c.scope??d.attributes.cduWall??(c.wall?'1':'0')
 d.terminalSupply=cp(c.terminalSupply??data.supplies())
 d.cduMembers=cp(c.members)
 if(forList||page>=2){
  c.groups.forEach((g,i)=>{
   const t=activeEnd(d,i);if(!t)return
   const attrs={...packFluid('secondary',g),minRunningCount:String(g.run),minStandbyCount:String(g.spare)}
   d.topology.groups.push({type:'cdu',name:cduName(i),id:'cdu-'+(i+1),slot:String(i+1),terminal:t.name,
    members:cn.map((_,j)=>j).filter(j=>c.members[j]===i).map(ids),attrs,originalAttrs:cp(attrs)})
  })
  c.devices.forEach((dev,i)=>{
   const t=activeEnd(d,c.members[i]);if(!t)return
   const attrs=Object.fromEntries(attr.map(([k])=>[k,deviceChoices[k]?code(deviceChoices[k],dev[k]):dev[k]]))
   d.devices.push({id:ids(i),name:cn[i],number:i+1,kind:'cdu',group:'CDU',model:terminalModel,attrs,position:t.name,initial:cp(attrs)})
  })
 }
 for(const dvc of d.devices)dvc.initial=cp(dvc.attrs)
 return d
}
if(forList){
 const station=toDraft(data.config)
 const model=String(data.config.model||'').trim()
 const exampleRefs=model?['仿真模型「'+model+'」']:[]
 return {...station,exampleRefs,exampleName:data.exampleName,arch,deviceKinds:[modelKeys,...deviceGroups(station)]}
}
const getEffective=()=>toDraft(data.read()||data.config)
function createDraft(){
 const s=getEffective()
 return {...s,baseRev:s.rev,baseSnapshot:cp(s)}
}
function diff(b,d){
 const rows=base.diff(b,d)
 if(JSON.stringify(b?.cduMembers)!==JSON.stringify(d.cduMembers))
  rows.push({kind:'分组成员',path:['cduMembers'],object:'并联 CDU 管路',before:b?.cduMembers,value:cp(d.cduMembers)})
 return rows
}
function saveStep(draft,step){
 const c=data.read()||cp(data.config)
 if(c.rev!==draft.baseRev)throw Error('冷站配置已更新，请刷新后重试')
 const s=cp(draft),changes=diff(draft.baseSnapshot,draft)
 delete s.baseSnapshot;delete s.baseRev;delete s.groupAttributes
 if(step===1&&shape(s)!==shape(draft.baseSnapshot)){
  // 仅变更二次泵或蓄冷罐时保留其他手工配置。接法切换后按示例重建站内路径。
  const next=build(cp(s))
  if(s.attributes.cduConnect!==draft.baseSnapshot.attributes.cduConnect)Object.assign(s,next)
  else{
   for(const [label,type,key] of [['二次泵','second','SWP'],['蓄冷罐','tank','TK']]){
    if(s.includes.includes(label)===draft.baseSnapshot.includes.includes(label))continue
    s.devices=s.devices.filter(d=>d.group!==key).concat(next.devices.filter(d=>d.group===key))
    s.topology.groups=s.topology.groups.filter(g=>g.type!==type).concat(next.topology.groups.filter(g=>g.type===type))
   }
  }
 }
 if(step===3){
  for(const g of s.topology.groups.filter(g=>g.type==='cdu')){
   const t=c.groups[+g.slot-1],a=g.attrs
   Object.assign(t,unpackFluid('secondary',a),{run:a.minRunningCount,spare:a.minStandbyCount})
  }
  for(const d of s.devices.filter(d=>d.kind==='cdu'))for(const [k] of attr){
   const v=d.attrs[k]
   c.devices[d.number-1][k]=deviceChoices[k]?(v===''?'':deviceChoices[k][Number(v)]??''):v
  }
 }
 s.devices=s.devices.filter(d=>d.kind!=='cdu')
 s.topology.groups=s.topology.groups.filter(g=>g.type!=='cdu')
 s.units=s.topology.groups.filter(g=>g.type==='unit').length
 if(changes.some(x=>!['末端供水关系','系统名称','投入 / 投出'].includes(x.kind)&&!['cduWall','secondaryPumpMode'].includes(x.path?.at(-1))))c.sync=false
 Object.assign(c,unpackFluid('primary',s.attributes),{station:s,savedAt:new Date().toISOString(),label:s.name,scope:s.attributes.cduWall,wall:s.attributes.cduWall==='1',
  mode:s.attributes.cduConnect,secondary:s.includes.includes('二次泵'),terminalSupply:cp(s.terminalSupply),
  members:cp(s.cduMembers),rev:c.rev+1})
 localStorage.setItem(data.key,JSON.stringify(c))
 return toDraft(c)
}
function terminals(){
 return data.catalog().map(t=>({...t,rooms:t.groups.map(cduName)}))
}
function supplyRows(s){
 return s.terminalSupply.map(r=>{
  const t=terminals().find(x=>x.id===r.end)
  return {end:r.end,name:t?.name||'末端已失效',rooms:t?.rooms||[],source:s.name,issue:t?'':'请核对末端'}
 })
}
function supplyError(s){
 const ends=s.terminalSupply.map(t=>t.end)
 if(ends.length!==new Set(ends).size||supplyRows(s).some(t=>t.issue))return '请核对重复或失效的末端供水关系'
 return ''
}
function descriptor(o,d){
 if(o.model===lineModel)return o.terminal||''
 if(o.model!==terminalModel)return ''
 const g=d.topology.groups.find(g=>g.type==='cdu'&&g.members.includes(o.id))
 const fluid=(p,a)=>mediumName(a[p+'FluidType'])+(solution(a[p+'FluidType'])?' '+(a[p+'FluidConcentration']||'—')+'% '+(basisNames[a[p+'ConcentrationBasis']]||''):'')
 return '一次侧 '+fluid('primary',d.attributes)+'　／　二次侧 '+(g?fluid('secondary',g.attrs):'未关联')
}

function drawRows(s){
 const rows=supplyRows(s),feed=base.terminalFeed(s)
 const fields=rows.flatMap((r,i)=>{
  const t=data.catalog().find(x=>x.id===r.end)
  return (t?.groups||[]).map((g,k)=>{
   const list=cn.filter((v,j)=>s.cduMembers[j]===g)
   return '<tr><td>'+esc(r.name)+'</td><td>'+cduName(g)+'</td><td>'+esc(list.join('、')||'未关联设备')+'</td>'+
     (view?'':'<td><button class="action-link" data-action="cdu-edit" data-group="'+g+'">关联设备</button>　'+
     (k?'':'<button class="action-link delete" data-action="ts-remove" data-row="'+i+'">解除</button>')+'</td>')+'</tr>'
  })
 })
 return '<div class="ts-summary"><span>'+esc(s.name)+'</span><span>供水来源　<strong>'+esc(feed.label)+'</strong></span><span>已关联 '+rows.length+' 个末端系统</span>'+
 (feed.issue?'<span class="ts-warn">'+esc(feed.issue)+'</span>':'')+'</div>'+
 (fields.length?'<div class="ts-table"><table class="data-table"><thead><tr><th>末端系统</th><th>并联 CDU 管路</th><th>成员</th>'+(view?'':'<th style="width:172px">操作</th>')+'</tr></thead><tbody>'+fields.join('')+'</tbody></table></div>':
 '<div class="ts-empty"><b>尚未关联末端系统</b>请先关联末端水冷系统</div>')
}
function groupEdit(d,g,open,close,done){
 const items=cn.map((n,i)=>{
  const j=d.cduMembers[i],disabled=j>=0&&!activeEnd(d,j)
  return '<label class="ts-opt"><input type="checkbox" value="'+i+'" '+(j===g?'checked':'')+(disabled?' disabled':'')+'><span><b>'+n+'</b><small>'+(j<0?'未分组':cduName(j)+(j!==g&&!disabled?' · 勾选后移入当前组':''))+'</small></span></label>'
 }).join('')
 open('关联设备',annotate('关联设备弹窗 · '+cduName(g),'每台 CDU 只能属于一个有效分组。勾选其他组的设备后移入当前组，取消勾选仅解除成员归属。保存后复核主备及回液范围。')+'<div class="ts-summary">'+cduName(g)+'</div><div id="cduCandidates" class="ts-options">'+items+'</div>',
 '<button class="btn" data-action="close-modal">取消</button><button class="btn btn-primary" id="cduAssign">确认关联</button>')
 document.getElementById('cduAssign').onclick=()=>{
  for(const el of document.querySelectorAll('#cduCandidates input:enabled')){
   if(el.checked)d.cduMembers[+el.value]=g
   else if(d.cduMembers[+el.value]===g)d.cduMembers[+el.value]=-1
  }
  close();done()
 }
}
// 闭式塔固定显示喷淋泵运行状态，没有喷淋泵时填 0。
const towerPoints=[['1_627_0','有功功率','kW','A',9],['2_167_0','运行状态','','A',1],['1_61_0','冷却塔进水温度','℃','A',41.5],['1_59_0','冷却塔出水温度','℃','A',34],['1_1268_0','冷却水流量','m³/h','A',72],['1_1159_0','频率反馈','Hz','A',40],['1_1982_0','风机开机数','台','A',4],['2_873_2','喷淋泵运行状态','','A',1,'2','喷淋水泵'],['5_2562_2','喷淋水泵故障','','B',0,'2','喷淋水泵']]
function pointDefs(o){
 if(isDirect&&o.kind==='ct')return towerPoints.map(([id,name,unit,level,current,component='',componentName=''])=>({id,name,unit,level,component,componentName,current}))
 const rows=o.kind==='cdu'?data.pts:o.type==='cdu'?[
  ['2_167_0','管路运行',''],['1_1649_0','二次供液温度','℃'],['1_1646_0','二次回液温度','℃'],['1_1664_0','二次总供液流量','m³/h'],
  ['1_1652_0','二次压差','kPa'],['1_1300_0','管路换热量','kW'],['1_3272_0','最高供液温度','℃'],['1_3273_0','最低供液温度','℃'],['1_3280_0','最小压差','kPa']]:null
 if(!rows)return null
 return rows.map(([id,name,unit,level],j)=>({id,name,unit,level,component:'',componentName:'',current:o.kind==='cdu'?data.value(o.number-1,j):null}))
}
// 第四步沿用导出模板的对象筛选和预检。仅在选中 CDU 时展开该对象的取数明细。
function bindTemplate(station,rows,invalidate,busy){
 const filter=document.getElementById('objectFilter')
 const details=document.createElement('details')
 details.className='rules';details.hidden=true;details.id='liquidReadings'
 document.getElementById('exportStats').after(details)
 const model=data.config
 function selected(){return station.devices.find(d=>d.id===filter.value&&d.kind==='cdu')}
 function draw(){
  const d=selected();details.hidden=!d
  if(!d)return
  const i=d.number-1
  const list=data.pts.map(([key,title,unit,grade],j)=>{
   const v=data.value(i,j)
   const choices={default:key,none:'未绑定'}
   if(j===2)choices.flow='1_3018_0 · L/min 换算'
   if(j===5)choices.pair='进水压力减出水压力'
   if(j===11)choices.fixed='填固定值 40 ℃'
   if(j===14)choices.pair='供液压力减回液压力'
   if(j===23&&data.noFeedback(i))choices.default='现场无反馈点'
   const source=model.points[i][key]||'default'
   const menu=Object.entries(choices).map(([id,text])=>'<option value="'+id+'" '+(id===source?'selected':'')+'>'+text+'</option>').join('')
   const result=j===23?data.modeLabel(i):v==null?(grade==='A'?'需补齐':j===6?'阀位可缺':'待核对'):j===5?(v*100).toFixed(1)+' kPa':source==='flow'?'300 × 0.06':source==='fixed'?(model.devices[i].secondaryTempMode==='动态设定'?'动态设定不能填固定值':'固定值'):'已读取'
   const val=v==null?'—':unit?'<button type="button" class="action-link" data-curve-index="'+j+'">'+v+' '+unit+'</button>':String(v)
   return '<tr><td>'+esc(title)+'</td><td>'+grade+'</td><td><select aria-label="'+esc(title)+' 来源" data-liquid-source="'+j+'" class="'+filter.className+'" '+(view?'disabled':'')+'>'+menu+'</select></td><td>'+val+'</td><td>'+(v==null||source==='fixed'?'—':'14:30:00')+'</td><td>'+result+'</td></tr>'
  }).join('')
  details.innerHTML='<summary>查看 '+esc(d.name)+' 测点取数</summary>'+
   annotate('测点表达式 · CDU 测点取数','取数方式随所选对象展示，低流量和过滤器告警各按两侧展开。示例仅保存到本机，不写入设备。一次侧差压可由同口径进水压力减出水压力计算，二次侧压差为供液压力减回液压力。二次泵模式优先取有效反馈。没有绑定时使用第 3 步的二次侧水泵控制方式，保留空读数和空时间。绑定后断线或过期，不改用配置值。二次侧供液温度为固定设定且现场没有设定值测点时，填固定值。','data')+
   '<div class="table-wrap"><table class="data-table"><thead><tr><th>测点名称</th><th>等级</th><th>测点来源</th><th>最新值</th><th>采集时间</th><th>核对结果</th></tr></thead><tbody>'+list+'</tbody></table></div>'
 }
 filter.addEventListener('change',()=>{details.open=false;draw()
  const note=details.querySelector('.anno')
  if(note)note.hidden=!!document.querySelector('[data-action="anno-v3"].active')
 })
 details.addEventListener('click',e=>{
  const button=e.target.closest('[data-curve-index]')
  if(button&&selected())data.curve(selected().number-1,Number(button.dataset.curveIndex))
 })
 details.addEventListener('change',e=>{
  const d=selected(),el=e.target
  if(!d||el.dataset.liquidSource==null)return
  if(view||busy()){draw();return}
  const i=d.number-1,j=Number(el.dataset.liquidSource)
  const saved=data.read()||model
  if(saved.rev!==model.rev){draw();window.alert('配置已更新，请刷新后重新核对。');return}
  const next=cp(saved) // 取数核对仅更新当前架构的本地示例。
  next.points[i][data.pts[j][0]]=el.value
  next.rev++
  if(j!==23)next.sync=false
  try{localStorage.setItem(data.key,JSON.stringify(next))}catch{draw();window.alert('本地保存失败，请检查存储权限。');return}
  Object.assign(model,next)
  for(const r of rows.filter(x=>x.object===d.id)){
   const n=data.pts.findIndex(x=>x[0]===r.attrId)
   if(n>=0)r.current=data.value(i,n)??''
  }
  invalidate();draw()
 })
 draw()
}
api.bindTemplate=bindTemplate
api.copyKeys=new Set(attr.slice(0,7).map(r=>r[0]))
api.systemProps=activeSystem
w.ColdStationStore=Object.freeze({...base,DEFS,deviceGroups,makeDevice,createDraft,getEffective,getSaved:getEffective,
 listConfigs:()=>[getEffective()],saveStep,diff,terminals,supplyRows,supplyError,supplyOwners:()=>new Map(),nextId:()=>routeId,isOptimizing:()=>false,
 valuesFor:model=>({...base.valuesFor(model),...(model==='冷却塔'?{towerType:isDirect?'1':'0'}:{})})})
}
})(window)
