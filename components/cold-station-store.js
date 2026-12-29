/* 冷站配置共享演示存储（内网可用，无依赖）。
 * 键：coldStationConfigs 已保存配置，未保存的编辑仅在当前页面内存中。
 * coldStationInService 按配置/设备记录 value、name、updatedAt、source。
 * 快照：id/name/systemType/hvac（所属暖通空调系统，能效视图路径「一级节点 / 暖通空调系统」）/includes/units/attributes/
 * devices[]（position 为设备各自的所在空间）/
 * topology{groups,relations}/groupAttributes/rev/savedAt。当前页的编辑副本另带 baseRev、baseSnapshot。
 * ID：A/B/C/D 存量（D 为混合拓扑 + 仅板换制冷单元的演示，设备名用现场编号写法）；N1…新建；
 * CH/HX/CHWP/CWP/SWP/CT/TK + 序号，GC 为群控。
 * API（返回值均是拷贝）：
 * getEffective(id)->Snapshot|null；getSaved(id)->SavedSnapshot|null；listConfigs()->Snapshot[]；
 * saveConfig(snapshot)->SavedSnapshot（rev+1）；saveStep(draft,step)->SavedSnapshot（只合并本次修改到最新已保存配置，保存即生效；step 1–4）；
 * isOptimizing(id)；removeConfig(id)->boolean；nextId()->string；
 * getInService(id,devId)->'0'|'1'；setInService(id,devId,value,source)->boolean；
 * inServiceMap(id)->{[devId]:'0'|'1'}；isUnitInService(snapshot,group)->boolean；
 * summarize(id|snapshot)->Summary|null（额外 missingRequired 表示系统缺项）；
 * DEFS：递归冻结的物模型属性定义。
 * 页面辅助：valuesFor/deviceGroups/makeDevice/createDraft/createTopology/groupDefs/
 * diff/applyChanges/affectedModels（由设备、系统、分组属性和分组成员变化触发，投入 / 投出和连线不算）/safeBack；toKeRawGraph(id|snapshot)->{graph,summary,idMap}，
 * 按 KE 原始图谱格式导出给 3D 预览（cool / tower 关系导出时按 KE 供水方向反转）。所有读写异常转入内存，跨页以 window.name
 * 携带同源内存数据；刷新/跨页仍可完成演示，不访问外部服务。
 */
