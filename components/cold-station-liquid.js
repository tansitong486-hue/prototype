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
const api={arch,isDirect,terminalModel,lineModel,annotate,activeSystem,showProps,mediumName,solution,renderFirst,drawRows,cduNumbers:cn.map((_,i)=>i+1),descriptor,pointDefs,closedPoints,fluidNote}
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
let lastHx=null
function renderFirst(d,onEdit,refresh,guard){
 let block=document.querySelector('#liquidForm')
 if(!block){
  block=document.createElement('div');block.id='liquidForm';block.style.display='contents'
  const type=document.querySelector('#systemTypes').closest('.field')
  type.after(block)
 }
 const row=(id,title,choices,active,note)=>'<div class="field full">'+annotate('系统信息 · '+title,note)+'<span class="field-label">'+title+'</span><div class="pills" role="group" aria-label="'+title+'">'+choices.map(([v,t])=>'<label class="pill '+(v===active?'selected':'')+'"><input type="radio" name="'+id+'" value="'+v+'" '+(v===active?'checked':'')+(view?' disabled':'')+'>'+esc(t)+'</label>').join('')+'</div></div>'
 block.innerHTML=row('terminalType','末端类型',[['0','常规空调'],['1','液冷 CDU']],arch?'1':'0','常规空调使用原冷站配置。液冷按实际供冷路径显示系统包含项与设备。')+
  (arch?row('supplyPath','供冷路径',Object.entries(data.architectures).map(([id,label])=>[id,id+'　'+label]),arch,'A 闭式塔直供，B 使用站房板换，C 包含冷机。C 有板换时在「系统包含」勾选。三种路径的示例分别保留本地配置。'):'')
 block.onchange=e=>{
  const el=e.target
  if(view||el.type!=='radio')return
  if(el.name==='terminalType'||el.name==='supplyPath'){
   const target=el.name==='supplyPath'?el.value:el.value==='1'?'A':''
   guard(linkArch(target));renderFirst(d,onEdit,refresh,guard);return
  }
 }
 if(!arch)return
 const include=document.querySelector('#includes')
 if(arch!=='C'){
  document.querySelectorAll('#systemTypes input').forEach(el=>el.disabled=true)
  document.querySelector('#systemTypes').title='由供冷路径确定'
 }else{
  // 勾选或取消板换后，制冷模式范围随之变化。
  const hx=d.includes.includes('板换'),was=lastHx;lastHx=hx
  if(was!=null&&was!==hx){d.attributes.coolmode=hx?['0','2']:['0'];onEdit();refresh();return}
 }
 for(const el of include.querySelectorAll('input')){
  if(el.value==='板换'&&arch!=='C')el.disabled=true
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
 if(!bar)return
 if(!arch&&page===3){
  document.getElementById('annoFilterTags')?.insertAdjacentHTML('beforeend','<button class="anno-filter-tag" data-action="anno-v32">v3.2</button>')
  document.getElementById('objectFilter').closest('.form-row')?.insertAdjacentHTML('beforebegin',annotate('测点表达式 · 闭式塔','冷却塔类型为闭式时，模板增加冷却水流量、频率反馈、风机开机数、喷淋泵开关设定、喷淋泵运行状态和喷淋水泵故障。喷淋泵运行状态固定显示，没有喷淋泵的塔表达式填 0。喷淋泵开关设定为可写测点，0 关机、1 开机，选填，没有绑定时喷淋泵不参与寻优。有功功率为整塔功率，含风机和喷淋泵，电表不含喷淋泵时，表达式加上喷淋泵运行状态 × 喷淋泵额定功率。','data'))
  return
 }
 if(!arch&&page!==0)return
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
   document.getElementById('groupsAnno').innerHTML=annotate('分组配置',isDirect?'按实际数量配置并联冷却塔和并联冷却水泵管路。直供没有制冷单元和冷冻水泵。':'同一制冷单元有冷机和板换时按串联计算，冷却水先经板换再进冷凝器。板换与冷机并联时，板换单独建一个制冷单元。独立站房二次泵仅用一条共用管路。','ux')
   document.getElementById('terminalSupply').querySelector('.anno').outerHTML=annotate('末端配置','从上往下配置：关联末端系统，在末端系统下新增并联 CDU 管路，再给管路关联 CDU。供水来源自动带出。末端下没有管路时可以保存，配置校验报缺项。')+
   annotate('末端配置 · 并联 CDU 管路','二次侧回液互通的 CDU 建为一条管路，单台独立回液也单独建一条。改名和删除的规则与其他分组相同，每台 CDU 只属于一条管路。关联两个及以上末端时，可把管路移到其他末端，成员和属性随管路保留。解除末端后，其管路列在「未归属管路」，重新关联该末端后恢复归属，也可移到其他末端。一键生成不生成也不改动 CDU 管路。')
 }
 if(page===3)document.getElementById('objectFilter').closest('.form-row')?.insertAdjacentHTML('beforebegin',annotate('测点表达式 · 模板对象','单台 CDU 的低流量和过滤器压差高告警各区分两侧。管路汇总点不能替代单机点。'+(isDirect?'闭式塔的室外干湿球温度自动取本系统的值。闭式塔固定显示喷淋泵运行状态，没有喷淋泵时表达式填 0。喷淋泵开关设定可写，选填，没有绑定时喷淋泵不参与寻优。闭式塔有功功率为整塔功率，含风机和喷淋泵，电表不含喷淋泵时，表达式加上喷淋泵运行状态 × 喷淋泵额定功率。':''),'data'))
}, {once:true})
function applyMode(s,mode){
 const withHx=arch==='B'||arch==='C'&&/^(串联|并联)/.test(mode)
 s.systemType=arch==='C'&&mode==='风冷冷机独供'?'air':'water';s.type=s.systemType
 s.includes=[...(withHx?['板换']:[]),...s.includes.filter(x=>x!=='板换'&&!isDirect)]
 s.systemIncludes=cp(s.includes)
 s.attributes.coolmode=arch==='C'?(withHx?['0','2']:['0']):['1']
}
// 闭式塔固定显示喷淋泵运行状态，没有喷淋泵时填 0。
const towerPoints=[['1_627_0','有功功率','kW','A',10.5],['2_167_0','运行状态','','A',1],['1_61_0','冷却塔进水温度','℃','A',41.5],['1_59_0','冷却塔出水温度','℃','A',34],['1_1268_0','冷却水流量','m³/h','A',72],['1_62_0','室外干球温度','℃','A',32],['1_63_0','室外湿球温度','℃','A',28],['1_1159_0','频率反馈','Hz','A',40],['1_1982_0','风机开机数','台','A',4],['3_19990_0','喷淋泵开关设定','','B',1],['2_873_2','喷淋泵运行状态','','A',1,'2','喷淋水泵'],['5_2562_2','喷淋水泵故障','','B',0,'2','喷淋水泵']]
const towerDefs=towerPoints.map(([id,name,unit,level,current,component='',componentName=''])=>({id,name,unit,level,component,componentName,current}))
// 常规冷站的闭式塔在原有测点后补充其余测点。
function closedPoints(o){return !arch&&base.closedTower(o)?towerDefs.filter(p=>['1_1268_0','1_1159_0','1_1982_0','3_19990_0','2_873_2','5_2562_2'].includes(p.id)):[]}
if(!arch)return
const DEFS=cp(base.DEFS)
DEFS['水冷冷水系统'].push(...fluidProps('primary','一次侧'))
DEFS['水泵'].push(field('shutoffHead','关断扬程','m',false,{min:0}))
if(isDirect){
 const names={end_diff:'CDU 一次侧设计压差',min_adcerse_diff:'最不利点最小压差',max_cold_pressure_diff:'一次侧主管最大压差',max_cold_return_temp:'最高一次侧回水温度',max_cold_supply_temp:'最高一次侧供水温度',cool_pressure_diff:'一次侧主管设计压差',MaxColdWaterTpDiff:'最大一次侧供回水温差'}
 for(const p of DEFS['水冷冷水系统'])p.name=names[p.id]||p.name
}
DEFS[lineModel]=[...fluidProps('secondary','二次侧'),field('minRunningCount','最少运行台数','台',true,{integer:true,min:1}),field('minStandbyCount','最少备用台数','台',true,{integer:true,min:0})]
const notes={
 ratedPower:'整机额定功率，正值。CDU 功率预测使用。没有填写时，所在管路的 CDU 设定值不参与寻优，冷源照常寻优。'
}
DEFS[terminalModel]=attr.map(([id,name,unit],i)=>field(id,name,unit,i<9||i===14||i===15,{...(deviceChoices[id]?{options:options(deviceChoices[id])}:i<3?{min:0.001}:[9,10,11,16].includes(i)?{min:0}:{}),...(notes[id]?{note:notes[id]}:{}),...(id==='ratedPower'?{tag:'设定值寻优必填'}:{})}))
const modelKeys={key:'CDU',kind:'cdu',name:terminalModel,model:terminalModel,points:32}
const ids=i=>'CDU'+(i+1)
const lineEnd=(d,g)=>g&&terminals(d).find(t=>t.id===g.end&&d.terminalSupply.some(r=>r.end===t.id))
const cduSpace=s=>(base.projectOf(s)||'未选择项目')+' / 液冷机房'
function deviceGroups(d){
 const types=base.deviceGroups(d).filter(g=>!(arch!=='C'&&g.key==='CH')&&!(isDirect&&g.key==='CHWP'))
 if(page>=1)types.push(modelKeys)
 return types
}
function makeDevice(s,t,i){
 if(t.key==='CDU')return cduDevice(data.config,i-1,cduSpace(s))
 const d=base.makeDevice(s,t,i)
 d.position=base.positionOf({id:"liquid",hvac:s.hvac},t.key)
 if(t.key==='CT')d.attrs.towerType=isDirect?'1':'0'
 Object.assign(d.attrs,data.plant?.[t.key],t.key==='CT'&&isDirect?data.closedPlant:null)
 if(t.key==='HX')Object.assign(d.attrs,{ratedColdSideInTemp:'27',ratedColdSideOutTemp:'32',ratedHotSideInTemp:'39',ratedHotSideOutTemp:'33'})
 d.initial=cp(d.attrs)
 return d
}

