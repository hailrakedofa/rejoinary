'use strict';
(()=>{
const E=globalThis.Rejoinary, KEY='rejoinary-v1', $=id=>document.getElementById(id), view=$('view'),dlg=$('sheet'), form=$('form'), F=$('fields');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const B=(act,txt,css='',id='')=>'<button type="button" data-act="'+act+'" data-id="'+esc(id)+'" class="'+css+'">'+esc(txt)+'</button>';
const lab=(title,name,val,type='text',other='')=>'<label>'+title+'<input name="'+name+'" type="'+type+'" value="'+esc(val)+'" '+other+'></label>';const opt=(v,label,current)=>'<option value="'+esc(v)+'"'+(String(v)===String(current)?' selected':'')+'>'+esc(label)+'</option>';
const area=(title,name,val)=>'<label>'+title+'<textarea name="'+name+'" maxlength="500">'+esc(val)+'</textarea></label>';
const fmt=(m)=>m>=60?Math.floor(m/60)+'h'+(m%60?' '+(m%60)+'m':''):m+'m',span=s=>s?E.hm(s.from)+'–'+E.hm(s.to):'Not scheduled';
const nice=key=>new Intl.DateTimeFormat('en',{weekday:'short',month:'short',day:'numeric',year:'numeric'}).format(new Date(key+'T12:00:00'));const priorities=['Essential','Normal','If time'];
let today=E.dayKey(), saved=E.workspace(today), w=saved, page='desk',demo=false,raw=null,rawKnown=false,blocked=false,undo=[],submit=null,timer=null,busy=false;
function notice(t){$('notice').textContent=t;clearTimeout(timer);timer=setTimeout(()=>{$('notice').textContent=''},3600)}
function warn(t){$('warning').textContent=t}
try{raw=localStorage.getItem(KEY);rawKnown=true;if(raw!==null)saved=w=E.parse(raw);else {const t=KEY+'-test';localStorage.setItem(t,'1');localStorage.removeItem(t)}}catch(e){blocked=true;warn('Local storage was unavailable or the saved data could not be opened. Nothing has been overwritten. You can work in memory and export a backup.')}
function encode(v){E.validate(v);let encoded=JSON.stringify(v);if(new TextEncoder().encode(encoded).length>2*1024*1024)throw Error('This workspace exceeds 2 MiB. Export a backup and remove old days.');return encoded}
function saveVerified(encoded){
if(!rawKnown)throw Error('The original storage could not be read. Reload before trying persistent recovery; or open the backup in memory only.');
let current;try{current=localStorage.getItem(KEY)}catch{throw Error('Cannot read this browser’s storage. Nothing could be verified. Export your memory-only plan or try again.')}
if(current!==raw)throw Error('Another tab changed this workspace. Close this form and reload to use the newer plan.');try{localStorage.setItem(KEY,encoded)}catch{throw Error('Storage is full or unavailable. No change was applied to the running plan.')}
let check;try{check=localStorage.getItem(KEY)}catch{throw Error('Could not verify the saved copy. Reload and inspect the workspace or export before editing again.')}
if(check!==encoded)throw Error('Could not verify the saved copy. Another tab may have changed it. Reload before continuing.');
raw=encoded;rawKnown=true;
}
function commit(v,msg){let encoded=encode(v);
if(v.selected!==w.selected)monthKey=null;
if(!demo&&!blocked)saveVerified(encoded);
undo.push(w);if(undo.length>12)undo.shift();w=v;if(!demo)saved=w;render();if(msg)notice(msg+(!demo&&blocked?' Memory only; not saved.':''));
}
function recover(v){let encoded=encode(v);saveVerified(encoded);blocked=false;w=saved=v;undo=[];page='desk';warn('');render();notice('Backup recovered and saved on this device.')}
function observedMinute(d){let now=new Date();return !demo&&w.selected===E.dayKey(now)?Math.min(d.end,Math.max(d.cursor,now.getHours()*60+now.getMinutes())):d.cursor}
function alter(fn,msg){let v=E.clone(w);fn(v.days[v.selected],v);commit(v,msg)}
function uid(){return globalThis.crypto?.randomUUID?.()||'i'+Date.now().toString(36)+Math.random().toString(36).slice(2)}
function daysummary(d){return d.tasks.filter(t=>!t.left).length+'/'+d.tasks.length+' finished · '+d.anchors.length+' fixed'}
const dparts=(key,opts)=>new Intl.DateTimeFormat('en-GB',opts).format(new Date(key+'T12:00:00Z'));
let mode='agenda', monthKey=null, printMode=null, dialogTrigger=null;
function monthPanel(key){
 const month=monthKey||key.slice(0,7), first=new Date(month+'-01T12:00:00Z'), y=first.getUTCFullYear(),m=first.getUTCMonth();
 const offset=(first.getUTCDay()+6)%7,last=new Date(Date.UTC(y,m+1,0)).getUTCDate();
 let cells=Array.from({length:offset},()=>'<span></span>').join('');
 for(let n=1;n<=last;n++){
  const k=month+'-'+String(n).padStart(2,'0'),planned=!!w.days[k],current=k===key;
  const meta=current?'selected':planned?'saved day':'new day';
  cells+='<button type="button" data-act="calendar-date" data-id="'+k+'" class="calday'+(planned?' saved':'')+'" tabindex="'+(current||(month!==key.slice(0,7)&&n===1)?0:-1)+'" aria-label="'+esc(nice(k)+', '+meta)+'"'+(current?' aria-current="date"':'')+'>'+n+'</button>';
 }
 const arrow=(a,t,title,disabled)=>'<button type="button" data-act="'+a+'" class="arrow" aria-label="'+title+'"'+(disabled?' disabled':'')+'>'+t+'</button>';
 return '<section aria-label="Calendar" class="month"><div class="monthhead"><strong>'+dparts(month+'-01',{month:'long',year:'numeric',timeZone:'UTC'})+'</strong><div>'+arrow('month-prev','‹','Previous month',month==='1900-01')+arrow('month-next','›','Next month',month==='2199-12')+'</div></div><div class="calgrid"><div class="weeknames" aria-hidden="true">'+['M','T','W','T','F','S','S'].map(x=>'<span>'+x+'</span>').join('')+'</div>'+cells+'</div></section>';
}
function ruler(d,p){
 const W=1000, pos=t=>(t-d.start)*W/(d.end-d.start),rect=(start,end,cls)=>'<rect class="'+cls+'" x="'+pos(start)+'" y="6" height="15" width="'+Math.max(0,pos(end)-pos(start))+'"/>';
 return '<div class="ruler" aria-label="Time allocation. Exact times follow in the agenda."><div class="ruler-labels"><span>'+E.hm(d.start)+'</span><span>'+E.hm(d.end)+'</span></div><svg viewBox="0 0 1000 27" preserveAspectRatio="none" aria-hidden="true"><rect class="open-block" x="0" y="6" width="1000" height="15"/>'+rect(d.start,d.cursor,'elapsed-block')+p.slots.map(x=>rect(x.from,x.to,'plan-block')).join('')+d.anchors.map(x=>rect(x.from,x.to,x.to<=d.cursor?'past-block':'fixed-block')).join('')+'<line x1="'+pos(d.cursor)+'" x2="'+pos(d.cursor)+'" y1="1" y2="26" class="cut"/></svg><div class="key"><span><i class="work-key"></i>Task</span><span><i class="fixed-key"></i>Fixed</span><span><i class="open-key"></i>Open</span>'+(d.cursor>d.start?'<span><i class="elapsed-key"></i>Elapsed</span>':'')+'</div></div>';
}
function render(){
 $('status').textContent=demo?'Example · not saved':blocked?'Memory only':'On this device';
 document.querySelectorAll('.nav').forEach(n=>{if(n.dataset.act===page)n.setAttribute('aria-current','page');else n.removeAttribute('aria-current')});
 const d=w.days[w.selected],p=E.plan(d);
 const demoLine=demo?'<aside class="example"><strong>Example day</strong><span>This copy doesn’t change your plans.</span>'+B('leaveDemo','Exit example','text')+'</aside>':'';
 if(page==='archive'){view.innerHTML='<div class="utility"><div class="titlebar"><h1>Daybook</h1>'+B('pickday','Open a date','primary')+'</div><p class="note">Saved plans on this device, newest first.</p>'+demoLine+'<ul class="days">'+Object.keys(w.days).sort().reverse().map(k=>'<li class="dayrow"><div><b>'+nice(k)+'</b><small>'+daysummary(w.days[k])+'</small></div>'+B('readDay','Open','sub',k)+B('delDay','Remove','text',k)+'</li>').join('')+'</ul></div>';return}
 if(page==='backup'){view.innerHTML='<div class="utility"><h1>Backup</h1>'+demoLine+'<section class="transfer"><h2>Save a copy</h2><p>Download all dates and return notes in a readable JSON file. Keep it private.</p>'+B('export','Download backup','primary')+'</section><section class="transfer"><h2>Restore a copy</h2><p>Choose a file to preview its date range. Nothing changes until you confirm. Restoring replaces your current plans.</p><label>Choose Rejoinary JSON<input id="upload" type="file" accept="application/json,.json"></label></section></div>';return}
 const empty=!d.tasks.length&&!d.anchors.length;
 const timeline=[...p.slots,...d.anchors.map(a=>({...a,kind:'fixed'})),...p.windows.map(([from,to])=>({from,to,kind:'free',title:'Open time'}))].sort((a,b)=>a.from-b.from);
 const dateTitle=dparts(w.selected,{weekday:'long',timeZone:'UTC'}), dateSub=dparts(w.selected,{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
 const desc=t=>priorities[t.priority]+' · '+(t.left?fmt(t.left)+' remaining'+(t.left!==t.estimate?' / '+fmt(t.estimate)+' estimated':''):'Done');
 const resume=t=>t&&t.note&&t.left?'<p class="bookmark"><b>Resume:</b> '+esc(t.note)+'</p>':'';
 const taskButtons=t=>'<div class="entry-actions">'+B('task','Edit','sub',t.id)+(t.left?B('finish','Done','sub',t.id):B('restore','Reopen','sub',t.id))+'</div>';
 const taskRow=t=>'<li class="task"><div class="spec"><b>'+esc(t.title)+'</b><small>'+esc(desc(t))+'</small>'+resume(t)+'</div>'+taskButtons(t)+'</li>';
 const when=s=>'<span class="time"><span>'+E.hm(s.from)+'</span><span class="to">–'+E.hm(s.to)+'</span></span>';
 const slot=s=>{const t=s.kind==='task'?d.tasks.find(t=>t.id===s.id):null,kind=t?'Task':s.kind==='fixed'?(s.to<=d.cursor?'Past appointment':s.from<d.cursor?'Appointment in progress':'Fixed appointment'):'Unallocated';
 return '<li class="slot '+s.kind+'">'+when(s)+'<div class="spec"><b>'+esc(s.title)+'</b><small>'+kind+' · '+fmt(s.to-s.from)+'</small>'+resume(t)+'</div>'+(t?taskButtons(t):s.kind==='fixed'?'<div class="entry-actions">'+B('anchor','Edit','sub',s.id)+'</div>':'')+'</li>'};
 const tab=(a,t,chosen)=>'<button type="button" data-act="'+a+'" class="switch" aria-pressed="'+chosen+'">'+t+'</button>';
 const waiting=p.waiting.length?'<section class="offgrid"><h3>Can’t fit today <span>('+p.waiting.length+')</span></h3><p>These tasks need more uninterrupted time. Shorten an estimate or carry the work to another date.</p><ul class="tasklist">'+p.waiting.map(taskRow).join('')+'</ul>'+B('carry-waiting','Find another day for this work','sub')+'</section>':'';
 const blank='<div class="first"><h2>Start this day</h2><p>Add the first piece of work and an estimate. Put appointments in as fixed time so the plan can work around them.</p><div class="row">'+B('task','Add my first task','primary')+B('anchor','Add fixed time','sub')+'</div>'+(!demo?'<p class="try">Want a filled-in timetable? '+B('demo','Try a sample day','text')+'</p>':'')+'</div>';
 const clock='<div class="clockline"><span class="checkpoint">Planning from <b>'+E.hm(d.cursor)+'</b></span><span class="workwindow">Workday '+E.hm(d.start)+'–'+E.hm(d.end)+'</span></div>';
 const agenda=empty?blank:'<div class="table-head"><span>Time</span><span>Plan</span></div><ol class="timeline">'+timeline.map(slot).join('')+'</ol>'+(!timeline.length?'<p class="empty">No time remains in this working day.</p>':'')+waiting;
 const q='<h2 class="sr">Task queue</h2><p class="queuenote">Tasks are scheduled by priority, in entry order within each priority.</p><ul class="tasklist">'+(d.tasks.length?d.tasks.map(taskRow).join(''):'<li class="empty">No tasks yet. Add an estimate to put work in the timetable.</li>')+'</ul>';
 const rail='<aside class="rail" aria-label="Calendar and day tools">'+monthPanel(w.selected)+'<section class="railtools"><h2>Plan settings</h2>'+B('hours','Work hours','rail-action')+B('marker','Planning point','rail-action')+B('carry','Carry forward','rail-action')+B('repeat','Repeat routine','rail-action')+'</section><div class="railtools ancillary">'+B('print','Print this plan','rail-action')+(undo.length?B('undo','Undo last change','rail-action'):'')+'</div></aside>';
 view.innerHTML='<div class="desk"><article class="sheet">'+demoLine+'<div class="titlebar"><div><h1>'+dateTitle+'</h1><p class="dateline">'+dateSub+'</p></div>'+B('pickday','Change date','sub')+'</div>'+clock+ruler(d,p)+'<div class="planline"><p>'+(!empty?fmt(p.load)+' unfinished · '+fmt(p.capacity)+' available after appointments':'No tasks or appointments yet')+'</p>'+(!empty?B('repair','Repair my day','primary'):'')+'</div><div class="sectionhead"><div class="switches" aria-label="Planner view">'+tab('mode-agenda','Agenda',mode==='agenda')+tab('mode-queue','Task queue',mode==='queue')+'</div>'+(!empty||mode==='queue'?'<div class="row">'+B('anchor','+ Fixed time','sub')+B('task','+ Task','sub')+'</div>':'')+'</div><section class="panel draw" aria-label="'+(mode==='agenda'?'Agenda':'Task queue')+'">'+(mode==='agenda'?agenda:q)+'</section></article>'+rail+'</div>';
}
function show(title,html,buttons,fn,focusTitle=false){$('sheet-title').textContent=title;F.innerHTML=html;$('actions').innerHTML=buttons;$('error').textContent='';submit=fn;if(!dlg.open){const t=document.activeElement; dialogTrigger=t?.closest('button[data-act]')?{action:t.dataset.act,id:t.dataset.id||'',label:t.getAttribute('aria-label')}:null;dlg.showModal()};const focus=focusTitle?$('sheet-title'):(F.querySelector('input:not([type=checkbox]),textarea,select')||$('actions').querySelector('button'));focus?.focus();if(focusTitle)dlg.scrollTop=0}
const saveBtn=t=>'<button class="primary" type="submit">'+esc(t)+'</button>'+B('close','Cancel');
function close(){if(dlg.open)dlg.close()}
dlg.addEventListener('close',()=>{if(dlg.open)return; const t=dialogTrigger;dialogTrigger=null;
 if(!t||document.activeElement!==document.body)return;
 const target=[...document.querySelectorAll('button[data-act]')].find(b=>!b.closest('dialog')&&b.dataset.act===t.action&&(b.dataset.id||'')===t.id&&b.getAttribute('aria-label')===t.label);
 (target||view.querySelector('.switch[aria-pressed="true"]')||$('main')).focus({preventScroll:true});
});
window.addEventListener('beforeprint',()=>{if(page==='desk'&&mode!=='agenda'){printMode=mode;mode='agenda';render()}});
window.addEventListener('afterprint',()=>{if(printMode){mode=printMode;printMode=null;render()}});
view.addEventListener('keydown',e=>{
 const b=e.target.closest('.calday');if(!b)return;
 const date=new Date(b.dataset.id+'T12:00:00Z'),dow=(date.getUTCDay()+6)%7;
 const delta={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7,Home:-dow,End:6-dow}[e.key];
 if(delta===undefined||e.ctrlKey||e.metaKey||e.altKey)return;
 e.preventDefault();date.setUTCDate(date.getUTCDate()+delta);const k=date.toISOString().slice(0,10);
 if(!E.dateOK(k))return; if(k.slice(0,7)!==b.dataset.id.slice(0,7)){monthKey=k.slice(0,7);render()}
 const dest=[...view.querySelectorAll('.calday')].find(d=>d.dataset.id===k);if(!dest)return;
 view.querySelectorAll('.calday').forEach(d=>d.tabIndex=d===dest?0:-1);dest.focus();
});
form.addEventListener('submit',e=>{e.preventDefault();try{submit?.(Object.fromEntries(e.submitter?new FormData(form,e.submitter):new FormData(form)))}catch(err){$('error').textContent=err.message}});
function confirm(title,body,button,fn){show(title,'<p>'+esc(body)+'</p>',saveBtn(button),()=>{fn();close()})}
// The whole carry flow is a draft until the final transaction passes normal save checks.
function chooseCarry(source,to,ids){
 const tasks=source.days[source.selected].tasks.filter(t=>t.left),picked=new Set(ids);
 const choices=tasks.map(t=>'<label class="checkline"><input type="checkbox" name="ids" value="'+esc(t.id)+'" '+(picked.has(t.id)?'checked':'')+'><span>'+esc(t.title)+'<small>'+fmt(t.left)+' left</small></span></label>').join('');
 const first=E.addDate(source.selected,1);
 show('Carry unfinished work forward','<p class="note">Choose work from '+esc(nice(source.selected))+'. Check the destination timetable before moving anything.</p>'+lab('Destination date','to',to,'date','required min="'+first+'" max="2199-12-31"')+'<fieldset><legend>Work to move</legend>'+choices+'</fieldset>',saveBtn('Preview destination'),f=>{
  const selected=new FormData(form).getAll('ids');
  const review=E.previewMove(source,f.to,selected);
  showCarry(source,f.to,selected,review);
 });
}
function showCarry(source,to,ids,review){
 const {next,incoming,changed,existing}=review,d=next.days[to];
 const unslotted=incoming.filter(t=>!t.slot).length,displaced=changed.filter(t=>t.was&&!t.now).length;
 const count=(n,word)=>n+' '+word+(n===1?'':'s');
 const timing=s=>s?span(s):'No slot';
 const loss=(n)=>n===1?'loses its slot':'lose their slots';
 const conflict=[unslotted?count(unslotted,'task')+' you’re moving '+(unslotted===1?'has':'have')+' no slot.':'',displaced?count(displaced,'existing task')+' '+loss(displaced)+'.':''].filter(Boolean).join(' ');
 const header='<p class="carry-meta">'+(existing?'Existing plan':'New day with default hours')+' · '+E.hm(d.start)+'–'+E.hm(d.end)+'<br>Planning from '+E.hm(d.cursor)+' · '+count(d.anchors.length,'fixed appointment')+'</p>';
 const moved=incoming.map(t=>'<li><div><strong>'+esc(t.title)+'</strong><small>'+fmt(t.left)+' remaining</small></div><span class="carry-time'+(t.slot?'':' carry-miss')+'">'+timing(t.slot)+'</span></li>').join('');
 const delta=changed.map(t=>'<li><div><strong>'+esc(t.title)+'</strong><small>Was '+timing(t.was)+'</small></div><span class="carry-time'+(t.now?'':' carry-miss')+'">'+(t.now?'Now ':'Now: ')+timing(t.now)+'</span></li>').join('');
 const changeList=delta?'<ul class="carry-list">'+delta+'</ul>':'<p class="note">'+(existing?'No existing task changes its slot.':'No work was previously planned here.')+'</p>';
 const gap=review.largestGap,gapText=gap?'Longest gap left: '+E.hm(gap[0])+'–'+E.hm(gap[1])+' ('+fmt(gap[1]-gap[0])+').':'No open time remains.';
 const fields=header+(conflict?'<p class="carry-conflict"><strong>'+esc(conflict)+'</strong><br>'+gapText+'</p>':'')+'<section class="carry-group" aria-labelledby="moving-label"><h3 id="moving-label">Moving from '+esc(nice(source.selected))+'</h3><ul class="carry-list">'+moved+'</ul></section><section class="carry-group" aria-labelledby="existing-label"><h3 id="existing-label">Changes to existing work</h3>'+changeList+(review.stillWaiting?'<p class="note">'+count(review.stillWaiting,'existing task')+' '+(review.stillWaiting===1?'remains':'remain')+' without a slot, unchanged.</p>':'')+'</section><p class="note carry-foot">Return notes and progress travel with the tasks. Fixed appointments stay put.</p>';
 show('Carry to '+nice(to)+'?',fields,'<button type="submit" class="primary">Move selected work</button><button id="adjust-carry" type="button" class="sub">Change date or tasks</button>'+B('close','Cancel'),()=>{
  if(w!==source)throw Error('This plan changed. Close the preview and choose the work again.');
  commit(next,'Moved '+count(incoming.length,'task')+' to '+nice(to)+'.');close();
 },true);
 $('adjust-carry').addEventListener('click',()=>chooseCarry(source,to,ids),{once:true});
}
function act(a,id){
const d=w.days[w.selected];
switch(a){
case 'close':close();return;
case 'mode-agenda':case 'mode-queue':mode=a==='mode-queue'?'queue':'agenda';render();view.querySelector('[data-act="'+a+'"]')?.focus();return;
case 'month-prev':case 'month-next':{const m=monthKey||w.selected.slice(0,7),dt=new Date(m+'-01T12:00:00Z');dt.setUTCMonth(dt.getUTCMonth()+(a==='month-next'?1:-1));const next=dt.toISOString().slice(0,7);if(next<'1900-01'||next>'2199-12')return;monthKey=next;render();view.querySelector('[data-act="'+a+'"]:not(:disabled)')?.focus();return}
case 'calendar-date':{if(!E.dateOK(id))return;monthKey=null;if(id!==w.selected)alter((_,v)=>{if(!v.days[id])v.days[id]=E.blank();v.selected=id});else render();view.querySelector('.calday[aria-current=date]')?.focus();return}

case 'desk':case 'archive':case 'backup':monthKey=null;page=a;render();return;
case 'demo':if(!demo){monthKey=null;mode='agenda';demo=true;undo=[];w=E.demo(E.dayKey());page='desk';render();notice('Example open. Try “Repair my day”.')}return;
case 'leaveDemo':monthKey=null;mode='agenda';demo=false;w=saved;undo=[];page='desk';render();return;
case 'print':window.print();return;
case 'guide':show('Planning help','<ol class="guide"><li><b>Protect the immovable.</b> Set work hours; add real appointments as fixed time.</li><li><b>Give work a size.</b> Capture tasks with a realistic remaining estimate. Large tasks need an uninterrupted slot; break them into separate steps if useful.</li><li><b>Interrupted?</b> Use Repair my day. Pick the current task, log only real progress and write the very next action. Preview, then apply.</li><li><b>End of day.</b> Mark work done or carry selected unfinished tasks into another date. Export a backup periodically.</li></ol><p class="note">Times are local wall-clock times on one date, not a timezone scheduler. Done on today’s plan proposes the current time and lets you confirm the exact planning point. Other dates retain their own saved clock. The planning point also advances through Repair or an explicit Planning point edit. No background monitoring or alarms.</p>',B('close','Got it','primary'),()=>close());return;
case 'pickday':show('Open a day',lab('Date','key',w.selected,'date','required min="1900-01-01" max="2199-12-31"'),saveBtn('Open day'),({key})=>{if(!E.dateOK(key))throw Error('Invalid date.');monthKey=null;alter((_,v)=>{if(!v.days[key])v.days[key]=E.blank();v.selected=key});page='desk';render();close()});return;
case 'delDay':confirm('Remove this entire day?',nice(id)+': '+daysummary(w.days[id])+'. Tasks and appointments from this date will be removed. Export a backup first if needed.','Remove day',()=>{alter((_,v)=>{delete v.days[id];let keys=Object.keys(v.days).sort();if(!keys.length){v.selected=today;v.days[today]=E.blank()}else if(v.selected===id)v.selected=keys.at(-1)},'Day removed. Undo is available in the day plan.');});return;
case 'readDay':monthKey=null;alter((_,v)=>{v.selected=id});page='desk';render();return;
case 'hours':show('Set working hours','<p class="note">Existing appointments must still fit. Moving your start later also moves the planning point.</p><div class="dual">'+lab('Start','a',E.hm(d.start),'time','required')+lab('Finish','b',E.hm(d.end),'time','required')+'</div>',saveBtn('Save hours'),({a,b})=>{alter(x=>{x.start=E.minutes(a);x.end=E.minutes(b);x.cursor=Math.min(x.end,Math.max(x.start,x.cursor))},'Work hours saved.');close()});return;
case 'task':{let t=id?d.tasks.find(x=>x.id===id):{title:'',estimate:30,left:30,priority:1,note:''};show(id?'Edit task':'Add task',lab('Task name','title',t.title,'text','required maxlength="120" placeholder="What do you want to finish?"')+'<div class="dual">'+lab('Estimate (minutes)','estimate',t.estimate,'number','required min="1" max="1439"')+(id?lab('Still needed (minutes)','left',t.left,'number','required min="0" max="1439"'):'')+'</div><label>Priority<select name="priority" aria-label="Priority">'+priorities.map((x,i)=>opt(i,x,t.priority)).join('')+'</select></label>'+area('First step when you return (optional)','note',t.note),saveBtn(id?'Save changes':'Add task')+(id?B('delTask','Delete task','danger',id):''),f=>{let task={id:id||uid(),title:f.title.trim(),priority:Number(f.priority),estimate:Number(f.estimate),left:Number(f.left??f.estimate),note:f.note.trim()};alter(x=>{if(id)x.tasks[x.tasks.findIndex(y=>y.id===id)]=task;else x.tasks.push(task)},'Queue updated.');close()});return}
case 'anchor':{let st=Math.min(d.end-1,d.cursor),t=id?d.anchors.find(x=>x.id===id):{title:'',from:st,to:Math.min(d.end,st+30)};show(id?'Edit fixed appointment':'Protect fixed time',lab('Appointment','title',t.title,'text','required maxlength="120"')+'<div class="dual">'+lab('From','a',E.hm(t.from),'time','required')+lab('To','b',E.hm(t.to),'time','required')+'</div>',saveBtn('Save appointment')+(id?B('delAnchor','Delete appointment','danger',id):''),f=>{let t={id:id||uid(),title:f.title.trim(),from:E.minutes(f.a),to:E.minutes(f.b)};alter(x=>{if(id)x.anchors[x.anchors.findIndex(y=>y.id===id)]=t;else x.anchors.push(t)},'Fixed time saved.');close()});return}
case 'delTask':case 'delAnchor':{let l=a==='delTask'?'tasks':'anchors';confirm('Remove this entry?',d[l].find(t=>t.id===id).title,'Remove',()=>alter(x=>{x[l]=x[l].filter(t=>t.id!==id)},'Removed. Undo is available.'));return}
case 'marker':{const mark=observedMinute(d);show('Advance the planning point','<p class="note">Elapsed time becomes unavailable; tasks are not marked done automatically. Appointments remain fixed.</p>'+lab('Plan from','marker',E.hm(mark),'time','required min="'+E.hm(d.cursor)+'" max="'+E.hm(d.end)+'"'),saveBtn('Apply planning point'),f=>{alter((x,v)=>{v.days[v.selected]=E.checkpoint(x,E.minutes(f.marker))},'Planning point updated.');close()});return}
case 'finish':{let t=d.tasks.find(q=>q.id===id);let apply=(marker=null)=>alter((x,v)=>{v.days[v.selected]=E.finish(x,id,marker)},marker===null?'Completed. Date’s planning point unchanged.':'Completed. Planning from '+E.hm(marker)+'.');if(!demo&&w.selected===E.dayKey()){show('Complete '+t.title,'<p class="note">The remaining work will be planned from the time below, not from a past free slot. This defaults to now within your working hours. You can adjust it to the exact time you want to resume.</p>'+lab('Plan from','marker',E.hm(observedMinute(d)),'time','required min="'+E.hm(d.cursor)+'" max="'+E.hm(d.end)+'"'),saveBtn('Complete and replan'),f=>{apply(E.minutes(f.marker));close()});return}apply();return}
case 'restore':alter(x=>{let t=x.tasks.find(q=>q.id===id);t.left=t.estimate},'Reopened at its full estimate.');return;
case 'undo':{if(!undo.length)return;let old=undo.pop();try{commit(old,'Change undone.');undo.pop();render()}catch(e){undo.push(old);throw e}return}
case 'repair':{if(d.cursor>=d.end){notice('This workday is over. Carry unfinished work into another date.');return}let available=d.tasks.filter(t=>t.left);let mins=Math.min(35,d.end-d.cursor);
show('Repair the rest of your day','<p class="note">Everything before the return time is past. Nothing is marked done unless you record it. Fixed appointments never move.</p><div class="dual">'+lab('Interruption started at','at',E.hm(d.cursor),'time','required')+lab('Delay (minutes)','delay',mins,'number','required min="0" max="1439"')+'</div><label>Work you paused<select name="task" aria-label="Work you paused">'+opt('','None','')+available.map(t=>opt(t.id,t.title,'')).join('')+'</select></label>'+lab('Minutes already worked on this task','logged',0,'number','required min="0" max="1439"')+area('Where to pick up (optional)','note',''),saveBtn('Preview changes'),f=>{let rev=E.revise(d,{at:E.minutes(f.at),delay:Number(f.delay),logged:Number(f.logged),task:f.task,note:f.note});show('Preview the repair','<p class="note">Planning from <b>'+E.hm(rev.next.cursor)+'</b>. '+d.anchors.length+' appointment(s) remain fixed.</p><div class="waiting"><b>'+rev.after.waiting.length+' task(s) without a slot</b><p>'+esc(rev.after.waiting.map(t=>t.title).join(', ')||'Everything remaining fits.')+'</p></div>'+rev.changes.map(c=>'<div class="diff"><b>'+esc(c.title)+'</b><small>'+span(c.prior)+' → '+(c.done?'Completed':span(c.new))+'</small></div>').join('')+(rev.changes.length?'':'<p class="note">No task start or finish times change.</p>'),saveBtn('Apply repair'),()=>{alter((x,v)=>{v.days[v.selected]=rev.next},'Plan repaired.');close()})});
F.querySelector('[name=task]').addEventListener('change',e=>{let t=available.find(t=>t.id===e.target.value);form.elements.note.value=t?.note||'';form.elements.logged.value=0;form.elements.logged.max=t?.left||0});return}
case 'carry':case 'carry-waiting':{
 const unfinished=d.tasks.filter(t=>t.left);
 if(!unfinished.length){notice('No unfinished work to carry forward.');return}
 if(w.selected==='2199-12-31'){notice('This is the last date Rejoinary supports. Choose an earlier source day.');return}
 const ids=(a==='carry-waiting'?E.plan(d).waiting:unfinished).map(t=>t.id);
 chooseCarry(w,E.addDate(w.selected,1),ids);return
}
case 'repeat':{let start=E.addDate(w.selected,1),end=E.addDate(w.selected,7);show('Prepare a recurring routine','<p class="note">Create up to four weeks of new days from this one. Pick the reusable work and fixed appointments. Progress and private notes are never copied; existing days are untouched.</p><div class="dual">'+lab('First date','start',start,'date','required')+lab('Last date','end',end,'date','required')+'</div><fieldset><legend>Repeat on</legend><div class="row">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((name,i)=>'<label class="checkline"><input type="checkbox" name="weekday" value="'+i+'" '+(i>0&&i<6?'checked':'')+'>'+name+'</label>').join('')+'</div></fieldset><fieldset><legend>Include in each new day</legend>'+[...d.anchors.map(a=>[a,'Fixed · '+span(a)]),...d.tasks.map(t=>[t,'Task · '+fmt(t.estimate)])].map(([item,desc])=>'<label class="checkline"><input type="checkbox" name="entry" value="'+esc(item.id)+'" '+(item.from!==undefined?'checked':'')+'><span>'+esc(item.title)+'<small>'+esc(desc)+'</small></span></label>').join('')+'<p class="note">Working hours are always included.</p></fieldset>',saveBtn('Preview routine'),f=>{let fd=new FormData(form),r=E.repeat(w,{start:f.start,end:f.end,weekdays:fd.getAll('weekday').map(Number),ids:fd.getAll('entry')});show('Review new days','<p><b>'+r.copied.length+' new day(s)</b> · '+r.skipped.length+' existing day(s) skipped.</p><p class="note">'+esc(r.copied.join(' · ')||'No dates will change.')+'</p>',r.copied.length?saveBtn('Create days'):B('close','Close'),()=>{commit(r.next,'Routine created. Open Daybook to browse.');close()})});return}
case 'export':{let u=URL.createObjectURL(new Blob([JSON.stringify(w)],{type:'application/json'})),a=document.createElement('a');a.href=u;a.download='rejoinary-'+(demo?'example-':'')+w.selected+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);return}
}}
document.addEventListener('click',e=>{let b=e.target.closest('button[data-act]');if(!b)return;e.preventDefault();try{act(b.dataset.act,b.dataset.id)}catch(err){if(dlg.open)$('error').textContent=err.message;else notice(err.message)}});
document.addEventListener('change',async e=>{if(e.target.id!=='upload'||busy)return;let f=e.target.files[0];if(!f)return;busy=true;try{if(f.size>2*1024*1024)throw Error('Backup limit is 2 MiB.');let v=E.parse(await f.text()),days=Object.keys(v.days).sort(),range=days.length+' day(s), '+days[0]+' through '+days.at(-1)+'.';
if(demo){confirm('Replace the example?',range+' This only changes the sample day, not your real workspace.','Restore example',()=>{page='desk';commit(v,'Backup restored in example only.')})}
else if(blocked){show('Recover from backup','<p>'+esc(range)+'</p><p class="note">Your original saved data could not be opened, or storage was unavailable. Recover and save will replace the previously observed bytes only if unchanged, then check that the new copy was really written. If you prefer not to alter storage, open in memory only and export before reloading.</p>',(rawKnown?'<button class="primary" type="submit" value="persistent" name="recovery">Recover and save</button>':'')+'<button type="submit" value="memory" name="recovery">Open in memory only</button>'+B('close','Cancel'),f=>{if(f.recovery==='persistent'){recover(v)}else if(f.recovery==='memory'){page='desk';commit(v,'Backup opened in memory.');}else throw Error('Choose a recovery mode.');close()});}
else{confirm('Replace this workspace?',range+' Current data will be replaced. Export first if you need it.','Restore backup',()=>{page='desk';commit(v,'Backup restored and saved on this device.')})}
}catch(err){notice(err.message)}finally{busy=false;e.target.value=''}});
window.addEventListener('storage',e=>{if(e.key===KEY&&!demo)warn('Another tab has changed this workspace. Reload before editing to avoid overwriting changes.')});render();
})();
