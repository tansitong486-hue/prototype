/* 机房配置与寻优的本地预览共用这份布局。X 为横向，Z 为纵向，Y 为离地高度。 */
window.RoomLayout=(()=>{
'use strict';
const profiles=[
 ['1F-101','混装 · 沿墙柜机','混装','cab','节能调优'],
 ['1F-102','混装 · 安全恢复','混装','cab','安全恢复'],
 ['2F-201','冷冻水 · 地板下送风','冷冻水','floor','节能调优'],
 ['2F-202','风冷 DX · 上送风','风冷','upper','节能调优'],
 ['2F-203','微模块 · 列间空调','混装','row','节能调优'],
 ['3F-301','弥漫送风 · 无封闭','风冷','open','节能调优'],
 ['3F-302','行末空调 · 异常演示','冷冻水','end','部分恢复'],
 ['3F-303','吊顶空调 · 布局示意','冷冻水','ceiling','只读展示'],
 ['3F-304','风墙 / AHU · 布局示意','其他','wall','只读展示'],
 ...[103,104,105,106,107,108].map(n=>['1F-'+n,n===105?'封闭热通道 · 沿墙柜机':'混装 · 沿墙柜机','混装','cab','节能调优']),
 ['3F-305','封闭热通道 · 间接蒸发冷却 AHU','AHU','ahu','节能调优']
];
// 1F-105 为封闭热通道样例，与前九间一样有采样。
// 3F-305 为间接蒸发冷却 AHU 样例，也是封闭热通道。
const hotSample=11,ahuSample=15,sampled=i=>i<9||i===hotSample||i===ahuSample,builtin=i=>i<12||i===ahuSample;
const isAHU=a=>a?.form==='ahu';
// AHU 演示读数。mode 运行模式，auth 控制权，ctl 控制类型，dt/real 温差设定和实际温差，inner/outer 内外风机转速，low/cap 内风机下限和外风机上限。
const ahuModes=['关闭','干','湿','干+补冷','湿+补冷','直通风','仅补冷'],ahuAuth=['本系统','机组群控','第三方 AI','无法识别'],ahuControl=['回风','送风','冷通道','热通道'];
const ahuState=k=>({mode:k===7?0:1,auth:0,ctl:1,dt:[10,10,14,10,10,10,11,10][k],real:[10,10.1,9.6,9.9,10,8.7,10.9,null][k],inner:[53,52,45,54,52,58,50,0][k],outer:[68,66,62,70,69,85,64,0][k],low:45,cap:[90,90,90,90,90,85,90,90][k],stable:k!==4});
// 可写点。内部代码只用于原型，id 为信创 CoolingAHU 的测点 ID。
const ahuWrites=[['ahu_temp','温度设定','4_237_0 / 4_244_0'],['ahu_dt','送回风温差设定','4_97_0'],['4_91_0','内风机转速下限设定','4_248_0 / 4_239_0'],['ahu_cap','外风机转速上限设定','4_246_0'],['3_48_0','开关机','3_95_0']].map(([code,label,id])=>({code,label,id}));
const ahuPointIds={'1_3152_0':'1_2048_0','1_2987_0':'1_35_0',ahu_rh:'1_2676_0',ahu_outer:'1_1017_3',ahu_mode:'2_1165_0 / 2_1167_0 / 2_1166_0',ahu_ctl:'2_984_0 / 2_941_0 / 2_942_0 / 2_943_0',ahu_auth:'2_980_0 / 2_1050_0 / 2_1051_0',...Object.fromEntries(ahuWrites.map(p=>[p.code,p.id]))};
const ahuPointId=(a,code)=>code==='ahu_temp'?(a.supply?'4_244_0':'4_237_0'):ahuPointIds[code]||code;
// 控制档位按已绑写点得出，不需要选择。
function ahuTier(a){
 const has=c=>(a.writes||[]).includes(c),params=ahuWrites.slice(0,4),bound=params.filter(p=>has(p.code)),missing=ahuWrites.filter(p=>!has(p.code)).map(p=>p.label);
 const name=!bound.length?'仅建议':bound.length===4?'完整档':bound.length===1&&has('ahu_temp')?'基础档':'部分参数';
 return {name,missing}
}
// 设备型号档案，选后带出额定参数。
const ahuCatalog={'1':{name:'AHU-220',refrigerating_capacity:'220',air_volume:'50000',ratedPower:'45'},'2':{name:'AHU-300',refrigerating_capacity:'300',air_volume:'68000',ratedPower:'60'}};
const ahuTemp=n=>n>18?+(32.6+((n-19)*5%12)*.2).toFixed(1):+(23.4+(n*5%9)*.2).toFixed(1);
const liveRefs=[[0],[0,1],[1],[1],[1,2],[2],[3],[3,4],[4],[4,5],[5],[5]];
const acPos=[2,4.5,7.5,10.5,13.5,16.5];
const laneKeys=['G-H','I-J','K-L','A-B','C-D','E-F'],areaKeys=['西北','西中','西南','东北','东中','东南'];
// home 为样例布局的原通道序号，新增通道为 -1，名称自定。
const homeName=(l,open)=>l.home>=0?(open?areaKeys:laneKeys)[l.home]:'';
const pointName=n=>strPoint(n);
function buildRoom(index){
 const [area,desc,mix,form,example]=profiles[index],open=form==='open',rackForm=form==='row'||form==='end',monitor=['wall','ceiling'].includes(form),ahu=form==='ahu';
 const units=Array.from({length:form==='wall'?4:ahu?8:open?6:12},(_,k)=>{
  const id=k+1,air=mix==='风冷'||(mix==='混装'&&id>8),supply=ahu||![3,7,9,10,11,12].includes(id);
  const side=open?k>=3:k>=6,lane=Math.floor(k/2);
  let x=side?24:0,z=acPos[k%6],y=0,dx=.51,dz=1.17,h=2.67;
  let links=liveRefs[k].slice();
  if(open){z=3.1+k%3*6.1;links=[(side?3:0)+k%3];dx=.39;dz=.64;h=2.02}
  if(rackForm){x=(side?18.5:6.5)+(form==='end'?(side?4.55:-4.55):k%2?1.2:-1.2);dx=.37;dz=.55;h=1.91;links=[lane]}
  if(form==='ceiling'){x=side?18.5:6.5;y=3.1;dx=1.5;dz=.65;h=.46;links=[lane]}
  if(form==='wall'){x=k<2?0:24;z=k%2?13.5:5;dx=.85;dz=3.45;h=3.15;links=k<2?(k%2?[1,2]:[0,1]):(k%2?[4,5]:[3,4])}
  if(ahu){x=k<4?0:24;z=2.1+k%4*4.75;dx=.85;dz=1.95;h=3;links=[[0],[0,1],[1,2],[2],[3],[3,4],[4,5],[5]][k]}
  const temp=ahu?[23,23,23,22.5,23,23,23.5,23][k]:[20,19.5,28,20,21,20,26.5,18.5,21,22,21,20][k];
  return {id,key:area+'/'+(form==='wall'||ahu?'AHU':'AC')+id,name:(form==='wall'||ahu?'AHU':'AC')+id,x,y,z,dx,dz,h,form,air,supply,temp,lanes:links,
    fault:sampled(index)?0:null,on:ahu?id!==8:index===1||index===6?![1,12].includes(id):id!==7,included:index!==0||id!==3,
    fan:ahu?null:[85,85,80,85,80,85,90,85,100,100,100,100][k],valve:air||ahu?null:[80,75,80,80,85,70,80,80,80,80,75,80][k],
    writable:monitor?[]:ahu?[4,0,6,7,8]:[4,supply?0:1,...(id===7?[]:[2]),...(air?[]:[3])],low:!ahu&&[4,12].includes(id),changes:[],ahu:ahu?ahuState(k):null}
 });
 const io=Object.fromEntries(units.map(a=>[a.name,a.included]));
 for(let i=1;i<=(open?18:42);i++)io[pointName(i)]=true;
 return {index,area,form,desc,mix,example,open,monitor,rackForm,units,io,initialIO:{...io},sample:'13:26:16',clock:806*60+16,rev:0};
}

const round=n=>Math.round(n*100)/100, key=i=>'xb.room.layout.preview.v1.'+profiles[i][0];
const bounds={left:-1.6,right:25.6,top:-.45,bottom:18.95};
// 可布置范围上限（原型演示范围）。房间大小由 fitRoom 按已布置对象算出，不需要填写。
const reach={width:60,depth:45},roomMargin=1;
const extent=d=>({...bounds,right:round(bounds.left+d.width),bottom:round(bounds.top+d.depth)});
const title=(a)=>({cab:'沿墙柜机',upper:'上送风柜机',floor:'地板下送风',row:'列间空调',end:'行末空调',open:'弥漫送风',ceiling:'吊顶空调',wall:'风墙 / AHU',ahu:'间接蒸发冷却 AHU'})[a.form];
const basis=i=>{const site=buildRoom(i);return site.open?areaKeys:laneKeys};
const MODEL_SCHEMA = {
        'dtdl:asset:AirCooledPAC': {
          name: '风冷型精密空调',
          chain: ['资产', '末端空调', '风冷型精密空调'],
          props: [
            { id: 'controlMode', label: '控制方式', type: 'enum', required: true, options: { '0': '回风温控', '1': '送风温控' } },
            { id: 'air_volume', label: '风量', type: 'number', unit: 'm³/h', required: true },
            { id: 'refrigerating_capacity', label: '额定制冷量', type: 'number', unit: 'kW', required: true },
            { id: 'ratedPower', label: '额定功率', type: 'number', unit: 'kW', required: true },
            { id: 'regulationType', label: '压缩机调节方式', type: 'enum', required: true, options: { '0': '定频启停', '1': '数码涡旋', '2': '变频' } },
            { id: 'compressors_num', label: '压缩机数量', type: 'number', unit: '台', required: true, integer: true, range: [1, 6] },
            { id: 'cop', label: '制冷系数', type: 'number', required: true }
          ]
        },
        'dtdl:asset:ChilledWaterPAC': {
          name: '冷冻水型精密空调',
          chain: ['资产', '末端空调', '冷冻水型精密空调'],
          props: [
            { id: 'controlMode', label: '控制方式', type: 'enum', required: true, options: { '0': '回风温控', '1': '送风温控' } },
            { id: 'air_volume', label: '风量', type: 'number', unit: 'm³/h', required: true },
            { id: 'refrigerating_capacity', label: '额定制冷量', type: 'number', unit: 'kW', required: true },
            { id: 'ratedPower', label: '额定功率', type: 'number', unit: 'kW', required: true },
            { id: 'designWaterInTemp', label: '设计进水温度', type: 'number', unit: '℃', required: true, range: [5, 20] },
            { id: 'designWaterDeltaT', label: '设计进出水温差', type: 'number', unit: '℃', required: false, defaultValue: 5, range: [3, 10] },
            { id: 'designAirInTemp', label: '设计进风温度', type: 'number', unit: '℃', required: true, range: [18, 35] },
            { id: 'designAirInRH', label: '设计进风相对湿度', type: 'number', unit: '%RH', required: false, defaultValue: 50, range: [20, 80] },
            { id: 'designAirOutTemp', label: '设计出风温度', type: 'number', unit: '℃', required: true, range: [8, 25] }
          ]
        }
      };
MODEL_SCHEMA.ahu={
 name:'间接蒸发冷却 AHU',chain:['资产','末端空调','间接蒸发冷却 AHU'],
 props:[
  {id:'deviceModel',label:'设备型号',type:'enum',required:false,options:Object.fromEntries(Object.entries(ahuCatalog).map(([k,m])=>[k,m.name]))},
  {id:'refrigerating_capacity',label:'额定制冷量',type:'number',unit:'kW',required:true},
  {id:'air_volume',label:'额定风量',type:'number',unit:'m³/h',required:true},
  {id:'ratedPower',label:'额定功率',type:'number',unit:'kW',required:true}
 ]
};
const model=a=>a.form==='wall'?null:isAHU(a)?MODEL_SCHEMA.ahu:MODEL_SCHEMA[a.air?'dtdl:asset:AirCooledPAC':'dtdl:asset:ChilledWaterPAC'];
const typeFields=a=>model(a)?.props||[];
const clean=(s,max=48)=>String(s??'').replace(/[<>&"'`\\\u0000-\u001f]/g,'').slice(0,max).trim();
function roomIndex(raw){
 if(raw==null)return 0; // 未指定机房时才默认首个示例
 const value=String(raw).trim();
 if(/^\d{1,2}$/.test(value))return profiles[+value]?+value:-1; // 旧版布局序号
 return profiles.findIndex(([area])=>area===value||area.split('-')[1]===value)
}
const strPoint=n=>n>=2000?'h'+(n-2000+24):n>=1000?'c'+(n-1000+18):n>18?'h'+(n-18):'c'+n;
const idFor=(type,o)=>type==='a'?o.name:type==='p'?pointName(o.n):o.name;
const displayName=(type,o)=>o.alias&&o.alias!==idFor(type,o)?o.alias+' · '+idFor(type,o):idFor(type,o);
function propError(p,value){
 const v=String(value??'').trim();
 if(!v)return p.required?'未填写':'';
 if(p.type==='enum')return Object.hasOwn(p.options,v)?'':'选项无效';
 if(!Number.isFinite(Number(v)))return '请输入数字';
 if(p.integer&&!Number.isInteger(Number(v)))return '请输入整数';
 if(p.range)return +v<p.range[0]||+v>p.range[1]?`范围 ${p.range[0]}～${p.range[1]}`:'';
 return +v>0?'':'须大于 0'
}
function defaultFields(a,blank=false){
 if(isAHU(a)){const m=ahuCatalog['1'];return Object.fromEntries(typeFields(a).map(p=>[p.id,blank?'':p.id==='deviceModel'?'1':m[p.id]]))}
 const m=String(+a.supply);
 const values={controlMode:m,air_volume:a.air?'12000':'21000',refrigerating_capacity:a.air?'45':'80',ratedPower:a.air?'14.5':'6.5',regulationType:'2',compressors_num:'2',cop:'3.1',designWaterInTemp:'12',designWaterDeltaT:'5',designAirInTemp:'30',designAirInRH:'50',designAirOutTemp:'19'};
 return Object.fromEntries(typeFields(a).map(p=>[p.id,blank?String(p.defaultValue??''):values[p.id]]))
}
function applyControl(a){
 if(isAHU(a)){
  const w=a.writes||[],code={'3_48_0':4,ahu_temp:a.supply?0:1,ahu_dt:6,'4_91_0':7,ahu_cap:8};
  a.writable=Object.keys(code).filter(k=>w.includes(k)).map(k=>code[k]);return a
 }
 const mode=a.attrs?.controlMode;
 a.supply=mode==='1';const bound=a.writes||[];
 a.writable=[4,...(mode==='1'&&bound.includes('4_27_0')?[0]:mode==='0'&&bound.includes('4_25_0')?[1]:[]),...(bound.includes('4_90_0')?[2]:[]),...(!a.air&&bound.includes('3_2001_0')?[3]:[])];
 return a
}
function unit(i,id,air,form){
 const f={cab:0,floor:2,upper:3,row:4,end:6,ceiling:7,wall:8,open:5,ahu:ahuSample};
 const m=Object.hasOwn(f,form)?form:'cab';
 const a=buildRoom(f[m]).units[0];
 const n=(m==='wall'||m==='ahu'?'AHU':'AC')+id;
 const added={...a,id,air:!!air,on:false,form:m,included:true,name:n,key:profiles[i][0]+'/'+n,turn:0,x:12,z:2,temp:null,fan:null,valve:null,changes:[],lanes:[],feed:[],back:[],writes:[],alias:'',fresh:true,ahu:null};
 added.attrs=defaultFields(added,true);return applyControl(added)
}
const multiSide=d=>d.open?'':d.hotMode?'h':'c',sideOf=p=>p.hot?'h':'c',cabSide=d=>d.hotMode?'h':'c';
const laneGroupName=(name,side)=>name+' · '+(side==='h'?'热通道':'冷通道');
function initGroups(d){
 d.groups=[];
 for(const side of d.open?['c']:['c','h']){
  const multi=multiSide(d)===side;
  for(let n=0;n<(multi?d.lanes.length:1);n++)d.groups.push({id:side+n,side,lane:n,name:(multi?laneGroupName(d.lanes[n].name,side):(side==='h'?'热通道':'冷通道')+(d.open?'分组':''))})
 }
 for(const p of d.pts)p.gid=sideOf(p)+(multiSide(d)===sideOf(p)?p.lane:0);
 for(const r of d.cabs)r.gid=cabSide(d)+(d.open?0:r.lane)
}
function initData(d){
 d.extra=['新风机 1','新风机 2','加除湿器'].map((name,id)=>({id:id+1,name,show:false,x:12,z:[3.25,9,15][id],dx:.51,dz:.86,h:1.86}));
 d.settings={terminal:d.i===2||d.i===3?'g12':d.i>4&&d.i<9?'d1':'g11',it:'2000',cooling:'1100',cold:'27',hot:'37',humidHi:'75',humidLo:'30',idle:'2'};
 if(d.i===ahuSample)Object.assign(d.settings,{terminal:'d1',it:'1000',cooling:'1760'});
 d.stock=[];d.cabs=[];
 for(const a of d.units){
  a.attrs=defaultFields(a);a.alias='';a.writes=d.monitor?[]:isAHU(a)?ahuWrites.map(p=>p.code):[a.supply?'4_27_0':'4_25_0',...(a.writable.includes(2)?['4_90_0']:[]),...(a.writable.includes(3)?['3_2001_0']:[])];
 }
 for(const p of d.pts){p.alias='';p.limit='';p.included=true}
 for(const l of d.lanes){
  for(const b of cabinets(l,d.units)){
   const id=l.id*100+b.side*30+b.num;
   const name=laneKeys[l.id].split('-')[b.side]+String(b.num).padStart(2,'0');
   d.cabs.push({id,lane:l.id,side:b.side,num:b.num,name,alias:'',u:42,kw:6})
  }
 }
 initGroups(d);
 const records=[['a','备用冷冻水空调',0],['a','备用风冷空调',1],['a','扩容空调',d.i===3?1:0],['p','备用冷侧温湿度仪表',0],['p','新增冷侧温湿度仪表',0],['p','备用热侧温湿度仪表',1],['p','新增热侧温湿度仪表',1],['r','备用机柜 A01'],['r','备用机柜 A02'],['r','备用机柜 B01'],['r','备用机柜 B02']];
 if(d.i===ahuSample)records.splice(0,3,['a','备用 AHU',0],['a','扩容 AHU',0]);
 for(const [k,label,v] of records){
  const rec=createAsset(d,k,label,!!v,k==='a'?d.i===ahuSample?'ahu':'cab':'');
  if(k==='a'){rec.attrs=defaultFields(rec);if(isAHU(rec))rec.writes=['ahu_temp','3_48_0'];else{rec.attrs.controlMode='1';rec.writes=['4_27_0','4_90_0',...(!rec.air?['3_2001_0']:[])]}rec.fresh=false}
  d.stock.push(rec)
 }
 return normalize(d)
}
function createAsset(d,k,alias,variant=false,form='cab'){
 const records=[...(k==='a'?d.units:k==='p'?d.pts:d.cabs),...d.stock.filter(o=>o.kind===k)];
 const last=k==='p'?Math.max(variant?2000:1000,...records.flatMap(p=>[p.n,p.uid]).filter(n=>variant?n>2000:n>1000&&n<2000)):Math.max(k==='r'?600:0,...records.map(i=>i.id));
 const id=last+1;let data;
 if(k==='p')data={n:id,hot:variant,heat:[],included:true,lane:0,x:0,z:0,limit:'',gid:''};
 if(k==='a')data=unit(d.i,id,variant,form);
 if(k==='r')data={id,name:'R'+id,lane:0,num:0,side:0,gid:'',u:42,kw:6};
 return {...data,kind:k,alias:clean(alias)}
}
function allocate(d,rec,gid,lane,target=null){
 const k=rec.kind;
 if(k==='a'&&target!=null){
  placeRow(d,rec,lane,target);rec.feed=[];rec.back=[];applyControl(rec);if(d.monitor)rec.writable=[];d.units.push(rec)
 }else if(k==='a'){
  const own=d.lanes.filter(l=>l.home<0).map(l=>({x:l.x,z:l.z,...laneBounds(l)}));
  const taken=blocks(d).concat(own.map(o=>({...o,h:rec.y}))),extentOfUnit=unitSize(rec);
  const options=[],room=extent(d),limit=d.shape?room:{right:Math.max(room.right,bounds.right),bottom:Math.max(room.bottom,bounds.bottom)};
  if(own.length){
   const right=Math.max(...own.map(o=>o.x+o.dx)),bottom=Math.max(...own.map(o=>o.z+o.dz));
   for(const x of [bounds.left+extentOfUnit.dx+.1,right+1+extentOfUnit.dx])for(let z=bounds.top+1.7;z<bottom;z+=2.6)options.push({x:round(x),z:round(z)})
  }
  for(const x of [12,1.65,22.45,0,24])for(let z=1.25;z<limit.bottom-1;z+=2.6)options.push({x,z:round(z)});
  const inside=o=>d.shape?boxInside(d.shape,o.x,o.z,extentOfUnit.dx,extentOfUnit.dz):o.x-extentOfUnit.dx>=bounds.left&&o.z-extentOfUnit.dz>=bounds.top&&o.x+extentOfUnit.dx<=limit.right&&o.z+extentOfUnit.dz<=limit.bottom;
  const vacant=o=>inside(o)&&taken.every(b=>rec.y!==b.h||Math.abs(b.x-o.x)>=b.dx+extentOfUnit.dx+.01||Math.abs(b.z-o.z)>=b.dz+extentOfUnit.dz+.01);
  let spot=options.find(vacant);
  if(!spot)for(let x=bounds.left+extentOfUnit.dx;x<=limit.right-extentOfUnit.dx&&!spot;x+=.3)for(let z=bounds.top+extentOfUnit.dz;z<=limit.bottom-extentOfUnit.dz;z+=.3){
   const at={x:round(x),z:round(z)};if(vacant(at)){spot=at;break}
  }
  if(!spot&&d.shape)throw Error('空调没有可用的安装位置。请先调整房间轮廓或现有布局。');
  if(!spot){
   const x=round(outline(d).right+extentOfUnit.dx+.1);
   if(x+extentOfUnit.dx+roomMargin>bounds.left+reach.width)throw Error('空调没有可用的安装位置。请先调整现有布局。');
   spot={x,z:1.25}
  }
  Object.assign(rec,spot);rec.feed=[];rec.back=[];applyControl(rec);if(d.monitor)rec.writable=[];d.units.push(rec)
 }else{
  const group=d.groups.find(g=>g.id===gid);if(!group)throw Error('请选择所属通道');
  rec.gid=gid;rec.lane=k==='p'&&multiSide(d)===group.side?group.lane:lane??group.lane;const l=d.lanes[rec.lane];
  if(k==='p'){
   if(group.side==='c'&&rec.hot)throw Error('冷通道只可关联冷侧传感器。');
   if(group.side==='h'&&!rec.hot){
    rec.uid=rec.uid||rec.n;rec.n=createAsset(d,'p','',true).n
   }
   rec.hot=group.side==='h';rec.heat=[];
   const same=d.pts.filter(p=>p.hot===rec.hot&&p.lane===rec.lane);
   const candidates=[-1.35,1.35,-3.2,3.2,-.72,.72,1.95,-1.95,0];
   const across=rec.hot!==d.hotMode?l.gap/2+1.54:0;
   const offset=candidates.find(v=>{const pos=laneCoords(l,v,across);return same.every(p=>Math.hypot(p.x-pos.x,p.z-pos.z)>.36)});
   Object.assign(rec,laneCoords(l,offset??0,across+(offset==null?.38:0)));d.pts.push(rec)
  }else{
   let spot;
   for(let count=l.count;count<=12&&!spot;count++){
    if(count>l.count)resizeLane(d,l,count);
    const vacant=rackPlaces(l,d.units).filter(b=>!b.occupied&&!d.cabs.some(v=>v.lane===l.id&&v.side===b.side&&v.num===b.num));
    if(target!=null){
     spot=vacant.find(b=>b.key===target);
     if(!spot)throw Error('所选机位已占用或不存在，请重新选择。')
    }else spot=vacant.find(b=>b.illustrated)||vacant[0]
   }
   if(!spot)throw Error(l.name+' 的可用机位不足，换一组或先解除其他机柜');
   rec.side=spot.side;rec.num=spot.num;d.cabs.push(rec)

  }
 }
 d.stock=d.stock.filter(x=>x!==rec);
 return normalize(d)
}
// 通道：新增时自动等距排开，避开已有对象，画了房间时只落在轮廓内。
const maxLanes=40;
function addLane(d,{name,count=10,gap=1.2,vertical=false,sketch=[]}){
 if(d.lanes.length>=maxLanes)throw Error('每间机房最多 '+maxLanes+' 条通道。');
 const l={id:d.lanes.length,home:-1,name:clean(name,24),x:0,z:0,count,gap,vertical:!!vertical,sketch:sketch.slice(),slots:[]},{dx,dz}=laneBounds(l);
 const near=[...d.lanes.map(o=>({x:o.x,z:o.z,...laneBounds(o)})),...d.units.map(o=>({x:o.x,z:o.z,...unitSize(o)})),...d.extra.filter(o=>o.show)];
 const room=extent(d),aside=vertical?{x:1.2,z:2}:{x:2,z:1.2};
 const free=(x,z)=>near.every((o,i)=>Math.abs(o.x-x)>=o.dx+dx+(i<d.lanes.length?aside.x:.6)-.002||Math.abs(o.z-z)>=o.dz+dz+(i<d.lanes.length?aside.z:.6)-.002);
 let spot;
 // 已有同向通道时，先补同列（纵向为同行）中的空档，房间不变大。
 const line=d.lanes.filter(o=>!!o.vertical===l.vertical),cross=vertical?'z':'x',run=vertical?'x':'z',reachOf=vertical?dx:dz,skip=vertical?aside.x:aside.z;
 for(const at of new Set(line.map(o=>o[cross])))for(const o of line.filter(o=>o[cross]===at)){
  if(spot)break;
  const v=round(o[run]+laneBounds(o)[vertical?'dx':'dz']+reachOf+skip),[x,z]=vertical?[v,at]:[at,v];
  if(free(x,z)&&(d.shape?boxInside(d.shape,x,z,dx,dz):x+dx+roomMargin<=room.right&&z+dz+roomMargin<=room.bottom))spot=[x,z]
 }
 // 通道两端离墙 3 m、两侧离墙 2 m，放不下时贴墙。
 if(!spot)for(const wall of [vertical?{x:2,z:3}:{x:3,z:2},{x:.05,z:.05}]){
  const x0=bounds.left+wall.x+dx,z0=bounds.top+wall.z+dz,xs=new Set([round(x0)]),zs=new Set([round(z0)]);
  for(const [i,o] of near.entries()){const lane=i<d.lanes.length;xs.add(round(o.x+o.dx+dx+(lane?aside.x:.6)));zs.add(round(o.z+o.dz+dz+(lane?aside.z:.6)))}
  if(d.shape){for(let x=x0;x<room.right-dx;x+=.5)xs.add(round(x));for(let z=z0;z<room.bottom-dz;z+=.5)zs.add(round(z))}
  const up=(a,b)=>a-b,X=[...xs].sort(up),Z=[...zs].sort(up);
  // 横向通道先向下排，纵向通道先向右排。一列过长时另起一列。
  const all=vertical?Z.flatMap(z=>X.map(x=>[x,z])):X.flatMap(x=>Z.map(z=>[x,z]));
  const fits=([x,z],long)=>x>=x0-.002&&z>=z0-.002&&free(x,z)&&(d.shape?boxInside(d.shape,x,z,dx+wall.x-.05,dz+wall.z-.05):
   x+dx+roomMargin<=bounds.left+(vertical&&!long?40:reach.width)&&z+dz+roomMargin<=bounds.top+(!vertical&&!long?32:reach.depth));
  spot=all.find(p=>fits(p,false))||all.find(p=>fits(p,true));if(spot)break
 }
 if(!spot)throw Error(d.shape?'房间轮廓内放不下。':'超出可布置范围。');
 [l.x,l.z]=spot;d.lanes.push(l);
 normalize(d);return l
}
// 封闭侧和无封闭区域的测点随通道解除，公共侧测点改归最近的通道。
function laneMembers(d,id){
 const own=multiSide(d)||'c';
 return {cabs:d.cabs.filter(r=>r.lane===id),pts:d.pts.filter(p=>p.lane===id&&(sideOf(p)===own||d.lanes.length===1)),units:rowUnits(d,d.lanes[id]).map(o=>o.a)}
}
function removeLane(d,id){
 const {cabs,pts,units}=laneMembers(d,id),rest=d.lanes.filter(l=>l.id!==id),side=multiSide(d);
 for(const a of units)detach(d,'a',a);
 for(const p of pts)detach(d,'p',p);
 for(const r of cabs)detach(d,'r',r);
 const far=(o,l)=>Math.hypot(o.x-l.x,o.z-l.z);
 for(const p of d.pts)if(p.lane===id)p.lane=rest.slice().sort((a,b)=>far(p,a)-far(p,b))[0].id;
 d.groups=d.groups.filter(g=>g.side!==side||g.lane!==id);
 const next=new Map(rest.map((l,i)=>[l.id,i]));
 for(const o of [...d.pts,...d.cabs,...d.groups])o.lane=next.get(o.lane)??0;
 rest.forEach((l,i)=>l.id=i);d.lanes=rest;
 return normalize(d)
}
function renameLane(d,l,name){
 l.name=name;alignGroups(d)
}
function resizeLane(d,l,count){
 if(!Number.isInteger(count)||count<1||count>12)return false;
 // 缩短排长不得悄悄解除已建档的机柜和列间空调。
 if(d.cabs.some(r=>r.lane===l.id&&r.num>count))return false;
 const seated=rowUnits(d,l);
 if(seated.some(o=>o.at.num>count))return false;
 for(const u of d.units)if(!u.fresh&&u.form==='end'&&Math.floor((u.id-1)/2)===l.home){
  const axis=l.vertical?'z':'x';
  u[axis]=round(u[axis]+(count-l.count)*(l.home<3?-.4:.4))
 }
 l.count=count;
 for(const {a,at} of seated)seat(d,a,at);
 if(l.sketch)l.sketch=l.sketch.filter(k=>k%100<=count);
 return true
}
function detach(d,k,o){
 if(k==='a'){d.units=d.units.filter(a=>a!==o);o.feed=[];o.back=[];o.lanes=[]}
 if(k==='r')d.cabs=d.cabs.filter(r=>r!==o);
 if(k==='p'){
  d.pts=d.pts.filter(p=>p!==o);o.heat=[];
  for(const a of d.units){a.feed=a.feed.filter(n=>n!==o.n);a.back=a.back.filter(n=>n!==o.n)}
  for(const p of d.pts)p.heat=p.heat.filter(n=>n!==o.n)
 }
 if(k==='p'&&o.uid){o.n=o.uid;o.uid=0;o.hot=false;o.limit=''}
 d.stock.push({...o,kind:k});normalize(d)
}

function make(i){
 const s=buildRoom(i),lanes=basis(i).map((name,id)=>({id,home:id,name,x:id<3?6.5:18.5,z:[3.25,9,15][id%3],count:10,gap:id%3===0?1.46:1.96}));
 const pts=Array.from({length:s.open?18:42},(_,j)=>{
  const n=j+1,h=j>=18,side=j>=30,row=Math.floor((j-18)/3)%4,id=h?(side?3:0)+[0,0,1,2][row]:Math.floor(j/3);
  return {n,hot:h,lane:id,x:lanes[id].x+(j%3-1)*2.5,z:h?[.52,6,12,18.02][row]:lanes[id].z,heat:[]}
 });
 for(const p of pts.filter(p=>!p.hot))p.heat=pts.filter(h=>h.hot&&h.x===p.x&&Math.abs(h.z-p.z)<3.5).map(h=>h.n);
 const units=s.units.map(a=>({...a,turn:0,feed:pts.filter(p=>!p.hot&&a.lanes.includes(p.lane)).map(p=>p.n),back:[]}));
 const hotMode=i===hotSample||i===ahuSample;
 if(hotMode){
  // 冷点在封闭通道外的公共冷区，热点在封闭通道内。供冷连全部冷点，回风连负责的热通道。
  for(const p of pts){
   const l=lanes[p.hot?p.lane=Math.floor((p.n-19)/4):p.lane];
   Object.assign(p,p.hot?laneCoords(l,((p.n-19)%4-1.5)*2.1,0):laneCoords(l,((p.n-1)%3-1)*2.5,-l.gap/2-1.5))
  }
  for(const p of pts)if(!p.hot)p.heat=pts.filter(h=>h.hot&&h.lane===p.lane).map(h=>h.n);
  units.forEach(a=>{a.back=pts.filter(p=>p.hot&&a.lanes.includes(p.lane)).map(p=>p.n);a.feed=pts.filter(p=>!p.hot).map(p=>p.n)})
 }
 // raw 为旧布局每个图面单位对应的原坐标数，0 表示坐标已是米。1F-104 作旧布局样例。
 return initData({i,area:s.area,open:s.open,monitor:s.monitor,lanes,pts,units,rev:0,saved:0,hotMode,width:27.2,depth:19.4,raw:s.area==='1F-104'?40:0})
}
// 房间轮廓为依次相连的墙角 [x,z]，首尾自动闭合。没有轮廓时房间为自动算出的矩形。
const cross3=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function wallsMeet(a,b,c,e){
 const on=(p,q,r)=>Math.min(p[0],q[0])-1e-9<=r[0]&&r[0]<=Math.max(p[0],q[0])+1e-9&&Math.min(p[1],q[1])-1e-9<=r[1]&&r[1]<=Math.max(p[1],q[1])+1e-9;
 const s=v=>Math.abs(v)<1e-9?0:Math.sign(v),p=s(cross3(a,b,c)),q=s(cross3(a,b,e)),u=s(cross3(c,e,a)),v=s(cross3(c,e,b));
 return p!==q&&u!==v&&p*q<=0&&u*v<=0||!p&&on(a,b,c)||!q&&on(a,b,e)||!u&&on(c,e,a)||!v&&on(c,e,b)
}
function shapeError(s){
 const n=s?.length;
 if(!Array.isArray(s)||n<3)return '至少需要 3 个墙角。';
 if(n>40)return '墙角不能超过 40 个。';
 for(const p of s)if(!Array.isArray(p)||p.length!==2||!p.every(Number.isFinite)||p[0]<bounds.left-.001||p[1]<bounds.top-.001||p[0]>bounds.left+reach.width+.001||p[1]>bounds.top+reach.depth+.001)return `房间不能超出 ${reach.width} × ${reach.depth} m。`;
 for(let i=0;i<n;i++){
  const a=s[i],b=s[(i+1)%n],c=s[(i+2)%n];
  if(Math.hypot(a[0]-b[0],a[1]-b[1])<.3)return '相邻墙角至少相距 0.3 m。';
  if(Math.abs(cross3(a,b,c))<1e-6&&(b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1])<0)return '墙线不能重叠。';
  for(let j=i+2;j<n;j++)if(!(i===0&&j===n-1)&&wallsMeet(a,b,s[j],s[(j+1)%n]))return '墙线不能交叉。'
 }
 const area=Math.abs(s.reduce((t,p,i)=>{const q=s[(i+1)%n];return t+p[0]*q[1]-q[0]*p[1]},0))/2;
 return area<4?'房间面积至少 4 ㎡。':''
}
function insideShape(s,x,z){
 let hit=false;
 for(let i=0,j=s.length-1;i<s.length;j=i++){
  const [a,b]=s[i],[c,e]=s[j];
  // 贴墙视为在房间内
  const len=Math.hypot(c-a,e-b)||1,t=Math.max(0,Math.min(1,((x-a)*(c-a)+(z-b)*(e-b))/len/len));
  if(Math.hypot(x-a-t*(c-a),z-b-t*(e-b))<.003)return true;
  if((b>z)!==(e>z)&&x<(c-a)*(z-b)/(e-b)+a)hit=!hit
 }
 return hit
}
// 矩形占地完全落在轮廓内：中心在内，且没有墙线穿过占地。
function boxInside(s,x,z,dx,dz){
 if(!insideShape(s,x,z))return false;
 const X=Math.max(0,dx-.003),Z=Math.max(0,dz-.003);
 return s.every((p,i)=>{
  const q=s[(i+1)%s.length],d=[q[0]-p[0],q[1]-p[1]];let lo=0,hi=1;
  for(const [k,c,h] of [[0,x,X],[1,z,Z]]){
   if(Math.abs(d[k])<1e-9){if(Math.abs(p[k]-c)>=h)return true;continue}
   const u=(c-h-p[k])/d[k],v=(c+h-p[k])/d[k];lo=Math.max(lo,Math.min(u,v));hi=Math.min(hi,Math.max(u,v))
  }
  return lo>=hi
 })
}
// 拖动墙角时，横平竖直的相邻墙保持方向。拖动墙边时整面墙平移。
function shiftCorner(s,i,x,z){
 const out=s.map(p=>p.slice()),n=s.length,old=s[i];
 for(const j of [(i+n-1)%n,(i+1)%n]){
  if(s[j][0]===old[0])out[j][0]=x;else if(s[j][1]===old[1])out[j][1]=z
 }
 out[i]=[x,z];return out
}
function shiftWall(s,i,dx,dz){
 const out=s.map(p=>p.slice()),j=(i+1)%s.length,upright=s[i][0]===s[j][0],flat=s[i][1]===s[j][1];
 for(const k of [i,j]){if(!flat)out[k][0]=round(s[k][0]+dx);if(!upright)out[k][1]=round(s[k][1]+dz)}
 return out
}
const autoShape=d=>{const b=extent(d);return [[b.left,b.top],[b.right,b.top],[b.right,b.bottom],[b.left,b.bottom]]};
// 全部已定位对象的外边缘。
function outline(d){
 const box={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
 const add=(x,z,dx=0,dz=0)=>{box.left=Math.min(box.left,x-dx);box.right=Math.max(box.right,x+dx);box.top=Math.min(box.top,z-dz);box.bottom=Math.max(box.bottom,z+dz)};
 for(const a of d.units){const {dx,dz}=unitSize(a);add(a.x,a.z,dx,dz)}
 for(const l of d.lanes){const {dx,dz}=laneBounds(l);add(l.x,l.z,dx,dz)}
 for(const p of d.pts)add(p.x,p.z);
 for(const o of d.extra||[])if(o.show)add(o.x,o.z,o.dx,o.dz);
 return box
}
// 没有布置任何对象，也没有画房间轮廓。
const isBlank=d=>!d.shape&&!d.lanes.length&&!d.units.length&&!d.pts.length&&!(d.extra||[]).some(o=>o.show);
// 房间左上角是坐标原点，右侧和下侧取最外侧对象边缘再留 1 m。旧布局标定前保持示意大小。
function fitRoom(d){
 if(d.raw)return d;
 if(d.shape){
  d.width=round(Math.max(...d.shape.map(p=>p[0]))-bounds.left);d.depth=round(Math.max(...d.shape.map(p=>p[1]))-bounds.top);return d
 }
 if(isBlank(d)){d.width=24;d.depth=16;return d}
 const o=outline(d),size=(edge,start)=>Math.ceil((edge+roomMargin-start)*10-1e-6)/10;
 d.width=size(o.right,bounds.left);d.depth=size(o.bottom,bounds.top);return d
}
// 通道是唯一维护的对象。封闭侧每条通道对应一个分组，编号不变，名称和成员随通道。公共侧只有一个分组。
function alignGroups(d){
 const side=multiSide(d);if(!side)return;
 const own=d.groups.filter(g=>g.side===side),shared=d.groups.filter(g=>g.side!==side).slice(0,1),used=new Set(own.map(g=>g.id));
 const list=d.lanes.map(l=>{
  const g=own.find(g=>g.lane===l.id);let id=g?.id;
  if(!id){let n=0;while(used.has(side+n))n++;id=side+n;used.add(id)}
  return {id,side,lane:l.id,name:laneGroupName(l.name,side)}
 });
 for(const g of shared)g.name=g.side==='h'?'热通道':'冷通道';
 d.groups=side==='c'?[...list,...shared]:[...shared,...list];
 for(const p of d.pts)if(sideOf(p)===side)p.gid=list[p.lane].id;
 for(const r of d.cabs)r.gid=list[r.lane].id
}
// 旧草稿的测点归属和通道名称取原分组。
function adoptGroups(d){
 const side=multiSide(d);if(!side)return;
 for(const p of d.pts)if(sideOf(p)===side)p.lane=d.groups.find(g=>g.id===p.gid).lane;
 for(const l of d.lanes){
  const own=d.groups.filter(g=>g.side===side&&g.lane===l.id),name=own[0]?.name;
  if(own.length===1&&name&&name!==laneGroupName(l.name,side)&&!d.lanes.some(o=>o!==l&&o.name===name))l.name=clean(name,24)
 }
}
function normalize(d){
 d.auto??={};
 for(const [key,signature] of Object.entries(d.auto)){
  const [code,rel]=key.split(':'),obj=code[0]==='a'?d.units.find(a=>a.id===+code.slice(1)):d.pts.find(p=>p.n===+code.slice(1));
  if(!obj||obj[rel]?.slice().sort((a,b)=>a-b).join()!==signature)delete d.auto[key]
 }
 alignGroups(d);
 const cold=new Set(d.pts.filter(p=>!p.hot).map(p=>p.n)),hot=new Set(d.pts.filter(p=>p.hot).map(p=>p.n));
 for(const l of d.lanes)l.slots=d.cabs.filter(r=>r.lane===l.id).map(r=>r.side*100+r.num);
 for(const a of d.units){
  a.feed=[...new Set(a.feed.filter(n=>cold.has(n)))].sort((a,b)=>a-b);
  a.lanes=[...new Set(a.feed.map(n=>d.pts.find(p=>p.n===n).lane))].sort((a,b)=>a-b);
  a.back=[...new Set(a.back.filter(n=>hot.has(n)))].sort((a,b)=>a-b)
 }
 for(const p of d.pts)p.heat=[...new Set(p.heat.filter(n=>hot.has(n)))].sort((a,b)=>a-b);
 return fitRoom(d)
}
function unitSize(a){return a.turn%2?{dx:a.dz,dz:a.dx}:{dx:a.dx,dz:a.dz}}
function laneRows(l){return [round(l.z-l.gap/2-.52),round(l.z+l.gap/2+.52)]}
// 机位键只在本机柜组内有效，第一排 1…12，第二排 101…112。示意位不产生设备实例。
const rackKey=(side,num)=>side*100+num;
function laneCoords(l,along,across){
 return {x:round(l.x+(l.vertical?-across:along)),z:round(l.z+(l.vertical?along:across))}
}
function laneBounds(l){
 const length=l.count*.4,width=l.gap/2+1.04;
 return l.vertical?{dx:width,dz:length}:{dx:length,dz:width}
}
// 列间空调占一个机位，归属由坐标与机位中心比对得出，不另存字段。
const onPlace=(a,p)=>Math.abs(a.x-p.x)<.1&&Math.abs(a.z-p.z)<.1;
function rowPlace(d,a){
 if(a?.form!=='row')return null;
 for(const l of d.lanes){const p=rackPlaces(l,[a]).find(p=>p.occupied);if(p)return {lane:l.id,key:p.key,side:p.side,num:p.num}}
 return null
}
const rowUnits=(d,l)=>d.units.map(a=>({a,at:rowPlace(d,a)})).filter(o=>o.at?.lane===l.id);
function seat(d,a,at){
 const l=d.lanes[at.lane],p=rackPlaces(l,[]).find(p=>p.key===at.key);
 if(!p)return false;
 a.x=p.x;a.z=p.z;return true
}
// 改安装形式只换外形尺寸，保留档案、属性、写点和连接。
function setForm(d,a,form){
 if(a.form===form)return a;
 const shape=unit(d.i,a.id,a.air,form);
 for(const k of ['form','y','dx','dz','h'])a[k]=shape[k];
 return a
}
function placeRow(d,a,lane,key){
 const l=d.lanes[lane],p=l&&rackPlaces(l,d.units.filter(u=>u!==a)).find(p=>p.key===key);
 if(!p||p.linked||p.occupied)throw Error('所选机位已占用或不存在，请重新选择。');
 setForm(d,a,'row');a.turn=l.vertical?1:0;a.x=p.x;a.z=p.z;return a
}
function rackPlaces(l,units){
 const places=[];
 for(let side=0;side<2;side++)for(let num=1;num<=l.count;num++){
  const {x,z}=laneCoords(l,(num-(l.count+1)/2)*.8,(side?1:-1)*(l.gap/2+.52));
  const key=rackKey(side,num),linked=l.slots?.includes(key)||false;
  const occupied=units.some(a=>a.form==='row'&&onPlace(a,{x,z}));
  places.push({key,side,num,x,z,vertical:!!l.vertical,linked,occupied,illustrated:!linked&&!occupied&&!!l.sketch?.includes(key)})
 }
 return places
}
// 旧调用中 slots 为 null 表示查找可用的物理机位。已关联统计始终只取真实实例。
function cabinets(l,units){
 return rackPlaces(l,units).filter(r=>!r.occupied&&(l.slots==null||r.linked))
}
function visibleCabinets(l,units){
 return rackPlaces(l,units).filter(r=>r.linked||r.illustrated)
}
function setSketch(l,units,side,num,on){
 const chosen=new Set(l.sketch||[]);
 for(const r of rackPlaces(l,units)){
  if(r.side!==side||num!=null&&r.num!==num||r.linked||r.occupied)continue;
  if(on)chosen.add(r.key);else chosen.delete(r.key)
 }
 l.sketch=[...chosen].sort((a,b)=>a-b)
}
function orientLane(d,l,vertical){
 if(!!l.vertical===vertical)return;
 const sign=vertical?1:-1,seated=rowUnits(d,l);
 for(const a of d.units.filter(u=>!u.fresh&&['end','ceiling'].includes(u.form)&&Math.floor((u.id-1)/2)===l.home)){
  const dx=a.x-l.x,dz=a.z-l.z;
  a.x=round(l.x-sign*dz);a.z=round(l.z+sign*dx);a.turn=(a.turn+sign+4)%4
 }
 l.vertical=vertical;
 for(const {a,at} of seated){seat(d,a,at);a.turn=(a.turn+sign+4)%4}
}
function move(d,k,id,x,z){
 const a=k==='x'?d.extra.find(u=>u.id===id):k==='a'?d.units.find(u=>u.id===id):k==='p'?d.pts.find(p=>p.n===id):d.lanes[id],sx=round(x-a.x),sz=round(z-a.z);
 if(!a||!Number.isFinite(x+z))return;
 if(k==='l'){
  for(const item of [...d.pts.filter(p=>!p.hot&&p.lane===id),...rowUnits(d,a).map(o=>o.a),...d.units.filter(u=>!u.fresh&&['end','ceiling'].includes(u.form)&&Math.floor((u.id-1)/2)===a.home)]){
   item.x=round(item.x+sx);item.z=round(item.z+sz)
  }
 }
 a.x=round(x);a.z=round(z)
}
// 整间按同一比例换算为米。factor 为当前坐标 1 个单位对应的米数。换算后最外侧对象边缘距房间左上两侧各 1 m。
function calibrate(d,factor){
 const ratio=factor*(d.raw||1),items=[...d.units,...d.lanes,...d.pts,...d.extra.filter(o=>o.show)];
 const span=k=>{const v=items.map(o=>o[k]);return Math.max(...v)-Math.min(...v)};
 const area={width:round(span('x')*ratio),depth:round(span('z')*ratio)};
 for(const o of items){o.x*=ratio;o.z*=ratio}
 const s=d.shape?.map(p=>p.map(v=>v*ratio)),box=outline(d);
 const sx=bounds.left+(s?-Math.min(...s.map(p=>p[0])):roomMargin-box.left),sz=bounds.top+(s?-Math.min(...s.map(p=>p[1])):roomMargin-box.top);
 for(const o of items){o.x=round(o.x+sx);o.z=round(o.z+sz)}
 if(s)d.shape=s.map(p=>[round(p[0]+sx),round(p[1]+sz)]);
 d.raw=0;fitRoom(d);return area
}
function gap(d,id,width){
 const l=d.lanes[id],dz=(width-l.gap)/2,seated=rowUnits(d,l);
 for(const a of d.units)if(!a.fresh&&['end','ceiling'].includes(a.form)&&Math.floor((a.id-1)/2)===l.home){
  const shift=(a.id%2?-1:1)*dz;
  if(l.vertical)a.x=round(a.x-shift);else a.z=round(a.z+shift)
 }
 l.gap=round(width);
 for(const {a,at} of seated)seat(d,a,at)
}
function blocks(d){
 const result=[];
 const push=(k,id,x,z,dx,dz,name,h=0)=>result.push({k,id,x,z,dx,dz,name,h});
 for(const l of d.lanes)for(const r of visibleCabinets(l,d.units))push('l',l.id,r.x,r.z,l.vertical ? .52 : .375,l.vertical ? .375 : .52,l.name+(r.illustrated?' 示意机柜':''));
 for(const a of d.units){const {dx,dz}=unitSize(a);push('a',a.id,a.x,a.z,dx,dz,a.name,a.y)}
 for(const o of d.extra)if(o.show)push('x',o.id,o.x,o.z,o.dx,o.dz,o.name);
 return result
}
function check(d){
 const out=[],seen=new Set(),b=extent(d);
 function issue(k,id,what,how,level='error',rel=''){
  if(seen.has(k+id+what))return;seen.add(k+id+what);out.push({k,id,what,how,level,rel})
 }
 // 旧坐标没有单位，标定前不判断边界和重叠。
 const cells=d.raw?[]:blocks(d);
 for(const [i,a] of cells.entries()){
  if(d.shape?!boxInside(d.shape,a.x,a.z,a.dx,a.dz):a.x-a.dx<b.left-.001||a.x+a.dx>b.right+.001||a.z-a.dz<b.top-.001||a.z+a.dz>b.bottom+.001)issue(a.k,a.id,a.name+' 超出房间边界','将对象拖回机房范围内。');
  for(let j=0;j<i;j++){
   const m=cells[j];
   if(a.h!==m.h||a.k===m.k&&a.id===m.id)continue;
   if(Math.abs(a.x-m.x)<a.dx+m.dx-.003&&Math.abs(a.z-m.z)<a.dz+m.dz-.003)issue(a.k,a.id,a.name+' 与 '+m.name+' 重叠','拖动设备或整列，留出安装空间。')
  }
 }
 for(const p of d.pts){
  const label=pointName(p.n);
  if(!d.raw&&(d.shape?!insideShape(d.shape,p.x,p.z):p.x<b.left||p.x>b.right||p.z<b.top||p.z>b.bottom))issue('p',p.n,label+' 超出机房','移回房间内。');
  if(!p.included)continue;
  if(p.hot){if(p.limit&&!d.pts.some(c=>!c.hot&&c.included&&c.heat.includes(p.n)))issue('p',p.n,label+' 缺少换热来源','关联投入的冷侧测点。','error','heat');continue}
  const list=d.units.filter(a=>a.feed.includes(p.n));
  if(!list.length)issue('p',p.n,label+' 未关联供冷空调','选择空调后关联此测点。','error','feed');
  else if(!list.some(a=>a.included))issue('p',p.n,label+' 仅关联投出设备','核对设备投入状态与供冷范围。','warn','feed');
  if(!d.open&&!p.heat.length)issue('p',p.n,label+' 未配对热点','选择对应的热侧测点。','warn','heat')
 }
 for(const a of d.units){
  if(!a.feed.length)issue('a',a.id,a.name+' 未配置供冷范围','补充负责的通道或测点。',a.included?'error':'warn','feed');
  if(a.included&&d.hotMode&&!a.back.some(n=>d.pts.some(p=>p.hot&&p.n===n&&p.included)))issue('a',a.id,a.name+' 没有回风来源','封闭热通道需指定回风测点。','error','back')
 }
 if(d.hotMode)for(const l of d.lanes){
  const pts=d.pts.filter(p=>p.hot&&p.lane===l.id&&p.included).map(p=>p.n);
  if(pts.length&&!d.units.some(a=>a.included&&a.back.some(n=>pts.includes(n))))issue('l',l.id,laneGroupName(l.name,'h')+' 没有投入空调回风','为该热通道指定负责回风的空调。','error','back')
 }
 const joined=d.units.filter(a=>a.included&&a.form!=='wall');
 if(joined.some(isAHU)&&joined.some(a=>!isAHU(a)))issue('room',0,'AHU 与精密空调暂不支持混用','同一机房的投入空调须全部为 AHU，或全部为精密空调。','error','mix');
 return out
}
function pack(d){
 return JSON.stringify([2,d.i,d.rev,d.saved,+d.hotMode,d.width,d.depth,+d.open,
 d.units.map(a=>[a.id,a.x,a.z,a.turn,+a.air,a.form,+a.included,a.feed,a.back,a.alias||'',a.attrs,a.writes,+!!a.fresh,pointState(a)]),
 d.lanes.map(l=>{const own=l.home!==l.id||l.name!==homeName(l,d.open);return [l.x,l.z,l.count,l.gap,...(own||l.vertical||l.sketch?.length?[+!!l.vertical,l.sketch||[]]:[]),...(own?[l.name,l.home]:[])]}),
 d.pts.map(p=>[p.n,p.x,p.z,p.lane,+p.hot,p.heat,p.alias||'',p.gid,p.limit||'',+p.included,p.uid||0,pointState(p)]),
 d.cabs.map(r=>[r.id,r.gid,r.lane,r.side,r.num,r.name,r.alias||'',r.u,r.kw]),
 d.groups.map(g=>[g.id,g.name,g.lane]),d.settings,
 d.stock.map(o=>o.kind==='a'?['a',o.id,o.alias,+o.air,o.form,o.attrs,o.writes,+!!o.included,+!!o.fresh,pointState(o)]:o.kind==='p'?['p',o.n,o.alias,+o.hot,o.limit||'',+!!o.included,o.uid||0,pointState(o)]:['r',o.id,o.alias,o.name,o.u,o.kw]),d.auto||{},d.extra.map(o=>[o.x,o.z,+o.show]),...(d.shape?[d.raw||0,d.shape]:d.raw?[d.raw]:[])])
}
function parse(raw,i){
 if(!raw||raw.length>400000||!profiles[i])return null;
 try{
  const arr=JSON.parse(raw);
  if(arr[0]===1)return parseOld(raw,i);
  const [v,idx,rev,saved,hot,w,h,open,U,L,P,C,G,M,S,auto={},extra=[],units=0,shape=null]=arr;
  const check=(condition)=>{if(!condition)throw Error('配置文件错误')};
  const nr=(n,lo,hi,int=false)=>{check(Number.isFinite(n)&&n>=lo&&n<=hi&&(!int||Number.isInteger(n)));return n};
  const num=n=>nr(n,1,50000,true),lane=m=>nr(m,0,Math.max(0,L.length-1),true),safeId=t=>{check(/^[ch]\d{1,4}$/.test(t));return t};
  const arrN=l=>{check(Array.isArray(l)&&l.length<=500);return l.map(num)};
  const vals=(m,schema)=>Object.fromEntries(schema.map(p=>[p.id,clean(m?.[p.id],22)]));
  check(v===2&&idx===i&&U.length<=200&&P.length<=500&&C.length<=1000&&L.length<=maxLanes&&(L.length||!P.length&&!C.length)&&S.length<=1000&&G.length<=100);
  const d=make(i),a0=d.units;d.rev=nr(rev,0,1e7,true);d.saved=nr(saved,0,9e15,true);
  d.open=open===1;d.hotMode=!d.open&&hot===1;d.width=nr(w,1,100);d.depth=nr(h,1,100);d.raw=nr(units,0,1000);check(shape===null||!shapeError(shape));d.shape=shape;
  function coords(o,x,z){return Object.assign(o,{x:nr(x,-40,95),z:nr(z,-40,85)})}
  const loadAC=(id,air,form,included,alias,attrs,writes,fresh)=>{
   const known=a0.find(u=>u.id===num(id)&&u.air===!!air&&(u.form===form||!fresh&&!['wall','ahu'].includes(u.form)&&!['wall','ahu'].includes(form)));
   const a=known?setForm(d,known,unit(i,known.id,known.air,form).form):unit(i,num(id),!!air,form);
   a.alias=clean(alias);a.attrs=vals(attrs,typeFields(a));a.included=!!included;a.fresh=!!fresh;
   a.writes=writes.filter(x=>['4_25_0','4_27_0','4_90_0','3_2001_0',...ahuWrites.map(p=>p.code)].includes(x));
   applyControl(a);if(d.monitor)a.writable=[];return a
  };
  d.extra.forEach((o,j)=>{if(extra[j]){coords(o,extra[j][0],extra[j][1]);o.show=extra[j][2]===1}});
  d.auto=Object.fromEntries(Object.entries(auto).filter(([k,v])=>/^[ap]\d+:(feed|back|heat)$/.test(k)&&typeof v==='string'&&/^[0-9,]+$/.test(v)));
  d.groups=G.map(([id,name,l])=>({id:safeId(id),name:clean(name),side:id[0],lane:lane(l)}));
  d.settings=Object.fromEntries(Object.keys(d.settings).map(k=>[k,clean(M[k],22)]));
  d.lanes=L.map(([x,z,n,gap,axis=0,marked=[],own='',home],j)=>{
   const l=coords({id:j,home:nr(home??j,-1,5,true)},x,z);l.count=nr(n,1,12,true);l.gap=nr(gap,.8,2.8);
   check(axis===0||axis===1);check(Array.isArray(marked)&&marked.length<=2*n&&new Set(marked).size===marked.length);
   check(marked.every(k=>Number.isInteger(k)&&(k>=1&&k<=n||k>=101&&k<=100+n)));
   l.vertical=!!axis;l.sketch=marked.slice();
   l.name=clean(own,24)||homeName(l,d.open);check(l.name);return l
  });
  d.units=U.map(([id,x,z,t,air,form,on,feed,back,label,m,b,f,binding])=>{
   const a=coords(loadAC(id,air,form,on,label,m,b,f),x,z);
   a.binding=pointState({...a,binding});a.turn=nr(t,0,3,true);a.feed=arrN(feed);a.back=arrN(back);return a
  });
  d.pts=P.map(([n,x,z,l,hot,hs,alias,gid,limit,included,uid,binding])=>coords({n:num(n),binding:pointState({binding,n}),uid:uid?num(uid):0,lane:lane(l),hot:!!hot,heat:arrN(hs),alias:clean(alias),gid:safeId(gid),limit:clean(limit,10),included:!!included},x,z));
  d.cabs=C.map(([id,gid,l,side,n,name,alias,u,kw])=>({id:num(id),gid:safeId(gid),lane:lane(l),side:nr(side,0,1,true),num:nr(n,1,12,true),name:clean(name),alias:clean(alias),u:nr(u,1,100,true),kw:nr(kw,0,99999)}));
  d.stock=S.map(([k,id,label,b,c,f,g,h,j,ab])=>{
   check(['a','p','r'].includes(k));
   const o=k==='a'?loadAC(id,b,c,h,label,f,g,j):k==='p'?{n:num(id),uid:g?num(g):0,hot:!!b,limit:clean(c,10),included:!!f,heat:[]}:{id:num(id),name:clean(b),u:nr(c,1,100,true),kw:nr(f,0,99999)};
   return {...o,kind:k,alias:clean(label),binding:pointState({...o,binding:k==='a'?ab:h})}
  });
  for(const [k,list] of [['a',d.units],['p',d.pts],['r',d.cabs]]){const ids=[...list,...d.stock.filter(o=>o.kind===k)].map(o=>o.id||o.n);check(ids.length===new Set(ids).size)}
  check(d.pts.concat(d.cabs).every(p=>d.groups.some(g=>g.id===p.gid)));
  adoptGroups(d);
  // 旧草稿中类别改变过的仪表保留档案编号，独立分配热侧显示编号。
  for(const p of [...d.pts,...d.stock.filter(x=>x.kind==='p')])if(p.hot&&pointName(p.n)[0]==='c'){
   const old=p.n;p.uid??=old;if(!p.uid)p.uid=old;p.n=createAsset(d,'p','',true).n;
   for(const a of d.units)a.back=a.back.map(n=>n===old?p.n:n);
   for(const c of d.pts)c.heat=c.heat.map(n=>n===old?p.n:n)
  }
  return normalize(d)
 }catch{return null}
}

function parseOld(raw,i){
 try{
  if(!raw||raw.length>22000)return null;
  const [v,idx,rev,saved,hot,U,L,P,width=27.2,depth=19.4]=JSON.parse(raw);
  const d=make(i),valid=(n,l,h,int=false)=>Number.isFinite(n)&&n>=l&&n<=h&&(!int||Number.isInteger(n));
  const range=(n,l,h,int)=>{if(!valid(n,l,h,int))throw Error('数据范围无效');return n};
  const group=(list,min,max)=>{if(!Array.isArray(list)||list.length>max-min+1)throw Error('交互数据异常');return list.map(n=>range(n,min,max,true))};
  if(v!==1||idx!==i||U.length!==d.units.length||L.length!==6||P.length!==d.pts.length)return null;
  d.width=range(width,1,100);d.depth=range(depth,1,100);d.raw=0;
  d.rev=range(rev,0,1e7,true);d.saved=range(saved,0,9e15,true);d.hotMode=!d.open&&hot===1;
  for(const [arr,data] of [[d.units,U],[d.lanes,L],[d.pts,P]])arr.forEach((a,j)=>{
   const [x,z,k,w,b]=data[j];a.x=range(x,-20,88);a.z=range(z,-20,66);
   if(arr===d.units){a.turn=range(k,0,3,true);a.feed=group(w,1,18);a.back=group(b,19,P.length)}
   if(arr===d.lanes){a.count=range(k,4,10,true);a.gap=range(w,.8,2.8)}
   if(arr===d.pts)a.heat=group(k,19,P.length)
  });
  return normalize(d)
 }catch{return null}
}
const pointState=o=>['bound','unbound','unknown'].includes(o?.binding)?o.binding:o?.fresh||o?.n>42?'unknown':'bound';
function layoutBlocked(layout){
 return check(layout).some(e=>e.level==='error')||!layout.units.some(a=>a.included)||!layout.pts.some(p=>!p.hot&&p.included)||layout.groups.some(g=>!layout.pts.some(p=>p.gid===g.id&&p.included))||layout.pts.some(p=>p.included&&pointState(p)==='unbound')
}
function isDeleted(i){try{return localStorage.getItem(key(i)+'.deleted')==='1'&&!read(i)}catch{return false}}
function read(i){try{return parse(localStorage.getItem(key(i)),i)}catch{return null}}
function write(d){try{localStorage.setItem(key(d.i),pack(d));localStorage.removeItem(key(d.i)+'.deleted');return true}catch{return false}}
function payload(d){
 // 无服务器直接打开时，两个本地文件的浏览器存储可能隔离。仅传递模拟布局，不带运行记录。
 return btoa(unescape(encodeURIComponent(pack(d)))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function load(i,q=new URLSearchParams(location.search)){
 const stored=read(i);
 let passed=null;
 try{if(q.get('layout'))passed=parse(decodeURIComponent(escape(atob(q.get('layout').replace(/-/g,'+').replace(/_/g,'/')))),i)}catch{}
 if(passed&&(q.get('studio')==='1'||!stored||passed.saved>stored.saved))return passed;
 return stored||make(i)
}
function url(d,dest,{ac,lane,point,mode,preview=false,transfer=false}={}){
 const u=new URL(dest,location.href);u.searchParams.set('room',d.i);
 if(ac)u.searchParams.set('ac',ac);if(lane!=null)u.searchParams.set('lane',lane);if(point)u.searchParams.set('point',point);
 if(preview)u.searchParams.set('studio','1');
 if(preview||transfer||location.protocol==='file:'&&d.rev)u.searchParams.set('layout',payload(d));
 if(mode)u.hash=mode;return u.href
}
// 配置校验和两类寻优共用同一批本地样例。新增实例、无采样或未绑定时不生成读数。
function demoHumidity(room,point){
 if(!sampled(room)||!point||point.fresh||point.n>42||pointState(point)!=='bound')return null;
 return point.hot?39:46
}
function demoReading(o,id,power,running){
 if(!o||o.fresh||o.on==null||pointState(o)!=='bound')return null;
 if(id==='2_167_0')return o.on?1:0;
 if(id==='2_168_0')return o.fault??null;
 if(id==='1_627_0')return !o.on?0:Number.isFinite(power)&&running>0?power/running:null;
 if(isAHU(o)){
  const s=o.ahu;if(!s)return null;
  const always={ahu_mode:s.mode,ahu_auth:s.auth,ahu_ctl:s.ctl,'1_2987_0':9.5,ahu_rh:46,ahu_temp:o.temp,ahu_dt:s.dt,'4_91_0':s.low,ahu_cap:s.cap};
  if(id in always)return always[id];
  return o.on?({'1_22_0':o.temp,'1_21_0':s.real==null?null:+(o.temp+s.real).toFixed(1),'1_3152_0':s.inner,ahu_outer:s.outer,ahu_real:s.real})[id]??null:null
 }
 if(!o.on||o.temp==null)return null;
 if(id.startsWith('1_1052_10#'))return 68;
 return ({'1_21_0':o.supply?o.temp+6:o.temp,'1_22_0':o.supply?o.temp:o.temp-5,
  '1_3152_0':o.fan==null?null:Math.max(25,o.fan-4),'4_90_0':o.fan,'3_2001_0':o.valve,'1_2987_0':26.2,'1_27_0':12.4,'1_4_0':o.valve==null?null:Math.max(0,o.valve-9),'4_25_0':o.temp,'4_27_0':o.temp})[id]??null
}
return {profiles,sampled,builtin,ahuSample,isAHU,ahuModes,ahuAuth,ahuControl,ahuWrites,ahuTier,ahuPointId,ahuCatalog,ahuTemp,isDeleted,layoutBlocked,pointState,demoReading,demoHumidity,extent,make,buildRoom,model,typeFields,defaultFields,applyControl,propError,initGroups,clean,displayName,roomIndex,unit,multiSide,cabSide,createAsset,allocate,detach,isBlank,homeName,laneGroupName,addLane,laneMembers,removeLane,renameLane,maxLanes,resizeLane,normalize,unitSize,laneRows,cabinets,rackKey,rackPlaces,rowPlace,placeRow,seat,setForm,visibleCabinets,setSketch,laneCoords,laneBounds,orientLane,move,calibrate,fitRoom,reach,shapeError,shiftCorner,shiftWall,autoShape,gap,check,pack,parse,read,write,load,url,key,payload,bounds,title,pointName,round,
 configFile:'机房配置-二维布局与3D预览.html',optFile:'机房寻优-内置3D交互预览.html'};
})();
