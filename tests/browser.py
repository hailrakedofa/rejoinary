"""Real UI acceptance. CHROMIUM may point at an existing headless Chrome/Chromium.
No network access is needed by the app, or by this test with installed prerequisites.
"""
from pathlib import Path
from datetime import datetime, timezone
from playwright.sync_api import sync_playwright, expect
import json, os, tempfile, hashlib
root=Path(__file__).resolve().parents[1]
uri=(root/'index.html').as_uri()
def run():
 (root/'qa').mkdir(exist_ok=True)
 with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None,headless=True)
  with tempfile.TemporaryDirectory() as temp:
   context=browser.new_context(viewport={'width':1366,'height':900},accept_downloads=True)
   page=context.new_page();page.set_default_timeout(3500);errors=[];requests=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('request',lambda r:requests.append(r.url))
   enter=lambda title:page.get_by_role('button',name=title,exact=True).click()
   label=lambda name:page.get_by_label(name,exact=True)
   page.goto(uri);assert page.get_by_role('heading',name='Start this day').is_visible()
   enter('Try a sample day');assert page.get_by_text('Example day',exact=True).is_visible()
   enter('Repair my day');label('Interruption started at').fill('13:15');label('Work you paused').select_option('proposal');label('Minutes already worked on this task').fill('15');label('Where to pick up (optional)').fill('Check the figure in section two.');enter('Preview changes')
   assert page.get_by_text('13:50',exact=True).is_visible();assert page.get_by_text('2 appointment(s) remain fixed.',exact=False).is_visible()
   enter('Apply repair');assert page.get_by_text('Check the figure in section two.',exact=False).is_visible();assert page.locator('.time').filter(has_text='14:30–15:00').is_visible()
   assert page.locator('.offgrid .task').count()>0
   page.screenshot(path=str(root/'qa'/'desktop.png'));enter('Undo last change');assert page.locator('.offgrid .task').count()==0
   enter('Exit example');assert page.get_by_role('heading',name='Start this day').is_visible()
   enter('Add my first task');label('Task name').fill('<script>literal title</script>');label('Estimate (minutes)').fill('45');enter('Add task')
   enter('+ Fixed time');label('Appointment').fill('Keep 10 AM');label('From').fill('10:00');label('To').fill('10:40');enter('Save appointment')
   enter('+ Fixed time');label('Appointment').fill('Impossible overlap');label('From').fill('10:15');label('To').fill('10:50');enter('Save appointment');assert 'overlap' in page.locator('#error').inner_text();enter('Cancel')
   page.reload();assert page.get_by_text('<script>literal title</script>',exact=True).count()==1;assert page.get_by_text('Keep 10 AM',exact=True).count()==1
   enter('Repair my day');label('Interruption started at').fill('09:05');label('Work you paused').select_option(index=1);label('Minutes already worked on this task').fill('5');label('Where to pick up (optional)').fill('Open the revised table');enter('Preview changes');enter('Apply repair')
   enter('Carry forward');nextdate=label('Destination date').input_value();enter('Preview destination');enter('Move selected work');enter('Task queue');assert page.get_by_text('Open the revised table',exact=False).is_visible();assert '40m remaining' in page.locator('.task').inner_text();assert page.get_by_text('Keep 10 AM',exact=True).count()==0
   enter('Backup')
   with page.expect_download() as dl:enter('Download backup')
   backup=Path(temp)/'plan.json';dl.value.save_as(backup);data=json.loads(backup.read_text());assert data['selected']==nextdate and len(data['days'])==2
   page.locator('#upload').set_input_files({'name':'broken.json','mimeType':'application/json','buffer':b'{"format":"foreign"}'});expect(page.locator('#notice')).to_contain_text('Not a supported')
   page.locator('#upload').set_input_files(str(backup));expect(page.get_by_role('heading',name='Replace this workspace?')).to_be_visible();enter('Restore backup');assert page.get_by_text('Open the revised table',exact=False).is_visible()
   enter('Done');assert page.locator('.task').get_by_text('Normal · Done').is_visible();enter('Reopen');assert '45m remaining' in page.locator('.task').inner_text()
   enter('Daybook');assert page.locator('.dayrow').count()==2;page.locator('.dayrow').first.get_by_role('button',name='Remove').click();enter('Remove day');assert page.locator('.dayrow').count()==1;enter('Day plan');enter('Undo last change')
   enter('Repeat routine');enter('Preview routine');assert page.get_by_role('heading',name='Review new days').is_visible();enter('Create days');enter('Daybook');assert page.locator('.dayrow').count()>2;enter('Day plan');enter('Undo last change')
   page.set_viewport_size({'width':360,'height':800});assert page.evaluate('document.documentElement.scrollWidth<=innerWidth');enter('Repair my day');assert page.locator('dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth');page.keyboard.press('Escape');assert not page.locator('dialog').is_visible()
   page.screenshot(path=str(root/'qa'/'narrow.png'))
   # Two tabs share the same path: a stale writer must never overwrite a newer saved workspace.
   other=context.new_page();other.goto(uri);other.get_by_role('button',name='+ Task',exact=True).click();other.get_by_label('Task name',exact=True).fill('Pending edit')
   enter('+ Task');label('Task name').fill('Saved in first tab');enter('Add task')
   other.get_by_role('button',name='Add task',exact=True).click();assert 'Another tab changed' in other.locator('#error').inner_text()
   # Reload and replay from the same local entry with the network disabled.
   context.set_offline(True);page.reload();assert page.get_by_text('Saved in first tab',exact=True).count()>=1
   assert not errors,errors;assert all(x.startswith(('file:','data:','blob:')) for x in requests),requests
   context.close()
   # If local storage is corrupt, preserve original bytes and warn before allowing temporary planning.
   local=browser.new_context();pg=local.new_page();pg.goto(uri);pg.evaluate("localStorage.setItem('rejoinary-v1','broken')");pg.reload();assert pg.locator('#warning').is_visible();pg.get_by_role('button',name='Add my first task',exact=True).click();pg.get_by_label('Task name',exact=True).fill('Memory only');pg.get_by_role('button',name='Add task',exact=True).click();assert pg.evaluate("localStorage.getItem('rejoinary-v1')")=='broken';local.close()
   # Controlled clock and exact completion checkpoint on today's plan.
   clock=browser.new_context(viewport={'width':1280,'height':900},timezone_id='UTC')
   cp=clock.new_page();cp.clock.set_fixed_time(datetime(2026,12,29,10,0,tzinfo=timezone.utc));cp.goto(uri)
   fixture={'format':'rejoinary','version':1,'selected':'2026-12-29','days':{}}
   payload={'start':540,'cursor':540,'end':1020,'anchors':[{'id':'meet','title':'Meeting','from':630,'to':660}],'tasks':[{'id':'one','title':'First hour','estimate':60,'left':60,'priority':0,'note':''},{'id':'two','title':'Next half hour','estimate':30,'left':30,'priority':1,'note':''}]}
   for k in ['2026-12-28','2026-12-29','2026-12-30']:fixture['days'][k]=payload
   def seed(p,data):p.evaluate("(x)=>localStorage.setItem('rejoinary-v1',JSON.stringify(x))",data);p.reload()
   def current(p):return p.evaluate("JSON.parse(localStorage.getItem('rejoinary-v1'))")
   seed(cp,fixture)
   cp.locator('.task').first.get_by_role('button',name='Done').click();assert cp.get_by_label('Plan from',exact=True).input_value()=='10:00'
   cp.get_by_role('button',name='Complete and replan').click();assert cp.locator('.time').filter(has_text='10:00–10:30').is_visible();assert cp.locator('.time').filter(has_text='09:00–09:30').count()==0;assert cp.locator('.time').filter(has_text='10:30–11:00').is_visible()
   data=current(cp);assert data['days']['2026-12-29']['cursor']==600 and data['days']['2026-12-29']['tasks'][0]['left']==0
   assert data['days']['2026-12-28']==payload and data['days']['2026-12-30']==payload
   cp.get_by_role('button',name='Undo last change').click();cp.locator('.task').first.get_by_role('button',name='Done').click();cp.get_by_label('Plan from').fill('10:45');cp.get_by_role('button',name='Complete and replan').click();assert cp.locator('.time').filter(has_text='11:00–11:30').is_visible();assert current(cp)['days']['2026-12-29']['cursor']==645
   for k in ['2026-12-28','2026-12-30']:
    cp.get_by_role('button',name='Change date').click();cp.get_by_label('Date',exact=True).fill(k);cp.get_by_role('button',name='Open day').click();cp.locator('.task').first.get_by_role('button',name='Done').click()
    assert not cp.locator('dialog').is_visible();assert current(cp)['days'][k]['cursor']==540
   # Long imported titles/notes and multiple control groups must not force page/document reflow.
   long='W'*120;long_note='N'*500
   large={'format':'rejoinary','version':1,'selected':'2026-12-29','days':{'2026-12-29':{'start':540,'end':1020,'cursor':540,'anchors':[{'id':'fixed','title':long,'from':600,'to':990}],'tasks':[{'id':'too-long','title':long,'estimate':90,'left':90,'priority':0,'note':long_note}]}}}
   seed(cp,large)
   def fits(p):
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth'),p.evaluate('({actual:document.documentElement.scrollWidth,viewport:innerWidth})')
    assert p.locator('.panel').evaluate_all('(es)=>es.every(e=>e.scrollWidth<=e.clientWidth+1)')
    if p.locator('dialog').is_visible():
     assert p.locator('dialog').evaluate('(d)=>d.scrollWidth<=d.clientWidth+1')
     for field in p.locator('fieldset').all():assert field.evaluate('(d)=>d.scrollWidth<=d.clientWidth+1')
   for width in [320,360,1280]:
    cp.set_viewport_size({'width':width,'height':900});fits(cp)
    cp.screenshot(path=str(root/'qa'/f'long-{width}.png'),full_page=True)
    for button in ['Repair my day','Carry forward','Repeat routine']:
     cp.get_by_role('button',name=button,exact=True).click();fits(cp);cp.keyboard.press('Escape')
    cp.locator('.task').first.get_by_role('button',name='Done').click();fits(cp);cp.keyboard.press('Escape')
   clock.close()
   # Corruption recovery: user must opt into replacing the observed damaged bytes,
   # memory-only import does not claim success, and successful recovery survives reload.
   ctx=browser.new_context();rec=ctx.new_page();rec.goto(uri)
   def load_backup(pg,dat):
    pg.get_by_role('button',name='Backup',exact=True).click();pg.locator('#upload').set_input_files({'name':'valid.json','mimeType':'application/json','buffer':json.dumps(dat).encode()});expect(pg.get_by_role('heading',name='Recover from backup')).to_be_visible()
   rec.evaluate("localStorage.setItem('rejoinary-v1','BROKEN')");rec.reload();assert rec.locator('#warning').is_visible()
   load_backup(rec,fixture);rec.get_by_role('button',name='Open in memory only').click()
   assert rec.get_by_text('First hour',exact=True).count()>0 and rec.locator('#status').inner_text()=='Memory only'
   assert 'not saved' in rec.locator('#notice').inner_text().lower();assert rec.evaluate("localStorage.getItem('rejoinary-v1')")=='BROKEN'
   rec.reload();assert rec.get_by_text('First hour',exact=True).count()==0
   load_backup(rec,fixture);rec.get_by_role('button',name='Recover and save').click()
   assert rec.locator('#status').inner_text()=='On this device' and not rec.locator('#warning').is_visible();assert current(rec)==fixture
   rec.reload();assert rec.get_by_text('First hour',exact=True).count()>0
   rec.evaluate("localStorage.setItem('rejoinary-v1','BROKEN AGAIN')");rec.reload();load_backup(rec,fixture)
   other=ctx.new_page();other.goto(uri);other.evaluate("(x)=>localStorage.setItem('rejoinary-v1',JSON.stringify(x))",large)
   rec.get_by_role('button',name='Recover and save').click()
   assert 'Another tab changed' in rec.locator('#error').inner_text();assert current(rec)==large
   rec.get_by_role('button',name='Cancel',exact=True).click();rec.reload();assert rec.get_by_text(long,exact=True).count()>=1
   ctx.close()
   ctx=browser.new_context();quota=ctx.new_page();quota.goto(uri)
   quota.evaluate("localStorage.setItem('rejoinary-v1','DAMAGED')");quota.reload();load_backup(quota,fixture)
   quota.evaluate("()=>{Storage.prototype.setItem=function(){throw Error('quota')}}");quota.get_by_role('button',name='Recover and save').click()
   assert 'Storage is full or unavailable' in quota.locator('#error').inner_text()
   assert quota.evaluate("localStorage.getItem('rejoinary-v1')")=='DAMAGED' and quota.locator('#status').inner_text()=='Memory only'
   quota.get_by_role('button',name='Open in memory only').click();assert 'not saved' in quota.locator('#notice').inner_text().lower()
   ctx.close()
   # Simulate browser policy denying reads entirely; no recovery write can be attempted.
   ctx=browser.new_context();denied=ctx.new_page();denied.add_init_script("Storage.prototype.getItem=function(){throw Error('read denied')}; Storage.prototype.setItem=function(){throw Error('write denied')};");denied.goto(uri)
   load_backup(denied,fixture);assert denied.get_by_role('button',name='Recover and save').count()==0
   denied.get_by_role('button',name='Open in memory only').click();assert denied.locator('#status').inner_text()=='Memory only'
   ctx.close()
   print('PASS: file entry, example isolation, fixed appointment preservation, repair diff, typed return note, undo, overlapping appointment rejection, literal HTML, persist & reload, carry forward, validated backup roundtrip, completed/reopen, archive/remove+undo, routine preview/week/create+undo, narrow layout (360 px), Escape, stale-tab conflict, corrupt-storage preservation, offline reload; no JS errors / zero external requests. Also: fixed 10:00 completion and custom 10:45 checkpoint, untouched past/future dates, 320/360/1280 long-text reflow, persistent-vs-memory-only recovery, corrupted-snapshot reload, stale recovery conflict, quota failure, denied-storage case.')
   print('Browser:',browser.version)
  browser.close()
if __name__=='__main__':run()
