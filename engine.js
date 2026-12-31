/* Rejoinary • pure scheduling & interchange. No DOM, clock or networking. */
(function(g){
'use strict';
const MAXD=366, MAXT=160, MAXA=48;
const clone=x=>JSON.parse(JSON.stringify(x)), req=(v,m)=>{if(!v)throw Error(m)}, obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
const n=(x,l,h)=>Number.isInteger(x)&&x>=l&&x<=h, str=(x,l,h)=>typeof x==='string'&&x.length>=l&&x.length<=h;
const hm=x=>String(Math.floor(x/60)).padStart(2,'0')+':'+String(x%60).padStart(2,'0');
function dayKey(d=new Date()){return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function dateOK(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&s>='1900-01-01'&&s<='2199-12-31'&&new Date(s+'T12:00:00Z').toISOString().slice(0,10)===s}
function addDate(s,k){let d=new Date(s+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+k);return d.toISOString().slice(0,10)}
function minutes(s){req(/^([01]\d|2[0-3]):[0-5]\d$/.test(s),'Use a valid time.');return Number(s.slice(0,2))*60+Number(s.slice(3))}
const blank=()=>({start:540,end:1020,cursor:540,tasks:[],anchors:[]});
function workspace(key){return {format:'rejoinary',version:1,selected:key,days:{[key]:blank()}}}
const textOK=(s,max=120)=>str(s,1,max)&&s.trim()!==''&&!/[\u0000-\u0008\u000b-\u001f\u007f]/.test(s);
function validate(w){
req(obj(w)&&w.format==='rejoinary'&&w.version===1&&obj(w.days),'Not a supported Rejoinary backup.');
let keys=Object.keys(w.days);req(keys.length>=1&&keys.length<=MAXD&&typeof w.selected==='string'&&keys.includes(w.selected),'Invalid day collection (maximum 366 dates).');
for(const key of keys){req(dateOK(key),'Invalid calendar date.');let d=w.days[key]; req(obj(d)&&n(d.start,0,1438)&&n(d.end,d.start+1,1439)&&n(d.cursor,d.start,d.end),'Work hours must stay on one day; resume time must be within them.');req(Array.isArray(d.tasks)&&d.tasks.length<=MAXT&&Array.isArray(d.anchors)&&d.anchors.length<=MAXA,'Too many entries in this day (160 tasks / 48 appointments).');
let ids=new Set();for(let t of [...d.tasks,...d.anchors]){req(obj(t)&&typeof t.id==='string'&&/^[\w-]{1,64}$/.test(t.id)&&!ids.has(t.id),'Duplicate or invalid entry ID.');ids.add(t.id);req(textOK(t.title),'Give every entry a name (1–120 characters).')}
for(let t of d.tasks){req(n(t.estimate,1,1439)&&n(t.left,0,t.estimate)&&n(t.priority,0,2)&&str(t.note,0,500),'Invalid task duration, priority or return note.')}
let cut=d.start;for(let a of [...d.anchors].sort((a,b)=>a.from-b.from)){req(n(a.from,cut,d.end-1)&&n(a.to,a.from+1,d.end),'Appointments must fit your hours and cannot overlap each other.');cut=a.to}
}return w}
function parse(s){req(typeof s==='string'&&new TextEncoder().encode(s).length<=2*1024*1024,'Backup limit is 2 MiB.');let w;try{w=JSON.parse(s)}catch{throw Error('Could not read that JSON backup.')}validate(w);
// Whitelist fields: do not round-trip arbitrary external data.
let safe=workspace(w.selected);safe.days={};for(const [k,d] of Object.entries(w.days)) safe.days[k]={start:d.start,end:d.end,cursor:d.cursor,tasks:d.tasks.map(({id,title,estimate,left,priority,note})=>({id,title,estimate,left,priority,note})),anchors:d.anchors.map(({id,title,from,to})=>({id,title,from,to}))};return safe}
function plan(d){
let windows=[],after=d.cursor,as=d.anchors.slice().sort((a,b)=>a.from-b.from);for(let a of as){if(a.to<=after)continue;if(a.from>after)windows.push([after,a.from]);after=Math.max(after,a.to)}if(after<d.end)windows.push([after,d.end]);
let capacity=windows.reduce((s,[a,b])=>s+b-a,0);let slots=[],waiting=[],load=0;for(let t of d.tasks.map((t,i)=>({...t,i})).filter(t=>t.left).sort((a,b)=>a.priority-b.priority||a.i-b.i)){load+=t.left;let w=windows.find(w=>w[1]-w[0]>=t.left);if(!w){waiting.push(t);continue}slots.push({id:t.id,title:t.title,from:w[0],to:w[0]+t.left,kind:'task'});w[0]+=t.left}
return {slots:slots.sort((a,b)=>a.from-b.from),waiting,capacity,load,unused:windows.reduce((s,[a,b])=>s+b-a,0),windows:windows.filter(x=>x[1]>x[0])}}
function revise(d,{at,delay,task,logged,note}){
req(n(at,d.cursor,d.end-1)&&n(delay,0,d.end-at),'Start at or after your current planning point and return by closing time.');let next=clone(d);next.cursor=at+delay;
if(task){let t=next.tasks.find(t=>t.id===task);req(t&&t.left>0&&n(logged,0,t.left)&&str(note,0,500),'Check the interrupted task, progress and return note.');t.left-=logged;t.note=note.trim()}else req(!logged&&!note,'Choose a task to record progress or a return note.');
let before=plan(d),after=plan(next);let old=new Map(before.slots.map(s=>[s.id,s])),now=new Map(after.slots.map(s=>[s.id,s]));let changes=d.tasks.filter(t=>t.left).map(t=>({title:t.title,id:t.id,prior:old.get(t.id)||null,new:now.get(t.id)||null,done:next.tasks.find(x=>x.id===t.id).left===0})).filter(c=>c.done||c.prior?.from!==c.new?.from||c.prior?.to!==c.new?.to);return {next,changes,before,after}}
// Advancing a specific day's marker is explicit. The UI supplies the clock only for the current date.
function checkpoint(d,marker){req(n(marker,d.cursor,d.end),'The planning point cannot move backwards or beyond closing time.');let v=clone(d);v.cursor=marker;return v}
function finish(d,id,marker=null){let v=marker===null?clone(d):checkpoint(d,marker),t=v.tasks.find(t=>t.id===id);req(t&&t.left>0,'Choose an unfinished task.');t.left=0;return v}
// Prepare one transaction. Track ids explicitly: identical titles and ids colliding
// with earlier moved entries are both valid, and must not mislabel a preview.
function prepareMove(w,to,ids){
 req(dateOK(to)&&to>w.selected,'Choose a later date.');
 req(Array.isArray(ids)&&ids.length,'Select unfinished work to carry forward.');
 const wanted=new Set(ids),v=clone(w),src=v.days[v.selected],dest=v.days[to]||(v.days[to]=blank());
 const batch=src.tasks.filter(t=>wanted.has(t.id)&&t.left);
 req(batch.length===wanted.size,'Select unfinished work to carry forward.');
 const taken=new Set([...dest.tasks,...dest.anchors].map(t=>t.id)),transfers=[];
 for(const t of batch){
  let id=t.id,i=1;while(taken.has(id))id=t.id.slice(0,53)+'-m'+i++;
  taken.add(id);dest.tasks.push({...t,id});transfers.push({sourceId:t.id,id,title:t.title,left:t.left});
 }
 src.tasks=src.tasks.filter(t=>!wanted.has(t.id));v.selected=to;
 return {next:validate(v),transfers};
}
function move(w,to,ids){return prepareMove(w,to,ids).next}
function previewMove(w,to,ids){
 const {next,transfers}=prepareMove(w,to,ids),dest=w.days[to]||blank();
 const slotsById=p=>new Map(p.slots.map(s=>[s.id,s]));
 const proposed=plan(next.days[to]),before=slotsById(plan(dest)),after=slotsById(proposed);
 // Windows are chronological; in a tie, report the first maximum.
 const largestGap=proposed.windows.reduce((best,win)=>!best||win[1]-win[0]>best[1]-best[0]?win:best,null);
 const incoming=transfers.map(t=>({...t,slot:after.get(t.id)||null}));
 const changed=[];let stillWaiting=0;
 for(const t of dest.tasks){
  if(!t.left)continue;
  const was=before.get(t.id)||null,now=after.get(t.id)||null;
  if(!was&&!now)stillWaiting++;
  if(was?.from!==now?.from||was?.to!==now?.to)changed.push({id:t.id,title:t.title,was,now});
 }
 return {next,incoming,changed,stillWaiting,largestGap,existing:!!w.days[to]};
}
function repeat(w,{start,end,weekdays,ids}){
req(dateOK(start)&&dateOK(end)&&start>w.selected&&end>=start&&end<=addDate(start,27),'Choose up to 28 days after the source date.');
req(Array.isArray(weekdays)&&weekdays.length&&weekdays.every(x=>n(x,0,6)),'Choose at least one weekday.');
const v=clone(w),source=w.days[w.selected],copied=[],skipped=[],picked=new Set(ids);
req(Array.isArray(ids)&&[...picked].every(id=>source.tasks.some(t=>t.id===id)||source.anchors.some(a=>a.id===id)),'Invalid repeat selection.');
for(let k=start;k<=end;k=addDate(k,1)){if(!weekdays.includes(new Date(k+'T12:00:00Z').getUTCDay()))continue;if(v.days[k]){skipped.push(k);continue}
v.days[k]={start:source.start,end:source.end,cursor:source.start,anchors:clone(source.anchors.filter(a=>picked.has(a.id))),tasks:source.tasks.filter(t=>picked.has(t.id)).map(t=>({...t,left:t.estimate,note:''}))};copied.push(k)}
validate(v);return {next:v,copied,skipped}}
function demo(key){let w=workspace(key),d=w.days[key];Object.assign(d,{start:780,cursor:780,end:1020,anchors:[{id:'review',title:'Design review',from:870,to:900},{id:'pickup',title:'School pickup',from:975,to:995}],tasks:[['proposal','Finish the client proposal',65,0],['forms','Submit school forms',25,0],['budget','Review the monthly budget',45,1],['notes','Summarize interview notes',25,1],['receipts','Sort receipts',20,2]].map(([id,title,estimate,priority])=>({id,title,estimate,left:estimate,priority,note:''}))});return w}
const api={validate,plan,revise,checkpoint,finish,move,previewMove,repeat,blank,workspace,parse,clone,hm,minutes,addDate,dayKey,demo,dateOK};if(typeof module!=='undefined'&&module.exports)module.exports=api;else g.Rejoinary=api;
})(globalThis);
