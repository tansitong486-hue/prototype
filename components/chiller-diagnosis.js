/* 需求 04 · 原型机组按系统与设备编码匹配，不依赖画面位置及数据排序。 */
(function () {
  const code = i => 'CH' + String(i+1).padStart(2,'0');
  function model(id,name,n){
    const units=Array.from({length:n},(_,i)=>code(i));
    // 兼容运行诊断原型读取 anchors.length。仅含机组编码，无图片坐标。
    return {id,name,units,anchors:units};
  }
  const stations = [model('3','3#数据中心水冷冷水系统',5),model('A','A路冷水系统',6),model('C','C路冷水系统',0),model('G1A','G1栋A路冷水系统',2),model('G1B','G1栋B路冷水系统',6)];
  const labels = ['仅看趋势','优先核查','无法区分','优先核查','待补证据','优先核查','计量待核','基准待建立'];
  const all = model('demo','全部演示机组',8);
  const find = key => key==='demo'?all:stations.find(s => s.id === key);
  const byName = name => stations.find(s => s.name === name);

  function healthURL(station,device,from,range){
    const sys=byName(station), match=/^CH0?([1-9][0-9]*)$/.exec(device);
    if(!sys||!match)return '';
    const unit=sys.units.indexOf(code(Number(match[1])-1))+1;
    if(!unit)return '';
    const params=new URLSearchParams({sys:sys.id,unit,from});
    if(range)params.set('range',range);
    return '冷水主机性能与健康诊断.html?'+params;
  }
  function cardLink(station,device,source){
    const href=healthURL(station,device,source);
    if(!href)return '';
    return '<a href="'+href+'" class="ch04-health" data-health-unit>健康分析 <span aria-hidden="true">→</span></a>';
  }

  const unitName = (sys,i) => sys==='A' ? 'A路0'+(i+1)+'#制冷单元' : code(i);
  const storageKey = 'coldStationOptimizeSelected';
  function remember(key) {
    const s=find(key);
    if (s) localStorage.setItem(storageKey, s.name);
  }
  function bar(sys, active, otherUrl, extras='') {
    const list= sys==='demo' ? [...stations,all] : stations;
    const option = s => '<option value="'+s.id+'"'+(s.id===sys?' selected':'')+'>'+s.name+'</option>';
    const tab = (k,label) => k===active ? '<span aria-current="page">'+label+'</span>' : '<a href="'+otherUrl+'" data-mode="'+k+'">'+label+'</a>';
    return '<div class="ch-nav"><select aria-label="冷水系统" data-sys>'+list.map(option).join('')+
      '</select><nav aria-label="诊断视图">'+tab('run','运行诊断')+tab('health','健康诊断')+
      '</nav><div class="ch-actions">'+extras+'</div></div>';
  }
  window.ChillerDiagnosis = {stations,labels,find,byName,code,unitName,bar,remember,storageKey,healthURL,cardLink};
}());