(function (global) {
'use strict';
const clone = v => v == null ? v : JSON.parse(JSON.stringify(v));
const seeds=[{id:'A',name:'A路冷水系统',systemType:'water',hvac:'人保北方信息中心 / 暖通空调系统',includes:['板换','二次泵','蓄冷罐'],units:6,counts:'冷水主机 6 · 板换 6 · 冷冻水泵 6 · 冷却水泵 6 · 二次泵 6 · 冷却塔 6 · 蓄冷罐 2'}, {id:'B',name:'B路风冷冷水系统',systemType:'air',hvac:'人保北方信息中心 / 暖通空调系统',includes:['二次泵'],units:3,counts:'风冷冷水机组 3 · 冷冻水泵 3 · 二次泵 3'}, {id:'C',name:'3#数据中心水冷冷水系统',systemType:'water',hvac:'软POC项目 / 暖通空调系统',includes:['板换','蓄冷罐'],units:5,counts:'冷水主机 5 · 板换 5 · 冷冻水泵 5 · 冷却水泵 5 · 冷却塔 5 · 蓄冷罐 3'}, {id:'D',name:'商业综合体一期冷水系统',systemType:'water',hvac:'商业综合体 / 暖通空调系统',includes:['板换'],units:7,custom:true}];
// 能效视图：一级节点（项目，模型 ID 不变）及其下的暖通空调系统；冷水系统挂在暖通空调系统下（标准物模型系统拓扑关系图）。
const ENERGY_VIEW=[{name:'人保北方信息中心',hvac:['暖通空调系统']},{name:'软POC项目',hvac:['暖通空调系统']},{name:'商业综合体',hvac:['暖通空调系统']},{name:'华东数据中心',hvac:[]}];
// 设备所在空间按设备各自记录：同一冷水系统的设备可在不同楼层（冷却塔在屋面、二次泵在楼层泵房等）。
const POSITIONS={A:{base:'人保北方信息中心 / 动力楼 / 冷站 A',CT:'人保北方信息中心 / 动力楼 / 屋面',SWP:'人保北方信息中心 / 动力楼 / 3F 二次泵房',TK:'人保北方信息中心 / 室外蓄冷罐区'},B:{base:'人保北方信息中心 / 动力楼 / 屋面',SWP:'人保北方信息中心 / 动力楼 / 3F 二次泵房'},C:{base:'软POC项目 / 1F 冷站',CT:'软POC项目 / 屋面',TK:'软POC项目 / 室外蓄冷罐区'},D:{base:'商业综合体 / 8F 冷站',CT:'商业综合体 / 屋面'}};
function projectOf(s){return String(s?.hvac||'').split(' / ')[0];}
function positionOf(s,key){const p=POSITIONS[s.id];if(p)return p[key]||p.base;return (projectOf(s)||'未选择项目')+' / '+({CT:'屋面',SWP:'二次泵房',TK:'蓄冷罐区'}[key]||'冷站');}
// 旧保存记录只有 space（冷站所在空间）时，按种子或一级节点补出所属暖通空调系统。
function migrate(s){if(s&&!s.hvac){const row=seeds.find(x=>x.id===s.id);s.hvac=row?.hvac||(s.space?String(s.space).split(' / ')[0]+' / 暖通空调系统':'');}if(s)delete s.space;return s;}
const DEFS={"水冷冷水系统": [{"id": "climate", "name": "气候特征", "unit": "", "required": true, "options": [["1", "热带"], ["2", "温带"], ["3", "寒带"]]}, {"id": "coolmode", "name": "制冷模式范围", "unit": "", "required": true, "options": [["0", "压缩制冷"], ["1", "自然冷"], ["2", "混合制冷"]], "multiple": true}, {"id": "end_diff", "name": "末端设计压差", "unit": "bar", "required": true}, {"id": "min_adcerse_diff", "name": "最小不利点压差", "unit": "bar", "required": true}, {"id": "max_cold_pressure_diff", "name": "冷冻水主管最大压差", "unit": "bar", "required": true}, {"id": "max_cold_return_temp", "name": "最高冷冻水回水温度", "unit": "℃", "required": true}, {"id": "max_cold_supply_temp", "name": "最高冷冻水供水温度", "unit": "℃", "required": true}, {"id": "cool_pressure_diff", "name": "冷却水主管设计压差", "unit": "bar", "required": true}, {"id": "maxEndAcSupplyTemp", "name": "最高末端空调送风温度", "unit": "℃", "required": true}, {"id": "MaxColdWaterTpDiff", "name": "最大冷冻水温差", "unit": "℃", "required": true}, {"id": "configOrientation", "name": "组态朝向", "unit": "", "required": true, "options": [["0", "末端在左"], ["1", "末端在右"]]}], "水冷冷水机组": [{"id": "RatedCool", "name": "额定制冷量", "unit": "kW", "required": true}, {"id": "ratedPower", "name": "额定功率", "unit": "kW", "required": true}, {"id": "cop", "name": "COP", "unit": "", "required": true}, {"id": "RatedColdFlow", "name": "额定冷冻水流量", "unit": "m³/h", "required": true}, {"id": "ratedColdPressurediff", "name": "额定冷冻水压差", "unit": "bar", "required": true}, {"id": "RatedCoolFlow", "name": "额定冷却水流量", "unit": "m³/h", "required": true}, {"id": "ratedCoolPressurediff", "name": "额定冷却水压差", "unit": "bar", "required": true}, {"id": "minLoad", "name": "最小负载率", "unit": "%", "required": true, "min": 0, "max": 100, "inferred": true}, {"id": "maxLoad", "name": "最大负载率", "unit": "%", "required": true, "min": 0, "max": 100, "inferred": true}, {"id": "minCoolWaterIntp", "name": "最小冷却水进水温度", "unit": "℃", "required": true}, {"id": "mintpdiff", "name": "最小冷冻出水与冷却进水温差", "unit": "℃", "required": true}, {"id": "minColdFlow", "name": "最小冷冻水流量", "unit": "m³/h", "required": true}, {"id": "minCoolFlow", "name": "最小冷却水流量", "unit": "m³/h", "required": true}, {"id": "min_coldtp_set", "name": "最小冷冻出水温度设定", "unit": "℃", "required": true}, {"id": "max_coldtp_set", "name": "最大冷冻出水温度设定", "unit": "℃", "required": true}, {"id": "chillerRatio", "name": "主机衰减系数", "unit": "", "required": true, "min": 0, "max": 1}, {"id": "InputOrOutput", "name": "投入/投出", "unit": "", "required": true, "options": [["0", "投入"], ["1", "投出"]]}, {"id": "ratedColdOutletTemp", "name": "额定冷冻水出水温度", "unit": "℃", "required": true}, {"id": "ratedCoolInletTemp", "name": "额定冷却水进水温度", "unit": "℃", "required": true}, {"id": "ratedCoolTempRise", "name": "额定冷却水温升", "unit": "℃", "required": true}, {"id": "compressorType", "name": "压缩机类型", "unit": "", "required": true, "options": [["1", "离心"], ["2", "螺杆"]]}, {"id": "regulationType", "name": "调节方式", "unit": "", "required": true, "options": [["1", "定频"], ["2", "变频"]]}], "风冷冷水机组": [{"id": "RatedCool", "name": "额定制冷量", "unit": "kW", "required": true}, {"id": "ratedPower", "name": "额定功率", "unit": "kW", "required": true}, {"id": "cop", "name": "COP", "unit": "", "required": true}, {"id": "RatedColdFlow", "name": "额定冷冻水流量", "unit": "m³/h", "required": true}, {"id": "ratedColdPressurediff", "name": "额定冷冻水压差", "unit": "bar", "required": true}, {"id": "minLoad", "name": "最小负载率", "unit": "%", "required": true, "min": 0, "max": 100, "inferred": true}, {"id": "maxLoad", "name": "最大负载率", "unit": "%", "required": true, "min": 0, "max": 100, "inferred": true}, {"id": "minColdFlow", "name": "最小冷冻水流量", "unit": "m³/h", "required": true}, {"id": "chillerRatio", "name": "主机衰减系数", "unit": "", "required": true, "min": 0, "max": 1}, {"id": "min_coldtp_set", "name": "最小冷冻出水温度设定", "unit": "℃", "required": true}, {"id": "max_coldtp_set", "name": "最大冷冻出水温度设定", "unit": "℃", "required": true}, {"id": "InputOrOutput", "name": "投入/投出", "unit": "", "required": true, "options": [["0", "投入"], ["1", "投出"]]}, {"id": "ratedColdOutletTemp", "name": "额定冷冻水出水温度", "unit": "℃", "required": true}, {"id": "ratedOutdoorDryBulbTemp", "name": "额定环境干球温度", "unit": "℃", "required": true}, {"id": "compressorType", "name": "压缩机类型", "unit": "", "required": true, "options": [["1", "离心"], ["2", "螺杆"]]}, {"id": "regulationType", "name": "调节方式", "unit": "", "required": true, "options": [["1", "定频"], ["2", "变频"]]}], "板式换热器": [{"id": "ratedHeatTransferTpdiff", "name": "额定换热温差", "unit": "℃", "required": true}, {"id": "RatedColdFlow", "name": "额定冷冻水流量", "unit": "m³/h", "required": true}, {"id": "RatedCoolFlow", "name": "额定冷却水流量", "unit": "m³/h", "required": true}, {"id": "RatedColdPresseurediff", "name": "额定冷冻水压差", "unit": "bar", "required": true}, {"id": "RatedCoolPresseurediff", "name": "额定冷却水压差", "unit": "bar", "required": true}, {"id": "InputOrOutput", "name": "投入/投出", "unit": "", "required": true, "options": [["0", "投入"], ["1", "投出"]]}, {"id": "ratedHeatExchange", "name": "额定换热量", "unit": "kW", "required": true}, {"id": "ratedHotSideInTemp", "name": "额定热侧进水温度", "unit": "℃", "required": true}, {"id": "ratedHotSideOutTemp", "name": "额定热侧出水温度", "unit": "℃", "required": true}, {"id": "ratedColdSideInTemp", "name": "额定冷侧进水温度", "unit": "℃", "required": true}, {"id": "ratedColdSideOutTemp", "name": "额定冷侧出水温度", "unit": "℃", "required": true}], "水泵": [{"id": "flow", "name": "额定流量", "unit": "m³/h", "required": true}, {"id": "flow_max", "name": "最大流量", "unit": "m³/h", "required": true}, {"id": "flow_min", "name": "最小流量", "unit": "m³/h", "required": true}, {"id": "water_lift", "name": "额定扬程", "unit": "m", "required": true}, {"id": "feq_min", "name": "最小频率", "unit": "Hz", "required": true}, {"id": "ratedPower", "name": "额定功率", "unit": "kW", "required": true}, {"id": "InputOrOutput", "name": "投入/投出", "unit": "", "required": true, "options": [["0", "投入"], ["1", "投出"]]}], "冷却塔": [{"id": "towerType", "name": "冷却塔类型", "unit": "", "required": false, "options": [["0", "开式"], ["1", "闭式"]], "tag": "留空按开式"}, {"id": "flow", "name": "额定流量", "unit": "m³/h", "required": true}, {"id": "minTowerFlow", "name": "最小流量", "unit": "m³/h", "required": true}, {"id": "maxTowerFlow", "name": "最大流量", "unit": "m³/h", "required": true}, {"id": "frequency", "name": "最小频率", "unit": "Hz", "required": true}, {"id": "approachTemperature", "name": "额定逼近度", "unit": "℃", "required": true}, {"id": "MaxApproachTemperature", "name": "最大逼近度", "unit": "℃", "required": true}, {"id": "ratedPower", "name": "额定功率", "unit": "kW", "required": true}, {"id": "sprayPumpRatedPower", "name": "喷淋泵额定功率", "unit": "kW", "required": true, "min": 0, "closedOnly": true, "tag": "没有喷淋泵填 0"}, {"id": "fans_num", "name": "风扇数量", "unit": "", "required": true, "integer": true, "inferred": true}, {"id": "InputOrOutput", "name": "投入/投出", "unit": "", "required": true, "options": [["0", "投入"], ["1", "投出"]]}, {"id": "ratedAirFlow", "name": "额定风量", "unit": "m³/h", "required": true}, {"id": "designWetBulbTemp", "name": "设计湿球温度", "unit": "℃", "required": true}, {"id": "designInletWaterTemp", "name": "设计进塔水温", "unit": "℃", "required": true}, {"id": "designOutletWaterTemp", "name": "设计出塔水温", "unit": "℃", "required": true}, {"id": "ratedFrequency", "name": "额定频率", "unit": "Hz", "required": true}], "蓄冷罐": [{"id": "capacity", "name": "容量", "unit": "m³", "required": true}, {"id": "InputOrOutput", "name": "投入/投出", "unit": "", "required": true, "options": [["0", "投入"], ["1", "投出"]]}], "并联冷却塔管路": [{"id": "MaxCoolWaterTpDiff", "name": "最大冷却水温差", "unit": "℃", "required": true, "readonly": false}, {"id": "ratedTowerGroupPressureDrop", "name": "冷却塔组额定压降", "unit": "bar", "required": true, "readonly": false}], "并联二次泵管路": [{"id": "maxBypassFlow", "name": "最大旁通流量", "unit": "m³/h", "required": false, "readonly": false}, {"id": "minBypassFlow", "name": "最小旁通流量", "unit": "m³/h", "required": false, "readonly": false}, {"id": "ratedSecPumpGroupPressureDrop", "name": "二次泵组额定压降", "unit": "bar", "required": true, "readonly": false}], "蓄冷罐设备组": [{"id": "connection_method", "name": "连接方式", "unit": "", "required": true, "readonly": false, "options": [["串联式", "串联式"], ["并联式", "并联式"]]}, {"id": "safe_factor", "name": "安全系数", "unit": "", "required": true, "readonly": false}, {"id": "min_safe_time", "name": "最低安全放冷时长", "unit": "min", "required": true, "readonly": false}, {"id": "volume", "name": "容积", "unit": "m³", "required": false, "readonly": true}, {"id": "design_temp_diff", "name": "设计温差", "unit": "℃", "required": true, "readonly": false}, {"id": "design_cool_capacity", "name": "设计蓄冷量", "unit": "KWh", "required": false, "readonly": true}]};
const defaults={climate:'2',coolmode:['0','1','2'],end_diff:'0.8',min_adcerse_diff:'0.5',max_cold_pressure_diff:'3',max_cold_return_temp:'18',max_cold_supply_temp:'14',cool_pressure_diff:'1.2',maxEndAcSupplyTemp:'26',MaxColdWaterTpDiff:'8',configOrientation:'0',RatedCool:'3868',ratedPower:'650',cop:'5.95',RatedColdFlow:'665',ratedColdPressurediff:'0.8',RatedCoolFlow:'780',ratedCoolPressurediff:'0.7',minLoad:'20',maxLoad:'100',minCoolWaterIntp:'15',mintpdiff:'3',minColdFlow:'300',minCoolFlow:'350',min_coldtp_set:'6',max_coldtp_set:'12',chillerRatio:'0.93',InputOrOutput:'0',ratedColdOutletTemp:'7',ratedCoolInletTemp:'30',ratedCoolTempRise:'5',compressorType:'1',regulationType:'2',ratedOutdoorDryBulbTemp:'35',flow:'665',flow_max:'800',flow_min:'250',water_lift:'32',feq_min:'25',minTowerFlow:'350',maxTowerFlow:'1000',frequency:'25',approachTemperature:'4',MaxApproachTemperature:'8',fans_num:'2',ratedAirFlow:'420000',designWetBulbTemp:'28',designInletWaterTemp:'37',designOutletWaterTemp:'32',ratedFrequency:'50',ratedHeatTransferTpdiff:'2',RatedColdPresseurediff:'0.5',RatedCoolPresseurediff:'0.5',ratedHeatExchange:'3868',ratedHotSideInTemp:'14',ratedHotSideOutTemp:'9',ratedColdSideInTemp:'7',ratedColdSideOutTemp:'12',capacity:'1200'};
Object.assign(defaults,{MaxCoolWaterTpDiff:'8',ratedTowerGroupPressureDrop:'0.3',maxBypassFlow:'300',minBypassFlow:'-100',ratedSecPumpGroupPressureDrop:'0.4',connection_method:'并联式',safe_factor:'0.83',min_safe_time:'60',design_temp_diff:'7'});
DEFS['群控系统']=[{id:'InputOrOutput',name:'投入/投出',unit:'',required:true,options:[['0','投入'],['1','投出']]}];
const GROUP_MODELS={tower:'并联冷却塔管路',second:'并联二次泵管路',tank:'蓄冷罐设备组'};
const LABELS={unit:'制冷单元',freeze:'并联冷冻水泵管路',cool:'并联冷却水泵管路',tower:'并联冷却塔管路',second:'并联二次泵管路',tank:'蓄冷罐组'};
const keys=['coldStationConfigs','coldStationInService'];
let memory={}, fallback=false;
try{const saved=JSON.parse(global.name||'null');if(saved?.coldStationDemoFallback){memory=saved.values||{};fallback=true;}}catch{}
function carry(){try{global.name=JSON.stringify({coldStationDemoFallback:true,values:memory});}catch{}}
function read(key,otherwise){if(!fallback){try{const raw=global.localStorage.getItem(key);if(raw!==null){const value=JSON.parse(raw);memory[key]=value;return clone(value);}return clone(otherwise);}catch{fallback=true;}}
 return clone(memory[key]??otherwise);
}
function write(key,value){memory[key]=clone(value);try{if(fallback)throw Error();if(value==null)global.localStorage.removeItem(key);else global.localStorage.setItem(key,JSON.stringify(value));}catch{fallback=true;carry();}return clone(value);}
function valuesFor(model){return Object.fromEntries((DEFS[model]||[]).filter(p=>!p.closedOnly).map(p=>[p.id,clone(defaults[p.id]??'')]));}
function deviceGroups(s){return [{key:'CH',kind:'ch',name:s.systemType==='air'?'风冷冷水机组':'冷水主机',model:s.systemType==='air'?'风冷冷水机组':'水冷冷水机组',points:s.systemType==='air'?6:10},{key:'HX',kind:'hx',name:'板式换热器',short:'板换',model:'板式换热器',include:'板换',water:true,points:9},{key:'CHWP',kind:'fp',name:'冷冻水泵',model:'水泵',points:6},{key:'CWP',kind:'cp',name:'冷却水泵',model:'水泵',water:true,points:6},{key:'SWP',kind:'sp',name:'二次泵',model:'水泵',include:'二次泵',points:6},{key:'CT',kind:'ct',name:'冷却塔',model:'冷却塔',water:true,points:4},{key:'TK',kind:'tk',name:'蓄冷罐',model:'蓄冷罐',include:'蓄冷罐',points:4}].filter(g=>(!g.water||s.systemType==='water')&&(!g.include||(s.includes||[]).includes(g.include)));}
function makeDevice(s,g,n){const attrs=valuesFor(g.model),isNew=s.id==='A'&&g.key==='CH'&&n===6;
 if(g.model==='水泵')attrs.ratedPower=g.key==='SWP'?'75':'110';if(g.key==='CT')attrs.ratedPower='22';
 if(isNew)for(const key of Object.keys(attrs))if(key!=='InputOrOutput')attrs[key]='';
 if(s.id==='A'&&g.key==='CH'&&[3,6].includes(n))attrs.InputOrOutput='1';
 return {id:g.key+n,group:g.key,kind:g.kind,name:n+'#'+(g.short||g.name),model:g.model,number:n,position:positionOf(s,g.key),attrs,initial:clone(attrs),isNew,output:attrs.InputOrOutput==='1',capacity:Number(attrs.capacity||0),points:g.key==='CT'&&n===2?3:g.points,totalPoints:g.points};
}
function groupDefs(){return Object.fromEntries(Object.entries(GROUP_MODELS).map(([type,model])=>[type,DEFS[model].map(p=>({...clone(p),key:p.id,value:clone(defaults[p.id]??''),options:p.options?.map(o=>o[0])}))]));}
function groupRows(s){return (s.topology?.groups||[]).filter(g=>GROUP_MODELS[g.type]).map(g=>({id:g.id,name:g.name,model:GROUP_MODELS[g.type],attrs:clone(g.attrs)}));}
function updateComputed(s){for(const g of s.topology?.groups||[]){if(g.type!=='tank')continue;const volume=(g.members||[]).reduce((sum,id)=>{const d=s.devices.find(d=>d.id===id);return sum+(d&&d.attrs.InputOrOutput!=='1'?Number(d.attrs.capacity)||0:0);},0);g.attrs.volume=volume.toFixed(1);const factor=g.attrs.safe_factor,delta=g.attrs.design_temp_diff;g.attrs.design_cool_capacity=factor!==''&&delta!==''?(volume*Number(delta)*1.163*Number(factor)).toFixed(1):'';}s.groupAttributes=groupRows(s);return s;}
function createTopology(s){const groups=[],relations=[],defs=groupDefs(),ds=s.devices||[],add=(type,n,members)=>{const attrs=Object.fromEntries((defs[type]||[]).filter(p=>!p.readonly).map(p=>[p.key,clone(p.value)]));groups.push({id:type+'-'+n,type,name:LABELS[type]+' '+n,slot:String(n),members,attrs,originalAttrs:clone(attrs),auto:false});};
 const count=Number(s.units)||1;
 for(const [type,kinds] of [['unit',['ch','hx']],['freeze',['fp']],...(s.systemType==='water'?[['cool',['cp']],['tower',['ct']]]:[])])for(let n=1;n<=count;n++)add(type,n,ds.filter(d=>kinds.includes(d.kind)&&d.number===n).map(d=>d.id));
 if(s.includes.includes('二次泵'))add('second',1,ds.filter(d=>d.kind==='sp').map(d=>d.id));if(s.includes.includes('蓄冷罐'))add('tank',1,ds.filter(d=>d.kind==='tk').map(d=>d.id));
 for(const [key,from,to] of [['freeze','freeze','unit'],...(s.systemType==='water'?[['cool','unit','cool'],['tower','cool','tower']]:[])])for(const g of groups.filter(g=>g.type===from))relations.push({key,from:g.id,to:groups.filter(t=>t.type===to&&t.slot===g.slot).map(t=>t.id),auto:false});
 return {systemId:s.id,groups,relations};
}
function normalize(s){s=migrate(clone(s));s.systemType=/air|风冷/.test(s.systemType||s.type||'water')?'air':'water';s.type=s.systemType;s.includes=s.includes||s.systemIncludes||[];if(s.systemType==='air')s.includes=s.includes.filter(x=>x!=='板换');s.systemIncludes=clone(s.includes);s.name=s.name??s.systemName??'';s.systemName=s.name;s.attributes=s.attributes||valuesFor('水冷冷水系统');if(s.systemType==='air'){s.attributes.coolmode=['0'];delete s.attributes.cool_pressure_diff;}
 s.devices=s.devices||[];const allowed=new Set(deviceGroups(s).map(g=>g.key).concat('GC'));s.devices=s.devices.filter(d=>allowed.has(d.group));for(const d of s.devices){d.attrs=d.attrs||{};d.output=d.attrs.InputOrOutput==='1';d.capacity=Number(d.attrs.capacity||0);d.initial=clone(d.attrs);}
 s.topology=s.topology||(s.devices.length?createTopology(s):{groups:[],relations:[]});s.topology.systemId=s.id;s.units=s.topology.groups.filter(g=>g.type==='unit').length;return updateComputed(s);
}
// 演示系统 D：混合拓扑。设备名沿用现场编号写法（非 n# 格式），用于演示编号识别取最后一组数字。
function seedMixed(s){
 const groupsByKey=Object.fromEntries(deviceGroups(s).map(g=>[g.key,g]));
 const dev=(key,n,name,patch={})=>{const d=makeDevice(s,groupsByKey[key],n);d.name=name;Object.assign(d.attrs,patch);d.initial=clone(d.attrs);d.output=d.attrs.InputOrOutput==='1';return d;};
 const ds=[];
 for(let n=1;n<=6;n++)ds.push(dev('CH',n,'WC-T19-'+n));
 ds.push(dev('HX',1,'PHX-T19-1'));
 for(let n=1;n<=7;n++)ds.push(dev('CHWP',n,'P-T19-'+(n+7)));
 for(let n=1;n<=7;n++)ds.push(dev('CWP',n,'P-T19-'+n));
 ds.push(dev('CWP',8,'P-T16-1',{ratedPower:'45'}),dev('CWP',9,'P-T16-2',{ratedPower:'45'}));
 const towers=['TIR1-1','TIR1-2','TIR1-3','TIR2-1','TIR2-2','TIR2-3','TIR3-1','TIR3-2','TIR3-3','TIR4-1','TIR4-2'];
 towers.forEach((name,i)=>ds.push(dev('CT',i+1,name)));
 for(let n=1;n<=5;n++)ds.push(dev('CT',11+n,'闭式塔 '+n,{ratedPower:'26.4'}));
 ds.push({id:'GCD',group:'GC',kind:'gc',name:'一期冷站群控系统',model:'群控系统',position:positionOf(s,'GC'),number:1,attrs:{InputOrOutput:'0'},points:0,totalPoints:0});
 s.devices=ds;
 const defs=groupDefs(),groups=[],relations=[];
 const add=(type,n,members,name)=>{const attrs=Object.fromEntries((defs[type]||[]).filter(p=>!p.readonly).map(p=>[p.key,clone(p.value)]));groups.push({id:type+'-'+n,type,name:name||LABELS[type]+' '+n,slot:String(n),members,attrs,originalAttrs:clone(attrs),auto:false});};
 for(let n=1;n<=6;n++)add('unit',n,['CH'+n]);
 add('unit',7,['HX1']);
 add('freeze',1,[1,2,3,4,5,6,7].map(n=>'CHWP'+n));
 add('cool',1,[1,2,3,4,5,6,7].map(n=>'CWP'+n));
 add('cool',2,['CWP8','CWP9']);
 // 开式塔按现场分 4 组（TIR1×3、TIR2×3、TIR3×3、TIR4×2），各组接同一冷却水母管；闭式塔单独一组服务 6 号冷机
 add('tower',1,['CT1','CT2','CT3']);add('tower',2,['CT4','CT5','CT6']);add('tower',3,['CT7','CT8','CT9']);add('tower',4,['CT10','CT11']);
 add('tower',5,[12,13,14,15,16].map(n=>'CT'+n));
 relations.push({key:'freeze',from:'freeze-1',to:[1,2,3,4,5,6,7].map(n=>'unit-'+n),auto:false});
 for(const n of [1,2,3,4,5,7])relations.push({key:'cool',from:'unit-'+n,to:['cool-1'],auto:false});
 relations.push({key:'cool',from:'unit-6',to:['cool-2'],auto:false});
 relations.push({key:'tower',from:'cool-1',to:['tower-1','tower-2','tower-3','tower-4'],auto:false},{key:'tower',from:'cool-2',to:['tower-5'],auto:false});
 s.topology={systemId:s.id,groups,relations};
 return normalize(s);
}
function seed(id){const row=seeds.find(s=>s.id===id);if(!row)return null;const s={...clone(row),rev:0,savedAt:(id==='D'?'2026-11-13T09:20':'2026-11-04T'+({A:'10:32',B:'09:18',C:'08:45'}[id]))+':00+08:00',attributes:valuesFor('水冷冷水系统')};if(row.custom){delete s.custom;return seedMixed(s);}s.devices=deviceGroups(s).flatMap(g=>Array.from({length:g.key==='TK'?(id==='C'?3:2):s.units},(_,i)=>makeDevice(s,g,i+1)));
 if(id!=='C')s.devices.push({id:'GC'+id,group:'GC',kind:'gc',name:id==='A'?'A路水冷群控系统':'B路风冷群控系统',model:'群控系统',position:positionOf(s,'GC'),number:1,attrs:{InputOrOutput:'0'},points:0,totalPoints:0});
 s.topology=createTopology(s);
 // 仅初始化内置演示站，已有存量配置不推断下游关系。
 s.topology.outletCount=1; // A、C 的机组支路在站内汇合，共用末端供回水母管。
 if(id==='A')s.terminalSupply=[{end:'a1'}];
 return normalize(s);
}
function getSaved(id){return read(keys[0],{})[id]||null;}
function getInService(id,devId){const record=read(keys[1],{})[id]?.[devId];if(record&&['0','1'].includes(record.value))return record.value;const d=(getSaved(id)||seed(id))?.devices.find(d=>d.id===devId);return d?.attrs?.InputOrOutput==='1'?'1':'0';}
function getEffective(id){const s=migrate(getSaved(id)||seed(id));if(!s)return null;for(const d of s.devices||[]){d.attrs.InputOrOutput=getInService(id,d.id);d.output=d.attrs.InputOrOutput==='1';}return updateComputed(s);}
function hvacTree(){const tree=ENERGY_VIEW.map(n=>({name:n.name,hvac:[...n.hvac]}));for(const c of listConfigs()){const [root,...rest]=String(c.hvac||'').split(' / '),name=rest.join(' / ');if(!root||!name)continue;let node=tree.find(n=>n.name===root);if(!node)tree.push(node={name:root,hvac:[]});if(!node.hvac.includes(name))node.hvac.push(name);}return tree;}
function listConfigs(){const saved=read(keys[0],{}),ids=[...new Set([...seeds.map(s=>s.id),...Object.keys(saved)])];return ids.map(getEffective).filter(Boolean);}
// v3.2 需求 02 与 v3.3 需求 03。只保留系统间供水。末级泵由站内拓扑解析，末端不存泵或管路编号。
// 只有模型已确认汇入同一对供回水母管时，多个站内一次泵分组才可共用末端出口。
// outletCount 仅表示模拟拓扑核验结果，不是末端关系的配置字段。
function terminalFeed(station) {
 const topology=station?.topology||{},groups=topology.groups||[];
 const secondary=station?.includes?.includes('二次泵');
 // 液冷没有制冷单元时由冷却水泵管路直接供末端。
 const type=secondary?'second':station?.arch&&station.systemType!=='air'&&!groups.some(g=>g.type==='unit')?'cool':'freeze';
 const pipes=groups.filter(g=>g.type===type);
 const kind=LABELS[type];
 const invalid=message=>({type,label:'待核对',issue:message});
 if(!pipes.length)return invalid('请补充'+kind);
 if(!secondary&&groups.some(g=>g.type==='second'))return invalid('请核对站房二次泵配置');
 const legacy=new Set((station?.terminalSupply||[]).map(r=>r.pipe).filter(Boolean));
 if(legacy.size>1||(topology.outletCount!=null&&topology.outletCount!==1)||(pipes.length>1&&(secondary||topology.outletCount!==1)))
   return invalid('请核对'+kind+'，本版仅支持一条末端供回水回路');
 const expected={second:'sp',freeze:'fp',cool:'cp'}[type];
 const eligible=station.devices&&new Set(station.devices.filter(d=>d.kind===expected).map(d=>d.id));
 const missing=pipes.find(g=>!g.members?.length||(eligible&&!g.members.some(id=>eligible.has(id))));
 if(missing)return invalid((missing.name||kind)+' 未关联有效设备');
 return {type,label:kind+(pipes.length>1?'（共用母管）':''),issue:''};
}
// 传统空调读取末端系统已包含的机房。
const terminalCatalog = [
 {id:'a1',name:'末端系统 A-01',hvac:seeds[0].hvac,rooms:['A机房','B机房']},
 {id:'a2',name:'末端系统 A-02',hvac:seeds[0].hvac,rooms:['C机房','D机房']},
 {id:'a3',name:'末端系统 A-03',hvac:seeds[0].hvac,rooms:[]},
 {id:'g11',name:'G11末端',hvac:seeds[2].hvac,rooms:['101机房','102机房','103机房','104机房','105机房']},
 {id:'g12',name:'G12末端',hvac:seeds[2].hvac,rooms:['201机房','202机房']},
 {id:'d1',name:'一期末端系统',hvac:seeds[3].hvac,rooms:['一层机房']}
];
// 第 2 步新增的末端系统随保存创建，保存前只在本页草稿里。
const terminalKey='coldStationTerminals';
function allTerminals(station){
 const saved=read(terminalKey,[]);
 return [...terminalCatalog,...saved,...(station?.newTerminals||[]).filter(t=>!saved.some(x=>x.id===t.id))];
}
function terminals(station){
 return clone(allTerminals(station).filter(t=>!station||t.hvac===station.hvac));
}
// 名称规则与分组名一致：1～50 字，同一暖通空调系统内不重名。
function newTerminal(station,name,names=terminals(station).map(t=>t.name)){
 const text=String(name||'').trim();
 if(!text||[...text].length>50)throw Error('末端系统名称须为 1～50 字');
 if(names.includes(text))throw Error('当前暖通空调系统下已有同名末端系统');
 return {id:'end-'+Date.now().toString(36),name:text,hvac:station.hvac,rooms:[]};
}
function createTerminals(station){
 const used=new Set((station.terminalSupply||[]).map(r=>r.end)),saved=read(terminalKey,[]);
 const add=(station.newTerminals||[]).filter(t=>used.has(t.id)&&!saved.some(x=>x.id===t.id));
 if(add.length)write(terminalKey,[...saved,...clone(add)]);
}
function supplyRows(station){
 const seen=new Set(),known=allTerminals(station);
 const feed=terminalFeed(station);
 return (station?.terminalSupply||[]).map(link=>{
  const t=known.find(t=>t.id===link.end&&t.hvac===station.hvac);
  const invalid=!t?'末端系统已失效':station.systemType!=='water'?'供水冷站类型已改变':seen.has(link.end)?'末端系统重复关联':'';
  seen.add(link.end);
  const issue=invalid||feed.issue||(!t.rooms.length?'暂无关联机房':'');
  return {end:link.end,name:t?.name||link.end,rooms:t?.rooms.slice()||[],source:station.name,feed:feed.label,issue,invalid};
 });
}
function supplyOwners(excludeId){
 const owners=new Map();
 for(const c of listConfigs())if(c.id!==excludeId)for(const row of supplyRows(c)){
  const label=c.name;
  owners.set(row.end, owners.has(row.end)?'供水关系冲突，待核对':label);
 }
 return owners;
}
function supplyError(station){
 const rows=supplyRows(station); if(!rows.length)return '';
 const owners=supplyOwners(station.id);
 for(const row of rows){
  if(row.invalid)return row.name+'：'+row.invalid+'，请先在系统拓扑中核对或解除关联。';
  if(owners.has(row.end))return row.name+' 已由 '+owners.get(row.end)+' 供水，请先核对关联。';
 }
 return '';
}
function saveConfig(snapshot){let s=normalize(snapshot);
 const error=supplyError(s);if(error)throw Error(error);
 createTerminals(s);delete s.newTerminals;delete s.newHvac;s.rev=(getSaved(s.id)?.rev||0)+1;s.savedAt=new Date().toISOString();delete s.baseSnapshot;delete s.baseRev;delete s.schemaVersion;
 const records=read(keys[1],{});records[s.id]=records[s.id]||{};for(const d of s.devices){const value=d.attrs.InputOrOutput==='1'?'1':'0',old=records[s.id][d.id];records[s.id][d.id]=old?.value===value?{...old,name:d.name}:{value,name:d.name,updatedAt:s.savedAt,source:'冷站配置'};}
 const configs=read(keys[0],{});configs[s.id]=s;write(keys[0],configs);write(keys[1],records);return clone(s);
}
// 保存即生效，寻优读取已保存配置。
const OPTIMIZING={A:true,B:true};
function isOptimizing(id){return !!OPTIMIZING[id];}
function saveStep(snapshot,step){const draft=clone(snapshot),current=getEffective(draft.id);
 if(!current&&(draft.baseSnapshot||step!==1))throw Error('冷水系统已删除，请返回列表。');
 if(!draft.baseSnapshot&&(current||(/^N\d+$/.test(draft.id)&&Number(draft.id.slice(1))<=highWater())))throw Error('系统编号已失效，请返回列表重新新建。');
 const changes=draft.baseSnapshot?diff(draft.baseSnapshot,draft):null;
 let merged=current&&changes?applyChanges(current,changes):draft;if(draft.newHvac)merged.newHvac=draft.newHvac;
 // 受影响的设备预测模型由设备、系统、分组属性和分组成员变化触发（投入 / 投出、连线不算）；重新同步更新已有模型，不重训。
 const applied=current?diff(current,merged):[],fresh=current?affectedModels(current,merged,applied):[],prev=current?.affectedModels||[];
 merged.affectedModels=[...prev,...fresh.filter(m=>!prev.some(p=>p.id===m.id&&p.name===m.name))];
 if(fresh.length){merged.modelSyncRequested=false;merged.modelSyncStatus='待同步';}else merged.modelSyncStatus=current?.modelSyncStatus||'无受影响模型';
 delete merged.progress;delete merged.validationStale;
 return saveConfig(merged);}
function deletionRefs(id){
 return ({A:['仿真模型「A路冷站仿真模型」','安全边界「A路冷站安全边界」','柔性寻优策略'],B:['仿真模型「B路风冷仿真模型」'],C:['能源拓扑「3#数据中心」'],D:['混合拓扑演示模型（原型示例）']})[id]||[];
}
function removeConfig(id){if(deletionRefs(id).length||!getSaved(id))return false;const configs=read(keys[0],{});write('coldStationLastNumber',highWater());delete configs[id];write(keys[0],configs);const records=read(keys[1],{});delete records[id];write(keys[1],records);return true;}
// 删除后不复用系统编号。打开未保存的新建页不会写入任何配置。
function highWater(){
 return Object.keys(read(keys[0],{})).reduce((n,k)=>/^N\d+$/.test(k)?Math.max(n,Number(k.slice(1))):n,Number(read('coldStationLastNumber',0))||0);
}
function nextId(){return 'N'+(highWater()+1);}
function inServiceRecords(id){return read(keys[1],{})[id]||{};}
function createDraft(id){const effective=getEffective(id);if(effective)return {...effective,baseRev:effective.rev||0,baseSnapshot:clone(effective)};const s={id:id||nextId(),name:'',hvac:'',systemType:'water',includes:['板换','二次泵','蓄冷罐'],units:6,attributes:valuesFor('水冷冷水系统'),devices:null,baseRev:0,baseSnapshot:null};return s;}
function setInService(id,devId,value,source){if(!['0','1'].includes(value))throw Error('请选择投入或投出');const s=getEffective(id),device=s?.devices.find(d=>d.id===devId);if(!device)return false;const records=read(keys[1],{});records[id]=records[id]||{};records[id][devId]={value,name:device.name,updatedAt:new Date().toISOString(),source};write(keys[1],records);
 device.attrs.InputOrOutput=value;const configs=read(keys[0],{});s.rev=(getSaved(id)?.rev||0)+1;s.savedAt=records[id][devId].updatedAt;configs[id]=normalize(s);write(keys[0],configs);return true;
}
function inServiceMap(id){return Object.fromEntries((getEffective(id)?.devices||[]).map(d=>[d.id,getInService(id,d.id)]));}
function isUnitInService(s,g){return (g.members||[]).some(id=>s.devices.some(d=>d.id===id&&String(d.attrs?.InputOrOutput??'0')==='0'));}
const empty=v=>v==null||v===''||(Array.isArray(v)&&!v.length);
function summarize(input){const s=typeof input==='string'?getEffective(input):clone(input);if(!s)return null;const gs=s.topology?.groups||[],rels=s.topology?.relations||[],ds=s.devices||[];
 const active=g=>g&&(g.members||[]).some(id=>ds.some(d=>d.id===id&&d.attrs?.InputOrOutput!=='1'));
 const missing=(model,attrs,d)=> (d?attrDefs(d):DEFS[model]||[]).filter(p=>p.required&&!(s.systemType==='air'&&p.id==='cool_pressure_diff')&&empty(attrs?.[p.id])).map(p=>p.name);
 const units=gs.filter(g=>g.type==='unit'&&isUnitInService(s,g));
 return {systemType:s.systemType,includes:clone(s.includes),missingRequired:missing('水冷冷水系统',s.attributes),devices:ds.map(d=>({id:d.id,name:d.name,kind:d.kind,group:gs.filter(g=>g.members.includes(d.id)).map(g=>g.name).join('、'),inService:d.attrs?.InputOrOutput!=='1',missingRequired:missing(d.model,d.attrs,d)})),groups:gs.map(g=>({id:g.id,name:g.name,type:g.type,members:clone(g.members),missingRequired:missing(GROUP_MODELS[g.type],g.attrs)})),unitsWithoutFreeze:units.filter(g=>!rels.some(r=>r.key==='freeze'&&r.to.includes(g.id)&&active(gs.find(x=>x.id===r.from)))).map(g=>g.name),unitsWithoutCool:s.systemType==='air'?[]:units.filter(g=>!rels.some(r=>r.key==='cool'&&r.from===g.id&&r.to.some(id=>{const cg=gs.find(x=>x.id===id);return active(cg)&&rels.some(t=>t.key==='tower'&&t.from===id&&t.to.some(tid=>active(gs.find(x=>x.id===tid))));}))).map(g=>g.name),ungroupedDevices:ds.filter(d=>d.group!=='GC'&&!gs.some(g=>g.members.includes(d.id))).map(d=>d.name),emptyGroups:gs.filter(g=>!g.members.length).map(g=>g.name)};
}
// 精确修改清单：仅包含业务字段，忽略展开状态、旧的 initial/originalAttrs 和自动标记。
function diff(base,current){base=base||{attributes:{},devices:[],topology:{groups:[],relations:[]}};const out=[],same=(a,b)=>JSON.stringify(a??null)===JSON.stringify(b??null),push=(kind,path,object,before,value,extra={})=>{if(!same(before,value))out.push({kind,path,object,before:clone(before),value:clone(value),...extra});};
 push('新增末端系统',['newTerminals'],current.name||'冷水系统',base.newTerminals||[],current.newTerminals||[]);
 push('末端供水关系',['terminalSupply'],current.name||'冷水系统',base.terminalSupply||[],current.terminalSupply||[]);
 for(const key of ['name','hvac','systemType','includes'])push(key==='name'?'系统名称':'系统信息',[key],current.name||'冷水系统',base[key],current[key]);
 for(const key of new Set([...Object.keys(base.attributes||{}),...Object.keys(current.attributes||{})]))push('系统属性',['attributes',key],current.name,base.attributes?.[key],current.attributes?.[key],{attribute:key,label:DEFS['水冷冷水系统'].find(p=>p.id===key)?.name||key});
 for(const id of new Set([...(base.devices||[]).map(d=>d.id),...(current.devices||[]).map(d=>d.id)])){const old=base.devices?.find(d=>d.id===id),d=current.devices?.find(d=>d.id===id);if(!old||!d)push(d?'关联设备':'解除设备关联',['devices',id],d?.name||old.name,old,d,{deviceId:id});else for(const key of new Set([...Object.keys(old.attrs||{}),...Object.keys(d.attrs||{})]))push(key==='InputOrOutput'?'投入 / 投出':'设备属性',['devices',id,'attrs',key],d.name,old.attrs?.[key],d.attrs?.[key],{deviceId:id,attribute:key,label:DEFS[d.model]?.find(p=>p.id===key)?.name||key});}
 for(const id of new Set([...(base.topology?.groups||[]).map(g=>g.id),...(current.topology?.groups||[]).map(g=>g.id)])){const old=base.topology?.groups.find(g=>g.id===id),g=current.topology?.groups.find(g=>g.id===id);if(!old||!g)push('分组',['topology','groups',id],g?.name||old.name,old,g,{groupId:id});else{for(const key of ['name','members'])push(key==='members'?'分组成员':'分组名称',['topology','groups',id,key],g.name,old[key],g[key],{groupId:id});for(const key of new Set([...Object.keys(old.attrs||{}),...Object.keys(g.attrs||{})])){if(DEFS[GROUP_MODELS[g.type]]?.find(p=>p.id===key)?.readonly)continue;push('分组属性',['topology','groups',id,'attrs',key],g.name,old.attrs?.[key],g.attrs?.[key],{groupId:id,attribute:key,label:DEFS[GROUP_MODELS[g.type]]?.find(p=>p.id===key)?.name||key});}}}
 for(const id of new Set([...(base.topology?.relations||[]).map(r=>r.key+'|'+r.from),...(current.topology?.relations||[]).map(r=>r.key+'|'+r.from)])){const old=base.topology?.relations.find(r=>r.key+'|'+r.from===id),r=current.topology?.relations.find(r=>r.key+'|'+r.from===id);push('供水关系',['topology','relations',id],current.topology?.groups.find(g=>g.id===(r||old).from)?.name||base.topology?.groups.find(g=>g.id===old?.from)?.name,old?{key:old.key,from:old.from,to:[...old.to].sort()}:undefined,r?{key:r.key,from:r.from,to:[...r.to].sort()}:undefined,{groupId:(r||old).from});}return out;
}
function applyChanges(snapshot,changes){const out=clone(snapshot);for(const c of changes){let target=out;for(let i=0;i<c.path.length-1;i++){const part=c.path[i];if(Array.isArray(target))target=target.find(x=>(x.id||x.key+'|'+x.from)===part);else target=target[part]??=(c.path[i+1]==='groups'||c.path[i+1]==='relations'?{}:{});if(!target)break;}if(!target)continue;const key=c.path.at(-1);if(Array.isArray(target)){const i=target.findIndex(x=>(x.id||x.key+'|'+x.from)===key);if(c.value===undefined){if(i>=0)target.splice(i,1);}else if(i>=0)target[i]=clone(c.value);else target.push(clone(c.value));}else if(c.value===undefined)delete target[key];else target[key]=clone(c.value);}return out;}
const closedTower=d=>d?.kind==='ct'&&String(d.attrs?.towerType??'')==='1';
// 按冷站名称列出投入的闭式塔。没有喷淋泵的塔额定功率填 0，始终为干式。
function closedTowersOf(name){
 const cfg=listConfigs().find(x=>x.name===name),s=cfg&&getEffective(cfg.id),lines=(s?.topology?.groups||[]).filter(g=>g.type==='tower');
 return (s?.devices||[]).filter(d=>closedTower(d)&&!d.output).map(d=>{const w=String(d.attrs.sprayPumpRatedPower??'').trim(),line=Math.max(0,lines.findIndex(g=>g.members.includes(d.id)));return {no:Number(d.id.replace(/\D/g,'')),pump:w===''||Number(w)>0,line:line+1,lineName:lines[line]?.name||'并联冷却塔管路'+(line+1)};});
}
// 设备实际适用的属性。喷淋泵额定功率只在塔型为闭式时出现，闭式塔的额定功率只填风机。
const attrDefs=(d,defs=DEFS)=>(defs[d.model]||[]).filter(p=>!p.closedOnly||closedTower(d)).map(p=>p.id==='ratedPower'&&closedTower(d)?{...p,tag:'只填风机'}:p);
function affectedModels(base,current,changes){const out=[],add=(id,name)=>{if(!out.some(m=>m.name===name))out.push({id,name});};
 const ds=[...(current.devices||[]),...(base?.devices||[])],groupsOf=s=>s?.topology?.groups||[],gs=[...groupsOf(current),...groupsOf(base)];
 const unit=g=>{add(g.id,g.name+' · 冷冻侧压差预测');if(current.systemType!=='air')add(g.id,g.name+' · 冷却侧压差预测');},system=()=>add(current.id,current.name+' · 冷冻侧压差预测');
 const pipe=g=>{if(g.type==='unit')unit(g);else if(g.type==='tower')add(g.id,g.name+' · 进出塔压差预测');else if(g.type==='second')add(g.id,g.name+' · 主管压差预测');else if(g.type==='freeze')system();};
 const UNIT_ATTRS=['RatedColdFlow','RatedCoolFlow','ratedColdPressurediff','ratedCoolPressurediff','RatedColdPresseurediff','RatedCoolPresseurediff'];
 const MODELS={ch:['功率预测','负载率预测'],hx:['换热温差预测'],fp:['流量预测','功率预测'],cp:['流量预测','功率预测'],sp:['流量预测','功率预测'],ct:['逼近度预测','功率预测']};
 for(const c of changes){
  if(c.kind==='设备属性'){const d=ds.find(d=>d.id===c.deviceId);if(!d||!MODELS[d.kind])continue;const old=base?.devices?.find(x=>x.id===d.id);
   // 塔型留空按开式，留空与开式之间改动不影响模型。
   if(c.attribute==='towerType'&&old&&closedTower(old)===closedTower(d))continue;
   MODELS[d.kind].filter(n=>c.attribute!=='sprayPumpRatedPower'||n==='功率预测').forEach(n=>add(d.id,d.name+' · '+(closedTower(d)?'闭式塔'+n:n)));
   const g=groupsOf(current).find(g=>g.members.includes(d.id));if(g&&((['ch','hx'].includes(d.kind)&&UNIT_ATTRS.includes(c.attribute))||(['fp','ct','sp'].includes(d.kind)&&c.attribute==='flow')))pipe(g);}
  else if(c.kind==='系统属性'&&c.attribute==='end_diff')system();
  else if(c.kind==='分组属性'&&['ratedTowerGroupPressureDrop','ratedSecPumpGroupPressureDrop'].includes(c.attribute)){const g=gs.find(g=>g.id===c.groupId);if(g)pipe(g);}
  else if(c.kind==='分组成员'||c.kind==='分组'){const g=groupsOf(current).find(g=>g.id===c.groupId);if(g&&groupsOf(base).some(x=>x.id===g.id))pipe(g);
   // 原来在别的管路、现在换到本管路的水泵：功率模型的输入来源变了
   if(g&&['freeze','cool','second'].includes(g.type))for(const id of g.members){const old=groupsOf(base).find(x=>x.members.includes(id)),d=ds.find(d=>d.id===id);if(old&&old.id!==g.id&&d)add(d.id,d.name+' · 功率预测');}
   if(c.kind==='分组'&&(g||gs.find(x=>x.id===c.groupId))?.type==='freeze')system();}
 }
 // 冷冻水泵只在管路之间移动、系统内台数不变时，冷水系统冷冻侧压差不受影响
 const pumps=s=>groupsOf(s).filter(g=>g.type==='freeze').flatMap(g=>g.members).sort().join(',');
 const flowTouched=changes.some(c=>(c.kind==='系统属性'&&c.attribute==='end_diff')||(c.kind==='设备属性'&&c.attribute==='flow'&&ds.find(d=>d.id===c.deviceId)?.kind==='fp'));
 return !flowTouched&&pumps(base)===pumps(current)?out.filter(m=>m.id!==current.id):out;}
function markModelSync(id,sync){const configs=read(keys[0],{}),s=configs[id];if(!s)return;s.modelSyncRequested=sync;s.modelSyncStatus=sync?'已发起重新同步':s.affectedModels?.length?'待同步':'无受影响模型';write(keys[0],configs);}
function safeBack(value){if(!value||!/^[^?#/\\:]+\.html(?:[?#].*)?$/.test(value)||/[\u0000-\u001f]/.test(value))return '';try{const u=new URL(value,'https://cold.invalid/');return u.origin==='https://cold.invalid'&&u.pathname.split('/').length===2?value:'';}catch{return '';}}
function backLabel(back){const f=decodeURIComponent(String(back||'').split(/[?#]/)[0]);const map={'冷站配置-配置校验.html':'返回配置校验','冷站配置-测点表达式.html':'返回测点表达式','机理模型训练.html':'返回设备预测模型','创建-编辑模型.html':'返回设备预测模型','创建仿真模型.html':'返回创建仿真模型','系统仿真建模.html':'返回系统仿真建模','安全边界-创建.html':'返回安全边界','安全边界-编辑.html':'返回安全边界','冷站柔性调优.html':'返回冷站柔性调优','冷站全局寻优.html':'返回冷站全局寻优','冷站长周期寻优.html':'返回冷站长周期寻优'};return (map[f]||'返回来源页')+' →';}
// 导出为 KE 原始图谱（与 KE xtwin 图谱同结构：collections / includedDevices / topologyEdges），供 3D 预览使用。
// 内部 cool、tower 关系按「制冷单元 → 冷却水泵管路 → 冷却塔管路」存放；导出时按 KE 供水方向反转：
// CoolPumpPipeline::supplyWater 冷却水泵管路 → 制冷单元，CoolTowerPipeline::supplyWater 冷却塔管路 → 冷却水泵管路。
const KE_ROOT_MODEL='dtdl:collection:waterCoolSystem';
const KE_GROUP_MODEL={unit:'dtdl:collection:ChillerUnit',freeze:'dtdl:collection:FreezePumpPipeline',cool:'dtdl:collection:CoolPumpPipeline',tower:'dtdl:collection:CoolTowerPipeline',second:'dtdl:collection:SecondPumpPipeline',tank:'dtdl:collection:ColdStorageTankGroup'};
const KE_DEVICE_MODEL={hx:'dtdl:asset:HeatExchanger',fp:'dtdl:asset:ChilledWaterPump',cp:'dtdl:asset:CoolingWaterPump',sp:'dtdl:asset:SecondaryPump',ct:'dtdl:asset:CoolingTower',tk:'dtdl:asset:ColdStorageTank',gc:'dtdl:asset:BAControlSystem'};
function toKeRawGraph(input){
 const s=typeof input==='string'?getEffective(input):clone(input);if(!s)return null;
 const gs=(s.topology?.groups||[]).filter(g=>KE_GROUP_MODEL[g.type]),ds=s.devices||[],rels=s.topology?.relations||[];
 const collections=[],includedDevices=[],topologyEdges=[],idMap={};let seq=0;
 const node=(key,model,displayName,parent,depth,edgeKind,properties)=>{const n={id:String(900001+seq++),model,name:'cfg_'+key,displayName,parentId:parent?parent.id:null,depth,edgeKind,properties:{displayName,...properties}};idMap[n.id]=key;return n;};
 const edge=(kind,a,b)=>topologyEdges.push({id:String(topologyEdges.length+1),kind,source:Number(a.id),target:Number(b.id),sourceModel:a.model,targetModel:b.model,sourceName:a.name,targetName:b.name,sourceDisplayName:a.displayName,targetDisplayName:b.displayName});
 const rootProps={};for(const [k,v] of Object.entries(s.attributes||{}))rootProps[KE_ROOT_MODEL+'::'+k]=Array.isArray(v)?v.join(','):v;
 const root=node('root',KE_ROOT_MODEL,s.name||'冷水系统',null,0,null,rootProps);collections.push(root);
 const byGroup={};
 for(const g of gs){const model=KE_GROUP_MODEL[g.type],props={};for(const [k,v] of Object.entries(g.attrs||{})){let value=v;if(k==='connection_method')value=/串/.test(String(v))?'0':/并/.test(String(v))?'1':String(v);props[model+'::'+k]=value;if(g.type==='tank')props[k]=value;}
  const n=node(g.id,model,g.name,root,1,'core:Collection::hasPart',props);collections.push(n);byGroup[g.id]=n;edge('core:Collection::hasPart',root,n);}
 ds.forEach((d,i)=>{const parentGroup=gs.find(g=>(g.members||[]).includes(d.id)),parent=parentGroup?byGroup[parentGroup.id]:root;
  const model=d.kind==='ch'?(s.systemType==='air'?'dtdl:asset:AirCooledChillerUnit':'dtdl:asset:WaterCooledChillerUnit'):KE_DEVICE_MODEL[d.kind];if(!model)return;
  const n=node(d.id,model,d.name,parent,99,'core:Collection::includes',{'dtdl:asset:HVACEquipment::InputOrOutput':String(d.attrs?.InputOrOutput??'0'),'core:Asset::sortNumber':i+1});includedDevices.push(n);edge('core:Collection::includes',parent,n);});
 const kind={freeze:'dtdl:collection:FreezePumpPipeline::supplyWater',cool:'dtdl:collection:CoolPumpPipeline::supplyWater',tower:'dtdl:collection:CoolTowerPipeline::supplyWater'};
 for(const r of rels){if(!kind[r.key])continue;const from=byGroup[r.from];if(!from)continue;for(const id of r.to||[]){const to=byGroup[id];if(!to)continue;if(r.key==='freeze')edge(kind.freeze,from,to);else edge(kind[r.key],to,from);}}
 for(const g of gs.filter(g=>g.type==='second'))for(const t of gs.filter(t=>t.type==='freeze'))edge('dtdl:collection:SecondPumpPipeline::supplyWater',byGroup[g.id],byGroup[t.id]);
 return {graph:{rootId:root.id,collections,includedDevices,topologyEdges},summary:{generatedAt:new Date().toISOString(),station:{name:root.name,displayName:root.displayName,logicalDeviceId:root.id,model:KE_ROOT_MODEL}},idMap};
}
function freeze(v){if(v&&typeof v==='object'){Object.values(v).forEach(freeze);Object.freeze(v);}return v;}
freeze(DEFS);
global.ColdStationStore=Object.freeze({closedTower,closedTowersOf,attrDefs,terminalFeed,terminals,newTerminal,supplyRows,supplyOwners,supplyError,getEffective,getSaved,listConfigs,saveConfig,removeConfig,deletionRefs,nextId,inServiceRecords,getInService,setInService,inServiceMap,isUnitInService,summarize,DEFS,valuesFor,deviceGroups,makeDevice,createDraft,createTopology,groupDefs,diff,applyChanges,affectedModels,markModelSync,safeBack,backLabel,toKeRawGraph,hvacTree,projectOf,positionOf,saveStep,isOptimizing});
})(window);
