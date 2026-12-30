/* v3.2 需求 02。按原页面挂载液冷示例，模拟状态与普通冷站、实际设备隔离。 */
(() => {
'use strict'
const pages = ['冷站配置-创建','冷站配置-创建-步骤2','冷站配置-创建-步骤3','冷站配置-测点表达式','冷站配置-配置校验','机理模型训练','创建仿真模型','仿真校验','安全边界-创建','安全边界-编辑','冷站柔性调优','冷站全局寻优']
const titles = ['系统信息','系统拓扑','属性配置','测点表达式','校验与预览','设备预测模型','创建仿真模型','仿真验证','创建安全边界','编辑安全边界','冷站柔性寻优','冷站全局寻优']
const page = pages.indexOf(decodeURIComponent(location.pathname.split('/').pop()).replace(/\.html$/,''))
const standalone=decodeURIComponent(location.pathname.split('/').pop())==='液冷系统寻优-拓扑与仿真.html'
const listPage=decodeURIComponent(location.pathname.split('/').pop())==='冷站配置-列表.html'
if(page<0&&!listPage&&!standalone)return
const architectures = {A:'闭式塔直供',B:'开式塔 + 中间板换',C:'冷机供冷或补冷'}
const exampleName=a=>'液冷 '+a+' · '+architectures[a].replace(' + ','＋')
const params = new URLSearchParams(location.search)
let arch = params.get('liquid')
const isLiquid = Object.hasOwn(architectures,arch)
const $ = (sel,host=document)=>host.querySelector(sel)
const fmt=(x,n=1)=>Number.isFinite(x)?x.toFixed(n):'—'
const esc=x=>String(x??'').replace(/[&<>"']/g,t=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[t]))
function url(i,a=arch){
 const q=new URLSearchParams({...(i<=4?{id:'LQ-'+a,mode:'edit'}:{}),...(i===6&&page===6&&params.get('mode')?{mode:params.get('mode')}:{}),liquid:a})
 if(i>=4&&a===arch&&scene!=='normal')q.set('scene',scene)
 return pages[i]+'.html?'+q
}
const opt=(value,label,current)=>`<option value="${esc(value)}" ${String(value)===String(current)?'selected':''}>${esc(label)}</option>`
const example=Object.keys(architectures).map(a=>opt('liquid-'+a,'液冷 '+a+' · '+architectures[a],isLiquid?'liquid-'+arch:'')).join('')
const wait=()=>requestAnimationFrame(init)
if(!listPage&&!standalone){if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',wait,{once:true});else wait()}
function init(){
 // 冷站四步由原页面渲染，这里只提供本地液冷数据。
 if(page<4)return
 const main=$('.main')
 if(!main||$('#lc32'))return
 const selector=page>9&&$('#coldStationSelect')
 if(selector){
   selector.insertAdjacentHTML('beforeend','<optgroup label="液冷系统">'+example+'</optgroup>')
   document.addEventListener('change',e=>{
     if(e.target!==selector)return
     if(selector.value.startsWith('liquid-')){
       e.stopImmediatePropagation()
       location.href=url(page,selector.value.slice(-1))
     }else if(isLiquid){
       e.stopImmediatePropagation()
       try{localStorage.setItem('coldStationOptimizeSelected',selector.value)}catch{}
       location.href=pages[page]+'.html'
     }
   },true)
 }
 if(page===6||page===7){mountSimulation();demoBar();restoreAnno();return}
 if(page===8||page===9){mountBoundary();demoBar();restoreAnno();return}
 if(!isLiquid){
   // 常规模型列表含液冷 A 的示例，「核对输入」直接在本页打开。
   if(page===5){arch='A';data=profiles.A;cfg=read('A')||fresh('A');towerDialog()}
   demoBar();restoreAnno()
   return
 }
 if(page>9)mountOpt();else if(page===5)mountTraining();else mount(main)
 demoBar();restoreAnno()
}
// 静态属性及动态测点来自标准物模型。读数为演示值，绝不发送指令。
const attr=[
 [
  "ratedHeatExchange",
  "额定换热量",
  "kW"
 ],
 [
  "RatedCoolFlow",
  "额定一次侧流量",
  "m³/h"
 ],
 [
  "RatedColdFlow",
  "额定二次侧流量",
  "m³/h"
 ],
 [
  "ratedColdSideInTemp",
  "额定一次侧进水温度",
  "℃"
 ],
 [
  "ratedColdSideOutTemp",
  "额定一次侧出水温度",
  "℃"
 ],
 [
  "ratedHotSideInTemp",
  "额定二次侧进液温度",
  "℃"
 ],
 [
  "ratedHotSideOutTemp",
  "额定二次侧出液温度",
  "℃"
 ],
 [
  "valveType",
  "一次侧调节阀类型",
  ""
 ],
 [
  "InputOrOutput",
  "投入投出状态",
  ""
 ],
 [
  "ratedPrimaryPressureDrop",
  "额定一次侧阻力",
  "bar"
 ],
 [
  "minPrimaryFlow",
  "一次侧最小允许流量",
  "m³/h"
 ],
 [
  "maxPrimaryFlow",
  "一次侧最大允许流量",
  "m³/h"
 ],
 [
  "maxPrimaryInletTemp",
  "一次侧最高允许进水温度",
  "℃"
 ],
 [
  "minPrimaryInletTemp",
  "一次侧最低允许进水温度",
  "℃"
 ],
 [
  "maxSecondarySupplyTemp",
  "二次侧最高允许供液温度",
  "℃"
 ],
 [
  "minSecondarySupplyTemp",
  "二次侧最低允许供液温度",
  "℃"
 ],
 [
  "ratedPower",
  "额定功率",
  "kW"
 ]
]
const pts=[
 [
  "1_1640_0",
  "一次侧进水温度",
  "℃",
  "A"
 ],
 [
  "1_1643_0",
  "一次侧出水温度",
  "℃",
  "A"
 ],
 [
  "1_1642_0",
  "一次侧流量",
  "m³/h",
  "A"
 ],
 [
  "1_1641_0",
  "一次侧进水压力",
  "bar",
  "B"
 ],
 [
  "1_1644_0",
  "一次侧出水压力",
  "bar",
  "B"
 ],
 [
  "1_104_0",
  "一次侧进出口压差",
  "bar",
  "A"
 ],
 [
  "1_3016_0",
  "一次侧调节阀开度反馈",
  "%",
  "B"
 ],
 [
  "1_1662_0",
  "一次侧过滤器压差",
  "bar",
  "C"
 ],
 [
  "1_1649_0",
  "二次侧供液温度",
  "℃",
  "A"
 ],
 [
  "1_1646_0",
  "二次侧回液温度",
  "℃",
  "A"
 ],
 [
  "1_1648_0",
  "二次侧板换流量",
  "m³/h",
  "A"
 ],
 [
  "4_345_0",
  "二次侧供液温度设定",
  "℃",
  "A"
 ],
 [
  "1_1650_0",
  "二次侧供液压力",
  "bar",
  "B"
 ],
 [
  "1_1647_0",
  "二次侧回液压力",
  "bar",
  "B"
 ],
 [
  "1_1652_0",
  "二次侧供回液压差",
  "bar",
  "B"
 ],
 [
  "4_344_0",
  "二次侧供回液压差设定",
  "bar",
  "B"
 ],
 [
  "1_1660_0",
  "二次侧循环泵频率反馈",
  "Hz",
  "B"
 ],
 [
  "1_3158_0",
  "二次侧旁通阀开度反馈",
  "%",
  "B"
 ],
 [
  "1_19015_0",
  "二次侧旁通流量",
  "m³/h",
  "B"
 ],
 [
  "2_451_0",
  "运行状态",
  "",
  "A"
 ],
 [
  "2_168_0",
  "故障状态",
  "",
  "A"
 ],
 [
  "2_280_0",
  "手自动状态",
  "",
  "B"
 ],
 [
  "2_141_0",
  "远程本地状态",
  "",
  "B"
 ],
 [
  "2_2202_0",
  "二次侧控制模式反馈",
  "",
  "A"
 ],
 [
  "1_627_0",
  "有功功率",
  "kW",
  "B"
 ],
 [
  "1_100_0",
  "总电能",
  "kWh",
  "C"
 ],
 [
  "2_927_0",
  "凝露保护状态",
  "",
  "B"
 ],
 [
  "5_274_0",
  "漏液告警",
  "",
  "B"
 ],
 [
  "5_394_0",
  "高温告警",
  "",
  "B"
 ],
 [
  "5_407_0",
  "一次侧低流量告警",
  "",
  "B"
 ],
 [
  "5_409_0",
  "二次侧低流量告警",
  "",
  "B"
 ],
 [
  "5_424_0",
  "一次侧过滤器压差高报警",
  "",
  "C"
 ],
 [
  "5_422_0",
  "二次侧过滤器压差高报警",
  "",
  "C"
 ],
 [
  "4_346_0",
  "二次侧流量设定",
  "m³/h",
  "B"
 ]
]
// CDU 设定值寻优：三种控制模式各调一个量。step、grid 为默认步长和粒度，set 为设定点的序号。设定点既写入又回读。
const setKinds={
 dp:{name:'二次侧供回液压差',short:'压差',point:'二次侧供回液压差设定',unit:'bar',d:3,step:.1,grid:.05,measured:14,set:15},
 flow:{name:'二次侧板换流量',short:'流量',point:'二次侧流量设定',unit:'m³/h',d:2,step:2,grid:.5,measured:10,set:33},
 temp:{name:'二次侧供液温度目标',short:'供液温度',point:'二次侧供液温度设定',unit:'℃',d:1,step:1,grid:.5,measured:11,set:11}
}
const isSet=j=>Object.values(setKinds).some(k=>k.set===j)
const modeKinds={定压差:'dp',定流量:'flow',定出液温度:'temp'}
const exact=x=>Number(x.toFixed(6))
const cn=['CDU-01','CDU-02','CDU-03','CDU-04','CDU-05','CDU-06']
const mediums=['水','去离子水','乙二醇溶液','丙二醇溶液','其他']
const deviceChoices={valveType:['普通两通阀','压差无关阀','主动限流阀','三通阀','其他'],InputOrOutput:['投入','投出']}
// 二次侧控制模式反馈的编码 0～3。现场没有反馈时在测点来源里填固定值，存为 fixed0～fixed3。
const pumpModes=['定流量','定压差','其他','定出液温度']
const profiles={
 A:{source:'闭式塔 CT01',legs:['闭式塔','循环泵','机房环路'],water:[34,34.45]},
 B:{source:'开式塔 CT01',legs:['开式塔','冷却泵','站房板换','输配泵'],water:[33.2,33.7]},
 C:{source:'水冷机组 CH01',legs:['开式塔','冷却泵','冷机','输配泵'],water:[30.5,30.8]}
}
let data=profiles[arch]
// 演示场景只替换对应的样例输入。配置与原始反馈、当轮结果分开保存。
const sceneSets=[
 ['正常工况',{normal:'正常供液'}],
 ['历史通流能力',{history:'样本不足',dates:'高值覆盖不足',stale:'统计更新失败'}],
 ['在供与取数',{state:'停机但有流量',idle:'运行但无有效流量',missing:'二次流量没有有效数据',noFlow:'二次流量没有绑定',late:'二次流量超时未更新',frozen:'采集冻结'}],
 ['控制模式',{fixed:'没有反馈 · 填固定值 0',mode:'模式反馈中断',unset:'没有绑定也没有填固定值',switchable:'固定值为 2 其他',variable:'反馈为 2 其他'}],
 ['CDU 设定值寻优',{flow:'定流量',pressure:'定压差',temp:'定出液温度',flowLimit:'定流量 · 压差下限 0.7 bar',mixed:'同管路控制模式不一致',noWrite:'压差设定没有绑定',noBound:'压差上下限未填',noRated:'额定功率未填',noPower:'有功功率没有绑定',freqBad:'内泵频率反馈无效',setOff:'启用开关关闭',cduOut:'有 CDU 投出'}],
 ['安全边界',{dp:'可用压差低于下限',high:'可用压差高于上限',flowHigh:'一次侧需求流量高于上限',noLimit:'一次侧允许压差未填'}],
 ['仿真求解',{unit:'没算出来 · 单台反求未收敛',model:'没算出来 · 系统迭代未收敛',cold:'没算出来 · 最低流量仍过冷',input:'输入无效',short:'供冷能力不足'}],
 ['模型同步',{unsync:'模型未重新同步'}]
]
// 闭式塔情形只在有闭式塔的系统出现。其余情形按湿式运行，干式、湿式标准模型均已训练。
const towerScenes={towerMode:'喷淋泵反馈缺失',towerFlow:'盘管流量没有绑定',towerBase:'湿式 · 使用基础模型',towerDry:'干式运行'}
const simTower={towerFirst:'干式 · 没有可用的上一整点'}
// 喷淋泵开关默认启用，以下情形核对切换和保持当前模式。
const sprayScenes={sprayCold:'高湿天气 · 干式更省电',sprayWinter:'冬季 · 干式运行，室外 -5 ℃',sprayNoModel:'干式标准模型无效',sprayNoBind:'喷淋泵开关设定没有绑定',sprayOver:'湿式 · 回水高于仿真模型上限',sprayOverDry:'干式 · 回水高于仿真模型上限'}
// 冷却塔台数情形。两台都在运的情形用于核对减塔和停塔防冻。
const countScenes={towerTwo:'湿式 · 两台都在运',towerTwoDry:'干式 · 两台都在运',towerDryOne:'干式 · CT02 没有标准模型',towerDryNone:'干式 · 两台都没有标准模型',towerFreeze:'两台都在运 · 盘管内为水，室外 4.9 ℃',towerFreezeMix:'两台都在运 · 25% 乙二醇，室外 -7.2 ℃',towerNoAir:'湿式 · 两台都在运，没有室外干球温度'}
const sceneNames=Object.assign({},...sceneSets.map(x=>x[1]),towerScenes,simTower,sprayScenes,countScenes)
// 站内设备与系统的示例属性。冷站配置和仿真建模共用，避免两处默认值不一致。
const plantDefaults={
 system:{max_cold_return_temp:'44',max_cold_supply_temp:'36',MaxColdWaterTpDiff:'12'},
 CWP:{flow:'90',flow_min:'30',flow_max:'110',ratedPower:'11'},
 CHWP:{flow:'90',flow_min:'30',flow_max:'110',ratedPower:'11'},
 SWP:{flow:'90',flow_min:'30',flow_max:'110',ratedPower:'11'},
 CT:{ratedPower:'15',flow:'90',minTowerFlow:'30',maxTowerFlow:'110'},
 CH:{ratedColdOutletTemp:'30',min_coldtp_set:'22',max_coldtp_set:'36'}
}
// A 的示例塔另有喷淋泵。额定功率只填风机，设计温度用于反算湿式换热能力。
const closedPlant={fans_num:'4',ratedFrequency:'50',ratedAirFlow:'420000',designWetBulbTemp:'28',designInletWaterTemp:'37',designOutletWaterTemp:'32',MaxApproachTemperature:'8',sprayPumpRatedPower:'1.5'}
// 密度 kg/m³、比热 kJ/(kg·K)，按体积分数 10%～60%、温度 0～80 ℃ 列出，取自《暖通预测模型关键参数总表》「全局配置」第 55～56 行（LP-13）。
const fluidTables={
 乙二醇溶液:{rho:[[1018.7,1013.3,1006,996.7,985.5],[1035.7,1029.7,1021.8,1012,1000.2],[1051.8,1045.2,1036.8,1026.4,1014],[1066.8,1059.7,1050.6,1039.6,1026.6],[1081.1,1073.3,1063.7,1052,1038.5],[1094.6,1086.3,1076,1063.7,1049.5]],
  cp:[[3.937,3.972,4.007,4.042,4.077],[3.769,3.815,3.861,3.907,3.953],[3.589,3.645,3.702,3.759,3.815],[3.401,3.468,3.535,3.602,3.669],[3.203,3.281,3.358,3.435,3.512],[2.997,3.084,3.171,3.258,3.345]],volume:[8.9,18.2,27.7,37.5,47.6,57.8],freeze:[-3.6,-6.2,-9,-12.1,-15.7,-19.9,-24.8,-30.5,-37.1,-44.4,-52]},
 丙二醇溶液:{rho:[[1013.9,1008.1,1000.5,990.8,979.2],[1025.8,1019,1010.2,999.3,986.4],[1036.2,1028.3,1018.4,1006.4,992.4],[1045.1,1036.2,1025.3,1012.3,997.2],[1052.7,1042.9,1031,1017,1001],[1059,1048.2,1035.5,1020.7,1003.8]],
  cp:[[4.042,4.075,4.107,4.139,4.171],[3.929,3.973,4.016,4.06,4.104],[3.793,3.848,3.903,3.958,4.013],[3.636,3.702,3.768,3.834,3.9],[3.455,3.532,3.609,3.686,3.763],[3.25,3.339,3.427,3.515,3.603]],volume:[9.6,19.4,29.4,39.6,49.9,60],freeze:[-3.4,-5.2,-7.4,-10,-13.1,-16.9,-21.5,-27,-33.7,-41.6,-51.1]}
}
const fluidOf=o=>fluidTables[o.medium]
// 质量分数先换算成体积分数，超出表格范围返回空。
function volumePct(o){
 const c=+o.concentration
 if(!fluidOf(o)||o.concentration===''||!Number.isFinite(c))return null
 if(o.basis!=='质量分数')return c>=10&&c<=60?c:null
 if(c<10||c>60)return null
 const v=fluidOf(o).volume,k=Math.min(4,Math.floor(c/10)-1),x=v[k]+(v[k+1]-v[k])*(c/10-1-k)
 return x>=10&&x<=60?x:null
}
// 单位流量的热容量流率，kW/K 每 m³/h。
function heatRate(o,t){
 const table=fluidOf(o),c=volumePct(o)
 if(!table)return 1.163
 if(c==null||!(t>=0&&t<=80))return null
 const i=Math.min(4,Math.floor(c/10)-1),j=Math.min(3,Math.floor(t/20)),a=c/10-1-i,b=t/20-j
 const at=g=>(1-a)*(1-b)*g[i][j]+a*(1-b)*g[i+1][j]+(1-a)*b*g[i][j+1]+a*b*g[i+1][j+1]
 return at(table.rho)*at(table.cp)/3600
}
function fluidIssue(o,side){
 if(o.medium==='其他'||side==='一次侧'&&arch!=='A'&&fluidOf(o))return side+'介质为'+o.medium+'，本版暂不支持寻优'
 if(!fluidOf(o))return ''
 if(!(+o.concentration>0&&+o.concentration<=100))return '请核对浓度'
 return volumePct(o)==null?'浓度超出物性表范围，请核对配液单':''
}
const defaults={usePct:95,minSamples:1000,tailDays:3,supplyGap:.5}
const flows=[18,18,0,17,18,0],baseK=[22.0,21.1,0,21.8,21.6,0]
// 演示情形对管路 01 的控制模式和条件的替换。
const dpScenes=['pressure','noWrite','noBound','noRated','freqBad','setOff']
const sceneMode=i=>i>2?null:dpScenes.includes(scene)||scene==='mixed'&&i===0?'定压差':scene==='temp'?'定出液温度':['flow','flowLimit','mixed'].includes(scene)?'定流量':null
const limit=i=>cfg.valve[i]==null||cfg.valve[i]===''?defaults.usePct:Number(cfg.valve[i])
// 供液温度软边界留空的一侧取有效供液目标加或减 0.5 ℃。参与设定值寻优时，有效目标取候选值。
const supplyBound=(i,side,target=null)=>{
 const v=side?cfg.supplyMax[i]:softOf(cn[i],'二次侧供液温度')[0],goal=target??value(i,11)
 return v!==''&&v!=null?+v:goal==null?null:goal+(side?1:-1)*defaults.supplyGap
}
const minDp=i=>focusScene(i,'noLimit')?'':cfg.minDp[i]
const limitIssue=i=>minDp(i)===''||minDp(i)==null||cfg.maxDp[i]===''||cfg.maxDp[i]==null?'一次侧允许压差没有填写':''
const synced=()=>cfg.sync&&scene!=='unsync'
// 站内接法由系统类型和第 2 步制冷单元的设备判断，不单独填写。
// 同一单元有冷机和板换为串联，冷却水先经板换再进冷凝器。板换单独成单元为并联。
const connectModes=['冷机独供','串联预冷后补冷','并联分流','风冷冷机独供']
function connectOf(s){
 if(s.systemType==='air')return '风冷冷机独供'
 const units=(s.topology?.groups||[]).filter(g=>g.type==='unit').map(g=>(g.members||[]).map(id=>s.devices?.find(d=>d.id===id)?.kind))
 return units.some(k=>k.includes('ch')&&k.includes('hx'))?'串联预冷后补冷':units.some(k=>k.includes('hx'))?'并联分流':'冷机独供'
}
const storageKey=a=>'pm.liquid.v32.'+a
const key=storageKey(arch)
// 示例的 CDU 设定值软边界。旧存档没有这些字段时按此补齐。
const setSoftDefaults=()=>Object.fromEntries(cn.flatMap(n=>[[n+'|二次侧供回液压差',['0.65','1']],[n+'|二次侧板换流量',['16','22']],[n+'|二次侧供液温度目标',['39','41']]]))
// 末端系统和并联 CDU 管路在冷站配置第 2 步维护。旧存档没有编号、名称和所属末端时按原示例补齐。
function fillLines(c,a){
 const old=c.version===1
 c.ends??=old?[{id:a,name:'末端水冷系统 '+a}]:[1,2].map(n=>({id:a+'-0'+n,name:'末端水冷系统 '+a+'-0'+n}))
 c.groups.forEach((g,i)=>{g.id??='cdu-'+(i+1);g.name??='并联 CDU 管路 '+String(i+1).padStart(2,'0');g.end??=old?a:a+'-0'+(i+1)})
 return c
}
// 旧存档按旧测点号存来源，换算到现行测点号。设定值反馈和设定写点原先分开存放，合并为一个设定点。
const oldSets={'2_2202_0':['2_2201_0'],'4_345_0':['1_1663_0','tempSetWrite'],'4_344_0':['1_1653_0','dpSetWrite'],'4_346_0':['flowSetRead','flowSetWrite']}
function mergeSets(p){
 for(const [id,keys] of Object.entries(oldSets)){
  const old=keys.map(k=>p[k]).filter(v=>v&&v!=='default')
  for(const k of keys)delete p[k]
  if(old.length)p[id]??=old.includes('fixed')?'fixed':old[0]
 }
 return p
}
const read=(a=arch)=>{
 try{
  const c=JSON.parse(localStorage.getItem(storageKey(a)))
  if(c&&c.label==='液冷 '+a+' 路')c.label=exampleName(a)
  if(c){
    // 兼容此前六台设备均预填 95 的示例，只保留明确设置的项目值。
    // 允许压差原先按 kPa 保存，统一换成 bar。
    if((c.limitsVersion||0)<2)for(const k of ['minDp','maxDp'])if(Array.isArray(c[k]))c[k]=c[k].map(x=>x===''||x==null?x:+(x/100).toFixed(4))
    c.maxDp??=cn.map(()=>1.25)
    if(a==='C'&&c.station?.topology)c.mode=connectOf(c.station)
    else if(!connectModes.includes(c.mode))c.mode=connectModes[1]
    delete c.station?.attributes?.cduConnect
    // 早期示例沿用了常规冷站的水泵量程，与液冷示例流量不符，未改动过的按示例值更新。
    for(const d of c.station?.devices||[])if(plantDefaults[d.group]?.flow&&d.attrs?.flow_min==='250'&&d.attrs?.flow_max==='800')Object.assign(d.attrs,plantDefaults[d.group])
    for(const d of c.station?.devices||[])if(d.group==='CT'&&d.attrs?.minTowerFlow==='350'&&d.attrs?.maxTowerFlow==='1000')Object.assign(d.attrs,{flow:'90',minTowerFlow:'30',maxTowerFlow:'110'})
    if(a==='A')for(const d of c.station?.devices||[])if(d.group==='CT'&&String(d.attrs?.towerType)==='1')d.attrs.sprayPumpRatedPower??=closedPlant.sprayPumpRatedPower
    if(!c.limitsVersion)c.valve=cn.map((_,i)=>Number(c.valve?.[i])===defaults.usePct?'':c.valve?.[i]??'')
    if((c.limitsVersion||0)<3)c.soft={...setSoftDefaults(),...c.soft}
    c.points=cn.map((_,i)=>mergeSets(c.points?.[i]||{}))
    // 控制方式原先是设备属性。没有反馈的换成固定值，属性不再保留。
    c.devices?.forEach((d,i)=>{
     if(!Object.hasOwn(d,'secondaryPumpMode'))return
     const p=c.points[i],code=pumpModes.indexOf(d.secondaryPumpMode)
     if(p['2_2202_0']==='none'||i===3&&(p['2_2202_0']||'default')==='default')p['2_2202_0']=code<0?'none':'fixed'+code
     delete d.secondaryPumpMode;delete d.secondaryTempMode
    })
    c.limitsVersion=3
    fillLines(c,a)
  }
  return c
 }catch{return null}
}
const fresh=(arch=params.get('liquid'))=>{
 const design=[200,22,21,34,42,48,40,'普通两通阀','投入',70,6,30,38,15,43,30,6]
 return fillLines({version:2,rev:0,secondary:false,terminalSupply:[{end:arch+'-01'},{end:arch+'-02'}],label:architectures[arch]?exampleName(arch):'',mode:connectModes[1],medium:arch==='A'?'乙二醇溶液':'水',concentration:arch==='A'?'50':'',basis:arch==='A'?'体积分数':'质量分数',wall:false,
 groups:[{medium:'乙二醇溶液',concentration:'25',basis:'体积分数',run:2,spare:1},{medium:'去离子水',concentration:'',basis:'质量分数',run:2,spare:1}],
 members:[0,0,0,1,1,1], devices:cn.map(()=>Object.fromEntries(attr.map(([k],i)=>[k,deviceChoices[k]?design[i]:String(design[i])]))),
 points:cn.map((_,i)=>i===3?{'2_2202_0':'fixed0'}:{}),limitsVersion:3,soft:setSoftDefaults(),valve:cn.map(()=>""),maxDp:cn.map(()=>1.25),supplyMax:cn.map(()=>''),minDp:[.85,.85,.85,.85,.85,.85],sync:true,previewed:false},arch)
}
let cfg=standalone?fresh():(read()||fresh()),device=0,group=0,dirty=false,scene=Object.hasOwn(sceneNames,params.get('scene'))&&(page===11||page===10&&params.get('scene')==='towerDryNone'||!Object.hasOwn(countScenes,params.get('scene')))?params.get('scene'):'normal',candidate='new',frame,toastID,bin='全部',section='建议',dossier='配置校验'
const running=i=>supplyState(i)==='在供'
// 只计已关联到本系统并联 CDU 管路的设备。
const cdus=()=>cn.map((name,i)=>({name,i,g:cfg.members[i]})).filter(u=>cfg.groups[u.g]).map(u=>({...u,on:running(u.i),state:supplyState(u.i)}))
const lineName=g=>cfg.groups[g]?.name||'未关联'
const primary=()=>cfg.mode==='冷机独供'?'冷水机组':cfg.mode.startsWith('并联')?'板换 ∥ 冷机':'板换 + 冷机'
const link=(i,label=titles[i],cls='',object='')=>`<a class="lc-link ${cls}" href="${esc(url(i)+(object?(i===1?'&group=':'&object=')+object:''))}" data-lc-step="${i}">${label}</a>`
const chip=(s,c='ok')=>`<span class="lc-pill ${c}">${s}</span>`
const btn=(action,label,style='',extra='')=>`<button type="button" data-lc="${action}" class="lc-btn ${style}" ${extra}>${label}</button>`
function sel(k,val,arr,name,extra=''){
 return `<select aria-label="${esc(name)}" data-lc-field="${k}" ${extra}>${(Array.isArray(arr)?arr.map(x=>opt(x,x,val)):Object.entries(arr).map(([x,n])=>opt(x,n,val))).join('')}</select>`
}
const input=(k,v,name,unit='',type='number')=>`<span class="lc-input"><input type="${type}" ${type==='number'?'step="any"':'maxlength="36"'} data-lc-field="${k}" aria-label="${esc(name)}" value="${esc(v)}">${unit?`<small>${unit}</small>`:''}</span>`
const field=(n,x)=>`<label class="lc-field">${n}${x}</label>`
const panel=(title,body,action='')=>`<section class="lc-block"><div class="lc-title"><h3>${title}</h3>${action}</div><div class="lc-pad">${body}</div></section>`
const table=(headers,rows)=>`<div class="lc-table"><table><thead><tr>${headers.map(x=>'<th>'+x+'</th>').join('')}</tr></thead><tbody>${rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')}</tbody></table></div>`
// 演示用的系统、情形和页面切换只放在批注栏。关闭批注后，页面只保留正式功能。
const annoKey='pm.liquid.v32.anno'
function demoBar(){
 const bar=$('#annoFilterBar')
 if(!bar||$('.lc32-demo',bar))return
 if(isLiquid)$$('.demo-switch,.demo-switch-wrap,.cold-v30-demo',bar).forEach(n=>n.hidden=true)
 const pick=(k,label,items)=>'<label>'+label+'<select data-demo-field="'+k+'" aria-label="原型演示'+label+'">'+items+'</select></label>'
 const parts=[]
 if(page<10)parts.push(pick('arch','系统',opt('','常规冷站',isLiquid?arch:'')+Object.entries({A:'液冷 A 闭式塔',B:'液冷 B 开式塔',C:'液冷 C 冷机'}).map(([a,t])=>opt(a,t,isLiquid?arch:'')).join('')))
 if(isLiquid){
  const closed=isClosed(),tower=closed?[['闭式塔',towerScenes]]:[],sets=page===5?(closed?[['正常工况',{normal:'正常供液'}],['闭式塔',{...towerScenes,sprayNoModel:'干式样本不足'}]]:[]):
   page===6?[['正常工况',{normal:'正常供液'}],['预测失败',{missing:'二次流量没有有效数据',...(closed?{towerMode:towerScenes.towerMode,towerFlow:towerScenes.towerFlow}:{})}]]:
   page===7?[['正常工况',{normal:'正常供液'}],['实时数据',{missing:'二次流量没有有效数据',state:'停机但有流量',late:'二次流量超时未更新',mode:'模式反馈中断',...(closed?{towerMode:towerScenes.towerMode,towerFlow:towerScenes.towerFlow}:{})}],sceneSets.find(x=>x[0]==='仿真求解'),...(closed?[['闭式塔',{towerBase:towerScenes.towerBase,towerDry:'干式 · 使用标准模型',...simTower}]]:[])]:
   page===8||page===9?[]:[...sceneSets,...tower,...(closed&&(page===10||page===11)?[['喷淋泵开关',sprayScenes],['冷却塔台数',page===11?countScenes:{towerDryNone:countScenes.towerDryNone}]]:[])]
  if(sets.length)parts.push(pick('scene','情形',sets.map(([name,choices])=>'<optgroup label="'+name+'">'+Object.entries(choices).map(([k,t])=>opt(k,t,scene)).join('')+'</optgroup>').join('')))
 }
 if(isLiquid&&arch==='C')parts.push(pick('connect','站内设备',connectModes.map(x=>opt(x,x,cfg.mode)).join('')))
 if(isLiquid)parts.push(pick('page','页面',titles.map((t,i)=>opt(i,t,page)).join('')+opt('topology','拓扑详图','')))
 if(!parts.length)return
 bar.insertAdjacentHTML('beforeend','<div class="lc32-demo" role="group" aria-label="原型演示"><b>原型演示</b>'+parts.join('')+'</div>')
 const keep=()=>{try{sessionStorage.setItem(annoKey,'1')}catch{}}
 $('.lc32-demo',bar).addEventListener('change',e=>{
  const el=e.target,k=el.dataset.demoField,val=el.value
  e.stopPropagation()
  if(k==='connect'){
   // 按所选设备重建示例的站内拓扑，其余配置保留。
   const c=read()||fresh();c.mode=val;delete c.station;c.rev=(c.rev||0)+1
   localStorage.setItem(key,JSON.stringify(c));dirty=false;keep();location.reload();return
  }
  if(k==='scene'){
   if(page>=5&&page<=7){const u=new URL(location.href);if(val==='normal')u.searchParams.delete('scene');else u.searchParams.set('scene',val);keep();location.href=u.href;return}
   storeValue({dataset:{lcField:'@scene'},value:val,tagName:'SELECT'});return
  }
  if(k==='arch'){
   if(!isLiquid){keep();location.href=url(page,val);return}
   el.value=arch
   if(!persist())return
   keep();location.href=val?url(page,val):pages[page]+'.html';return
  }
  el.value=page
  if(val==='topology'){window.open(topologyUrl(),'_blank','noopener');return}
  if(persist()){keep();location.href=url(+val)}
 })
}
function restoreAnno(){
 try{if(!sessionStorage.getItem(annoKey))return;sessionStorage.removeItem(annoKey)}catch{return}
 if(!document.body.classList.contains('annotation-mode'))$('.anno-toggle')?.click()
}
const hint=(s,c='')=>`<div class="lc-note ${c}">${s}</div>`
const anno=(k,s,type='ux')=>`<div class="anno anno-${type}" data-version="v3.2"><span class="anno-tag">${({field:'字段说明',data:'数据逻辑',edge:'边界与异常',state:'状态说明',ux:'交互说明'})[type]}</span><span class="anno-version">v3.2</span><span class="anno-source">需求文档</span><div class="anno-body"><p><b>关联模块：</b>${k}</p><p>${s}</p></div></div>`
const sum=v=>v.reduce((t,x)=>t+x,0)
function note(s){let el=$('#lc-toast');el.textContent=s;el.hidden=false;clearTimeout(toastID);toastID=setTimeout(()=>el.hidden=true,3000)}
function persist(){
 if(!dirty)return true
 if(read()?.rev>cfg.rev){note('配置已在其他页面更新，请刷新后重新核对');return false}
 if(!cfg.label.trim()){note('请填写系统名称');return false}
 try{const next={...cfg,rev:cfg.rev+1};localStorage.setItem(key,JSON.stringify(next));cfg=next;dirty=false;return true}
 catch{note('浏览器无法保存演示数据，请检查本地存储权限');return false}
}


// 末端仅保存系统关系。示例的两组 CDU 共用同一条站房供回水回路。
// 旧版示例中两个 CDU 组原本同属一个末端，打开及保存时保留该归属。
const secondary=()=>arch!=='A'&&cfg.secondary===true
const catalogFor=cfg=>cfg.ends.map(e=>({...e,groups:cfg.groups.flatMap((g,i)=>g.end===e.id?[i]:[])}))
const catalog=()=>catalogFor(cfg)
// 列表和四步都从同一份演示配置取数，不把示例注册到常规冷站或能效视图。
if(listPage){
 window.readLiquidExamples=()=>Object.keys(architectures).map(a=>{
  const c=read(a)||fresh(a)
  return {arch:a,exampleName:exampleName(a),config:c,attr,cn,mediums,deviceChoices,plant:plantDefaults,catalog:()=>catalogFor(c),
   supplies:()=>c.terminalSupply??(c.version===1?[{end:a}]:[])}
 })
 return
}
const supplies=()=>cfg.terminalSupply??(cfg.version===1?[{end:arch}]:[])
const supplied=t=>supplies().some(r=>r.end===t.id)
const terminalOf=i=>catalog().find(t=>t.groups.includes(i))
const connected=i=>!!terminalOf(i)&&supplied(terminalOf(i))
function bindingIssue(){
 const links=supplies(),ids=new Set(links.map(r=>r.end))
 if(ids.size!==links.length||links.some(r=>!catalog().some(t=>t.id===r.end)))return '末端重复或已失效，请核对供水关系'
 if(new Set(links.map(r=>r.pipe).filter(Boolean)).size>1)return '无法确认唯一供水回路，请核对原有供水关系'
 return ''
}
if(page>=0&&page<4)window.LiquidWizardData={isSet,page,connectOf,fluidIssue,arch:isLiquid?arch:'',architectures,attr,pts,cn,mediums,deviceChoices,read,fresh,key,config:cfg,catalog,supplies,value,raw,curve,pumpModes,modeLabel,plant:plantDefaults,closedPlant}
const legs=()=>[...(air()?['风冷冷机','冷冻泵']:data.legs.map(x=>x==='冷机'?primary():x==='输配泵'?'冷冻泵':x)),...(secondary()?['站房二次泵']:[])]
// 这里的量程、误差和历史范围均来自演示仪表及校验记录，不是现场通用缺省值。
const focusScene=(i,...names)=>i===1&&names.includes(scene)
function raw(i,j){
 const r=[data.water[0],data.water[0]+7.5,18,3,2,1,null,7,40,47,flows[i],40,3.1,2.25,.85,.86,i<3?40:38,0,0,1,0,1,1,0,i<3?3.1:2.6,12890,0,0,0,0,0,0,0,exact(flows[i]+(i===3?.1:.2))]
 if(i%3===2)[2,10,16,19,24,33].forEach(k=>r[k]=0)
 if(focusScene(i,'state'))r[19]=0
 if(focusScene(i,'idle'))r[2]=.4
 if(focusScene(i,'missing'))r[10]=null
 if(sceneMode(i))r[23]=pumpModes.indexOf(sceneMode(i))
 if(focusScene(i,'mode'))r[23]=null
 if(focusScene(i,'variable'))r[23]=pumpModes.indexOf('其他')
 if(focusScene(i,'freqBad'))r[16]=null
 if(focusScene(i,'dp')){r[4]=2.1;r[5]=.9}
 if(focusScene(i,'high')){r[4]=1.76;r[5]=1.24}
 if(focusScene(i,'input')){r[4]=.9;r[5]=2.1}
 return r[j]
}
// 测点来源。演示情形只替换示例设备的压差设定和控制模式来源。
const modeSources={fixed:'fixed0',switchable:'fixed2',unset:'none',mode:'default',variable:'default'}
const bound=(i,j)=>j===15&&focusScene(i,'noWrite')||j===10&&focusScene(i,'noFlow')||j===24&&focusScene(i,'noPower')?'none':j===23&&sceneMode(i)?'default':j===23&&focusScene(i,...Object.keys(modeSources))?modeSources[scene]:cfg.points[i][pts[j][0]]??'default'
function value(i,j){
 const v=bound(i,j)
 if(v==='none')return null
 if(v==='pair'&&j===5)return value(i,3)==null||value(i,4)==null?null:exact(value(i,3)-value(i,4))
 if(v==='pair'&&j===14)return value(i,12)==null||value(i,13)==null?null:exact(value(i,12)-value(i,13))
 if(v==='fixed'&&j===11)return 40
 if(j===23&&v.startsWith('fixed'))return Number(v.slice(5))
 if(v==='flow'&&j===2)return raw(i,j)===18?300*.06:raw(i,j)
 return raw(i,j)
}
const time='14:30:00'
// 在供流量下限由额定一次侧流量算出，不需填写。
const flowFloor=i=>+cfg.devices[i].RatedCoolFlow>0?Number((cfg.devices[i].RatedCoolFlow*.02).toFixed(6)):null
// 现场没有供液温度设定点时，测点表达式填固定值。
const supplyFixed=i=>bound(i,11)==='fixed'
function supplyInfo(i){
 const run=value(i,19),flow=value(i,2),floor=flowFloor(i),wrong=issue=>({state:'状态不明',floor,issue})
 if(run!==0&&run!==1)return wrong('运行反馈缺失，请核对测点')
 if(flow==null)return wrong('一次流量缺失，请核对流量计')
 if(flow<0)return wrong('一次流量反向，请核对流量计安装方向')
 if(floor==null)return wrong('额定一次侧流量未填，无法判断是否在供')
 if(run)return flow>floor?{state:'在供',floor,basis:'运行，流量高于在供流量下限'}:wrong('运行中，流量不高于在供流量下限')
 if(flow>floor)return wrong('已停机，一次侧仍有流量')
 return {state:'未在供',floor,basis:'停机，流量不高于在供流量下限'}
}
const supplyState=i=>supplyInfo(i).state
function pumpMode(i){
 const source=bound(i,23),mode=pumpModes[value(i,23)]
 const check=name=>name==='其他'?'控制方式不适用':name==='定压差'&&(value(i,14)==null||value(i,15)==null&&bound(i,15)!=='none')?'定压差控制缺少有效的压差设定或实测压差':''
 // 控制模式只取本测点。绑定后失效时不换用其他值。
 if(source==='none')return {error:'控制模式不明，没有绑定反馈，也没有填固定值'}
 if(!mode)return {error:'模式反馈中断，不能改用其他值'}
 return {name:mode,source:source==='default'?'实际反馈':'固定值',error:check(mode)}
}
const ratedPower=i=>focusScene(i,'noRated')?null:+cfg.devices[i].ratedPower>0?+cfg.devices[i].ratedPower:null
// 额定功率、有功功率或内泵频率缺一项时，本台功率不计入寻优比较（04 LS-14）。
const powered=i=>!!ratedPower(i)&&value(i,24)!=null&&value(i,16)>0
const setSoft=(i,kind)=>kind==='dp'&&focusScene(i,'noBound')?['','']:kind==='dp'&&scene==='flowLimit'&&i<3?['0.7','1']:softOf(cn[i],setKinds[kind].name)
const setHard=(i,kind)=>kind==='temp'?[cfg.devices[i].minSecondarySupplyTemp,cfg.devices[i].maxSecondarySupplyTemp]:['','']
const setLimits=(i,kind)=>mergeBound(setHard(i,kind),setSoft(i,kind))
// 供液温度设定填固定值时，现场没有可写的设定点。
const settable=(i,kind)=>!['none','fixed'].includes(bound(i,setKinds[kind].set))
// 三个量各一行规则，含启用开关、步长和粒度，两个寻优页各自保存。没有保存过的取默认值。
const rulePage=()=>page===11?'global':'flex'
function savedRule(kind){
 const own=cfg.cduRules?.[rulePage()]?.[kind],k=setKinds[kind]
 return {on:own?.on!==false,step:+own?.step>0?+own.step:k.step,grid:+own?.grid>0?+own.grid:k.grid}
}
function setRule(kind){
 const rule=savedRule(kind)
 return scene==='setOff'&&lineMode(0).same===kind?{...rule,on:false}:rule
}
// 投出的 CDU 只要在供，仍计入仿真和安全边界校验，只是设定值不调。
const cduOut=i=>cfg.devices[i].InputOrOutput==='投出'||focusScene(i,'cduOut')
// 管路内在供的 CDU 和控制模式。各台一致时 same 为对应的量。
function lineMode(g){
 const units=cdus().filter(u=>u.g===g&&u.on).map(u=>u.i),list=units.map(i=>{const m=pumpMode(i);return m.error?null:modeKinds[m.name]})
 const kinds=[...new Set(list)],same=kinds.length===1&&kinds[0]||null
 return {units,list,same,kind:same||list.find(Boolean)||null}
}
// 一条并联 CDU 管路的设定值是否参与寻优。命中任一原因时保持当前值，冷源照常寻优。
function lineSet(g){
 const {units,list,same,kind}=lineMode(g)
 if(!units.length)return null
 const reasons=[],add=(test,text)=>{if(test&&!reasons.includes(text))reasons.push(text)},rule=same&&setRule(same)
 add(units.some(cduOut),'有 CDU 投出')
 add(!same,'在供 CDU 的控制模式不一致')
 units.forEach((i,n)=>{
  const own=list[n],k=setKinds[own]
  add(own&&!settable(i,own),'本模式的设定点没有绑定')
  add(!(value(i,10)>0),'二次侧流量实测无效');add(!(value(i,14)>0),'二次侧压差实测无效');add(!(value(i,16)>0),'内泵频率实测无效')
  add(!ratedPower(i),'额定功率没有填写')
  add(value(i,24)==null,'有功功率没有绑定')
  add(own&&own!=='temp'&&setSoft(i,own).some(x=>x===''||x==null),'安全边界没有填'+k?.short+'上下限')
 })
 add(rule&&!rule.on,'已关闭启用开关')
 return {g,name:lineName(g),units,kind,same:!!same,rule,join:!reasons.length,reasons}
}
const holdText=x=>x.name+' 的 CDU 设定值本轮保持不变：'+x.reasons.join('、')+'。'
// 同管路各台有效范围的交集，按粒度向内取值。柔性另受步长限制，全局不受。
function setOptions(ls){
 const k=setKinds[ls.kind],{step,grid}=ls.rule
 let lo=-Infinity,hi=Infinity
 for(const i of ls.units){
  const [a,b]=setLimits(i,ls.kind),now=value(i,k.measured)
  lo=Math.max(lo,a);hi=Math.min(hi,b)
  if(page!==11){lo=Math.max(lo,now-step);hi=Math.min(hi,now+step)}
 }
 const list=[]
 for(let n=Math.ceil(lo/grid-1e-6);n<=Math.floor(hi/grid+1e-6)&&list.length<400;n++)list.push(exact(n*grid))
 return list
}
// 由候选量换算二次侧流量、压差、内泵频率、CDU 功率和下发的设定值。val 为空时取本轮实测。
function cduState(i,kind=null,val=null){
 const f0=value(i,10),dp0=value(i,14),hz0=value(i,16),k2=f0>0&&dp0>0?f0/Math.sqrt(dp0):null,k=setKinds[kind]
 const f2=val==null||kind==='temp'||!k2?f0:kind==='flow'?val:k2*Math.sqrt(val)
 const dp2=val==null||kind==='temp'||!k2?dp0:kind==='dp'?val:(val/k2)**2
 const hz=val==null||kind==='temp'||!(f0>0)||hz0==null?hz0:hz0*f2/f0
 const power=powered(i)?ratedPower(i)*(hz/50)**3:null
 const now=k?value(i,k.set):null
 // 换算后的设定值超出安全边界时取边界值（04 LS-14）。
 const [lo,hi]=k?setLimits(i,kind):[],set=val==null||now==null?null:exact(kind==='temp'?val:Math.min(hi,Math.max(lo,val-value(i,k.measured)+now)))
 return {f2,dp2,hz,power,k2,goal:kind==='temp'&&val!=null?val:value(i,11),cur:now,set}
}
// 越界项。上下限取等通过，比较未舍入值。hard 为厂家允许范围。
function overBound(list,owner,name,low,high,unit,soft,hard=[]){
 const n=x=>x===''||x==null?null:Number(x),[a,b]=soft.map(n),[c,e]=[n(hard[0]),n(hard[1])]
 const lo=Math.max(a??-Infinity,c??-Infinity),hi=Math.min(b??Infinity,e??Infinity)
 if(low!=null&&low<lo-1e-9)list.push({id:name+'低于下限',variable:name,value:low,limit:lo,unit,hard:c!=null&&low<c,name:owner})
 if(high!=null&&high>hi+1e-9)list.push({id:name+'高于上限',variable:name,value:high,limit:hi,unit,hard:e!=null&&high>e,name:owner})
}
function cduFaults(i,x,moved=true){
 const list=[]
 if(x.f2>0)overBound(list,cn[i],'二次侧板换流量',x.f2,x.f2,'m³/h',setSoft(i,'flow'))
 if(x.dp2>0)overBound(list,cn[i],'二次侧供回液压差',x.dp2,x.dp2,'bar',setSoft(i,'dp'))
 if(moved&&x.hz!=null)overBound(list,cn[i],'内泵频率',null,x.hz,'Hz',['',50])
 return list
}
// 压差和流量越低 CDU 用电越少，供液温度越高一次侧需求流量越小。取第一个不越界的值，记下被淘汰的值。
function pickSet(ls){
 const list=setOptions(ls),order=ls.kind==='temp'?list.reverse():list
 let out=null
 for(const val of order){
  const faults=ls.units.flatMap(i=>cduFaults(i,cduState(i,ls.kind,val)))
  if(!faults.length)return {val,out}
  out??={val,faults}
 }
 return {val:null,out}
}
function modeLabel(i){
 const m=pumpMode(i)
 return m.name?m.source+' · '+m.name+(m.error?'，'+m.error:''):'未确认 · '+m.error
}
function stats(i){
 const count=focusScene(i,'history')?999:2400,dates=focusScene(i,'dates')?2:6
 const k=baseK[i]
 let error=cfg.devices[i].valveType!=='普通两通阀'?'阀型不适用历史通流统计':count<defaults.minSamples?`有效样本不足，${count} / ${defaults.minSamples} 条`:dates<defaults.tailDays?`高值日期覆盖不足，${dates} / ${defaults.tailDays} 天`:''
 if(cfg.medium!==(arch==='A'?'乙二醇溶液':'水')||arch==='A'&&(+cfg.concentration!==50||cfg.basis!=='体积分数'))error='一次介质变更后，通流能力待重新统计'
 if(focusScene(i,'stale'))error='统计更新失败，12/21 的结果已过期'
 if(!k)error='备用机无有效统计'
 return {count,dates,k:error?null:k,error}
}
// 本轮只核对实测是否有效，不判断工况是否稳定。
// 测点没有取值时，分没有绑定和已绑定但没有有效数据两种。
const lackText=(i,j)=>bound(i,j)==='none'?'没有绑定'+pts[j][1]:pts[j][1]+'没有有效数据'
const dataIssue=i=>value(i,10)==null?lackText(i,10):focusScene(i,'late')?'二次侧流量超过 15 分钟未更新':''
// 采集冻结只提示，本轮照常取最新值。
const frozenTip=i=>focusScene(i,'frozen')?'测量值从 13:30:00 起全部不变，请检查采集网关和通信。':''
const pumpName=()=>secondary()?'站房二次泵':arch==='A'?'外部循环泵':'冷冻泵'
// 未保存过的示例没有站内拓扑，按示例的站内设备给出，与第 2 步打开时一致。
function siteStation(){
 if(cfg.station)return cfg.station
 const devices=[],groups=[],relations=[],water=!air(),hx=arch==='B'||arch==='C'&&/^(串联|并联)/.test(cfg.mode),apart=arch==='C'&&cfg.mode==='并联分流'
 const add=(type,n,name,kinds)=>{
  groups.push({id:type+'-'+n,type,slot:String(n),name:name+' '+n,members:kinds.map((kind,i)=>{
   const id=kind+n+'-'+i;devices.push({id,kind,group:kind,name:id,attrs:{InputOrOutput:'0',...(kind==='ct'?{towerType:arch==='A'?'1':'0'}:{})}});return id
  })})
  return type+'-'+n
 }
 if(water){
  add('tower',1,'并联冷却塔管路',['ct','ct']);add('cool',1,'并联冷却水泵管路',['cp','cp'])
  relations.push({key:'tower',from:'cool-1',to:['tower-1']})
 }
 if(arch!=='A'){
  const units=[add('unit',1,'制冷单元',[...(arch==='C'?['ch']:[]),...(hx&&!apart?['hx']:[])])]
  if(apart)units.push(add('unit',2,'制冷单元',['hx']))
  add('freeze',1,'并联冷冻水泵管路',['fp','fp']);relations.push({key:'freeze',from:'freeze-1',to:units})
  if(water)for(const u of units)relations.push({key:'cool',from:u,to:['cool-1']})
  if(secondary())add('second',1,'并联二次泵管路',['sp','sp'])
 }
 return {arch,systemType:water?'water':'air',includes:secondary()?['二次泵']:[],attributes:{},devices,topology:{groups,relations,outletCount:1}}
}
// 站内拓扑：成员、供水关系与常规冷站同一口径。同一断路只在制冷单元报一次，受影响的末端供水来源显示无法判断。
function checkSite(add){
 const Store=window.ColdStationStore
 if(!Store)return
 const s=siteStation(),sum=Store.summarize(s),{groups,relations}=s.topology,water=s.systemType!=='air'
 const of=type=>groups.filter(g=>g.type===type),name=id=>groups.find(g=>g.id===id)?.name
 const names=ids=>[...new Set(ids)].map(name).filter(Boolean).join('、')||'未配置'
 const from=(key,id)=>relations.filter(r=>r.key===key&&r.to.includes(id)).map(r=>r.from)
 const to=(key,id)=>relations.filter(r=>r.key===key&&r.from===id).flatMap(r=>r.to).filter(name)
 let broken=false
 const row=(object,prop,source,v,err,id)=>{broken=broken||!!err;add(object,prop,source,v,err,1,'—',id?{object:id}:{})}
 const pipe={freeze:'FreezePumpPipeline::supplyWater',cool:'CoolPumpPipeline::supplyWater',tower:'CoolTowerPipeline::supplyWater'}
 // 没有制冷单元只适用于冷却塔均为闭式、且没有冷冻水泵管路的闭式塔直供。
 const units=of('unit'),why=units.length?[]:[s.devices.some(d=>d.kind==='ct'&&String(d.attrs?.towerType??'')!=='1')&&'开式冷却塔',of('freeze').length&&'冷冻水泵管路'].filter(Boolean)
 if(why.length)row(cfg.label,'制冷单元','包含关系','未建','已有'+why.join('和')+'，缺少制冷单元，请在系统拓扑中新增')
 for(const g of groups){
  const kinds=g.members.map(id=>s.devices.find(d=>d.id===id)?.kind),count=k=>kinds.filter(x=>x===k).length
  const many=g.type==='unit'&&(count('ch')>1?'冷水主机有 '+count('ch'):count('hx')>1?'板换有 '+count('hx'):'')
  row(g.name,'分组成员','Collection::includes',g.members.length+' 台',!g.members.length?'没有成员设备':many?many+' 台，每个制冷单元冷水主机、板换各最多 1 台':'',g.id)
  if(g.type==='unit'){
   row(g.name,'冷冻侧供水来源',pipe.freeze,names(from('freeze',g.id)),sum.unitsWithoutFreeze.includes(g.name)?'没有冷冻侧供水来源，须连接有投入泵的并联冷冻水泵管路':'',g.id)
   if(water)row(g.name,'冷却侧供水来源',pipe.cool,names(to('cool',g.id)),sum.unitsWithoutCool.includes(g.name)?'没有冷却侧供水来源，须补齐有投入冷却水泵的管路及有投入冷却塔的管路':'',g.id)
  }
  if(g.type==='freeze'&&units.length)row(g.name,'供水对象',pipe.freeze,names(to('freeze',g.id)),g.members.length&&!to('freeze',g.id).length?'未连接制冷单元':'',g.id)
  if(g.type==='cool'){
   const feeds=from('cool',g.id),cut=units.some(u=>sum.unitsWithoutCool.includes(u.name)&&(feeds.includes(u.id)||!feeds.length&&u.slot===g.slot))
   if(units.length)row(g.name,'供水对象',pipe.cool,names(feeds),g.members.length&&!cut&&!feeds.length?'未连接制冷单元':'',g.id)
   row(g.name,'冷却塔供水来源',pipe.tower,names(to('tower',g.id)),g.members.length&&!cut&&!to('tower',g.id).length?'未连接并联冷却塔管路':'',g.id)
  }
  if(g.type==='tower')row(g.name,'供水对象',pipe.tower,names(from('tower',g.id)),'',g.id)
 }
 for(const n of sum.ungroupedDevices)row(n,'所属分组','Collection::includes','未分组','未加入分组')
 const feed=Store.terminalFeed(s)
 if(broken&&(feed.issue||why.length))add(cfg.label,'末端供水来源','supplyWater','待核对','',1,'—',{level:'insuf',text:'站内拓扑补齐后再判断'})
 else add(cfg.label,'末端供水来源','supplyWater',feed.label,feed.issue,1)
}
function validate(){
 let checks=[]
 const add=(target,prop,source,v,err,f,dt='—',meta={})=>{
   const kind=f===1?'拓扑关系':f===3&&dt!=='—'?'数采绑点':'静态属性'
   checks.push({target,prop,source,v,err,f,dt,kind,...meta,level:err?'fail':meta.level||'pass'})
 }
 const liquid=(o,label,f)=>add(label,'介质',f===0?'系统信息':'管路属性',o.medium+(o.medium.includes('溶液')?' '+o.concentration+'% '+o.basis:''),fluidIssue(o,f===0?'一次侧':'二次侧'),f,'—',{fluid:true})
 liquid(cfg,cfg.label,0)
 add(cfg.label,'分流支路','旁通与隔离状态','旁通已隔离','',1)
 add(pumpName(),'末级泵组净供压','1_301_0 − 1_300_0','2.000 bar','',3,time,{kind:'自动计算'})
 if(isClosed()){
  const lost=scene==='towerMode'
  // 湿式按铭牌设计点反算换热能力，没有开的塔同样检查。
  for(const n of [1,2].filter(isClosed)){
   const a=plantAttrs('CT',n),empty=k=>a[k]==null||a[k]===''||!Number.isFinite(+a[k])
   for(const [k,t] of [['ratedAirFlow','额定风量'],['flow','额定流量'],['fans_num','风扇数量'],['ratedFrequency','额定频率'],['ratedPower','额定功率']])if(empty(k)||+a[k]<=0)add(towerName(n),t,k,'—',t+'没有填写',2)
   add(towerName(n),'喷淋泵额定功率','sprayPumpRatedPower',empty('sprayPumpRatedPower')?'—':a.sprayPumpRatedPower+' kW',empty('sprayPumpRatedPower')||+a.sprayPumpRatedPower<0?'喷淋泵额定功率没有填写':'',2)
   const design=['designWetBulbTemp','designOutletWaterTemp','designInletWaterTemp'],bad=design.some(empty)
   add(towerName(n),'铭牌设计温度',design.join('、'),bad?'—':'湿球 '+a[design[0]]+' ℃，出塔 '+a[design[1]]+' ℃，进塔 '+a[design[2]]+' ℃',bad?'设计温度没有填写':+a[design[0]]<+a[design[1]]&&+a[design[1]]<+a[design[2]]?'':'设计湿球温度、设计出塔水温、设计进塔水温须依次升高',2)
  }
  add(towerName(1),'喷淋泵运行状态','2_873_2',lost?'—':towerDry()?'停止':'运行',lost?'喷淋泵反馈缺失，无法确认干湿模式':'',3,lost?'—':time,{kind:'数采绑点',online:true,object:'CT1'})
  // 在运闭式塔的换热输入，测点取标准物模型冷却塔行。
  // 室外干球温度只在干式运行时必需（05 ADM-18）。
  towerReads().forEach(([n,id,u,v,kind],read)=>add(towerName(1),n,id,v==null?'—':fmt(v)+' '+u,v==null&&(id!=='1_62_0'||towerDry())?n+'没有绑定'+(id==='1_1268_0'?'，不能用额定流量代替':''):'',3,v==null?'—':time,{kind,read,object:'CT1'}))
 }
 checkSite(add)
 const problem=bindingIssue()
 if(problem)add(cfg.label,'供水来源','supplyWater','待核对',problem,1)
 if(!supplies().length)add(cfg.label,'末端供水关系','supplyWater','未关联','请关联末端系统',1)
 for(const t of catalog()){
  if(!supplied(t)&&!t.groups.length)continue
  add(t.name,'末端供水关系','supplyWater',supplied(t)?cfg.label:'未关联',supplied(t)?'':'请关联末端系统并核对在供 CDU',1)
  if(supplied(t)&&!t.groups.length)add(t.name,'并联 CDU 管路','包含关系','未建','请在末端配置的本末端系统下新增并联 CDU 管路',1)
 }
 cfg.groups.forEach((g,i)=>{
   const arr=cdus().filter(u=>u.g===i),on=arr.filter(x=>x.on).length,spare=arr.filter(x=>x.state==='未在供').length
   add(lineName(i),'所属末端系统','包含关系',terminalOf(i)?.name||'未归属',terminalOf(i)?'':'请在末端配置中把本管路移到所属末端系统',1)
   add(lineName(i),'在供 / 备用','供水关系',on+' / '+spare,arr.some(x=>x.state==='状态不明')?'先核实成员在供状态':!arr.length?'未关联 CDU':!Number.isInteger(+g.run)||!Number.isInteger(+g.spare)||g.spare===''||+g.run<1||+g.spare<0||+g.run+ +g.spare>arr.length?'主备台数应为整数，合计不超过本组成员数':'',2,'—',+g.run>on||+g.spare>spare?{level:'notice',text:'当前在供、备用台数与主备设计不一致，请核对'}:{})
   liquid(g,lineName(i),2)
 })
 for(let {name,i,on,g} of cdus()){
   add(name,'所属管路','并联关系',lineName(g),g<0?'请关联管路':'',1)
   let d=cfg.devices[i]
   let bad=attr.find(([k])=>!deviceChoices[k]&&(d[k]===''||!Number.isFinite(+d[k])||(/rated|Rated|Flow/.test(k)&&!k.includes('Temp')&&+d[k]<=0)))
   const lim=+d.minPrimaryFlow>+d.maxPrimaryFlow||+d.minPrimaryInletTemp>=+d.maxPrimaryInletTemp||+d.minSecondarySupplyTemp>=+d.maxSecondarySupplyTemp
   add(name,'板换与能力','设备属性',d.ratedHeatExchange+' kW',bad?'检查'+bad[1]:lim?'上下限不合理':+d.ratedHotSideInTemp<=+d.ratedHotSideOutTemp||+d.ratedColdSideOutTemp<=+d.ratedColdSideInTemp?'核对设计温度方向':'',2)
   const info=supplyInfo(i),status=info.state,mode=pumpMode(i),h=stats(i),dataErr=on?dataIssue(i):''
   const computed={kind:'自动计算',i,details:true}
   add(name,'在供状态','运行状态 + 一次流量',status,info.issue||'',3,time,{...computed,online:true})
   if(on){
    add(name,'历史通流系数 K99','K99',fmt(h.k,3),h.error,3,'14:25:00',{...computed,stat:true,run:true})
    add(name,'二次泵有效模式',mode.source||'未确认',mode.name||'—',mode.error,3,mode.source==='实际反馈'?time:'—',computed)
    const kind=!mode.error&&modeKinds[mode.name]
    if(kind){
     const k=setKinds[kind],lack=[!settable(i,kind)&&k.point,value(i,16)==null&&'二次侧循环泵频率反馈',value(i,24)==null&&'有功功率',!ratedPower(i)&&'额定功率'].filter(Boolean)
     add(name,'设定值寻优的附加依据',[pts[k.set][0],'1_1660_0','1_627_0','ratedPower'].join('、'),lack.length?'缺 '+lack.length+' 项':'齐全','',lack.length===1&&!ratedPower(i)?2:3,'—',{kind:'自动计算',i,basis:true,...(lack.length?{level:'notice',text:'缺少'+lack.join('、')+'，'+(g<0?'该管路':lineName(g))+' 的 CDU 设定值不参与寻优'}:{text:mode.name+'，调'+k.name})})
    }
    add(name,'实测有效性','本轮实测',dataErr?'未通过':'有效',dataErr,3,time,{...computed,run:true})
    add(name,'一次侧允许压差','安全边界',limitIssue(i)?'—':minDp(i)+' ～ '+cfg.maxDp[i]+' bar',limitIssue(i),9,'—',{...computed,kind:'安全边界',run:true})
   }
   for(const [j,[k,n,u,l]] of pts.entries()){
    if(!on&&![2,19].includes(j))continue
    if(l!=='A'&&j!==19)continue
    const v=value(i,j),fixed=j===11&&supplyFixed(i)||j===23&&mode.source==='固定值'
    const err=j===23?(v==null?mode.error:''):j===11&&v==null?'供液温度目标没有有效来源':v==null?lackText(i,j):j===5&&v<=0?'请检查压差方向':''
    const label=v==null?'—':v+' '+u
    add(name,n,k,label,err,3,v==null||fixed?'—':time,{i,j,kind:'数采绑点',text:fixed?'测点表达式填固定值':''})
   }
 }
 return checks
}
const filters={kind:'',target:'',rule:'',level:'',text:''}
const levels={fail:'阻断',notice:'提示',insuf:'无法判断',pass:'通过'}
// 只列测点、属性和关系。实测有效性、统计、安全边界属于每轮寻优条件，在寻优页查看。
function checkRows(){
 return validate().filter(r=>!r.run).map(r=>({...r,rule:r.prop==='在供状态'?'在供识别':r.prop.includes('模式')||r.basis?'控制模式':r.kind}))
   .sort((a,b)=>Object.keys(levels).indexOf(a.level)-Object.keys(levels).indexOf(b.level))
}
function visibleRows(){
 return checkRows().filter(r=>['kind','target','rule','level'].every(k=>!filters[k]||filters[k]===r[k])&&
  [r.target,r.prop,r.source,r.err,r.text].join(' ').toLowerCase().includes(filters.text.trim().toLowerCase()))
}
const columnLabels=['对象','名称','ID / 依据','数据来源','最新值','最新值时间','校验结果','问题描述']
function reportRows(){
 const rows=visibleRows()
 if(!rows.length)return '<tr><td colspan="8" class="lc-empty">没有符合条件的检查项　'+btn('clear','清空筛选','plain')+'</td></tr>'
 return rows.map(r=>{
  const ctrl=r.v==='—'?esc(r.v):r.j!=null?btn('vcurve:'+r.i+':'+r.j,esc(r.v),'plain'):r.read!=null?btn('tcurve:'+r.read,esc(r.v),'plain'):esc(r.v)
  const info=r.details?btn(r.action||'k:'+r.i,'查看依据','plain'):r.err||r.basis&&r.level==='notice'?link(r.f,'去核对','',r.object):''
  return `<tr><td class="col-object">${esc(r.target)}</td><td class="col-name">${esc(r.prop)}</td><td class="col-id">${esc(r.source)}</td>
  <td class="col-source"><span class="source-tag">${r.kind}</span></td><td class="col-value">${ctrl}</td><td class="col-time">${r.dt}</td>
  <td class="col-result"><span class="result-tag ${r.level}"><span class="result-tag-dot"></span>${levels[r.level]}</span></td>
  <td class="col-desc">${esc(r.err||r.text||(info?'':'—'))} ${info}</td></tr>`
 }).join('')
}
function exportReport(){
 note('导出 xlsx（原型不下载） · '+cfg.label+' · 当前筛选 '+visibleRows().length+' 项')
}

function verify(){
 const rows=checkRows(),bad=rows.filter(r=>r.err),preview=dossier==='组态预览'
 const tabs=['配置校验','组态预览'].map((t,i)=>`<button type="button" class="tab" role="tab" aria-selected="${t===dossier}" data-lc="dossier:${i}">${t}</button>`).join('')
 const summary=Object.entries(levels).map(([key,label])=>`<span class="summary-chip"><span class="chip-dot ${key}"></span>${label} <span class="chip-count">${rows.filter(r=>r.level===key).length}</span> 项</span>`).join('')
 const fields=[['kind','数据来源'],['target','对象'],['rule','规则'],['level','结果']].map(([k,label])=>{
  const list=k==='level'?Object.entries(levels):[...new Set(rows.map(r=>r[k]))].map(x=>[x,x])
  return `<label class="toolbar-item">${label}<select class="toolbar-select" data-report="${k}" aria-label="按${label}筛选">${opt('','全部'+label,filters[k])}${list.map(([v,t])=>opt(v,t,filters[k])).join('')}</select></label>`
 }).join('')
 const notice=rows.find(r=>r.level==='notice')
 // 管路汇总的在供状态由单台推出，先指向单台缺项。
 const firstFix=bad.find(r=>r.fluid)||bad.find(r=>r.err!=='先核实成员在供状态')||bad[0]
 const summaryText=bad.length?'请先核对 '+esc(firstFix.target)+' · '+esc(firstFix.err):notice?esc(notice.target)+' · '+esc(notice.text):'未发现配置问题'
 return `<div class="page-card lc-report">
 <div class="tab-bar"><div role="tablist" class="tab-list">${tabs}</div>
 <div class="tab-actions">${btn('refresh','重新执行') }${preview?'':btn('export','导出 xlsx')}</div></div>
 ${preview?'<div class="tab-panel">'+anno('组态预览','按当前保存的冷站接管和末端归属展示。点击单台 CDU 查看在供状态和控制模式。')+diagram()+'</div>':
 `<div class="tab-panel">
 ${anno('配置校验 · 结果','只检查测点、属性和关系是否配置正确。每台 CDU 按运行反馈和一次流量判断在供。点击测点值查看曲线。历史通流能力和安全边界在寻优页查看。</p><p><b>设定值寻优的附加依据：</b>核对本机模式对应的设定点、内泵频率反馈、有功功率和额定功率。缺少时只提示该管路的 CDU 设定值不参与寻优，不阻断。'+(isClosed()?'</p><p><b>在运的闭式塔：</b>列喷淋泵运行状态、冷却水流量、进出塔水温和室外干湿球温度。缺项回第 4 步补绑，不用额定流量代替。':''),'data')}
 ${anno('配置校验 · 站内拓扑','逐个分组检查成员和供水关系。制冷单元须有冷冻侧供水来源，水冷系统还须有冷却侧供水来源，来源管路要有投入的水泵，冷却水泵管路要连到有投入冷却塔的管路。没有制冷单元时，冷却塔须均为闭式且没有冷冻水泵管路，冷却水泵管路须连接冷却塔管路。包含站房二次泵时须有并联二次泵管路。缺项点「去核对」回到第 2 步对应分组。','data')}
 <div class="status-banner ${bad.length?'failed':'success'}" role="status">
 <span class="banner-icon">${bad.length?'!':'✓'}</span><div class="banner-text"><div>${bad.length?'配置校验未通过':'配置校验通过'}，共检查 <strong>${rows.length}</strong> 项</div><div class="banner-sub">${summaryText}</div></div></div>
 <div class="summary-row">${summary}<span class="summary-ext">执行时间　14:30</span></div>
 <div class="page-toolbar"><div class="filter-group">${fields}</div><label class="search-field"><input class="search-input" type="search" data-report="text" aria-label="搜索校验结果" value="${esc(filters.text)}" placeholder="名称 / ID / 对象 / 问题描述"></label></div>
 <div class="table-wrap"><table class="data-table" aria-label="冷站配置校验结果"><thead><tr>${columnLabels.map(n=>'<th>'+n+'</th>').join('')}</tr></thead><tbody id="lc-rows">${reportRows()}</tbody></table></div></div>`}</div>`
}
function buildLiquidTrainingModels(){
 const sysLabel=cfg.label||exampleName(arch),px='LQ_'+arch+'_'
 const mk=(id,name,target,type,samples,v,time,unit,relKind,yMean,learning=true)=>({
  id:px+id,name,target,type,window:sysLabel+' · '+samples+'样本',v,status:'完成训练',time,learning,unit,relKind,yMean,algo:'混合增强',legacy:false,transfer:0
 })
 const list=[]
 const approach=()=>list.push(isClosed()?buildClosedTowerModel(px+'CT01_APP',sysLabel,{towerMode:'modeUnknown',towerBase:'base',towerDry:'dry',sprayNoModel:'wetOnly'}[scene]||'trained'):
  mk('CT01_APP','开式塔 CT01','逼近度','冷却塔',6420,[0.055,0.32,8.0,null,2,1.8,6,0.045,96,2.4],'2026-12-23 10:11:18','℃','CV',4.0,false))
 if(arch==='A'){
  approach()
  list.push(isClosed()?buildClosedTowerPowerModel(px+'CT01_PWR',sysLabel):mk('CT01_PWR',towerName(1),'功率','冷却塔',6180,[0.11,0.42,3.8,0,0,0.6,0,0.065,98,1.5],'2026-12-23 10:12:08','kW','MAPE',11,false))
  list.push(mk('CP01_FLOW','外部循环泵 CP01','流量','冷却水泵',5840,[1.45,8.6,3.8,null,0,0.5,2,0.85,98,1.1],'2026-12-23 10:12:22','m³/h','MAPE',225,false))
  list.push(mk('CP01_PWR','外部循环泵 CP01','功率','冷却水泵',5840,[0.18,0.36,2.4,0,0,0.5,0,0.025,99,2.6],'2026-12-23 10:12:35','kW','MAPE',15,false))
 }else{
  if(!air()){
   approach()
   list.push(isClosed()?buildClosedTowerPowerModel(px+'CT01_PWR',sysLabel,'trained',towerName(1)):mk('CT01_PWR',towerName(1),'功率','冷却塔',6420,[0.118,0.46,3.9,0,0,0.7,0,0.071,99,1.6],'2026-12-23 10:11:32','kW','MAPE',11.8,false))
   list.push(mk('CWP01_FLOW','冷却泵 CWP01','流量','冷却水泵',6120,[1.82,11.4,4.1,null,0,0.6,3,1.12,98,1.2],'2026-12-23 10:11:46','m³/h','MAPE',280,false))
   list.push(mk('CWP01_PWR','冷却泵 CWP01','功率','冷却水泵',6120,[0.195,0.41,2.2,0,0,0.4,0,0.028,99,2.8],'2026-12-23 10:12:00','kW','MAPE',18.5,false))
  }
  list.push(mk('CHWP01_FLOW','冷冻泵 CHWP01','流量','冷冻水泵',5960,[1.68,10.2,3.9,null,0,0.4,2,0.96,98,1.0],'2026-12-23 10:12:14','m³/h','MAPE',260,false))
  list.push(mk('CHWP01_PWR','冷冻泵 CHWP01','功率','冷冻水泵',5960,[0.14,0.54,2.6,0,0,0.4,0,0.032,99,2.5],'2026-12-23 10:12:28','kW','MAPE',21,false))
  if(secondary()){
   list.push(mk('SP01_FLOW','站房二次泵 SP01','流量','二次泵',5520,[1.52,9.4,3.7,null,0,0.5,2,0.88,97,1.1],'2026-12-23 10:12:42','m³/h','MAPE',255,false))
   list.push(mk('SP01_PWR','站房二次泵 SP01','功率','二次泵',5520,[0.115,0.45,2.5,0,0,0.3,0,0.026,98,2.3],'2026-12-23 10:12:55','kW','MAPE',18,false))
  }
  if(!air()&&(arch==='B'||cfg.mode!=='冷机独供')){
   list.push(mk('HX01_DT','站房板换 HX01','换热温差','板式换热器',5380,[0.036,0.14,4.0,0,0,0.8,2,0.021,98,1.1],'2026-12-23 10:13:10','℃','CV',3.5,true))
  }
  if(arch==='C'){
   if(air()){
    list.push(mk('ACH01_LOAD','风冷机组 ACH01','负载率','风冷冷水机组',4860,[0.26,1.74,2.8,0,0,0.5,0,0.072,98,0.5],'2026-12-23 10:13:26','%','MAPE',62,true))
    list.push(mk('ACH01_PWR','风冷机组 ACH01','功率','风冷冷水机组',4860,[0.58,5.12,3.1,2,0,2.4,5,1.24,97,3.9],'2026-12-23 10:13:40','kW','MAPE',165,true))
   }else{
    list.push(mk('CH01_LOAD','水冷机组 CH01','负载率','水冷冷水机组',6240,[0.22,1.38,2.1,0,0,0.4,0,0.052,99,0.6],'2026-12-23 10:13:26','%','MAPE',65,true))
    list.push(mk('CH01_PWR','水冷机组 CH01','功率','水冷冷水机组',6240,[0.46,4.82,2.5,1,0,2.1,4,1.18,98,4.2],'2026-12-23 10:13:40','kW','MAPE',192,true))
   }
  }
 }
 list.push(...buildCduModels(px,sysLabel),...buildCduPowerModels(px,sysLabel))
 return list
}
// 常规冷站的闭式塔由训练列表带出名称、额定风量和实测，液冷系统取本页配置。
function openTowerInputsModal(id){
 const m=typeof models==='undefined'?null:models.find(x=>x.id===id),o=m?.towerSample
 popup(esc(m?.name||towerName(1))+' · 核对输入',hint('闭式塔逼近度 · 本轮实测与铭牌设计点')+towerInputs(o))
 if(typeof refreshAnnotations==='function')refreshAnnotations()
}
function syncLiquidTraining(){
 if(validate().some(r=>r.err&&!r.online&&!r.run)){
  if(typeof showToast==='function')showToast('请先完成液冷配置校验','warning');else note('请先完成液冷配置校验')
  return false
 }
 cfg.sync=true;dirty=true;if(scene==='unsync')scene='normal'
 if(persist()){
  if(typeof renderModels==='function')renderModels()
  if(typeof showToast==='function')showToast('已同步本地演示输入，未发起真实训练');else note('已同步本地演示输入，未发起真实训练')
  return true
 }
 return false
}
function towerDialog(){
 document.body.insertAdjacentHTML('beforeend','<dialog id="lc-dialog" class="lc32"></dialog><div id="lc-toast" role="status" hidden></div>')
 $('#lc-dialog').addEventListener('click',actions)
 window.openTowerInputs=openTowerInputsModal
}
function mountTraining(){
 towerDialog()
 const apply=()=>{
  if(typeof enterLiquidTrainingView==='function'){
   enterLiquidTrainingView({models:buildLiquidTrainingModels(),isUnsynced:()=>!synced(),sync:syncLiquidTraining})
  }
 }
 apply()
 window.addEventListener('pageshow',e=>{if(e.persisted){cfg=read()||fresh();apply()}})
}
// 仿真建模：页面结构、预测与保存都用原页面，这里只提供液冷系统的行数据。
function withSystem(a,run){
 const keep=[arch,cfg,data,scene]
 cfg=read(a)||fresh(a);arch=a;data=profiles[a]
 if(a!==keep[0])scene='normal'
 try{return run()}finally{[arch,cfg,data,scene]=keep}
}
// 塔型取第 3 步的冷却塔类型，留空按开式。A 的示例塔为闭式。
const isClosed=(n=1)=>{const own=cfg.station?.devices?.find(d=>d.id==='CT'+n);return own?String(own.attrs?.towerType??'')==='1':arch==='A'}
const towerName=n=>(isClosed(n)?'闭式塔':'开式塔')+' CT'+String(n).padStart(2,'0')
const dryScenes=['sprayWinter','towerDry','towerFirst','sprayOverDry','towerTwoDry','towerDryOne','towerDryNone','towerFreeze','towerFreezeMix']
// 低温情形的样例：干球温度、湿球温度、切为湿式后的水温变化。最大逼近度按最高供水温度减最低湿球温度填写。
const coldAir={towerFreeze:[4.9,3,-15],towerFreezeMix:[-7.2,-8,-20],sprayWinter:[-5,-6,-19.5]}
const maxApproach=v=>coldAir[scene]&&(page===10||page===11)&&+v>0?Math.max(+v,41):v
const wetBulb=()=>coldAir[scene]?.[1]??(scene==='sprayCold'?26.5:dryScenes.includes(scene)?24:arch==='A'?28:24)
const dryBulb=()=>scene==='towerNoAir'?null:coldAir[scene]?.[0]??(scene==='sprayCold'?27.5:dryScenes.includes(scene)?26:32)
// 本轮在运的塔数。有没有有效的干式标准模型按塔判断。
const towersOn=()=>page===11&&['towerTwo','towerTwoDry','towerFreeze','towerFreezeMix','towerNoAir'].includes(scene)?2:1
const dryModel=n=>!['sprayNoModel','towerFirst','towerDryNone'].includes(scene)&&!(scene==='towerDryOne'&&n===2)
// 喷淋泵停止为干式，运行为湿式。
const towerDry=()=>dryScenes.includes(scene)
const dryName=dry=>dry?'干式':'湿式'
const sprayPower=()=>isClosed()?Number(plantAttrs('CT').sprayPumpRatedPower)||0:0
// 启用开关缺省打开（05 VAR-13）。
// 柔性和全局各存一份。
const sprayKey=()=>page===10?'flexSprayRule':'sprayRule'
const sprayRule=()=>({on:cfg[sprayKey()]?.on??true})
const sprayCan=()=>isClosed()&&sprayRule().on&&sprayPower()>0&&scene!=='sprayNoBind'
const towerLine=()=>cfg.station?.topology?.groups?.find(g=>g.type==='tower'&&g.members?.includes('CT1'))?.name||'并联冷却塔管路'
// 本轮是否比较另一种干湿模式。当前工况越界时同样比较。
let keepMode=false
function towerSwitch(){
 if(page!==10&&page!==11||keepMode||!sprayCan())return false
 // 没有有效的室外干球温度时保持当前模式。切为湿式不看室外温度，由边界和总功率决定。
 if(dryBulb()==null)return false
 return towerDry()||plants().filter(d=>d.key==='CT'&&d.run).every(d=>dryModel(+d.id.slice(2)))
}
// A 的一次侧供水即出塔温度，其余架构的塔水另算。
const towerOut=(water=data.water[0])=>arch==='A'?water:wetBulb()+5.6+(water-data.water[0])
// 在运闭式塔的实测：名称、测点 ID、单位、本轮值、数据来源。
const towerReads=()=>[['冷却水流量','1_1268_0','m³/h',scene==='towerFlow'?null:arch==='A'?72:86,'数采绑点'],['冷却塔进水温度','1_61_0','℃',towerOut()+7.5,'数采绑点'],['冷却塔出水温度','1_59_0','℃',towerOut(),'数采绑点'],['室外干球温度','1_62_0','℃',dryBulb(),'自动计算'],['室外湿球温度','1_63_0','℃',wetBulb(),'自动计算']]
// 干式运行只显示逼近度，不比较上限（07 安全边界 §2.2）。
const approachRange=(d,dry)=>{if(dry)return {};const [lo,hi]=boundOf(d.name,'冷却塔逼近度','',maxApproach(d.attrs.MaxApproachTemperature));return {lo:lo===-Infinity?null:lo,hi:hi===Infinity?null:hi}}
function plantAttrs(key,n){
 if(key==='system')return {...plantDefaults.system,...cfg.station?.attributes,...(scene.startsWith('sprayOver')?{max_cold_return_temp:'41.4'}:{})}
 const own=cfg.station?.devices?.find(d=>n?d.id===key+n:d.group===key),model={CWP:'水泵',CHWP:'水泵',SWP:'水泵',CT:'冷却塔',CH:air()?'风冷冷水机组':'水冷冷水机组',HX:'板式换热器'}[key]
 const attrs=own?.attrs||{...window.ColdStationStore?.valuesFor(model),...plantDefaults[key],...(key==='CT'&&arch==='A'?closedPlant:{})}
 return attrs
}
const simDrift={power:[.06,-.05,0,.04,-.03,0],CDU:[.12,-.35,0,.16,-.43,0],supply:[.1,-.12,0,.08,.15,0],diff:[.18,-.21,0,.14,.32,0]}
const towerRated=a=>isClosed()&&a.ratedPower!==''&&a.ratedPower!=null?String(+a.ratedPower+(Number(a.sprayPumpRatedPower)||0)):a.ratedPower
// 每行一个输出变量。model 为单个设备模型的预测偏差，drift 为整站联立仿真的偏差，lo、hi 为冷站配置带出的硬边界。
function simItems(){
 const list=[],units=cdus(),on=units.filter(u=>u.on),power=Object.fromEntries(energy('current').map(d=>[d.name,d.p]))
 const flow=sum(on.map(u=>value(u.i,2)??0)),flowDrift=sum(on.map(u=>simDrift.CDU[u.i]))
 const supply=data.water[0],back=supply+7.5,supplyDrift=scene==='towerFirst'?0:.12,backDrift=.2,rate=heatRate(cfg,supply+3.75)??1.163
 const unsync=synced()?'':'冷站配置已变更，模型待同步。请在设备预测模型重新同步'
 const put=(kind,obj,param,unit,actual,drift,more={})=>list.push({kind,obj,param,unit,actual,drift,lo:'',hi:'',verify:true,bound:true,...more})
 const trained=(name,param,fail='',more={})=>({predict:true,state:unsync||fail?'fail':'success',failure:unsync||fail,models:[name+'-'+(param==='功率'?'有功功率':param)+'-混合增强预测模型',name+'-'+(param==='功率'?'有功功率':param)+'-机理只读预测模型'],...more})
 const device=(name,param,unit,actual,drift,more={},fail='')=>put('source',name,param,unit,actual,drift,{...trained(name,param,fail),model:drift*.6,...more})
 const pump=(name,key,q,qDrift,p)=>{
  const a=plantAttrs(key)
  put('source',name,'频率反馈','Hz',null,0,{verify:false,lo:a.feq_min,hi:'50.00'})
  device(name,'流量','m³/h',q,qDrift,{lo:a.flow_min,hi:a.flow_max,model:q*.006})
  device(name,'功率','kW',p,p*.012,{hi:a.ratedPower})
 }
 // 闭式塔功率含风机和喷淋泵，上限为两项额定功率之和。
 const fan=(name,fail='')=>device(name,'功率','kW',power['塔风机'],-.08,{hi:towerRated(plantAttrs('CT'))},fail)
 // 闭式塔预测逼近度，出塔温度由逼近度加室外湿球温度得出，两项同时评价或不评价。
 const tower=()=>{
  const name=towerName(1)
  if(!isClosed()){device(name,'逼近度','℃',5.6,.15);fan(name);return}
  const lost=scene==='towerMode'?'实时输入缺失：喷淋泵运行反馈未取到，干湿模式不明':'',noFlow=scene==='towerFlow'?'实时输入缺失：冷却水流量未取到':'',out=towerOut(),drift=scene==='towerFirst'?0:.12
  const state={low:['towerBase','towerFirst'].includes(scene),skip:scene==='towerFirst'}
  device(name,'逼近度','℃',out-wetBulb(),drift,{models:[name+'-逼近度-混合增强预测模型'],hi:plantAttrs('CT').MaxApproachTemperature,noLimit:towerDry(),...state},lost||noFlow)
  put('source',name,'出塔温度','℃',out,drift,state)
  fan(name,lost)
 }
 if(arch==='A'){
  tower()
  pump('外部循环泵 CP01','CWP',flow,flowDrift,power['外部循环泵'])
 }else{
  if(!air()){
   tower()
   pump('冷却泵 CWP01','CWP',86,-.6,power['冷却泵'])
   if(arch==='B'||cfg.mode!=='冷机独供')device('站房板换 HX01','换热温差','℃',3.6,-.09)
  }
  if(arch==='C'){
   const name=air()?'风冷机组 ACH01':'水冷机组 CH01',a=plantAttrs('CH'),p=power[air()?'风冷冷水机组':'水冷冷水机组']
   device(name,'负载率','%',air()?68:cfg.mode==='冷机独供'?66:42,.7,{lo:a.minLoad,hi:a.maxLoad})
   device(name,'功率','kW',p,p*.014,{hi:a.ratedPower*1.2})
  }
  pump('冷冻泵 CHWP01','CHWP',flow,flowDrift,power['冷冻泵'])
  if(secondary())pump('站房二次泵 SP01','SWP',flow,flowDrift,power['站房二次泵'])
 }
 cfg.groups.forEach((g,j)=>{
  const mine=on.filter(u=>u.g===j);if(!mine.length)return
  const mean=n=>{const q=mine.map(u=>value(u.i,10)??0),t=sum(q);return t?sum(mine.map((u,k)=>q[k]*(value(u.i,n)??0)))/t:null}
  put('group',lineName(j),'二次侧供液温度','℃',mean(8),j?.12:-.02)
  put('group',lineName(j),'共同回液温度','℃',mean(9),j?.18:-.11)
 })
 for(const u of units){
  const i=u.i,d=cfg.devices[i],spare=u.state==='未在供',info=supplyInfo(i)
  const fail=spare?'':info.issue||(value(i,10)==null?'实时输入缺失：二次侧板换流量未取到最新值':'')
  put('cdu',u.name,'换热温差','℃',spare||value(i,8)==null?null:value(i,8)-value(i,0),simDrift.diff[i],{verify:false,bound:false,...trained(u.name,'换热温差',fail),
   ...(spare?{state:unsync?'fail':'idle',failure:unsync||'备用，未在供'}:{}),model:simDrift.diff[i],low:i>=4,...(i===5?{models:['CDU-06-换热温差-机理只读预测模型']}:{})})
  put('cdu',u.name,'一次侧进水温度','℃',value(i,0),supplyDrift,{verify:false,lo:d.minPrimaryInletTemp,hi:d.maxPrimaryInletTemp,low:i>=4})
  put('cdu',u.name,'一次侧流量','m³/h',value(i,2),simDrift.CDU[i],{verify:u.on,lo:d.minPrimaryFlow,hi:d.maxPrimaryFlow,low:i>=4})
  put('cdu',u.name,'一次侧出水温度','℃',value(i,1),simDrift.supply[i]+.06,{verify:u.on,low:i>=4})
  put('cdu',u.name,'二次侧供液温度','℃',value(i,8),simDrift.supply[i],{verify:u.on,lo:d.minSecondarySupplyTemp,hi:d.maxSecondarySupplyTemp,low:i>=4})
  // 按当前运行状态仿真时，二次侧流量和压差取本轮实测。
  put('cdu',u.name,'二次侧板换流量','m³/h',value(i,10),0,{verify:u.on})
  put('cdu',u.name,'二次侧供回液压差','bar',value(i,14),0,{verify:u.on})
  const lack=!ratedPower(i)?'额定功率没有填写':!spare&&value(i,16)==null?'实时输入缺失：二次侧循环泵频率反馈未取到最新值':''
  put('cdu',u.name,'有功功率','kW',value(i,24),simDrift.power[i],{verify:u.on&&powered(i),hi:d.ratedPower,...trained(u.name,'功率',fail||lack),
   ...(spare&&!lack?{state:unsync?'fail':'idle',failure:unsync||'备用，未在供'}:{}),model:simDrift.power[i],low:i>=4,...(i===5?{models:['CDU-06-有功功率-机理只读预测模型']}:{})})
 }
 const total=sum(Object.values(power))+sum(on.filter(u=>powered(u.i)).map(u=>value(u.i,24))),totalDrift=sum(list.filter(r=>r.unit==='kW'&&(r.kind==='source'||r.kind==='cdu'&&r.verify)).map(r=>r.drift))
 const heat=flow*rate*7.5,heatNext=(flow+flowDrift)*rate*(7.5+backDrift-supplyDrift),a=plantAttrs('system'),head=list.splice(0)
 const system=(param,unit,actual,drift,more)=>put('system',cfg.label,param,unit,actual,drift,more)
 system('系统能效（COP）','',heat/total,heatNext/(total+totalDrift)-heat/total,{bound:false})
 system('总供冷量','kW',heat,heatNext-heat)
 system('总功率','kW',total,totalDrift)
 system('一次侧供水温度','℃',supply,supplyDrift,{hi:a.max_cold_supply_temp})
 system('一次侧回水温度','℃',back,backDrift,{hi:a.max_cold_return_temp})
 system('一次侧供回水温差','℃',back-supply,backDrift-supplyDrift,{hi:a.MaxColdWaterTpDiff})
 return list.concat(head)
}
// 仿真只针对当前运行状态。通流统计和安全边界只影响候选比较，不影响本页。
function simProblem(){
 if(!synced())return '冷站配置已变更，模型待同步。请在设备预测模型重新同步后再校验。'
 const skip=new Set(['在供 / 备用','设定值寻优的附加依据'])
 const bad=validate().filter(r=>r.err&&!r.stat&&r.kind!=='安全边界'&&!skip.has(r.prop))
 if(bad.length)return (bad[0].kind==='数采绑点'?'实时数据缺失：':'')+bad[0].target+' · '+bad[0].err+'。'
 return solveFaults().map(f=>Object.values(faultText(f)).join('')).join('')
}
const simUnit=(v,unit)=>v==null||!Number.isFinite(v)?'—':fmt(v,unit==='bar'?3:2)+(unit==='℃'||unit==='%'||!unit?'':' ')+unit
function mountSimulation(){
 const id=a=>'LQ-'+a,from=x=>x.slice(-1)
 if(page===6)window.enterLiquidSimulation?.({
  current:isLiquid?id(arch):'',format:simUnit,
  systems:()=>Object.keys(architectures).map(a=>withSystem(a,()=>({id:id(a),name:cfg.label,type:air()?'air':'water',model:cfg.label+' 仿真模型'}))),
  items:x=>withSystem(from(x),simItems),
  verifyHref:x=>url(7,from(x)),
  onSelect:x=>{const el=$('.lc32-demo [data-demo-field=arch]');if(el)el.value=x?from(x):''}
 })
 if(page===7&&isLiquid)towerDialog()
 if(page===7&&isLiquid)window.enterLiquidVerification?.({
  id:id(arch),format:simUnit,
  run:()=>withSystem(arch,()=>{const problem=simProblem();return {name:cfg.label,problem,items:problem?[]:simItems().filter(r=>r.verify)}})
 })
}
// 安全边界：分区、表格、规则和保存都用原页面，这里只替换液冷系统的设备行，并把软边界存回该系统。
const softOf=(obj,name)=>scene==='flowHigh'&&obj===cn[1]&&name==='一次侧流量'?['','18.4']:cfg.soft?.[obj+'|'+name]||['','']
// 软边界只能收紧硬边界。留空的一侧按硬边界。
const boundOf=(obj,name,lo,hi)=>mergeBound([lo,hi],softOf(obj,name))
function mergeBound(hard,s){
 const n=x=>x===''||x==null?null:Number(x)
 return [Math.max(n(hard[0])??-Infinity,n(s[0])??-Infinity),Math.min(n(hard[1])??Infinity,n(s[1])??Infinity)]
}
function boundaryItems(){
 const control=[],output=[],pair=(key,prefix)=>[1,2].map(n=>({name:prefix+String(n).padStart(2,'0'),a:cfg.station?.devices?.find(d=>d.id===key+n)?.attrs||plantAttrs(key)}))
 const put=(list,obj,name,unit,lo,hi,more)=>list.push({obj,name,unit,lo:lo??'',hi:hi??'',...more})
 const tower=()=>{
  for(const {name,a} of pair('CT','').map((x,i)=>({...x,name:towerName(i+1)}))){
   put(control,name,'频率反馈','Hz',a.frequency,'50');put(control,name,'风机开机数','台','0',a.fans_num)
   put(output,name,'冷却塔逼近度','℃','',a.MaxApproachTemperature)
   put(output,name,'有功功率','kW','',towerRated(a));put(output,name,'冷却水流量','m³/h',a.minTowerFlow,a.maxTowerFlow)
  }
 }
 const pump=(key,prefix)=>{
  for(const {name,a} of pair(key,prefix)){
   put(control,name,'频率反馈','Hz',a.feq_min,'50')
   put(output,name,'有功功率','kW','',a.ratedPower);put(output,name,'流量','m³/h',a.flow_min,a.flow_max)
  }
 }
 if(!air())tower()
 if(arch==='A')pump('CWP','外部循环泵 CP')
 else if(!air())pump('CWP','冷却泵 CWP')
 if(arch==='C'){
  const name=air()?'风冷机组 ACH01':'水冷机组 CH01',a=plantAttrs('CH')
  put(control,name,'冷冻水出水温度','℃',a.min_coldtp_set,a.max_coldtp_set)
  put(output,name,'有功功率','kW','',a.ratedPower*1.2)
  if(!air())put(output,name,'冷冻冷却水温差','℃',a.mintpdiff)
  put(output,name,'冷机负载率','%',a.minLoad,a.maxLoad)
 }
 if(arch!=='A')pump('CHWP','冷冻泵 CHWP')
 if(secondary())pump('SWP','站房二次泵 SP')
 const sys=plantAttrs('system')
 put(output,cfg.label,'一次侧供水温度','℃','',sys.max_cold_supply_temp)
 put(output,cfg.label,'一次侧回水温度','℃','',sys.max_cold_return_temp)
 put(output,cfg.label,'一次侧供回水温差','℃','',sys.MaxColdWaterTpDiff)
 cfg.groups.forEach((g,j)=>{
  if(!connected(j)||!cfg.members.includes(j))return
  put(output,lineName(j),'二次侧供液温度','℃');put(output,lineName(j),'共同回液温度','℃','','',{only:1})
 })
 cn.forEach((name,i)=>{
  const d=cfg.devices[i]
  if(!connected(cfg.members[i]))return
  const mode=pumpMode(i),own=modeKinds[mode.name]
  for(const [key,k] of Object.entries(setKinds))put(control,name,k.name,k.unit,...setHard(i,key),{need:key===own&&key!=='temp',line:cfg.members[i]})
  put(output,name,'一次侧进水温度','℃',d.minPrimaryInletTemp,d.maxPrimaryInletTemp)
  put(output,name,'一次侧流量','m³/h',d.minPrimaryFlow,d.maxPrimaryFlow)
  put(output,name,'一次侧可用压差','bar','','',{keys:['minDp','maxDp'],i})
  put(output,name,'二次侧供液温度','℃',d.minSecondarySupplyTemp,d.maxSecondarySupplyTemp,{keys:['','supplyMax'],i,hint:['目标 −0.5','目标 +0.5']})
  put(output,name,'通流能力使用率','%','0','100',{keys:['','valve'],i,only:1,holder:defaults.usePct})
 })
 return {control,output}
}
const boundarySoft=r=>softOf(r.obj,r.name).map((x,k)=>r.keys?.[k]?cfg[r.keys[k]][r.i]??'':x)
function boundaryTbody(rows){
 const body=document.createElement('tbody')
 body.dataset.version='v3.2'
 body.innerHTML=rows.map((r,n)=>{
  const soft=boundarySoft(r),cell=k=>r.only===1&&k===0?'—':`<input class="table-input" data-soft="${k}" aria-label="${esc(r.obj+' '+r.name)} 软边界${k?'上限':'下限'}" placeholder="${r.hint?.[k]||k&&r.holder||(r.need?'必填':'')}"${k&&r.holder?` data-base="${r.holder}"`:''} value="${esc(soft[k])}">`
  return `<tr data-row="${n}"${r.need?' data-need':''}><td>${rows[n-1]?.obj===r.obj?'':esc(r.obj)}</td><td>${esc(r.name)}${r.need?'<span class="lq-need" title="必填">*</span>':''}</td><td>${r.unit}</td><td aria-readonly="true">${r.lo===''?'—':esc(r.lo)}</td><td>${cell(0)}</td><td>${cell(1)}</td><td aria-readonly="true">${r.hi===''?'—':esc(r.hi)}</td></tr>`
 }).join('')+(rows.some(r=>r.need)?'<tr class="lq-hold-row" hidden><td colspan="7" role="status"></td></tr>':'')
 return body
}
// 边界规则选测点用的对象树。冷源设备、并联 CDU 管路和 CDU 都属于本冷水系统，只有室外温湿度和制冷量能做条件，其余标 own。
function ruleObjects(){
 const points={}
 const node=(id,name,icon,list,kids=[])=>({id,name,icon,kids,points:list.map(([label,unit,now,more])=>{
  const key='lq|'+name+'|'+label;points[key]={obj:name,name:label,unit,now:now==null?'':Math.round(now*10)/10,...(now===undefined?{own:'water'}:{}),...more};return key
 })})
 const heat=unitHeat
 // 任一台在供 CDU 缺输入时管路换热量为空，不按 0 合计。
 const lineHeat=list=>{const v=list.filter(i=>supplyState(i)!=='未在供').map(heat);return !v.length||v.includes(null)?null:sum(v)}
 const plant=plants().map(d=>node('lq-'+d.id,d.name,'dev',d.key==='HX'?[['换热温差','℃']]:d.key==='CH'?[['冷冻水出水温度','℃'],['冷机负载率','%'],['有功功率','kW']]:
  [['频率反馈','Hz'],d.key==='CT'?['冷却塔逼近度','℃']:['流量','m³/h'],['有功功率','kW']]))
 const ends=catalog().filter(supplied).map(t=>node('lq-'+t.id,t.name,'group',[],t.groups.filter(g=>cfg.members.includes(g)).map(g=>{
  const mine=cn.map((_,i)=>i).filter(i=>cfg.members[i]===g)
  return node('lq-line'+g,lineName(g),'group',[['管路换热量','kW',lineHeat(mine)],['二次侧供液温度','℃'],['共同回液温度','℃']],
   mine.map(i=>node('lq-cdu'+i,cn[i],'dev',[['实时制冷量','kW',heat(i)],['一次侧进水温度','℃'],['一次侧流量','m³/h'],['二次侧供液温度','℃'],['二次侧流量','m³/h']])))
 })))
 const total=simItems().find(x=>x.kind==='system'&&x.param==='总供冷量').actual
 const system=node('sys',cfg.label,'home',[['室外湿球温度','℃',wetBulb()],['室外干球温度','℃',dryBulb()],['实时制冷量','kW',total],['一次侧供水温度','℃'],['一次侧回水温度','℃'],['系统运行模式','',null,{state:true}]],[...plant,...ends])
 return {points,tree:system}
}
function mountBoundary(){
 const editing=page===9,host=$('#sectionDeviceWater'),picker=$('#objectSelectWater')
 if(!host)return
 const areas=['Control','Output'].map(x=>$('#section'+x+'Water .data-table')),origin=areas.map(t=>$('tbody:not(#gcRows)',t))
 const ranges=$$('.range-item',host),pumps=$$('.pump-row',host),label=n=>$('.range-label,.pump-label',n).textContent
 const kept=ranges.map(n=>$$('input',n).map(x=>x.value))
 let active='',bodies=null,items=null,extra=null
 const toast=t=>window.showToast?window.showToast(t):null
 // 台数只列该系统实际有的设备。闭式塔直供没有制冷单元，填写冷却塔和外部循环泵两项。
 function counts(){
  const hasUnit=arch!=='A',max={制冷单元:cfg.mode?.startsWith('并联')&&arch==='C'?2:1,冷却塔:2,二次泵:2}
  const has={制冷单元:hasUnit,冷却塔:!air(),二次泵:secondary(),冷冻泵:hasUnit,冷却泵:hasUnit&&!air()}
  ranges.forEach(n=>{
   const k=Object.keys(max).find(x=>label(n).includes(x)),on=has[k],s=softOf('数量',k),v=$$('input',n)
   n.style.display=on?'':'none';v[0].value=s[0]||1;v[1].value=s[1]||max[k]
  })
  pumps.forEach(n=>{n.style.display=has[label(n).includes('冷冻')?'冷冻泵':'冷却泵']?'':'none'})
  extra?.remove();extra=null
  if(!hasUnit){
   extra=ranges[0].cloneNode(true);extra.className='range-item';$$('.cold-v30-note',extra).forEach(n=>n.remove());extra.removeAttribute('id');extra.style.display=''
   $('.range-label',extra).textContent='外部循环泵数量'
   const s=softOf('数量','外部循环泵'),v=$$('input',extra);v[0].value=s[0]||1;v[1].value=s[1]||2
   ranges.at(-1).after(extra)
  }
 }
 function clear(){
  if(!active)return
  window.BoundaryRules?.setWater(null)
  areas.forEach((t,k)=>bodies[k].replaceWith(origin[k]))
  extra?.remove();extra=null
  ranges.forEach((n,k)=>{n.style.display='';$$('input',n).forEach((x,j)=>{x.value=kept[k][j]})})
  pumps.forEach(n=>{n.style.display=''})
  active='';bodies=items=null
 }
 function enter(a){
  clear();active=a
  withSystem(a,()=>{
   items=boundaryItems();bodies=[boundaryTbody(items.control),boundaryTbody(items.output)]
   areas.forEach((t,k)=>origin[k].replaceWith(bodies[k]))
   holds()
   counts()
   window.BoundaryRules?.setWater(ruleObjects())
  })
 }
 // 软边界要落在硬边界内。使用率上限留空时采用产品默认值。
 function check(){
  let bad='',first=null
  bodies.forEach((body,k)=>$$('tr[data-row]',body).forEach(tr=>{
   const r=items[k?'output':'control'][+tr.dataset.row],inputs=$$('input',tr),v=[0,1].map(j=>inputs.find(x=>+x.dataset.soft===j)?.value.trim()??''),n=v.map(x=>x===''?null:Number(x))
   const lo=r.lo===''?null:+r.lo,hi=r.hi===''?null:+r.hi
   const wrong=x=>x!=null&&(!Number.isFinite(x)||lo!=null&&x<lo||hi!=null&&x>hi)
   let e=[wrong(n[0]),wrong(n[1])]
   if(!e[0]&&!e[1]&&n[0]!=null&&n[1]!=null&&n[0]>n[1])e=[true,true]
   if(r.name==='通流能力使用率'&&n[1]!=null&&!(n[1]>0))e[1]=true
   if(r.keys?.[0]==='minDp')e=e.map((x,j)=>x||n[j]==null||j===0&&!(n[0]>0))
   inputs.forEach(x=>x.classList.toggle('gc-invalid',e[+x.dataset.soft]))
   if(!bad&&(e[0]||e[1])){
    first=inputs.find(x=>x.classList.contains('gc-invalid'))
    bad=r.obj+' · '+(r.name==='通流能力使用率'?'通流能力使用率上限应大于 0 且不超过 100%，留空采用 '+defaults.usePct+'%':
     r.keys?.[0]==='minDp'?'请填写一次侧可用压差上下限，下限应大于 0 且不高于上限':
     r.name+'需满足：硬边界下限 ≤ 软边界下限 ≤ 软边界上限 ≤ 硬边界上限')
   }
  }))
  return {bad,first}
 }
 // 定压差、定流量模式对应的上下限没有填时只提示，仍可保存。
 function holds(){
  const row=$('.lq-hold-row',bodies[0]);if(!row)return ''
  const lack=$$('tr[data-need]',bodies[0]).map(tr=>({r:items.control[+tr.dataset.row],empty:$$('input',tr).some(x=>!x.value.trim())})).filter(x=>x.empty)
  const names=[...new Set(lack.map(x=>x.r.line))].map(g=>lineName(g)+' 的 CDU 设定值不参与寻优：'+lack.filter(x=>x.r.line===g).map(x=>x.r.obj+' 的'+x.r.name).join('、')+'上下限没有填写')
  row.hidden=!names.length;row.firstElementChild.textContent=names.join('。')+(names.length?'。':'')
  return names.length?row.textContent:''
 }
 function save(){
  const c=read(active)||fresh(active),soft={}
  bodies.forEach((body,k)=>$$('tr[data-row]',body).forEach(tr=>{
   const r=items[k?'output':'control'][+tr.dataset.row],v=['','']
   $$('input',tr).forEach(x=>{const j=+x.dataset.soft,val=x.value.trim();if(r.keys?.[j])c[r.keys[j]][r.i]=val===''?'':Number(val);else v[j]=val})
   if(v[0]!==''||v[1]!=='')soft[r.obj+'|'+r.name]=v
  }))
  ;[...ranges,...(extra?[extra]:[])].forEach(n=>{if(n.style.display!=='none')soft['数量|'+label(n).replace('数量','').trim()]=$$('input',n).map(x=>x.value)})
  c.soft=soft;c.rev=(c.rev||0)+1
  try{localStorage.setItem(storageKey(active),JSON.stringify(c));if(active===arch){cfg=c;dirty=false}return true}catch{return false}
 }
 const systems=Object.keys(architectures).map(a=>withSystem(a,()=>({a,name:cfg.label+(air()?'（风冷）':'（水冷）'),air:air()})))
 const sync=a=>{const el=$('.lc32-demo [data-demo-field=arch]');if(el)el.value=a}
 areas.forEach(t=>t.addEventListener('input',e=>{if(active&&e.target.matches('[data-soft]')){check();holds()}}))
 $('#saveBtn').addEventListener('click',e=>{
  if(!active||$('input[name="boundaryType"]:checked').value!=='water')return
  const {bad,first}=check()
  if(bad){e.stopImmediatePropagation();toast(bad);first?.focus();return}
  if(!save()){e.stopImmediatePropagation();toast('浏览器无法保存演示数据，请检查本地存储权限')}
 },true)
 if(editing){
  if(!isLiquid)return
  const own=systems.find(x=>x.a===arch)
  $('#boundaryName').value=cfg.label+'安全边界';window.updateCharCount?.()
  $('#sectionBasic select.field-select').options[0].textContent=own.name
  enter(arch)
  $('#gcRows').replaceChildren()
  // 示例的条件规则属于 A 路冷水系统，液冷系统从空规则开始。
  for(let x;x=$('#brRows [data-act=del]');)x.click()
  return
 }
 picker.insertAdjacentHTML('beforeend',systems.map(x=>`<option value="liquid-${x.a}" data-has-cooling-tower="${!x.air}">${esc(x.name)}</option>`).join(''))
 picker.addEventListener('change',()=>{
  const a=picker.value.startsWith('liquid-')?picker.value.slice(-1):''
  if(a)enter(a);else if(active){clear();$('#rangeItemCoolingTower').style.display=$('#pumpRowCoolingPump').style.display=picker.selectedOptions[0]?.dataset.hasCoolingTower==='false'?'none':''}
  sync(a)
 })
 $$('input[name="boundaryType"]').forEach(x=>x.addEventListener('change',()=>{if(active&&x.checked&&x.value==='water')withSystem(active,counts)}))
 if(isLiquid){picker.value='liquid-'+arch;picker.dispatchEvent(new Event('change',{bubbles:true}))}
}
function air(){return arch==='C'&&cfg.mode==='风冷冷机独供'}
// 柔性寻优的频率步长，Hz。
const hzStep=2
// 闭式塔的台数和风机开机数是否参与寻优。
const towerRule=()=>({on:cfg.towerRule?.on??true,fans:cfg.towerRule?.fans??true})
const fanTotal=n=>+plantAttrs('CT',n).fans_num||1
const clampTo=(v,...list)=>list.reduce((x,r)=>Math.min(r.hi??x,Math.max(r.lo??x,x)),v)
// 停塔防冻温度（07 停塔防冻）。水和去离子水取 5 ℃，乙二醇、丙二醇溶液取冰点加 5 ℃。
function freezeLimit(){
 const o=scene==='towerFreeze'?{medium:'水'}:scene==='towerFreezeMix'?{medium:'乙二醇溶液',concentration:'25',basis:'体积分数'}:arch==='A'?cfg:{medium:'水'}
 const c=volumePct(o),g=fluidOf(o)?.freeze
 if(!g)return 5
 if(c==null)return null
 const i=Math.min(9,Math.floor(c/5)-2)
 return Number((g[i]+(g[i+1]-g[i])*(c/5-2-i)+5).toFixed(1))
}
const freezing=()=>{const t=freezeLimit(),now=dryBulb();return now==null||t!=null&&now<t}
// 台数能否增减：规则启用，第二台塔为投入的闭式塔，且在安全边界的冷却塔台数范围内。
function towerRoom(){
 const [min,max]=softOf('数量','冷却塔'),n=towersOn(),spare=plants().find(d=>d.id==='CT2')
 const free=page===11&&!air()&&isClosed()&&isClosed(2)&&towerRule().on&&!!spare&&String(spare.attrs.InputOrOutput??'0')!=='1'&&(!cfg.station?.devices||cfg.station.devices.some(d=>d.id==='CT2'))
 return {add:free&&n<2&&(max===''||+max>=2),cut:free&&n>1&&(min===''||+min<=1)}
}
// 本轮能生成的方案：T 加塔、R 停塔、F 少开一台风机（05 ADM-18）。dry 为候选的干湿模式。
// 按候选自己的模式判断：干式候选中，没有有效干式标准模型的塔保持开停和风机台数。湿式候选不要求干式标准模型。
function towerPlans(dry){
 if(page!==11||keepMode||air()||!isClosed())return []
 const room=towerRoom(),can=n=>!dry||dryModel(n)
 const least=Math.max(1,boundOf(towerName(1),'风机开机数',1,fanTotal(1))[0])
 return [...(room.add&&can(2)?['T']:[]),...(room.cut&&can(2)&&!freezing()?['R']:[]),...(towerRule().fans&&can(1)&&(towersOn()<2||can(2))&&fanTotal(1)-1>=least?['F']:[])]
}
// 本轮不加减、不停塔的提示。
function towerHolds(best){
 if(page!==10&&page!==11||air()||!isClosed())return []
 const room=towerRoom(),on=plants().filter(d=>d.key==='CT'&&d.run),names=list=>'闭式塔 '+list.map(d=>d.name.split(' ')[1]).join('、')
 const ct=best?.item.devs.find(d=>d.n),turned=!!ct&&ct.n!==ct.was
 const held=towerDry()?plants().filter(d=>d.key==='CT'&&(d.run||room.add)&&!dryModel(+d.id.slice(2))&&!(turned&&d.id==='CT2')):[]
 return [...(held.length?[names(held)+' 本轮不加减：没有有效的干式标准模型。']:[]),...(room.cut&&freezing()?[names(on)+' 本轮不停塔：'+(dryBulb()==null?'没有有效的室外干球温度。':'室外温度低于 '+freezeLimit()+' ℃。')]:[])]
}
function energy(plan){
 // plan 由步长、是否切换干湿模式（S）和塔的增减（T、R、F）组成。
 const [,step,swap,kind]=plan.match(/^([a-z]+)(S?)([TRF]?)$/),was=towersOn(),fan=['sprayCold','sprayWinter'].includes(scene)?28:was>1?26:40
 const range=n=>hzRange(plants().find(d=>d.id==='CT'+n)),fit=v=>was>1||kind||coldAir[scene]?clampTo(Math.round(v),range(1),...(was>1||kind==='T'?[range(2)]:[])):v
 const first=swap?fit(towerDry()?fan-10:fan+2):fan,goal=kind?fit(first*{T:.7,R:1.25,F:1.2}[kind]):swap?first:fan-1
 let devs=air()?[]:[['塔风机',fan,goal,9*(fan/40)**3],[arch==='A'?'外部循环泵':'冷却泵',42,41,arch==='A'?6:5]]
 if(arch!=='A')devs.push(['冷冻泵',43,42,6.8])
 if(secondary())devs.push(['站房二次泵',40,39,4.2])
 if(arch==='C')devs.push([air()?'风冷冷水机组':'水冷冷水机组',0,0,air()?106:cfg.mode==='冷机独供'?88:cfg.mode.startsWith('并联')?44:32])
 return devs.map(([name,f,t,p],i)=>{
   let hz=f?(step==='current'?f:step==='off'?t-1:step==='add'?f+1:t):0
   // 柔性的频率变化不超过寻优步长。
   if(f&&page===10)hz=Math.min(f+hzStep,Math.max(f-hzStep,hz))
   if(name==='塔风机'&&was>1&&step!=='current')hz=fit(hz)
   const power=f?p*(hz/f)**3:p
   if(name!=='塔风机'||!isClosed())return {name,f,hz,p,power}
   const now=towerDry(),next=swap?!now:now,ns=sprayPower(),fans=fanTotal(1),open=kind==='F'?fans-1:fans,n=kind==='T'?2:kind==='R'?1:was
   // was、n 为当前和候选的塔数，p、power 为合计功率，first 为台数不变时的频率。
   return {name,f,hz,p:was*(p+(now?0:ns)),power:n*(power*open/fans+(next?0:ns)),now,next,was,n,fans,open,first,kind}
 })
}
// 一次侧可用压差（04 LS-05、LS-07）：候选泵组压差减管路压降。
// 候选泵组压差为本轮实测加泵模型算出的变化量。管路压降为制冷单元压差加其余管路压降，其余部分按总流量比的平方换算。
function availableDp({pumpNow,pumpCalc,pumpBase,plantNext=0,plantBase=0,actual,ratio}){
 const pumpNext=pumpNow+(pumpCalc-pumpBase),loss=plantNext+(pumpNow-plantBase-actual)*ratio**2
 return {dp:pumpNext-loss,loss,pumpNext}
}
// 示例的泵模型和制冷单元冷冻侧压差模型，bar。speed、ratio 为频率和总流量与本轮之比。
// 制冷单元压差只在一次泵直供时计入，闭式塔直供和有站房二次泵时为 0。
const pumpModel=(speed,ratio)=>2.4*speed**2-.4*ratio**2
const plantModel=ratio=>arch==='A'||secondary()?0:.2*ratio**2
// 单台 CDU 一次侧换热量，kW。
function unitHeat(i){const [a,b,q]=[0,1,2].map(j=>value(i,j)),rate=a==null||b==null?null:heatRate(cfg,(a+b)/2);return q==null||rate==null?null:q*rate*(b-a)}
// 没有得到仿真结果的原因分三类：没算出来、输入无效、供冷能力不足。输入无效由本轮实测判断，其余为演示情形。
const pumpNow=2
function solveFaults(measured=false){
 const list=[],on=cdus().filter(u=>u.on)
 for(const {i,name} of on){
  const dp=value(i,5)
  if(dp!=null&&(dp<=0||dp>pumpNow-plantModel(1)))list.push({id:'输入无效',name,detail:dp<=0?'一次侧实测压差不为正':'泵组实测压差 '+fmt(pumpNow,3)+' bar '+(plantModel(1)?'减去制冷单元压差 '+fmt(plantModel(1),3)+' bar 后':'')+'小于本台一次侧实测压差 '+fmt(dp,3)+' bar'})
  if(measured)continue
  if(focusScene(i,'unit'))list.push({id:'没算出来',name,detail:'单台反求未收敛'})
  if(focusScene(i,'cold'))list.push({id:'没算出来',name,detail:'一次侧流量降到最低仍过冷'})
  if(focusScene(i,'short'))list.push({id:'供冷能力不足',name,can:unitHeat(i)*.94,need:unitHeat(i)})
 }
 if(!measured&&scene==='model')list.push({id:'没算出来',name:cfg.label,detail:'系统迭代未收敛'})
 return list
}
// 一个组合的仿真输出，与硬边界和安全边界统一比较。plan 为 current 时是前置仿真。
// cand 为各管路指定的候选量，不传时由寻优自取。
function evaluate(plan=candidate,devices=null,cand=null){
 const devs=devices||energy(plan),cold=sum(devs.map(d=>d.p)),errors=[],pre=validate(),real=plan==='current'
 const lines=cfg.groups.map((_,g)=>lineSet(g)).filter(Boolean)
 const units=cdus().map(u=>{
   const i=u.i,info=stats(i),dp=value(i,5)
   const reason=pre.find(r=>r.err&&r.target===u.name)?.err||(!connected(u.g)?'供水待核对':!u.on?u.state==='状态不明'?'状态不明':'备用':'')
   return {...u,reason,now:cduState(i),f2:value(i,10),q0:value(i,2),actual:dp,k:info.k,limit:limit(i),temp0:value(i,8)}
 })
 const base=cold+sum(units.filter(u=>u.on).map(u=>u.now.power??0))
 const v={devs,cold,base,plan,units,lines,errors,frozen:units.filter(u=>u.on&&frozenTip(u.i)),ok:false,phase:'',faults:[],blocked:true}
 // 准入：属性、拓扑、必需实测和统计。
 for(const r of pre.filter(x=>x.err).sort((a,b)=>Number(!!b.fluid)-Number(!!a.fluid)||Number(a.i==null)-Number(b.i==null))){
  const msg=r.target+' · '+r.err
  if(!errors.includes(msg))errors.push(msg)
 }
 const inUse=units.filter(u=>u.on)
 if(!inUse.length&&!errors.length)errors.push('没有正在供液的 CDU，本轮不计算')
 const pump=devs.find(d=>secondary()?d.name==='站房二次泵':/循环泵|冷冻泵/.test(d.name)),fan=devs.find(d=>d.name==='塔风机')
 if(!pump)errors.push('请核对末级输配泵')
 if(errors.length){v.phase='skip';return v}
 const unsolved=solveFaults(real)
 if(unsolved.length){
  v.phase='solve';v.faults.push(...unsolved)
  for(const f of unsolved){const u=inUse.find(x=>x.name===f.name);if(u)u.reason=f.id;errors.push(f.name+' · '+f.id)}
  return v
 }
 // 切换干湿模式后的出塔温度为样例响应。湿球温度较高时，干式达不到供水要求。
 // 加塔和减开风机按总风量折算成单塔满开时的频率。
 const air0=fan?.open?fan.hz*fan.open/fan.fans*Math.sqrt(fan.n):fan?.hz
 const swapped=fan&&fan.now!==fan.next,shiftAir=!fan?0:(swapped?fan.first:fan.f)*Math.sqrt(fan.was||1)-air0
 const water=data.water[0]+(!swapped?0:fan.next?scene==='sprayCold'?.6:9:coldAir[scene]?.[2]??-2.4)+(swapped&&!fan.kind?0:shiftAir*.21)
 // 冷源模型的输出样例。各台以本机最新二次流量为输入，需求流量变化比例可不同。
 const shift=pump.f-pump.hz
 for(const u of inUse){
  const line=lines.find(x=>x.g===u.g),pick=real||!line?.join?{val:null}:cand?{val:cand[u.g]??null}:line.pick||=pickSet(line)
  Object.assign(u,{kind:line?.join?line.kind:null,val:pick.val,next:cduState(u.i,pick.val==null?null:line.kind,pick.val)})
  // 二次侧流量减小或供液温度目标升高时，一次侧需求流量减小。系数为样例响应。
  const now=u.now,x=u.next,ease=1+.08*((x.f2??now.f2)/(now.f2||1)-1)-.07*((x.goal??0)-(now.goal??0))
  u.req=!real&&focusScene(u.i,'flowHigh')?18.7:(u.q0+shift*[-.1,.12,0,-.15,-.05,0][u.i])*ease
 }
 const totalFlow=sum(inUse.map(u=>u.req)),oldFlow=sum(inUse.map(u=>u.q0))
 const ratio=totalFlow/oldFlow,plantBase=plantModel(1),plantNext=real?plantBase:plantModel(ratio)
 const press=actual=>availableDp({pumpNow,pumpCalc:pumpModel(pump.hz/pump.f,ratio),pumpBase:pumpModel(1,1),plantNext,plantBase,actual,ratio})
 const {pumpNext}=press(0)
 const total=sum(devs.map(d=>d.power))+sum(inUse.map(u=>u.next.power??0))
 // 散热负荷不变，供回水温差与总流量成反比。
 const back=water+7.5*oldFlow/totalFlow,sysHard=plantAttrs('system')
 Object.assign(v,{blocked:false,coldTotal:sum(devs.map(d=>d.power)),water,back,pumpNow,pumpNext,plantNext,total,delta:base-total})
 const plantFaults=[]
 overBound(plantFaults,cfg.label,'一次侧供水温度',null,water,'℃',softOf(cfg.label,'一次侧供水温度'),['',sysHard.max_cold_supply_temp])
 overBound(plantFaults,cfg.label,'一次侧回水温度',null,back,'℃',softOf(cfg.label,'一次侧回水温度'),['',sysHard.max_cold_return_temp])
 // 在运闭式塔湿式时比较逼近度上限，干式只输出逼近度。候选切换模式时按候选的模式判断。
 if(!air()&&isClosed()){
  const name=towerName(1)
  v.approach=towerOut(water)-wetBulb();v.dry=fan?.next??towerDry()
  if(page===11&&fan?.n)overBound(plantFaults,cfg.label,'冷却塔台数',fan.n,fan.n,'台',softOf('数量','冷却塔'))
  if(!v.dry)overBound(plantFaults,name,'冷却塔逼近度',null,v.approach,'℃',softOf(name,'冷却塔逼近度'),['',maxApproach(plantAttrs('CT').MaxApproachTemperature)])
 }
 v.faults.push(...plantFaults);for(const f of plantFaults)errors.push(f.name+' · '+f.id)
 for(const u of inUse){
   const i=u.i,d=cfg.devices[i],faults=[]
   // 当前组合取实测压差。需求流量能满足换热时，供液温度等于本台目标。
   Object.assign(u,real?{dp:u.actual,loss:pumpNow-u.actual}:press(u.actual),{real,temp:real?u.temp0:u.next.goal??40})
   if(u.dp>0){u.cap=u.k*Math.sqrt(u.dp);u.pct=100*u.req/u.cap}
   const over=(...x)=>overBound(faults,u.name,...x)
   over('一次侧可用压差',u.dp,u.dp,'bar',[minDp(i),cfg.maxDp[i]])
   over('通流能力使用率',null,u.pct,'%',['',u.limit])
   over('一次侧流量',u.req,u.req,'m³/h',softOf(u.name,'一次侧流量'),[d.minPrimaryFlow,d.maxPrimaryFlow])
   over('一次侧进水温度',water,water,'℃',softOf(u.name,'一次侧进水温度'),[d.minPrimaryInletTemp,d.maxPrimaryInletTemp])
   over('二次侧供液温度',u.temp,u.temp,'℃',[supplyBound(i,0,u.next.goal),supplyBound(i,1,u.next.goal)],[d.minSecondarySupplyTemp,d.maxSecondarySupplyTemp])
   if(u.kind==='temp'&&u.val!=null)over('二次侧供液温度目标',u.val,u.val,'℃',setSoft(i,'temp'),setHard(i,'temp'))
   // 没有参与设定值寻优时，内泵频率取本轮实测，不作为候选比较。
   faults.push(...cduFaults(i,u.next,u.val!=null))
   v.faults.push(...faults)
   u.reason=faults.map(x=>x.id).join('、')
   if(u.reason)errors.push(u.name+' · '+u.reason)
 }
 // 管路共同回液温度按各台流量加权，本轮散热负荷不变。
 for(const line of lines){
  const mine=inUse.filter(u=>u.g===line.g&&u.next.f2>0),flow=sum(mine.map(u=>u.next.f2))
  if(!flow||mine.some(u=>value(u.i,9)==null||u.temp==null))continue
  line.back=sum(mine.map(u=>u.next.f2*(u.temp+(value(u.i,9)-u.temp0)*u.now.f2/u.next.f2)))/flow
  const faults=[];overBound(faults,line.name,'共同回液温度',null,line.back,'℃',['',softOf(line.name,'共同回液温度')[1]])
  v.faults.push(...faults);for(const f of faults)errors.push(f.name+' · '+f.id)
 }
 v.sets=inUse.filter(u=>u.val!=null&&u.next.set!=null).map(u=>{
  const k=setKinds[u.kind],[lo,hi]=setLimits(u.i,u.kind)
  return {id:'CDU'+(u.i+1),name:u.name,line:lineName(u.g),kind:u.kind,point:k.point,unit:k.unit,d:k.d,cur:u.next.cur,opt:u.next.set,lo:lo===-Infinity?null:lo,hi:hi===Infinity?null:hi}
 })
 v.dropped=lines.map(x=>x.pick?.out&&{line:x,...x.pick.out}).filter(Boolean)
 v.ok=!errors.length
 return v
}
// 本轮结论与其他冷站相同：先前置仿真，再过滤候选，按目标函数选优。示例的目标为总功率最低，总功率含冷源、外部输配设备和在供 CDU。
const planNames={new:'调频方案',off:'继续降频',add:'提高频率',current:'当前组合',newS:'调频方案',offS:'继续降频',newT:'加开 CT02',newST:'加开 CT02',newR:'停 CT02',newSR:'停 CT02'}
const planName=(code,item)=>code.endsWith('F')?'开 '+item.devs.find(d=>d.open).open+' 台风机':planNames[code]
// 前置仿真越界时，以下变量超出仿真模型边界仍继续寻优，其余跳过本轮（07 安全边界 §2.2）。
const goOn=new Set(['一次侧供水温度','一次侧回水温度','一次侧供回水温差','冷却塔逼近度'])
const stops=f=>!f.variable||f.hard&&!goOn.has(f.variable)
function round(){
 // 当前工况超出仿真模型边界时，只优化当前开机组合。
 const now=evaluate('current'),fixed=now.faults.some(f=>f.hard),count=(head,dry)=>fixed?[]:towerPlans(dry).map(k=>head+k)
 const plans=['new','off','add',...count('new',towerDry()),...(towerSwitch()?['newS','offS',...count('newS',!towerDry())]:[])].map(code=>({code,item:evaluate(code)}))
 const out=(kind,title,best=null)=>({kind,title,best,plans,now,errors:now.errors,holds:kind==='skip'||fixed?[]:towerHolds(best)})
 if(now.phase==='skip'||now.faults.some(stops))return out('skip','本轮跳过')
 const good=plans.filter(x=>x.item.ok).sort((a,b)=>a.item.total-b.item.total)
 if(!good.length)return out('fail','寻优失败')
 return out('recommend','寻优成功',now.ok&&now.total<=good[0].item.total?{code:'current',item:now}:good[0])
}
// 辅助拓扑页使用独立的出厂示例，复用主流程的判定，不读写项目保存状态。
if(standalone){
 // 标准算例（04 LS-13）：两台在供 CDU 目标流量不变，只改变泵频率。限值取 07 §5.4。
 window.liquidPressureExample=()=>[47,48,49,50].map(hz=>[[16,1.2,19.5,.6,1.5],[22.5,1.1,25,.7,1.2]].map(([need,actual,k,lo,hi])=>{
  const x=availableDp({pumpNow:2.1,pumpCalc:2.5*(hz/50)**2-.00025*38.5**2,pumpBase:2.1,actual,ratio:38.5/40}),pct=100*need/(k*Math.sqrt(x.dp))
  return {hz,dp:x.dp,loss:x.loss,pct,ok:x.dp>=lo&&x.dp<=hi&&pct<=95}
 }))
 window.liquidTopologyPreview=(a,connect,example,devices,cand)=>{
   if(!Object.hasOwn(architectures,a))throw Error('未知冷源架构')
   arch=a;data=profiles[a];cfg=fresh(a)
   cfg.mode=({serial:connectModes[1],parallel:'并联分流',solo:'冷机独供',air:'风冷冷机独供'})[connect]||cfg.mode
   scene=({cdu:'dp',noK:'history'})[example]||example
   return {...evaluate('new',devices.map(([name,f,hz,p])=>({name,f,hz,p,power:f?p*(hz/f)**3:p})),cand),kinds:setKinds,holdText}
 }
}
function topologyUrl(){let m=air()?'air':cfg.mode==='冷机独供'?'solo':cfg.mode.startsWith('并联')?'parallel':'serial';return `液冷系统寻优-拓扑与仿真.html?arch=${arch}&mode=${m}`}


function diagram(v=evaluate()){
 const w=860,items=legs(),dx=504/items.length
 const symbol=(x,y,n,hot=false)=>{
  let color=hot?'#ffc66e':'#64cff3',shape=''
  if(n.includes('塔'))shape='<path d="M-29 25Q-16 3 -20 -20H20Q16 3 29 25Z M-25 20H25 M-17 -13H17 M-7 -18V18 M7 -18V18"/><ellipse cy="-20" rx="20" ry="5"/>'
  else if(n.includes('泵'))shape='<path d="M-26 23H26L15 11H-15Z M13 -16H30V-27H-2L-10 -19"/><circle r="20"/><path d="M0 0Q16 -13 11 1Q0 0 9 14M0 0Q-15 -9 -4 -16Q-6 -5 -16 6Q0 9 0 0"/>'
  else shape='<rect x="-24" y="-23" width="48" height="46" rx="4"/><path d="M-14 -17v34M-7 -17v34M0 -17v34M7 -17v34M14 -17v34" />'
  return `<g transform="translate(${x} ${y})"><rect x="-47" y="-48" width="94" height="96" rx="9" stroke="#3f6075" fill="#102c40"/><g transform="translate(0 -10)" stroke="${color}" stroke-width="1.7" fill="#123a54" stroke-linejoin="round">${shape}</g><text y="35" font-size="13">${n}</text></g>`
 }
 const nodes=items.map((n,i)=>symbol(32+dx*(i+.5),185,n)).join('')
 // 每条有成员的管路占一行，两条时为原有版面。
 const rows=cfg.groups.map((g,j)=>j).filter(j=>v.units.some(u=>u.g===j)),h=387+164*Math.max(0,rows.length-2),low=h-35
 return `<svg viewBox="0 0 ${w} ${h}" class="lc-diagram" aria-label="${esc(architectures[arch])}，冷源与并联 CDU 管路示意" text-anchor="middle">
 <defs><pattern id="lcGrid" patternUnits="userSpaceOnUse" width="21" height="21"><path d="M21 0H0V21" fill="none" stroke="#234155" stroke-width=".8"/></pattern></defs>
 <rect width="860" height="${h}" fill="url(#lcGrid)"/><g fill="none" stroke-linejoin="round" stroke-width="3">
 <path d="M29 185H561${rows.map((j,k)=>`M561 185V${97+k*164}H813`).join('')}" stroke="#31bce8"/>
 <path d="${rows.map((j,k)=>`M813 ${146+k*164}H589`).join('')}M589 146V${low}H29V185" stroke="#f0a662" stroke-dasharray="8 4"/>
 <path stroke="#31bce8" d="M531 178L541 185L531 192M348 ${low-7}L338 ${low}L348 ${low+7}"/>
 </g>${nodes}
 <text x="275" y="101" class="lc-main-text">${esc(cfg.label)}</text>
 <text x="283" y="274" fill="#86d9ff">冷源供水 ${v.blocked?'—':fmt(v.water,2)+' ℃'}</text>
 <text x="290" y="303" fill="#b6cfdf" font-size="13">CDU 内泵与阀自控</text>
 ${rows.map((j,k)=>{
  const g=cfg.groups[j],y=45+k*164,arr=v.units.filter(u=>u.g===j)
  return `<text x="718" y="${y}" font-weight="600">${esc(lineName(j))}</text><text x="718" y="${y+22}" fill="#a1becd" font-size="13">${esc(g.medium)} · ${arr.filter(u=>u.on).length} 在供</text>`+arr.map((u,k)=>{
   let x=618+210*(k+.5)/arr.length
   let c=u.state==='状态不明'?'#ff967b':!u.on||v.blocked&&!u.reason?'#7692a6':u.reason?'#ff967b':'#52dbba'
   return `<g transform="translate(${x} ${y+76})" data-lc="k:${u.i}" tabindex="0" role="button" aria-label="${u.name} 详情"><rect x="-23" y="-32" width="46" height="64" rx="5" stroke="${c}" fill="#142e42"/><path d="M-13 -23h26v10h-26zM-13 8h26m-26 5h26m-26 5h26m-26 5h26" stroke="${c}" stroke-width="2" fill="none"/><text y="4" fill="${c}" font-weight="600">0${u.i+1}</text><text y="51" font-size="12" fill="${c}">${u.state==='状态不明'?'待核对':!u.on?'备用':u.reason?v.phase==='skip'?'待核对':'越界':u.pct==null?'—':fmt(u.pct)+'%'}</text></g>`
  }).join('')
 }).join('')}</svg>`
}
// ---------- 柔性寻优、全局寻优 ----------
// 页面结构、记录和下发都用原页面，这里只提供液冷系统的设备、数值和本轮结论。
function plants(){
 const list=[],add=(n,id,name,key,energy)=>{for(let i=1;i<=n;i++)list.push({id:id+i,name:name+String(i).padStart(2,'0'),key,run:i===1||key==='CT'&&towersOn()>1,energy:i===1||key==='CT'&&towersOn()>1?energy:'',attrs:cfg.station?.devices?.find(d=>d.id===key+i)?.attrs||plantAttrs(key)})}
 if(!air()){
  add(2,'CT','','CT','塔风机');list.forEach((d,i)=>{d.name=towerName(i+1)})
  if(arch==='A')add(2,'CP','外部循环泵 CP','CWP','外部循环泵');else add(2,'CWP','冷却泵 CWP','CWP','冷却泵')
 }
 if(arch==='B'||arch==='C'&&!air()&&cfg.mode!=='冷机独供')add(1,'HX','站房板换 HX','HX','')
 if(arch==='C')add(1,'CH',air()?'风冷机组 ACH':'水冷机组 CH','CH',air()?'风冷冷水机组':'水冷冷水机组')
 if(arch!=='A')add(2,'CHWP','冷冻泵 CHWP','CHWP','冷冻泵')
 if(secondary())add(2,'SP','站房二次泵 SP','SWP','站房二次泵')
 return list
}
const plantOf=energy=>plants().find(d=>d.energy===energy)||null
const hzRange=d=>{const [lo,hi]=boundOf(d.name,'频率反馈',d.attrs[d.key==='CT'?'frequency':'feq_min'],50);return {lo:lo===-Infinity?null:lo,hi:hi===Infinity?null:hi}}
// 问题和处理建议按需求文档 §8.4。未列出的配置问题用通用写法。
const adviceList=[
 [/^(冷却水流量|冷却塔进水温度|冷却塔出水温度|室外干球温度|室外湿球温度)没有绑定/,(t,x)=>t+' 的'+x+'。','在第 4 步测点表达式绑定该塔的测点，恢复后系统自动重新计算。'],
 [/^(喷淋泵额定功率|额定风量|额定流量|风扇数量|额定频率|额定功率|设计温度)没有填写/,(t,x)=>t+' 的'+x+'。','在属性配置补齐该塔的铭牌数据。没有喷淋泵的塔，喷淋泵额定功率填 0。'],
 [/^设计湿球温度、/,(t,x)=>t+' 的'+x+'，无法计算湿式换热能力。','按铭牌核对该塔的三个设计温度。'],
 [/额定一次侧流量未填/,(t,x)=>t+' '+x+'。','在属性配置填写该台的额定一次侧流量。'],
 [/供液温度目标/,(t,x)=>t+' 的'+x+'。','核对本台供液温度目标的测点和生效条件。现场没有测点时，在测点表达式里填固定值。'],
 [/运行反馈缺失|一次流量|流量不高于|已停机/,(t,x)=>x.includes('缺失')&&!x.includes('流量计')&&!x.includes('反馈')?'':t+' 在供状态不明，'+x+'。','核对运行反馈、一次侧流量计和隔离状态。'],
 [/没有正在供液/,()=>'没有正在供液的 CDU，本轮不计算。','核对 CDU 运行反馈和一次侧流量，恢复供液后按周期重新计算。'],
 [/本版暂不支持寻优/,(t,x)=>t+' 的'+x+'。','核对介质填写是否正确。填写无误时，本版只能保存配置和查看诊断。'],
 [/没有绑定二次侧板换流量/,t=>t+' 没有绑定二次侧通过板换的流量，无法核实换热情况。','核对该台板换的流量测点，不能用总流量或额定流量代替。'],
 [/没有绑定二次侧供液温度$/,t=>t+' 没有绑定二次侧供液温度，无法验证供液效果。','核对二次侧供液测点和通信，确认实际供液情况。'],
 [/没有有效数据|未更新/,(t,x)=>t+' '+x+'。','检查测点绑定、采集和通信，恢复后系统自动重新计算。'],
 [/模式反馈/,t=>t+' 二次泵模式反馈中断，不能改用其他值。','检查测点绑定和通信，恢复有效反馈。'],
 [/控制模式不明/,t=>t+' 没有绑定控制模式反馈，也没有填固定值。','在第 4 步测点表达式绑定控制模式反馈，现场没有时填固定值。'],
 [/控制方式不适用/,t=>t+' 当前二次泵控制方式不适用。','核对控制方式。本版支持定流量、定压差和定出液温度控制。'],
 [/定压差控制缺少/,(t,x)=>t+' '+x+'。','核对压差设定和实测压差的测点。'],
 [/喷淋泵/,t=>t+' 喷淋泵反馈缺失，无法确认干湿模式。','核对喷淋泵运行反馈和故障状态，没有喷淋泵时在测点表达式里填 0。恢复正常后，系统按周期重新判断。'],
 [/有效样本不足/,(t,x)=>t+' '+x+'，无法确认通流能力。','核对该台一次侧流量和压差的历史记录，等待有效样本积累后自动重算。'],
 [/高值日期/,(t,x)=>t+' '+x+'，无法确认通流能力。','等待更多日期的有效运行数据，系统每日自动重算。'],
 [/待重新统计/,(t,x)=>t+' '+x+'。','请实施人员核对变更时间，等待变更后的有效数据达到要求。'],
 [/统计更新失败/,(t,x)=>t+' '+x+'。','检查历史数据和统计任务，更新成功后按周期重新计算。'],
 [/阀型不适用/,t=>t+' 的阀型或工质不适用历史通流统计。','核对阀型、混水方式和一次侧介质。'],
 [/允许压差/,(t,x)=>t+' 的'+x+'。','在安全边界填写本台最低、最高允许压差。'],
 [/关联末端系统|关联管路|未关联|供水/,(t,x)=>t+' 未关联正确的一次侧供冷支路。','在系统拓扑核对供水支路、泵组和上游冷源。']
]
function tell(error){
 const k=error.indexOf(' · '),t=k<0?'':error.slice(0,k),x=k<0?error:error.slice(k+3)
 for(const [re,say,advice] of adviceList)if(re.test(x)){const problem=say(t,x);if(problem)return {problem,advice}}
 return {problem:(t?t+' ':'')+x+(x.endsWith('。')?'':'。'),advice:'按配置校验给出的入口修改后重新校验。'}
}
const faultDigits=f=>f.unit==='bar'?3:f.unit==='台'?0:2
function faultText(f){
 const n=f.name
 if(f.variable)return {problem:n+' '+f.variable+'预计 '+fmt(f.value,faultDigits(f))+' '+f.unit+'，'+f.id.replace(f.variable,'')+' '+fmt(f.limit,faultDigits(f))+' '+f.unit+'。',advice:'核对该设备的负荷、流量和进水温度，以及安全边界填写。'}
 const [problem,advice]={
  没算出来:[n+' 没有得到计算结果，'+f.detail+'。','按提示核对该设备的温度、流量、运行模式和预测模型。连续多轮出现时核对仿真模型。'],
  输入无效:[n+' 的输入无效，'+f.detail+'。','核对测压位置、流量计方向、一次侧进出水温度和单位换算。'],
  供冷能力不足:[n+' 预计供冷能力 '+fmt(f.can)+' kW，低于需求 '+fmt(f.need)+' kW。','核对该设备负荷、流量和进水温度。']
 }[f.id]
 return {problem,advice}
}
const uniq=list=>list.filter((x,i)=>list.findIndex(y=>y.problem===x.problem)===i)
// 寻优成功时返回空。本轮跳过和寻优失败返回结论、问题、处理建议和核对入口。
function issueOf(r){
 if(r.kind==='recommend')return null
 const go=(i,text)=>`<a class="lq-link" href="${esc(url(i))}">${text}</a>`
 if(r.kind==='skip'){
  const list=uniq(r.now.phase==='skip'?r.errors.map(tell):r.now.faults.filter(stops).map(faultText))
  const link=/允许压差/.test(r.errors.join())?go(9,'核对安全边界'):checkRows().some(x=>x.err)?go(4,'查看配置校验'):''
  return {state:r.title,...list[0],others:list.slice(1),link}
 }
 // 同一原因同一设备只列一次，取排在前面的候选数值。
 const seen=new Set(),all=r.plans.flatMap(x=>x.item.faults).filter(f=>!seen.has(f.id+f.name)&&seen.add(f.id+f.name)).map(faultText)
 return {state:r.title,...all[0],others:all.slice(1)}
}
// 组态图。坐标与原三维场景一致，为 1920 × 902，左上和右侧留给指标与面板。
function stageScene(v){
 const all=plants(),of=key=>all.filter(d=>d.key===key),cols=[]
 const parallel=cfg.mode?.startsWith('并联')&&arch==='C'
 if(!air())cols.push(of('CT'),of('CWP'))
 if(parallel&&!air())cols.push([...of('HX'),...of('CH')]);else for(const k of ['HX','CH'])if(of(k).length)cols.push(of(k))
 for(const k of ['CHWP','SWP'])if(of(k).length)cols.push(of(k))
 const n=cols.length,x0=n<3?540:n===3?480:430,x1=n<3?790:872,gap=(x1-x0)/(n-1),half=Math.min(62,gap*.43),xs=cols.map((_,k)=>x0+gap*k)
 const src=cols.findIndex(c=>['HX','CH'].includes(c[0].key)),dev=[],pipe=[],body=[]
 const line=(cls,path)=>pipe.push(`<path class="${cls}" d="${path}"/>`)
 const icon=key=>key==='CT'?'<path d="M-27 24Q-15 3 -19 -19H19Q15 3 27 24ZM-23 18H23M-16 -12H16"/><ellipse cy="-19" rx="19" ry="5"/><path d="M-9 -19H9M0 -23V-15"/>':
  /P$/.test(key)?'<path d="M-24 24H24L15 13H-15ZM14 -13H30V-26H0"/><circle r="20"/><path d="M-9 -9L12 0L-9 9Z"/>':
  key==='CH'?'<rect x="-31" y="-19" width="62" height="17" rx="8"/><rect x="-31" y="3" width="62" height="17" rx="8"/><path d="M-12 -2V3M12 -2V3"/>':
  '<rect x="-23" y="-23" width="46" height="46" rx="3"/><path d="M-14 -23V23M-5 -23V23M5 -23V23M14 -23V23"/>'
 cols.forEach((c,k)=>{
  const x=xs[k],ys=c.length>1?[395,565]:[480],cool=src>=0&&k<src
  c.forEach((d,j)=>{
   const y=ys[j]
   line((cool?'cool':'sup')+(d.run?'':' off'),c.length>1?`M${x-half} 480V${y}H${x+half}V480`:`M${x-half} 480H${x+half}`)
   body.push(`<g class="lq-dev${d.run?'':' off'}" transform="translate(${x} ${y})"><rect class="box" x="-43" y="-42" width="86" height="84" rx="10"/><g class="ico">${icon(d.key)}</g><text y="62">${esc(d.name.split(' ')[1])}</text></g>`)
   dev.push([d.id,x,y-56,d.name,d.run,false])
  })
  if(k<n-1)line(cool?'cool':'sup',`M${x+half} 480H${xs[k+1]-half}`)
  if(cool&&k===0){for(let j=src;j<n&&['HX','CH'].includes(cols[j][0].key);j++)line('back',`M${xs[j]} ${cols[j].length>1?352:438}V322H${x}V352`)}
 })
 // 供水从冷源依次到两组管路，回水回到首个冷源设备。
 const lines=cfg.groups.map((g,j)=>j).filter(j=>v.units.some(u=>u.g===j)),m=lines.length,s=m>3?3/m:1
 const xr=958,rows=m<3?[270,650]:lines.map((_,k)=>122*s+60+k*(820-217*s)/(m-1)),out=xs[n-1]+half,yLast=rows[Math.max(m,1)-1]+95*s
 line('sup',`M${out} 480H${xr}`)
 const home=src>0?`V${cols[src].length>1?608:523}`:`V480`,hx=src>0?xs[src]:xs[0]-half
 line('back',`M1396 ${rows[0]+95*s}V${Math.max(yLast,745)}H${hx}${home}`)
 lines.forEach((j,row)=>{
  const g=cfg.groups[j],y=rows[row],units=v.units.filter(u=>u.g===j),on=units.filter(u=>u.on).length
  line('sup',`M${xr} 480V${y-95*s}H${1040+140*(Math.max(units.length,1)-1)}`)
  line('back',`M1040 ${y+95*s}H1396`)
  body.push(`<text class="cap" x="1040" y="${y-122*s}" text-anchor="start">${esc(lineName(j))}<tspan dx="14">${esc(g.medium)} · 在供 ${on} / ${units.length}</tspan></text>`)
  units.forEach((u,k)=>{
   const x=1040+140*k,cls=u.state==='状态不明'?'bad':!u.on?'off':u.reason&&u.reason!=='备用'?'bad':'ok'
   line('sup'+(u.on?'':' off'),`M${x} ${y-95*s}V${y-50*s}`);line('back'+(u.on?'':' off'),`M${x} ${y+50*s}V${y+95*s}`)
   const tag=u.state==='状态不明'?'待核对':!u.on?'备用':u.pct!=null?fmt(u.pct)+'%':cls==='bad'?v.phase?'待核对':'越界':'在供'
   body.push(`<g class="lq-dev lq-cdu ${cls}" transform="translate(${x} ${y})${s<1?` scale(${s})`:''}"><rect class="box" x="-44" y="-50" width="88" height="100" rx="8"/><path class="ico" d="M-32 -36H32M-32 -28H32"/><text class="no" y="4">${esc(u.name.slice(-2))}</text><text y="32">${tag}</text></g>`)
   dev.push(['CDU'+(u.i+1),x+44*s,y-50*s,u.name,u.on,cduOut(u.i),u.name,cls==='bad'?'bad':''])
  })
 })
 body.push(`${m>3?'':`<text class="cap" x="${xr+16}" y="${m<3?470:(rows[0]+rows[1]-27*s)/2+5}" text-anchor="start">一次侧供水<tspan dx="8">${fmt(data.water[0])} ℃</tspan></text>`}<text class="cap" x="${Math.min(hx+16,xr-170)}" y="730" text-anchor="start">一次侧回水<tspan dx="8">${fmt(data.water[0]+7.5)} ℃</tspan></text>`)
 return {dev,html:`<svg class="lq-scene" viewBox="0 0 1920 902" role="img" aria-label="${esc(cfg.label)}组态"><defs><pattern id="lqGrid" width="44" height="44" patternUnits="userSpaceOnUse"><path d="M44 0H0V44"/></pattern></defs><rect class="grid" width="1920" height="902" fill="url(#lqGrid)"/><g class="pipes">${pipe.join('')}</g>${body.join('')}</svg>`}
}
// 两页共用的本轮数据。候选数值只在推荐方案上展示。
function optim(){
 const o=optimNow()
 // 本轮没有推荐时，之前各轮按正常工况的结果展示。正常工况也不能推荐时，各轮原因相同。
 if(o.issue){
  const keep=[scene,candidate];scene='normal'
  keepMode=true;try{o.past=optimNow()}finally{keepMode=false;[scene,candidate]=keep}
  if(o.always||o.past.issue){o.always=true;o.past=null}
 }
 // 本轮切换干湿模式或加塔时，之前各轮按切换前、加塔前的结果展示。
 if(o.spray||o.starts.length||o.stops.length){keepMode=true;try{o.past=optimNow()}finally{keepMode=false}candidate=o.r.best.code}
 return o
}
// 当前工况的越界项，写入寻优记录。超出仿真模型边界的在前，显示值与限值相同时增加小数位。
function overText(r){
 if(r.kind==='skip')return ''
 return r.now.faults.slice().sort((a,b)=>Number(!!b.hard)-Number(!!a.hard)).map(f=>{
  const down=f.value<f.limit;let d=f.unit==='bar'?3:f.unit==='台'?0:1
  while(d<5&&f.value.toFixed(d)===f.limit.toFixed(d))d++
  return (f.name===cfg.label?'':f.name+' ')+f.variable+'按当前设定试算为 '+f.value.toFixed(d)+' '+f.unit+'，'+(down?'低于':'高于')+(f.hard?'仿真模型':'安全边界')+(down?'下限 ':'上限 ')+Number(f.limit.toFixed(d))+' '+f.unit+'。'
 }).join('')
}
function optimNow(){
 const r=round();candidate=r.best?.code||'new'
 const shown=r.best?.item||r.plans[0].item,issue=issueOf(r),sys=Object.fromEntries(simItems().filter(x=>x.kind==='system').map(x=>[x.param,x.actual]))
 const heat=sys['总供冷量'],base=shown.base,ct=r.best&&shown.devs.find(d=>d.n)
 const starts=ct&&ct.n>ct.was?plants().filter(d=>d.id==='CT2'):[],stops=ct&&ct.n<ct.was?plants().filter(d=>d.id==='CT2'):[]
 const running=plants().filter(d=>d.key==='CT'&&d.run),stay=running.filter(d=>!stops.some(x=>x.id===d.id))
 const moves=r.best?shown.devs.filter(d=>d.hz&&d.hz!==d.f).flatMap(d=>(d.n?stay:[plantOf(d.name)]).map(x=>({...x,cur:d.f,opt:d.hz}))):[]
 // 新开的塔按停机计当前值。风机开机数有变化时逐台列出。
 const fans=[...(ct&&ct.open!==ct.fans?stay.map(d=>({...d,cur:ct.fans,opt:ct.open})):[]),...starts.map(d=>({...d,cur:0,opt:ct.open}))]
 for(const d of starts)moves.splice(moves.findIndex(m=>m.key==='CT')+1,0,{...d,cur:0,opt:ct.hz})
 const tower=r.best&&shown.devs.find(d=>d.now!==d.next),spray=tower?{...plantOf(tower.name),now:tower.now,next:tower.next,list:stay}:null
 const out=shown.units.filter(u=>u.on&&!powered(u.i)),live=out.some(u=>value(u.i,24)==null)?null:base+sum(out.map(u=>value(u.i,24)))
 const copOf=total=>live==null||total==null?null:heat/(total+live-base)
 return {r,shown,issue,spray,starts,stops,ct,running,fans,live,copOf,left:out.map(u=>u.name),over:overText(r),overHard:r.now.faults.some(f=>f.hard),sys,heat,base,cop:copOf(base),moves,sets:r.best?shown.sets:[],total:r.best?shown.total:null,delta:r.best?shown.delta:0,latest:'2026-12-23 14:30:00',scene:stageScene(shown),
  always:r.kind==='skip'&&!!fluidIssue(cfg,'一次侧')}
}
const envRows=o=>[['一次侧 供 / 回',fmt(o.sys['一次侧供水温度'])+' / '+fmt(o.sys['一次侧回水温度'])+' ℃'],air()?['室外干球','32.0 ℃']:['室外湿球',fmt(wetBulb())+' ℃'],['在供 CDU',o.shown.units.filter(u=>u.on).length+' / '+o.shown.units.length+' 台']]
// 采集冻结和 CDU 设定值保持当前值只提示，不影响本轮结果。本轮跳过时不提示设定值。
const tipRows=(v,skip,notes=[])=>{const held=[...notes,...(skip?[]:v.lines.filter(x=>!x.join).map(holdText))];return v.frozen.length||held.length?'<div class="fx-gh"><b>提示</b>'+(notes.length?'':'不影响本轮结果')+'</div>'+held.map(x=>`<div class="lq-hold" role="status">${esc(x)}</div>`).join('')+frozenRows(v):''}
const frozenRows=v=>v.frozen.map(u=>`<button type="button" class="fx-row" data-id="CDU${u.i+1}" title="${esc(u.name+' 的'+frozenTip(u.i))}"><span class="n">${u.name}</span><span class="x">采集冻结</span></button>`).join('')
function flexData(o){
 const now=o.r.now.units
 const v=o.shown,best=!!o.r.best,p=Object.fromEntries(v.devs.map(d=>[d.name,d])),next=x=>best?x:null
 const hz=(d,e)=>e.f?Object.assign(variable('频率','optimizing',e.f,next(e.hz),'Hz'),hzRange(d)):null
 const flow=sum(v.units.filter(u=>u.on).map(u=>u.q0??0)),need=sum(v.units.filter(u=>u.on).map(u=>u.req??0))
 const sys=object(cfg.label,'run',[
  variable('总功率','controlled',o.base,o.total,'kW'),variable('一次侧供水温度','controlled',data.water[0],next(v.water),'℃',2),variable('一次侧回水温度','controlled',data.water[0]+7.5,next(v.back),'℃',2),
  variable('一次侧供回水温差','controlled',7.5,next(v.back==null?null:v.back-v.water),'℃',2),variable('在供 CDU 数量','controlled',v.units.filter(u=>u.on).length+' 台'),variable('实时制冷量','disturbance',o.heat,null,'kW',0),
  air()?variable('室外干球温度','disturbance',32,null,'℃'):variable('室外湿球温度','disturbance',wetBulb(),null,'℃'),...(!air()&&isClosed()?[variable('室外干球温度','disturbance',dryBulb(),null,'℃')]:[])])
 // 每条并联冷却塔管路写明当前模式和推荐模式。
 const mode=air()||!isClosed()||scene==='towerMode'?[]:[object(towerLine(),'run',[modeVar(o)])]
 const objects=plants().map(d=>{
  const e=p[d.energy],ct=v.devs.find(x=>x.n),start=o.starts.find(x=>x.id===d.id),stop=o.stops.some(x=>x.id===d.id),power=e?variable('有功功率','controlled',e.p/(e.was||1),stop?0:next(e.power/(e.n||1)),'kW'):variable('有功功率','controlled',0,start?ct.power/ct.n:null,'kW')
  const fanVar=cur=>variable('风机开机数',(o.spray?o.spray.next:towerDry())&&!dryModel(+d.id.slice(2))?'unopt':'optimizing',cur,next(stop?0:ct.open),'台',0)
  if(start)return object(d.name,'stop',[{name:'运行状态',type:'optimizing',actual:'停机',ai:'运行',change:'加开'},Object.assign(variable('频率','optimizing',0,ct.hz,'Hz'),hzRange(d)),fanVar(0),
   Object.assign(variable('冷却塔逼近度','controlled',0,v.approach,'℃',2),approachRange(d,v.dry)),variable('出塔温度','controlled',0,v.approach+wetBulb(),'℃',2),power])
  if(stop)return object(d.name,'run',[{name:'运行状态',type:'optimizing',actual:'运行',ai:'停机',change:'停机'},variable('频率','optimizing',e.f,0,'Hz'),fanVar(e.fans),power])
  if(!d.run)return object(d.name,'stop',[variable('频率','unopt',null),power])
  if(d.key==='CT')return object(d.name,'run',[hz(d,e),...(isClosed()?[fanVar(e.fans),Object.assign(variable('冷却塔逼近度','controlled',towerOut()-wetBulb(),next(v.approach),'℃',2),approachRange(d,best?v.dry:towerDry())),variable('出塔温度','controlled',towerOut(),next(v.approach==null?null:v.approach+wetBulb()),'℃',2)]:[variable('冷却塔逼近度','controlled',5.6,null,'℃')]),power])
  if(d.key==='HX')return object(d.name,'run',[variable('换热温差','controlled',3.6,null,'℃')])
  if(d.key==='CH')return object(d.name,'run',[variable('冷冻水出水温度','unopt',data.water[0],null,'℃'),variable('冷机负载率','controlled',air()?68:cfg.mode==='冷机独供'?66:42,null,'%',0),power])
  return object(d.name,'run',[hz(d,e),variable('流量','controlled',d.key==='CWP'&&arch!=='A'?86:flow,d.key==='CWP'&&arch!=='A'?null:next(need),'m³/h'),power])
 })
 const range=(u,name,a,b)=>{const d=cfg.devices[u.i],[lo,hi]=boundOf(u.name,name,d[a],d[b]);return {lo:lo===-Infinity?null:lo,hi:hi===Infinity?null:hi}}
 const units=v.units.map(u=>Object.assign(object(u.name,u.on?'run':'stop',u.on?[
  ...setVars(v,u,best),
  Object.assign(variable('一次侧进水温度','controlled',value(u.i,0),next(v.water),'℃',2),range(u,'一次侧进水温度','minPrimaryInletTemp','maxPrimaryInletTemp')),
  Object.assign(variable('一次侧流量','controlled',u.q0,next(u.req),'m³/h',2),range(u,'一次侧流量','minPrimaryFlow','maxPrimaryFlow')),
  Object.assign(variable('一次侧可用压差','controlled',u.actual,next(u.dp),'bar',3),{lo:+cfg.minDp[u.i],hi:+cfg.maxDp[u.i]}),
  Object.assign(variable('二次侧供液温度','controlled',u.temp0,next(u.temp),'℃'),{lo:supplyBound(u.i,0,best?u.next?.goal:null),hi:supplyBound(u.i,1,best?u.next?.goal:null)}),
  Object.assign(variable('通流能力使用率','controlled',now[u.i].pct,next(u.pct),'%'),{hi:u.limit}),
  Object.assign(variable('二次侧板换流量','controlled',u.f2,next(u.next?.f2),'m³/h',2),limits(u,'flow')),Object.assign(variable('二次侧供回液压差','controlled',value(u.i,14),next(u.next?.dp2),'bar',3),limits(u,'dp')),
  Object.assign(variable('内泵频率','controlled',value(u.i,16),next(u.next?.hz),'Hz',2),{hi:50}),variable('有功功率','controlled',u.now.power??value(u.i,24),next(u.next?.power),'kW')]:[variable('一次侧流量','controlled',u.q0??0,null,'m³/h')]),cduOut(u.i)?{fi:'out',fiText:'投出'}:{}))
 const sug=[]
 for(const m of o.sets){let k=sug.find(x=>x.g===m.line);if(!k)sug.push(k={g:m.line,v:m.point,u:m.unit,rows:[]});if(m.cur!==m.opt)k.rows.push({dev:m.id,n:m.name,cur:m.cur,opt:m.opt,d:m.d,point:m.point,target:m.name,lo:m.lo,hi:m.hi})}
 const cduSug=sug.splice(0).filter(k=>k.rows.length)
 for(const m of o.moves){
  const [g,n]=m.name.split(' ');let k=sug.find(x=>x.g===g)
  if(!k)sug.push(k={g,v:'频率',u:'Hz',rows:[]})
  k.rows.push({dev:m.id,n,cur:m.cur,opt:m.opt,d:1,point:'频率',target:m.name,...hzRange(m)})
 }
 sug.push(...cduSug)
 // 开关行只写开、停，数值 1 为开，0 为停。
 if(o.spray)sug.unshift({g:'闭式塔喷淋泵',v:dryName(o.spray.now)+'切为'+dryName(o.spray.next),u:'',rows:[{dev:o.spray.id,n:o.spray.name.split(' ')[1],cur:o.spray.now?0:1,opt:o.spray.next?0:1,d:0,sw:true,point:'喷淋泵开关设定',target:o.spray.name}]})
 const pick=(title,names)=>({title,items:names.map(name=>({name,checked:true}))}),io=ioRows()
 return {liquid:true,on:true,ready:true,period:5,left:192,latest:o.latest,boundary:cfg.label+'安全边界',safety:'',conf:synced()&&scene!=='towerBase'?'':'low',rule:'',
  spray:o.spray,range:o.over&&(o.r.kind==='fail'?'有效范围。':'原步长。')+o.over,
  sum:!best?'':(o.spray?towerLine()+'由'+dryName(o.spray.now)+'切为'+dryName(o.spray.next)+'。':'')+(o.moves.length||cduSug.length?'本轮调整 '+[o.moves.length&&o.moves.length+' 台冷源设备',cduSug.length&&sum(cduSug.map(k=>k.rows.length))+' 台 CDU 的设定值'].filter(Boolean).join('、')+'，预计总功率'+(o.delta<0?'增加 ':'减少 ')+fmt(Math.abs(o.delta))+' kW。':'本轮不用调整。'),dev:o.scene.dev,scene:o.scene.html,href:topologyUrl(),sug,data:[sys,...mode,...objects,...units],
  q:Math.round(o.heat),p:o.live,d:1,cop:o.cop,copRecord:{optimizeValue:best?o.copOf(o.total)??0:0},save:o.delta,env:envRows(o),
  saveRows:[...v.devs.map(d=>[plantOf(d.name).name,d.p,d.power]),...v.units.filter(u=>u.on&&u.now.power!=null).map(u=>[u.name,u.now.power,(u.next||u.now).power])],saveNote:'计冷源、外部输配设备和在供 CDU。'+(o.left.length?o.left.join('、')+' 缺少额定功率、有功功率或内泵频率，没有计入。':''),
  back:plants().filter(d=>d.run&&p[d.energy]?.f).map(d=>[d.name,'频率',p[d.energy].f,45,'Hz']),
  issue:o.issue,always:o.always,past:o.past&&flexData(o.past),wave:.1,
  extra:tipRows(v,o.r.kind==='skip',o.r.holds),
  io:[pick('一次侧测点',['一次侧供水温度','一次侧回水温度',...(air()?['室外干球温度']:['室外湿球温度'])].map(x=>cfg.label+'—'+x)),{title:'冷源设备',items:io.source.map(d=>({name:d.name,checked:d.on}))},{title:'CDU',items:io.cdu.map(d=>({name:d.name,checked:d.on,cdu:d.i}))}]}
}
const limits=(u,kind)=>{const [lo,hi]=setLimits(u.i,kind);return {lo:lo===-Infinity?null:lo,hi:hi===Infinity?null:hi}}
function modeVar(o){
 const now=dryName(towerDry())
 const next=o.spray?dryName(o.spray.next):now
 return {name:'运行模式',type:sprayCan()?'optimizing':'unopt',actual:now,ai:page===10&&now===next?'-':next,change:now===next?'无变化':'切为'+next}
}
// 参与寻优的 CDU 只列本机模式对应的一个设定。不参与时不列。
function setVars(v,u,best){
 const x=v.sets?.find(m=>m.name===u.name)
 return x?[Object.assign(variable(x.point,'optimizing',x.cur,best?x.opt:null,x.unit,x.d),{lo:x.lo,hi:x.hi})]:[]
}
// 两页的记录表字段写法不同：柔性页用原函数，全局页按原记录数据的格式。
function variable(name,type,cur,opt,unit='',d=1){
 if(page===10)return window.fxVar(name,type,cur,opt??null,unit,d)
 const show=v=>v==null?'—':typeof v==='string'?v:v.toFixed(d)+(unit?' '+unit:''),diff=typeof cur==='number'&&opt!=null?Number((opt-cur).toFixed(d)):0
 return {name,type,actual:show(cur),ai:diff?show(opt):show(cur),change:diff?(diff>0?'+':'')+diff.toFixed(d):'无变化'}
}
function object(name,state,variables){
 if(page===10)return window.fxObj(name,state,variables)
 return {name,status:state==='run'?'running':'stopped',statusText:state==='run'?'运行中':'停机中',fi:state==='out'?'out':'in',fiText:state==='out'?'投出':'投入',variables}
}
// 候选顺序与原页面一致：推荐、当前组合、其余可行、不合规。
function globalCands(o){
 if(o.r.kind==='skip')return null
 const both=o.r.plans.some(x=>x.code.endsWith('S'))
 const rows=[...o.r.plans,{code:'current',item:o.r.now}].map(({code,item})=>{
  const best=code===o.r.best?.code,f=item.faults[0]
  const tag=best?'推荐':item.ok?'':'不合规'
  const fan=item.devs.find(d=>d.next!=null),mode=fan&&{line:towerLine(),now:dryName(fan.now),next:dryName(fan.next)}
  const start=fan?.n>fan?.was?'CT02':'',stop=fan?.n<fan?.was?'CT02':'',cut=fan?.open<fan?.fans,turn=[start&&'加开 '+start,stop&&'停 '+stop].filter(Boolean).join('')
  const towers=fan?plants().filter(d=>d.key==='CT'&&d.run&&!(stop&&d.id==='CT2')):[],swap=mode&&mode.now!==mode.next?'闭式塔切为'+mode.next+'运行':''
  return {code,mode,title:swap?swap+(turn?'，'+turn:''):turn?turn+'，并调参数':'不用启停，只调参数',switches:turn?1:0,fans:start||cut?(fan.n>1?'每塔':'')+'风机开 '+fan.open+' 台':'',name:(both&&code!=='current'?mode.next+' · ':'')+planName(code,item),tag,p:item.ok?item.total:null,cop:item.ok?o.copOf(item.total):null,
   freq:[...item.devs.filter(d=>d.hz).flatMap(d=>[...(d.n?towers:[plantOf(d.name)]).map(x=>({name:x.name,f:d.f,hz:d.hz})),...(d.n>d.was?[{name:towerName(2),f:0,hz:d.hz}]:[])]),...(item.sets||[]).map(m=>({name:m.name+' '+m.point.replace('二次侧',''),f:Number(m.cur.toFixed(m.d)),hz:Number(m.opt.toFixed(m.d)),u:m.unit}))],why:f?faultText(f).problem:''}
 })
 const rank=c=>c.tag==='推荐'?0:c.code==='current'?1:!c.tag?2:3
 rows.sort((a,b)=>rank(a)-rank(b)||(a.p??0)-(b.p??0))
 const extra=(name,why,switches=0)=>rows.push({code:'',name,tag:'不合规',p:null,cop:null,freq:[],why,switches})
 for(const x of (o.r.best?.item.dropped?.length?o.r.best.item:o.r.plans[0].item).dropped||[]){const k=setKinds[x.line.kind];extra(x.line.name+' '+k.short+' '+fmt(x.val,k.d)+' '+k.unit,faultText(x.faults[0]).problem)}
 // 当前工况超出仿真模型边界时，不生成加减设备的方案。
 if(!o.overHard)extra('增开备用泵','增开备用泵会违反主备要求。',1)
 return rows
}
const turnText=o=>[...o.starts.map(()=>'加开 CT02'),...o.stops.map(()=>'停 CT02')].join('，')
function globalData(){
 const o=optim(),flex=flexData(o),past=o.past&&flexData(o.past),before=o.past||o,label=cfg.label
 const rounds=Array.from({length:9},(_,k)=>{
  const bad=!!o.issue&&(o.always||!k)
  return [String(14-k).padStart(2,'0')+':30',k?'只调参数':[o.spray&&'切为'+dryName(o.spray.next),turnText(o)].filter(Boolean).map((x,i,all)=>i===all.length-1?x+(x.startsWith('切')?'':' ')+'并调参数':x).join('，')||'只调参数',bad?null:(k?before.total+k%7*.1:o.total).toFixed(1),0,'lq-'+k,bad?o.issue:undefined,k||!o.over?'':o.over+(o.overHard?sprayCan()?'本轮不加减设备，只调参数和喷淋泵开关。':'本轮只调参数，不加减设备。':'')]
 })
 return {label,day:'2026-12-23',last:'12-23 14:30',full:o.latest,next:'15:30',period:60,bound:label+'安全边界',rule:'',
  power:o.total,cop:o.copOf(o.total),rounds,sends:[],issue:o.issue,rec:flex.data,
  send:'手动下发',back:'',low:flex.conf==='low',
  liquid:{headline:o.spray?['闭式塔切为'+dryName(o.spray.next)+'运行',turnText(o)].filter(Boolean).join('，'):turnText(o)&&turnText(o)+' 并调参数',cands:globalCands(o),past:past?.data,ended:o.r.kind==='skip',
   rows:sprayRows(o,[...o.moves.map(m=>({device:m.name,pointName:'频率设定',unit:'Hz',current:m.cur,value:m.opt,...hzRange(m)})),...o.fans.map(m=>({device:m.name,pointName:'风机开机数量设定',unit:'台',d:0,current:m.cur,value:m.opt,lo:1,hi:fanTotal(+m.id.slice(2))})),...o.sets.map(m=>({device:m.name,pointName:m.point,unit:m.unit,d:m.d,current:exact(m.cur),value:exact(m.opt),lo:m.lo,hi:m.hi}))]),
   back:flex.back.map(([device,,current,value])=>({device,pointName:'频率设定',unit:'Hz',current,value})),
   stage:on=>drawStage(o,flex,on)}}
}
// 干式变为湿式和新开的湿式塔先开喷淋泵，湿式变为干式和停下的湿式塔最后关喷淋泵。喷淋泵开关没有绑定时由现场联动。
function sprayRows(o,rows){
 const c=o.ct;if(!c)return rows
 const has=(list,d)=>list.some(x=>x.id===d.id),towers=[...o.running,...o.starts]
 const wetNow=d=>has(o.running,d)&&!c.now,wetNext=d=>!has(o.stops,d)&&!c.next
 const pump=(d,on)=>({device:d.name,pointName:'喷淋泵开关设定',sw:true,spray:true,current:on?0:1,value:on?1:0}),bound=sprayPower()&&scene!=='sprayNoBind'?towers:[]
 const onoff=(d,on)=>({device:d.name,pointName:'开关设定',sw:true,current:on?0:1,value:on?1:0})
 return [...bound.filter(d=>!wetNow(d)&&wetNext(d)).map(d=>pump(d,1)),...o.starts.map(d=>onoff(d,1)),...rows,...o.stops.map(d=>onoff(d,0)),...bound.filter(d=>wetNow(d)&&!wetNext(d)).map(d=>pump(d,0))]
}
// 全局页的组态层。版面与原三维组态相同：左上指标、左下环境、右侧面板。
const stageView={tab:'sug',focus:''}
function drawStage(o,s,on){
 let host=$('#liquidStage')
 if(!host){
  $('#stage').insertAdjacentHTML('beforeend','<div id="liquidStage" class="lq-stage"></div>')
  host=$('#liquidStage')
  host.addEventListener('click',e=>{
   const b=e.target.closest('[data-id],[data-p],[data-back]');if(!b)return
   if(b.dataset.p)Object.assign(stageView,{tab:b.dataset.p,focus:''})
   else stageView.focus=b.dataset.id===stageView.focus?'':b.dataset.id||''
   host._draw()
  })
  new ResizeObserver(placeStage).observe($('#stage'))
 }
 host._draw=()=>{
  const live=on&&!o.issue,h=live?[...o.moves,...o.sets.filter(m=>m.cur!==m.opt)]:[],num=(v,d)=>`<span class="num">${v.toLocaleString('en-US',{minimumFractionDigits:d,maximumFractionDigits:d})}</span>`
  const best=live&&o.r.best?o.copOf(o.total):null,save=live&&!!o.r.best,cop=o.cop==null?'—':o.cop.toFixed(2),gain=best?best.toFixed(2)-o.cop.toFixed(2):0
  const mark=d=>{
   const m=h.find(x=>x.id===d[0]),pos=`left:${d[1]/19.2}%;top:${d[2]/9.02}%`,hot=stageView.focus===d[0]?' hot':''
   const open=live&&o.starts.some(x=>x.id===d[0]),shut=live&&o.stops.some(x=>x.id===d[0])
   if(shut)return `<button type="button" class="fx-mk sug${hot}" data-id="${d[0]}" style="${pos}" aria-label="${d[3]}"><span class="p num">停</span><span class="tip">${d[3]} · 开 → 停</span></button>`
   return m?`<button type="button" class="fx-mk sug${hot}" data-id="${d[0]}" style="${pos}" aria-label="${d[3]}"><span class="p num">${open?'开':m.opt.toFixed(m.d??1)}</span><span class="tip">${d[3]} · ${open?'停 → 开，':m.cur.toFixed(m.d??1)+' → '}${m.opt.toFixed(m.d??1)} ${m.unit||'Hz'}</span></button>`:
    `<button type="button" class="fx-mk${d[4]?' run':''}${d[7]?' '+d[7]:''}${hot}" data-id="${d[0]}" style="${pos}" aria-label="${d[3]}"><span class="d"></span><span class="tip">${d[3]} · ${d[4]?'运行':'停机'}${d[5]?' · 投出':''}</span></button>`
  }
  const sys=s.data[0],par=[{name:'系统 COP',actual:cop},{name:'实时制冷量',actual:Math.round(o.heat)+' kW'},...sys.variables.filter(v=>v.name!=='实时制冷量').map(v=>v.name==='总功率'&&o.left.length?{name:v.name,actual:o.live==null?'—':o.live.toFixed(1)+' kW'}:v)]
  const kv=v=>`<div class="fx-kv"><span>${v.name}</span><b class="num">${v.change&&v.change!=='无变化'&&live?`<em>${v.actual} →</em>${v.ai}`:v.actual}</b></div>`
  const row=m=>`<button type="button" class="fx-row" data-id="${m.id}"><span class="n">${m.name.split(' ')[1]||m.name}</span><span class="x num">${m.cur.toFixed(m.d??1)}<i>→</i><b>${m.opt.toFixed(m.d??1)}</b></span><span class="st num">${(m.opt>m.cur?'+':'')+(m.opt-m.cur).toFixed(m.d??1)}</span></button>`
  const d=s.dev.find(x=>x[0]===stageView.focus)
  const switchRow=(d,on)=>`<button type="button" class="fx-row" data-id="${d.id}"><span class="n">${d.name.split(' ')[1]}</span><span class="x">${on?'停':'开'}<i>→</i><b>${on?'开':'停'}</b></span></button>`,turns=[...o.starts,...o.stops]
  let body=''
  if(d){
   const obj=s.data.find(x=>x.name===d[3])
   body=`<div class="fx-dt"><button type="button" class="fx-back" data-back>‹ 返回</button><h3>${d[3]}</h3><div class="tags">${[d[4]?'运行':'停机',d[5]?'投出':'投入',...(h.some(x=>x.id===d[0])?['参与寻优']:[])].join(' · ')}</div><div class="fx-grid">${(obj?.variables||[]).map(kv).join('')||'<div class="fx-none">暂无参数</div>'}</div></div>`
  }else if(stageView.tab==='par')body='<div class="fx-grid">'+par.map(kv).join('')+'</div>'
  else if(!on)body='<div class="fx-none"><b>寻优已停止</b>开始寻优后在这里显示每轮建议</div>'
  else if(o.issue)body=`<div class="fx-none"><b>${o.issue.state}</b>${window.liquidIssueHtml(o.issue)}</div>${s.extra}`
  else body=(o.spray?`<div class="fx-gh"><b>闭式塔喷淋泵</b>${dryName(o.spray.now)}切为${dryName(o.spray.next)}</div>`+o.spray.list.map(d=>switchRow(d,!o.spray.next)).join(''):'')+(turns.length?`<div class="fx-gh"><b>启停 ${turns.length} 台</b>${sprayPower()&&(o.starts.length?!o.ct.next:!o.ct.now)?'喷淋泵随塔'+(o.starts.length?'开启':'关闭'):''}</div>`+turns.map(d=>switchRow(d,o.starts.includes(d))).join(''):o.spray?'':'<div class="fx-gh"><b>启停 0 台</b>保持在运设备不变</div>')+(o.fans.length?'<div class="fx-gh"><b>闭式塔</b>风机开机数 台</div>'+o.fans.map(m=>row({...m,d:0})).join(''):'')+s.sug.filter(g=>!g.rows[0]?.sw).map(g=>`<div class="fx-gh"><b>${g.g}</b>${g.v} ${g.u}</div>`+h.filter(m=>m.line?m.line===g.g:m.name.startsWith(g.g+' ')).map(row).join('')).join('')+s.extra
  host.innerHTML=`<div class="lq-world">${s.scene}${s.dev.map(mark).join('')}</div>
   <div class="lq-kpi"><div class="l">系统 COP</div><div class="cop num">${cop}</div>${best?`<div class="tgt">寻优目标<b class="num">${best.toFixed(2)}</b>${gain>.005?`还可提升<b class="num">${gain.toFixed(2)}</b>`:''}</div>`:''}
    <dl><dt>制冷量</dt><dd>${num(o.heat,0)}<small>kW</small></dd><dt>总功率</dt><dd>${o.live==null?'—':num(o.live,1)+'<small>kW</small>'}</dd>${save?`<dt>可节电</dt><dd class="good">${num(o.delta,1)}<small>kW</small></dd>`:''}</dl></div>
   <div class="lq-env">${s.env.map(e=>`<div>${e[0]}<b class="num">${e[1]}</b></div>`).join('')}</div>
   <aside class="fx-panel"><div class="lq-tabs"><button type="button" data-p="sug" class="${stageView.tab==='sug'?'on':''}">寻优建议<span class="num">${h.length+(live?(o.spray?.list.length||0)+o.starts.length+o.stops.length+o.fans.length:0)}</span></button><button type="button" data-p="par" class="${stageView.tab==='par'?'on':''}">系统参数<span class="num">${par.length}</span></button></div><div class="lq-body">${body}</div></aside>`
  placeStage()
 }
 host._draw()
}
// 组态按设备范围缩放，避开左上指标、左下环境和右侧面板。坐标取自 stageScene。
function placeStage(){
 const st=$('#stage'),world=$('.lq-world');if(!world||!st.clientWidth)return
 const w=st.clientWidth-372,h=st.clientHeight,kpi=$('.lq-kpi'),low=h-($('.lq-env').offsetHeight+22)
 const left=Math.min(...$$('.fx-mk',world).map(m=>parseFloat(m.style.left)*19.2))-66,span=1410-left
 const under=kpi.offsetTop+kpi.offsetHeight+8,beside=kpi.offsetLeft+kpi.offsetWidth+12
 // 两种放法取较大的一种：设备在指标下方，或在指标右侧。
 const a=Math.min((w-20)/span,(low-under)/447),b=Math.min((w-4-beside)/span,(low-10)/619)
 const k=Math.max(a,b,.3),top=a>=b?under-310*k:10-138*k,bottom=low-757*k
 Object.assign(world.style,{width:1920*k+'px',height:902*k+'px',transform:`translate(${w-4-1410*k}px,${(top+Math.max(top,bottom))/2}px)`})
}
function renderFlex(){
 const o=optim()
 window.enterLiquidFlex?.(cfg.label,air()?'wind':'water',flexData(o),'冷站柔性寻优手动下发策略')
 $('#optBoundary').href=url(9)
 // 规则表只留该系统实际可调的冷源设备。
 const has=new Set(plants().map(d=>d.key)),keep={chillerTemp:has.has('CH'),chwp:has.has('CHWP'),cwp:has.has('CWP'),secp:has.has('SWP'),ctFreq:has.has('CT'),ctFan:has.has('CT')}
 $$('#analogRuleTable tr[data-row]').forEach(tr=>{
  const k=tr.dataset.row,name=$('.rule-device',tr)
  if(!keep[k]){tr.remove();return}
  if(tr.dataset.unit==='Hz')$('[aria-label=寻优步长]',tr).value=hzStep
  if(k==='cwp'&&arch==='A')name.textContent='外部循环泵'
  if(/^ct/.test(k))name.textContent=isClosed()?'闭式塔':'开式塔'
 })
 // CDU 固定三行，每个量一行。输出方式固定为组内相同。
 $('#analogRuleTable tbody')?.insertAdjacentHTML('beforeend',cduRuleRows().map(x=>`<tr data-row="cdu-${x.kind}" data-kind="cdu" data-unit="${x.unit}" data-mode="group"><td><span class="rule-device">CDU</span><span class="rule-param">${x.param}</span></td>
  <td class="ar-cell-mid"><label class="toggle-switch"><input type="checkbox" aria-label="CDU ${x.param} 启用开关"${x.on?' checked':''}><span class="toggle-slider"></span></label></td><td class="ar-cell-mid">组内相同</td><td class="ar-cell-mid"><div class="ar-dev"><span class="ar-dash">—</span></div></td>
  ${[['step','寻优步长'],['grid','寻优粒度']].map(([k,t])=>`<td class="ar-cell-mid"><span class="lq-rule-num"><input type="number" min="0" step="any" class="form-control ar-num${k==='grid'?' ar-grid':''}" value="${x[k]}" aria-label="${t}"><small>${x.unit}</small></span></td>`).join('')}</tr>`).join(''))
}
const cduRuleRows=()=>Object.entries(setKinds).map(([kind,k])=>({kind,param:k.name,unit:k.unit,...setRule(kind)}))
// 投入/投出列本系统的冷源设备和全部 CDU。CDU 的状态与冷站配置第 3 步的「投入投出状态」是同一个值。
const ioRows=()=>({source:plants().map(d=>({name:d.name,key:d.key,on:String(d.attrs.InputOrOutput??'0')!=='1'})),cdu:cdus().map(u=>({name:u.name,i:u.i,on:!cduOut(u.i)}))})
// 规则通过密码校验后保存，本页按新规则和投入投出状态重新给出本轮结论。只写与界面显示不同的项。
function saveCduRules(rows,io=[]){
 const kind=rulePage(),next={}
 let demo=scene
 for(const now of cduRuleRows()){
  const old=savedRule(now.kind),x=rows.find(y=>y.kind===now.kind)||now
  if(x.on&&!now.on&&scene==='setOff')demo='normal'
  next[now.kind]={on:x.on===now.on?old.on:x.on,step:x.step>0?x.step:old.step,grid:x.grid>0?x.grid:old.grid}
 }
 for(const x of io){
  if(x.on===!cduOut(x.i))continue
  if(x.on&&focusScene(x.i,'cduOut'))demo='normal'
  cfg.devices[x.i].InputOrOutput=x.on?'投入':'投出'
 }
 cfg.cduRules={...cfg.cduRules,[kind]:next};dirty=true
 if(!persist())return false
 if(demo!==scene){scene=demo;const u=new URL(location.href);u.searchParams.delete('scene');history.replaceState(null,'',u)}
 renderOpt();return true
}
const flexCduRules=()=>$$('#analogRuleTable tr[data-kind=cdu]').map(tr=>({kind:tr.dataset.row.slice(4),on:$('input[type=checkbox]',tr).checked,step:+$('[aria-label=寻优步长]',tr).value,grid:+$('[aria-label=寻优粒度]',tr).value}))
const flexIo=()=>$$('#ioConfigBody [data-cdu]').map(x=>({i:+x.dataset.cdu,on:x.checked}))
function renderOpt(){
 if(page===10)renderFlex();else{
  const d=globalData();window.enterLiquidGlobal?.('liquid-'+arch,d)
 }
 $('#coldStationSelect').value='liquid-'+arch
}
function mountOpt(){
 towerDialog()
 document.addEventListener('click',e=>{
  if(e.target.closest('#optSim')){e.stopImmediatePropagation();e.preventDefault();location.href=url(7);return}
  const nav=e.target.closest('.page-nav-item,[data-page]')
  if(!nav||nav.matches('.active,.on'))return
  const text=nav.innerText
  e.stopImmediatePropagation();e.preventDefault()
  location.href=nav.id==='optBound'?url(9):/柔性寻优/.test(text)?url(10):/全局寻优/.test(text)?url(11):encodeURI(nav.dataset.targetPage||nav.dataset.page||nav.getAttribute('href'))
 },true)
 $('.anno-toggle')?.addEventListener('click',()=>queueMicrotask(()=>{
  if(document.body.classList.contains('annotation-mode'))$$('.anno-filter-tag').find(tag=>tag.textContent.trim()==='v3.2')?.click()
 }))
 window.addEventListener('pageshow',e=>{if(e.persisted){cfg=read()||fresh();renderOpt()}})
 // 三个寻优页共用「已选冷水系统」记忆，离开时不留下液冷示例。
 const store='coldStationOptimizeSelected',saved=localStorage.getItem(store)
 window.addEventListener('pagehide',()=>{if((localStorage.getItem(store)||'').startsWith('liquid-')){if(saved&&!saved.startsWith('liquid-'))localStorage.setItem(store,saved);else localStorage.removeItem(store)}})
 // 规则配置里的仿真模型和安全边界取该系统已绑定的一份。
 $$('.form-label').forEach(n=>{const k=n.textContent.replace('*','').trim(),box=n.parentElement.querySelector('select');if(box&&/^(仿真模型|安全边界)$/.test(k))box.innerHTML=`<option>${esc(cfg.label+(k==='仿真模型'?' 仿真模型':'安全边界'))}</option>`})
 window.saveLiquidRules=(rows,spray,tower,io)=>{if(tower)cfg.towerRule=tower;if(spray)cfg[sprayKey()]={on:spray.on};return saveCduRules(rows||flexCduRules(),io||(page===10?flexIo():[]))}
 window.liquidSprayRule=()=>isClosed()?sprayRule():null
 window.checkLiquidRules=()=>flexCduRules().every(x=>x.step>0&&x.grid>0)
 if(page===11){
  $$('.gx .demo-bar,.gx .switch-lab,.gx [data-act=compare]').forEach(n=>n.hidden=true)
  window.globalRuleTypes=()=>ruleTypes()
  if(arch!=='C')['globalMinRun','globalMinOff'].forEach(id=>{const box=$('#'+id)?.closest('.form-group');if(box)box.hidden=true})
 }
 renderOpt()
}
// 全局规则弹窗的设备数量、模拟量和投入投出，列该系统实际有的冷源设备和 CDU。
function ruleTypes(){
 const all=plants(),closed=isClosed(),kinds={CT:closed?'闭式塔':'开式塔',CWP:arch==='A'?'外部循环泵':'冷却水泵',HX:'板式换热器',CH:air()?'风冷冷水机组':'水冷冷水机组',CHWP:'冷冻水泵',SWP:'二次泵'}
 const rows=['CH','HX','CHWP','CWP','SWP','CT'].filter(k=>all.some(d=>d.key===k))
 // 板换不参与台数寻优。闭式塔的台数和风机开机数开关随本系统保存。
 return {spray:closed?sprayRule():null,fixed:[kinds.HX,...(closed&&!towerRule().on?[kinds.CT]:[])],tower:closed?kinds.CT:'',t:rows.map(k=>[kinds[k],all.filter(d=>d.key===k).map(d=>d.name.split(' ')[1])]),
  a:rows.flatMap(k=>k==='HX'?[]:k==='CH'?[[kinds[k]+' / 冷冻水出水温度','℃',3,.2]]:k==='CT'?[[kinds[k]+' / 风机频率反馈','Hz',20,.5],[kinds[k]+' / 风机开机数','台',1,1,...(closed?[{fans:towerRule().fans}]:[])]]:[[kinds[k]+' / 频率反馈','Hz',20,.5]]).concat(cduRuleRows().map(x=>['CDU / '+x.param,x.unit,x.step,x.grid,{cdu:x.kind,on:x.on}])),cdu:ioRows().cdu.map(d=>({n:d.name,on:d.on,cdu:d.i}))}
}
function popup(title,content,wide=false){
 const dlg=$('#lc-dialog')
 dlg.classList.toggle('lc-wide',wide)
 dlg.innerHTML=`<header><b>${esc(title)}</b>${btn('close','关闭','plain')}</header><section>${anno(title+' · 液冷系统', '查看当前演示冷站的数据。所有数据为模拟，关闭后返回原页面，不发送任何设备指令。')}${content}</section>`
 if(!dlg.open)dlg.showModal()
}
function details(i){
 const v=evaluate(),u=v.units.find(x=>x.i===i),dev=cfg.devices[i]
 if(!u)return
 if(!connected(u.g)){
   const end=terminalOf(u.g)
   const why=end?end.name+' 尚未与冷站关联。请在末端配置中恢复关联后重新校验。':'该设备尚未归组。请先在系统拓扑中关联并联 CDU 管路。'
   popup(u.name+' · 供水待核对',hint(why,'error')+link(1,'去系统拓扑核对 →'));return
 }
 const source=supplyInfo(i),set=modeKinds[pumpMode(i).name]
 const unit=(n,s,d=2)=>n==null?'—':fmt(n,d)+' '+s
 const issue=checkRows().filter(r=>r.target===u.name&&r.err).map(r=>r.err).join('。')
 const summary=table(['运行依据','本轮值','运行依据','本轮值'],[
 ['在供状态',u.state,'判定依据',source.issue||source.basis],
 ['运行反馈',({0:'停机',1:'运行'})[value(i,19)]||'—','投入状态',cduOut(i)?'投出':esc(dev.InputOrOutput)],
 ['一次流量',unit(u.q0,'m³/h'),'在供流量下限',unit(source.floor,'m³/h')],
 ['采样时间',time,'所属管路',lineName(u.g)],
 ['原始模式反馈',bound(i,23)==='default'&&pumpModes[value(i,23)]||'—','有效控制模式',esc(modeLabel(i))],
 ['二次板换流量',unit(u.f2,'m³/h'),'二次侧回液温度',unit(value(i,9),'℃')],
 ['二次侧供回液压差',unit(value(i,14),'bar',3),'内泵频率',unit(value(i,16),'Hz')],
 ...(set?[[setKinds[set].point+'当前值',unit(value(i,setKinds[set].set),setKinds[set].unit,setKinds[set].d),'额定功率',unit(ratedPower(i),'kW')]]:[])
 ])
 popup(u.name+' · '+lineName(u.g),anno('CDU 依据弹窗 · 点击设备名称或查看依据','在供按运行状态和一次流量判断。控制模式只取测点，来源显示实际反馈、固定值或未确认。','data')+
 (issue?hint(esc(issue),'error'):'')+summary+
 `<div class="lc-row">${link(2,'核对设备属性')}${link(3,'查看测点表达式')}${link(7,'仿真验证 →')}</div>`)
}
function curve(i,j){
 let v=value(i,j),[id,n,unit]=pts[j]
 if(v==null){note('没有可查看的有效数据');return}
 pointCurve(cn[i],n,id,unit,v)
}
function pointCurve(owner,n,id,unit,v){
 const opts={title:owner+' · '+n,pointName:n,id,unit,digits:2,end:new Date(2026,11,23,14,30),range:'24h',interval:5,sample:t=>unit?v*(1+.012*Math.sin(t/4600000)):v}
 if(window.PointCurveModal){window.PointCurveModal.open(opts);return}
 popup(opts.title,hint(id)+table(['采集时间','值'],[0,1,2,3].map(m=>['14:'+(30-5*m),fmt(opts.sample(+opts.end-300000*m),2)+' '+unit])))
}
// 示例只列闭式塔的输入和取数，不在页面反算换热能力。
// sample 为常规冷站闭式塔的示例实测，不传时取当前液冷系统。
function towerInputs(sample){
 const lost=!sample&&scene==='towerMode',base=sample?true:scene==='towerBase',dry=!sample&&towerDry(),plate=sample?.attrs||plantAttrs('CT'),num=(k,unit)=>plate[k]==null||plate[k]===''?'—':plate[k]+' '+unit
 const x=sample||{wet:wetBulb(),in:towerOut()+7.5,out:towerOut(),flow:towerReads()[0][3],hz:energy('current')[0].hz,medium:cfg.medium}
 return table(['输入','本轮值','来源'],[
  ['运行模式',lost?'模式不明':dryName(dry),lost?'喷淋泵反馈缺失，本轮跳过':'喷淋泵运行为湿式，停止为干式。没有喷淋泵时测点表达式填 0'],
  ['所用模型',lost?'—':base?'基础模型':'标准模型',sample?'本塔模型未训练，使用基础模型':base?'湿式样本不足，已退回基础模型':'本塔'+dryName(dry)+'已训练'],
  ['环境温度',lost?'—':dry?'干球 '+fmt(dryBulb())+' ℃':'湿球 '+fmt(x.wet)+' ℃','湿式取室外湿球温度，干式取室外干球温度'],
  ['进塔温度',fmt(x.in)+' ℃','本塔进水温度'],
  ['出塔温度',fmt(x.out)+' ℃',base?'本塔出水温度，用于核对预测偏差':'本塔出水温度，用于训练和评估'],
  ['逼近度',fmt(x.out-x.wet)+' ℃','出塔温度减室外湿球温度'],
  ['盘管流量',x.flow==null?'—':fmt(x.flow)+' m³/h','本塔冷却水流量'],
  ['风机频率',fmt(x.hz)+' Hz','本塔频率反馈'],
  ['额定风量',num('ratedAirFlow','m³/h'),'第 3 步冷却塔属性'],
  ['额定流量',num('flow','m³/h'),'第 3 步冷却塔属性'],
  ['设计湿球温度',num('designWetBulbTemp','℃'),'铭牌设计点，用于湿式基础模型'],
  ['设计进塔水温',num('designInletWaterTemp','℃'),'铭牌设计点，用于湿式基础模型'],
  ['设计出塔水温',num('designOutletWaterTemp','℃'),'铭牌设计点，用于湿式基础模型'],
  [sample?'冷却水介质':'一次侧介质',esc(x.medium),sample?'冷却水按水计算':'第 1 步系统信息']
 ])+'<p style="margin:12px 0">'+(base?'湿式基础模型的换热能力由铭牌设计点反算，停着的塔同样可用。干式基础模型由当前实测反算，同一轮全部候选共用。风量和液体流量指数由产品内置，无需填写。':'换热能力、风量指数和液体流量指数由本塔历史数据训练得出，无需填写。')+'</p>'
}
const $$=(sel,root=document)=>Array.from(root.querySelectorAll(sel))
function show(){
 if($('.lc-report-links'))$('.lc-report-links').innerHTML=!synced()?link(5,'核对模型'):''
 const version=anno('需求 02 · '+titles[page],'2026-12-28　在原校验表查看供水关系、逐台在供、控制模式和设定值寻优的附加依据。所有数据为模拟，只保存在本机。系统、情形和页面在批注栏「原型演示」切换。','ux').replace('anno-ux','anno-version-header').replace('交互说明','版本信息')
 frame.innerHTML=`<div class="lc-scroll">${version}${verify()}</div>`
 const start=$('.lc-scroll',frame);start.scrollTop=frame._previous||0
 if($('#pageSub'))$('#pageSub').textContent=cfg.label+' · '+(air()?'风冷':'水冷')+' · 液冷 CDU'
}
function refresh(){
 if(page>9){renderOpt();return}
 frame._previous=$('.lc-scroll',frame)?.scrollTop||0
 const focused=document.activeElement?.dataset?.lcField
 show()
 if(focused)$$('[data-lc-field]',frame).find(n=>n.dataset.lcField===focused)?.focus({preventScroll:true})
}
function move(i,a=arch,query=''){
 if(!persist())return
 location.href=url(i,a)+query
}
function storeValue(el){
 const k=el.dataset.lcField;if(!k)return
 let val=el.value
 if(k[0]==='@'){
  if(k==='@type'){if(val==='0')leave();el.value='1';return}
  if(k==='@scene'){
   scene=val
   for(const name in filters)filters[name]=''
   if(frame)frame._previous=0
   const u=new URL(location.href);if(scene==='normal')u.searchParams.delete('scene');else u.searchParams.set('scene',scene)
   history.replaceState(null,'',u)
  }
  if(k==='@device'){device=+val;group=Math.max(0,cfg.members[device])}
  if(k==='@secondary'){cfg.secondary=el.checked;dirty=true;cfg.sync=false;refresh();return}
 }else{
  let path=k.split('.'),end=path.pop(),o=path.reduce((a,x)=>a[x],cfg)
  if(el.type==='number'&&!Number.isFinite(+val))return
  if(k.startsWith('members.'))val=+val
  if(o[end]!==val){
   o[end]=val;dirty=true
   if(end==='medium'&&!val.includes('溶液'))o.concentration=''
   if(/^(medium|concentration|basis|devices\.|members\.|mode$|points\.|groups\.\d+\.(medium|concentration|basis))/.test(k))cfg.sync=false
  }
 }
 if(el.tagName==='SELECT')refresh()
}
function leave(){
 if(!dirty||confirm('尚未保存本次液冷示例修改。放弃修改并返回常规页面？')){
  const u=new URL(location.href);['liquid','scene','cdu','pipe','plan'].forEach(k=>u.searchParams.delete(k));u.hash=''
  location.href=u.href
 }
}
function actions(e){
 let jump=e.target.closest('[data-lc-step]')
 if(jump){if(e.ctrlKey||e.metaKey)return;e.preventDefault();if(persist()){if(location.href===jump.href)location.reload();else location.href=jump.href}return}
 let z=e.target.closest('[data-lc]');if(!z)return
 const [k,id,sub]=z.dataset.lc.split(':'),i=Number(id)
 const dlg=$('#lc-dialog')
 switch(k){
 case 'close':dlg.close();return
  case 'export':exportReport();return
  case 'clear':for(const k in filters)filters[k]='';refresh();return
  case 'refresh':if(!dirty)cfg=read()||fresh();refresh();note('已重新校验');return
 case 'dossier':dossier=i?'组态预览':'配置校验';break
 case 'k':details(i);return
 case 'curve':curve(device,i);return
 case 'vcurve':curve(i,+sub);return
 case 'tcurve':{const [n,key,unit,v]=towerReads()[i];pointCurve(towerName(1),n,key,unit,v);return}
 }
 refresh()
}
// 配置校验页沿用原页头和四步导航，校验表换成液冷系统的内容。
function mount(main){
 if(Number.isInteger(+params.get('cdu'))&&cn[+params.get('cdu')]){device=+params.get('cdu');group=Math.max(0,cfg.members[device])}
 main.classList.add('lc32-active')
 const filter=$('#annoVersion'),bar=$('.page-header',main)
 if(filter)filter.innerHTML='<option value="all">全部</option><option value="v3.2">v3.2</option>'
 if(bar){
   const label=$('.page-sub',bar);if(label)label.textContent=cfg.label+' · '+(air()?'风冷':'水冷')+' · 液冷 CDU'
   $$('.demo-switch,.page-header-right',bar).forEach(n=>n.hidden=true)
   $('.back-link',bar)?.addEventListener('click',e=>{e.stopImmediatePropagation();e.preventDefault();if(persist())location.href='冷站配置-列表.html'},true)
   main.addEventListener('click',e=>{const b=e.target.closest('[data-flow-step]');if(b){e.stopImmediatePropagation();e.preventDefault();move(+b.dataset.flowStep-1)}},true)
   $$('[data-flow-step]',main).forEach(n=>{n.disabled=false;n.title=titles[+n.dataset.flowStep-1]})
 }
 for(const n of [...main.children]){
   if(['annoFilterBar','steps','flowSteps'].includes(n.id)||n===bar||n.matches('script,style,.anno-toggle,.anno-filter-bar'))continue
   n.classList.add('lc32-previous')
 }
 frame=document.createElement('div')
 frame.id='lc32';frame.className='lc32 other'
 main.append(frame)
  document.title='校验与预览 - '+cfg.label
  bar?.insertAdjacentHTML('beforeend','<div class="lc-report-links"></div>')
  frame.classList.add('lc-review')
  if(params.get('tab')==='preview')dossier='组态预览'
  if(window.PointCurveModal&&$('#curveAnnoTpl'))window.PointCurveModal.init({anno:$('#curveAnnoTpl').innerHTML})
  const filterChanged=e=>{
   const k=e.target.dataset.report
   if(!k||filters[k]===e.target.value)return
   filters[k]=e.target.value
   $('#lc-rows').innerHTML=reportRows()
   const table=$('.lc-report .table-wrap');if(table)table.scrollTop=0
  }
  frame.addEventListener('input',filterChanged)
  frame.addEventListener('change',filterChanged)
 document.body.insertAdjacentHTML('beforeend','<dialog id="lc-dialog" class="lc32"></dialog><div id="lc-toast" role="status" hidden></div>')
 for(const n of [frame,$('#lc-dialog')]){
  n.addEventListener('click',actions)
  n.addEventListener('change',e=>{
   if(e.target.closest('#lc-end-list')){n.querySelector('[data-lc="supply-add"]').disabled=!n.querySelector('#lc-end-list input:checked');return}
   storeValue(e.target)
  })
  n.addEventListener('keydown',e=>{if(['Enter',' '].includes(e.key)&&e.target.matches('svg [role=button]')){e.preventDefault();actions(e)}})
 }
 show()
}
})()

