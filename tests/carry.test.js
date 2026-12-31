'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),E=require('../engine.js');
const monday='2027-01-04',tuesday='2027-01-05';
const task=(id,title,left,priority=1,estimate=left,note='')=>({id,title,left,estimate,priority,note});
const anchor=(id,from,to)=>({id,title:id,from,to});
function fixture(){
 const w=E.workspace(monday);
 Object.assign(w.days[monday],{start:540,end:600,cursor:585,anchors:[anchor('Lab',540,555)],tasks:[
  task('grant','Finish grant application',40,0,60,'Start with paragraph two.'),
  task('audit','Reconcile receipts',75,1),task('letter','Post letter',10,2)]});
 w.days[tuesday]={start:540,end:660,cursor:540,anchors:[anchor('Handoff',580,600)],tasks:[
  task('invoice','Send invoice',35),task('call','Call supplier',30,2),task('done','Already done',0,0,20,'Archived note')]};
 return w;
}
const pair=s=>s?[s.from,s.to]:null;
test('moving an essential task shows incoming fit, incoming overflow, displaced work and a shift, without changing source',()=>{
 const w=fixture(),snap=JSON.stringify(w),ids=['grant','audit'];
 const r=E.previewMove(w,tuesday,ids);
 assert.deepEqual(r.incoming.map(x=>[x.sourceId,x.id,x.left,pair(x.slot)]),[['grant','grant',40,[540,580]],['audit','audit',75,null]]);
 assert.deepEqual(r.changed.map(x=>[x.id,pair(x.was),pair(x.now)]),[['invoice',[540,575],[600,635]],['call',[600,630],null]]);
 assert.deepEqual(r.largestGap,[635,660]);assert.equal(r.stillWaiting,0);assert.equal(r.existing,true);assert.equal(JSON.stringify(w),snap);
 assert.deepEqual(r.next,E.move(w,tuesday,ids));assert.deepEqual(r.next.days[tuesday].anchors,w.days[tuesday].anchors);
 assert.deepEqual(r.next.days[monday].anchors,w.days[monday].anchors);assert.deepEqual(r.next.days[tuesday].tasks.slice(0,3),w.days[tuesday].tasks);
 assert.deepEqual(r.next.days[tuesday].tasks[3],w.days[monday].tasks[0]);assert.deepEqual(r.next.days[monday].tasks.map(t=>t.id),['letter']);
 assert.deepEqual(E.parse(JSON.stringify(r.next)),r.next);
});
test('collisions with a task, an anchor and a newly remapped id never conflate equal titles',()=>{
 const w=fixture(),d=w.days[tuesday];w.days[monday].tasks=[task('a','Same title',20,0,35,'note A'),task('a-m2','Same title',5,2,15,'note B')];
 d.tasks=[task('a','Same title',15,1,30,'original')];d.anchors=[anchor('a-m1',585,600)];
 const r=E.previewMove(w,tuesday,['a-m2','a']);assert.deepEqual(r.incoming.map(t=>[t.sourceId,t.id,pair(t.slot)]),[['a','a-m2',[540,560]],['a-m2','a-m2-m1',[575,580]]]);
 assert.deepEqual(r.changed.map(t=>[t.id,pair(t.was),pair(t.now)]),[['a',[540,555],[560,575]]]);assert.deepEqual(r.next.days[tuesday].tasks.map(t=>t.note),['original','note A','note B']);
});
test('shows a newly feasible existing task and counts already-unscheduled work separately',()=>{
 const w=fixture();w.days[monday].tasks=[task('new','Incoming',20,0)];
 Object.assign(w.days[tuesday],{end:660,anchors:[anchor('meet',600,620)],tasks:[task('a','A',50),task('b','B',30),task('c','C',20),task('large','Always too long',250)]});
 const r=E.previewMove(w,tuesday,['new']);assert.deepEqual(r.changed.map(t=>[t.id,pair(t.was),pair(t.now)]),[['a',[540,590],null],['b',[620,650],[560,590]],['c',null,[620,640]]]);assert.equal(r.stillWaiting,1);
});
test('new civil date uses the same blank-day window as the actual move and creates nothing until applied',()=>{
 const w=fixture(),newDate='2028-02-29',r=E.previewMove(w,newDate,['grant']);assert.equal(r.existing,false);assert.equal(w.days[newDate],undefined);assert.deepEqual(w.selected,monday);assert.deepEqual(r.changed,[]);assert.equal(r.stillWaiting,0);assert.deepEqual(pair(r.incoming[0].slot),[540,580]);assert.deepEqual(r.next.days[newDate],{...E.blank(),tasks:[w.days[monday].tasks[0]]});assert.equal(r.next.version,1);
});
test('uses the saved destination planning point, respects touching appointments and does not split a task',()=>{
 const w=fixture();Object.assign(w.days[tuesday],{start:530,end:620,cursor:555,tasks:[],anchors:[anchor('A',540,560),anchor('B',580,585),anchor('C',585,590)]});
 const r=E.previewMove(w,tuesday,['grant','letter']);assert.deepEqual(r.incoming.map(t=>pair(t.slot)),[null,[560,570]]);assert.equal(r.next.days[tuesday].cursor,555);
 w.days[tuesday].cursor=620;const closed=E.previewMove(w,tuesday,['letter']);assert.equal(closed.incoming[0].slot,null);assert.equal(closed.largestGap,null);
});
test('rejection is transactional for empty/invalid selection, completed tasks, day limits and capacity',()=>{
 const w=fixture();w.days[monday].tasks.push(task('done2','Finished',0,2,30));
 for(const [date,ids] of [[monday,['grant']],['2200-01-01',['grant']],[tuesday,[]],[tuesday,['done2']],[tuesday,['letter','missing']],[tuesday,null]]){
  const snap=JSON.stringify(w);assert.throws(()=>E.previewMove(w,date,ids));assert.equal(JSON.stringify(w),snap);
 }
 w.days[tuesday].tasks=Array.from({length:160},(_,i)=>task('q'+i,'Q',1));let snap=JSON.stringify(w);
 assert.throws(()=>E.previewMove(w,tuesday,['letter']),/Too many/);assert.equal(JSON.stringify(w),snap);
 const full=E.workspace(monday);full.days[monday].tasks=[task('x','X',1)];for(let i=1;i<366;i++)full.days[E.addDate(monday,i)]=E.blank();
 snap=JSON.stringify(full);assert.throws(()=>E.previewMove(full,'2029-01-01',['x']),/366/);assert.equal(JSON.stringify(full),snap);
 assert.equal(E.previewMove(full,tuesday,['x']).next.days[tuesday].tasks.length,1);
});
test('700 generated transfers agree with an independent minute-occupancy allocator and preserve the exact provenance',()=>{
 let seed=34;const rand=n=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed%n};
 function reference(d){
  const used=Array.from({length:d.end},(_,m)=>m<d.cursor||d.anchors.some(a=>a.from<=m&&m<a.to)),slots=new Map();
  for(let pr=0;pr<3;pr++)for(const t of d.tasks.filter(t=>t.left&&t.priority===pr))for(let m=d.cursor;m+t.left<=d.end;m++){
   if(!used.slice(m,m+t.left).some(Boolean)){used.fill(true,m,m+t.left);slots.set(t.id,[m,m+t.left]);break}
  }return slots;
 }
 for(let i=0;i<700;i++){
  const w=fixture(),src=w.days[monday],dest=w.days[tuesday];
  src.tasks=Array.from({length:6},(_,j)=>task('x'+j,'Same',1+rand(50),rand(3),60,'src'+j));
  dest.tasks=Array.from({length:6},(_,j)=>task('x'+j,'Same',rand(50),rand(3),60,'dest'+j));dest.cursor=540+rand(100);
  const ids=src.tasks.filter((_,j)=>j===0||rand(3)).map(t=>t.id),snapshot=JSON.stringify(w),r=E.previewMove(w,tuesday,ids);
  const old=reference(dest),now=reference(r.next.days[tuesday]);
  assert.deepEqual(r.incoming.map(t=>pair(t.slot)),r.incoming.map(t=>now.get(t.id)||null));
  assert.deepEqual(r.changed.map(t=>[t.id,pair(t.was),pair(t.now)]),dest.tasks.filter(t=>t.left&&JSON.stringify(old.get(t.id))!==JSON.stringify(now.get(t.id))).map(t=>[t.id,old.get(t.id)||null,now.get(t.id)||null]));
  assert.equal(r.stillWaiting,dest.tasks.filter(t=>t.left&&!old.has(t.id)&&!now.has(t.id)).length);
  assert.equal(JSON.stringify(w),snapshot);assert.deepEqual(r.incoming.map(t=>t.sourceId),ids);
  const out=r.next.days[tuesday].tasks;for(const t of r.incoming)assert.equal(out.find(x=>x.id===t.id).note,src.tasks.find(x=>x.id===t.sourceId).note);
 }
});