function cduDevice(c,i,position){
 const dev=c.devices[i],attrs=Object.fromEntries(attr.map(([k])=>[k,deviceChoices[k]?code(deviceChoices[k],dev[k]):dev[k]]))
 return {id:ids(i),name:cn[i],number:i+1,kind:'cdu',group:'CDU',model:terminalModel,attrs,position,initial:cp(attrs)}
}
const shape=s=>[arch,s.systemType,...s.includes.slice().sort()].join('|')
function seed(c){
 const s={id:routeId,name:c.label,arch,hvac:'液冷示例 / 暖通空调系统',includes:c.secondary?['二次泵']:[],
 attributes:{...base.valuesFor('水冷冷水系统'),...packFluid('primary',c),...data.plant?.system},devices:[]}
 applyMode(s,c.mode)
 return build(s,arch==='C'&&c.mode==='并联分流')
}
function build(s,parallel=false){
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
  const units=[]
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
 delete d.attributes.cduWall;delete d.attributes.cduConnect
 d.terminalSupply=cp(c.terminalSupply??data.supplies())
 // 第 2 步列出全部管路。其他步骤只列所属末端已关联的管路和成员。
 if(forList||page>=1){
  c.groups.forEach((g,i)=>{
   const t=lineEnd(d,g);if(!t&&page!==1)return
   const attrs={...packFluid('secondary',g),minRunningCount:String(g.run),minStandbyCount:String(g.spare)}
   d.topology.groups.push({type:'cdu',name:g.name,id:g.id,slot:g.id.slice(4),end:g.end,terminal:t?.name||'',
    members:cn.map((_,j)=>j).filter(j=>c.members[j]===i).map(ids),attrs,originalAttrs:cp(attrs)})
  })
  c.devices.forEach((dev,i)=>{
   const g=c.groups[c.members[i]],t=lineEnd(d,g);if(!g||!t&&page!==1)return
   d.devices.push(cduDevice(c,i,page===1?cduSpace(d):t.name))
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
 for(const g of d.topology?.groups||[]){
  const old=b?.topology?.groups.find(x=>x.id===g.id)
  if(g.type==='cdu'&&old&&(old.end||'')!==(g.end||''))rows.push({kind:'所属末端系统',path:['topology','groups',g.id,'end'],object:g.name,before:old.end||'',value:g.end||'',groupId:g.id})
 }
 return rows
}
function saveStep(draft,step){
 const c=data.read()||cp(data.config)
 if(c.rev!==draft.baseRev)throw Error('冷站配置已更新，请刷新后重试')
 const s=cp(draft),changes=diff(draft.baseSnapshot,draft)
 delete s.baseSnapshot;delete s.baseRev;delete s.groupAttributes
 if(step===1&&shape(s)!==shape(draft.baseSnapshot)){
  // 变更系统包含项时保留其他手工配置。系统类型切换后按示例重建站内路径。
  const next=build(cp(s))
  if(s.systemType!==draft.baseSnapshot.systemType)Object.assign(s,next)
  else{
   const hx=s.includes.includes('板换')
   if(hx!==draft.baseSnapshot.includes.includes('板换')){
    s.devices=s.devices.filter(d=>d.group!=='HX').concat(hx?next.devices.filter(d=>d.group==='HX'):[])
    if(hx)s.topology.groups.find(g=>g.type==='unit')?.members.push('HX1')
   }
   for(const [label,type,key] of [['二次泵','second','SWP'],['蓄冷罐','tank','TK']]){
    if(s.includes.includes(label)===draft.baseSnapshot.includes.includes(label))continue
    s.devices=s.devices.filter(d=>d.group!==key).concat(next.devices.filter(d=>d.group===key))
    s.topology.groups=s.topology.groups.filter(g=>g.type!==type).concat(next.topology.groups.filter(g=>g.type===type))
   }
  }
 }
 if(step===2)saveLines(c,s)
 if(step===3){
  for(const g of s.topology.groups.filter(g=>g.type==='cdu')){
   const t=c.groups.find(x=>x.id===g.id),a=g.attrs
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
 if(changes.some(x=>!['新增末端系统','所属末端系统','末端供水关系','系统名称','分组名称','投入 / 投出'].includes(x.kind)))c.sync=false
 Object.assign(c,unpackFluid('primary',s.attributes),{station:s,savedAt:new Date().toISOString(),label:s.name,
  mode:arch==='C'?data.connectOf(s):c.mode,secondary:s.includes.includes('二次泵'),terminalSupply:cp(s.terminalSupply),rev:c.rev+1})
 localStorage.setItem(data.key,JSON.stringify(c))
 Object.assign(data.config,cp(c))
 return toDraft(c)
}
// 保存第 2 步的管路。管路按编号对应原有介质、主备和寻优规则，改名时软边界随名称迁移。
function saveLines(c,s){
 const old=c.groups,lines=s.topology.groups.filter(g=>g.type==='cdu')
 const renamed=new Map(lines.map(g=>[old.find(x=>x.id===g.id)?.name,g.name]))
 c.soft=Object.fromEntries(Object.entries(c.soft||{}).map(([k,v])=>{const [n,...rest]=k.split('|');return [[renamed.get(n)||n,...rest].join('|'),v]}))
 for(const k of Object.keys(c.cduRules||{}))c.cduRules[k]=Object.fromEntries(lines.map((g,i)=>[i,c.cduRules[k][old.findIndex(x=>x.id===g.id)]]).filter(x=>x[1]))
 c.groups=lines.map(g=>({medium:'',concentration:'',basis:'',run:'',spare:'',...old.find(x=>x.id===g.id),id:g.id,name:g.name,end:g.end||''}))
 c.members=cn.map((_,i)=>lines.findIndex(g=>g.members.includes(ids(i))))
 const used=new Set([...s.terminalSupply.map(r=>r.end),...lines.map(g=>g.end)])
 c.ends=[...c.ends,...(s.newTerminals||[]).filter(t=>used.has(t.id)&&!c.ends.some(e=>e.id===t.id)).map(t=>({id:t.id,name:t.name}))]
 delete s.newTerminals
}
function terminals(s){
 const c=data.config,lines=page===1&&s?.topology?s.topology.groups.filter(g=>g.type==='cdu'):c.groups
 return [...c.ends,...(s?.newTerminals||[]).filter(t=>!c.ends.some(e=>e.id===t.id))].map(t=>({id:t.id,name:t.name,rooms:lines.filter(g=>g.end===t.id).map(g=>g.name)}))
}
function supplyRows(s){
 return s.terminalSupply.map(r=>{
  const t=terminals(s).find(x=>x.id===r.end)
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

// 末端配置：末端系统下维护并联 CDU 管路，管路下关联 CDU。末端被解除关联后，管路列在未归属管路，重新关联后恢复。
function drawRows(s,ui){
 const rows=supplyRows(s),feed=base.terminalFeed(s),lines=s.topology.groups.filter(g=>g.type==='cdu')
 const linked=new Set(rows.map(r=>r.end)),loose=lines.filter(g=>!linked.has(g.end)),all=terminals(s)
 const table=list=>'<table class="data-table group-table"><thead><tr><th class="name-cell">并联 CDU 管路</th><th>成员</th>'+(view?'':'<th class="line-ops">操作</th>')+'</tr></thead><tbody>'+list.map(g=>{
  const own=linked.has(g.end),was=all.find(t=>t.id===g.end),others=rows.filter(r=>r.end!==g.end).length
  return '<tr id="group-'+esc(g.id)+'"><td><input class="group-name-input" aria-label="'+esc(g.name)+' 分组名" data-name="'+esc(g.id)+'" value="'+esc(g.name)+'">'+
   (own?'':'<div class="ts-warn">'+(was?'原属 '+esc(was.name)+'，本站已解除关联':'未选择末端系统')+'</div>')+'</td><td class="member-cell">'+ui.memberCell(g)+'</td>'+
   (view?'':'<td class="line-ops">'+(others?'<button class="action-link" data-action="line-move" data-id="'+esc(g.id)+'">'+(own?'移到其他末端':'移到末端')+'</button>':'')+'<button class="action-link delete" data-action="delete-group" data-id="'+esc(g.id)+'">删除</button></td>')+'</tr>'
 }).join('')+'</tbody></table>'
 return '<div class="ts-summary"><span>'+esc(s.name)+'</span><span>供水来源　<strong>'+esc(feed.label)+'</strong></span><span>已关联 '+rows.length+' 个末端系统</span>'+
 (feed.issue?'<span class="ts-warn">'+esc(feed.issue)+'</span>':'')+'</div>'+ui.looseNote+
 (rows.length?rows.map((r,i)=>{
  const mine=lines.filter(g=>g.end===r.end),key='end-'+r.end,closed=ui.closed(key)
  return '<section class="section-block end-block'+(closed?' is-collapsed':'')+'" id="'+esc(key)+'"><div class="section-head"><button class="section-toggle" data-action="toggle-section" data-key="'+esc(key)+'" aria-expanded="'+!closed+'"><span class="chev">▾</span>'+esc(r.name)+' <span class="badge badge-blue">'+mine.length+'</span></button>'+
   (view?'':'<span class="end-ops"><button class="action-link" data-action="add-group" data-type="cdu" data-end="'+esc(r.end)+'">+ 新增 CDU 管路</button><button class="action-link delete" data-action="ts-remove" data-row="'+i+'">解除</button></span>')+'</div>'+
   (closed?'':(r.issue?'<div class="ts-warn">'+esc(r.issue)+'</div>':'')+(mine.length?table(mine):'<div class="empty-state">暂无并联 CDU 管路'+(view?'':'，请新增')+'</div>'))+'</section>'
 }).join(''):'<div class="ts-empty"><b>尚未关联末端系统</b>'+(view?'':'关联后，在末端系统下新增并联 CDU 管路')+'</div>')+
 (loose.length?'<section class="section-block end-block is-loose" id="end-loose"><div class="section-head"><span>未归属管路 <span class="badge badge-orange">'+loose.length+'</span></span></div>'+table(loose)+'</section>':'')
}
function pointDefs(o){
 if(arch&&base.closedTower(o))return towerDefs
 const rows=o.kind==='cdu'?data.pts:o.type==='cdu'?[
  ['2_167_0','管路运行',''],['1_1649_0','二次供液温度','℃'],['1_1646_0','二次回液温度','℃'],['1_1664_0','二次总供液流量','m³/h'],
  ['1_1652_0','二次压差','bar'],['1_1300_0','管路换热量','kW'],['1_3272_0','最高供液温度','℃'],['1_3273_0','最低供液温度','℃'],['1_3280_0','最小压差','bar']]:null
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
   const set=data.isSet(j)
   if(j===14)choices.pair='供液压力减回液压力'
   if(j===23)data.pumpModes.forEach((name,k)=>choices['fixed'+k]='填固定值 '+k+' '+name)
   const source=model.points[i][key]||'default'
   const menu=Object.entries(choices).map(([id,text])=>'<option value="'+id+'" '+(id===source?'selected':'')+'>'+text+'</option>').join('')
   const result=j===23?data.modeLabel(i):set&&source==='none'&&grade!=='A'?'没有绑定，设定值不下发':v==null?(grade==='A'?'需补齐':j===6?'阀位可缺':'待核对'):source==='flow'?'300 × 0.06':source==='fixed'?'固定值，不下发':set?'已读取，可写':'已读取'
   const val=v==null?'—':unit?'<button type="button" class="action-link" data-curve-index="'+j+'">'+v+' '+unit+'</button>':String(v)
   return '<tr><td>'+esc(title)+'</td><td>'+grade+'</td><td><select aria-label="'+esc(title)+' 来源" data-liquid-source="'+j+'" class="'+filter.className+'" '+(view?'disabled':'')+'>'+menu+'</select></td><td>'+val+'</td><td>'+(v==null||source.startsWith('fixed')?'—':'14:30:00')+'</td><td>'+result+'</td></tr>'
  }).join('')
  details.innerHTML='<summary>查看 '+esc(d.name)+' 测点取数</summary>'+
   annotate('测点表达式 · CDU 测点取数','取数方式随所选对象展示，低流量和过滤器告警各按两侧展开。示例仅保存到本机，不写入设备。一次侧差压可由同口径进水压力减出水压力计算，二次侧压差为供液压力减回液压力。二次侧控制模式反馈必需，现场有反馈时绑定，没有时填固定值 0～3，会自动切换控制方式的填 2。绑定后断线、过期或非法，不改用其他值。现场没有供液温度设定点时，填固定值。','data')+
   annotate('测点表达式 · CDU 设定值','二次侧供回液压差设定、二次侧流量设定、二次侧供液温度设定为可写的设定点，当前值是本机生效的设定，下发后回读同一个点。本机控制模式对应的设定点没有绑定时，所在管路的 CDU 设定值不参与寻优。供液温度设定填固定值时不能下发，定出液温度模式按没有绑定处理。','data')+
   '<div class="table-wrap"><table class="data-table"><thead><tr><th>测点名称</th><th>等级</th><th>测点来源</th><th>最新值</th><th>采集时间</th><th>核对结果</th></tr></thead><tbody>'+list+'</tbody></table></div>'
 }
 filter.addEventListener('change',()=>{details.open=false;draw()
  for(const note of details.querySelectorAll('.anno'))note.hidden=!!document.querySelector('[data-action="anno-v3"].active')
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
  if(j!==23&&data.pts[j][0]!=='4_346_0')next.sync=false
  try{localStorage.setItem(data.key,JSON.stringify(next))}catch{draw();window.alert('本地保存失败，请检查存储权限。');return}
  Object.assign(model,next)
  for(const r of rows.filter(x=>x.object===d.id)){
   const n=data.pts.findIndex(x=>x[1]===r.pointName)
   if(n>=0)r.current=data.value(i,n)??''
  }
  invalidate();draw()
 })
 draw()
}
api.bindTemplate=bindTemplate
api.copyKeys=new Set(attr.slice(0,7).map(r=>r[0]))
api.systemProps=activeSystem
w.ColdStationStore=Object.freeze({...base,DEFS,attrDefs:d=>base.attrDefs(d,DEFS),deviceGroups,makeDevice,createDraft,getEffective,getSaved:getEffective,
 positionOf:(s,k)=>k==='CDU'?cduSpace(s):base.positionOf(s,k),listConfigs:()=>[getEffective()],saveStep,diff,terminals,supplyRows,supplyError,supplyOwners:()=>new Map(),nextId:()=>routeId,isOptimizing:()=>false,
 valuesFor:model=>({...base.valuesFor(model),...(model==='冷却塔'?{towerType:isDirect?'1':'0'}:{})})})
}
})(window)
