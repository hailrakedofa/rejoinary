"""Exercise the two-date handoff from the supported file entry. Fixtures are synthetic."""
import json
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
SRC, DEST, FRESH = '2027-01-04', '2027-01-05', '2027-01-06'


def task(id, title, left, priority=1, estimate=None, note=''):
    return dict(id=id, title=title, left=left, estimate=estimate or left, priority=priority, note=note)


def fixture():
    return {'format': 'rejoinary', 'version': 1, 'selected': SRC, 'days': {
        SRC: dict(start=540, end=600, cursor=585,
                  anchors=[dict(id='desk', title='Morning handover', **{'from': 540, 'to': 555})],
                  tasks=[task('grant', 'Finish grant application', 40, 0, 60, 'Start with paragraph two.'),
                         task('audit', 'Reconcile receipts', 75), task('letter', 'Post letter', 10, 2)]),
        DEST: dict(start=540, end=660, cursor=540,
                   anchors=[dict(id='lab', title='Lab handoff', **{'from': 580, 'to': 600})],
                   tasks=[task('inv', 'Send invoice', 35), task('call', 'Call supplier', 30, 2),
                          task('already', 'Old completed work', 0, 0, 20, 'Keep this note.')])
    }}


def run():
    qa=ROOT/'qa';qa.mkdir(exist_ok=True)
    with sync_playwright() as pw:
        b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
        ctx=b.new_context(viewport={'width':1280,'height':900}, offline=True,timezone_id='UTC',accept_downloads=True)
        page=ctx.new_page();page.set_default_timeout(3500);bad=[];external=[]
        page.on('pageerror',lambda e:bad.append(str(e)))
        page.on('request',lambda r:external.append(r.url) if not r.url.startswith(('file:','blob:','data:')) else None)
        page.goto((ROOT/'index.html').as_uri())
        btn=lambda n: page.get_by_role('button',name=n,exact=True)
        click=lambda n: btn(n).click()
        def pick(x):
            click('Backup')
            page.locator('#upload').set_input_files(dict(name='synthetic-v1.json',mimeType='application/json',buffer=json.dumps(x).encode()))
            click('Restore backup')
        raw=lambda:page.evaluate("localStorage.getItem('rejoinary-v1')")
        def selected():return page.locator('input[name=ids]:checked').evaluate_all('(es)=>es.map(e=>e.value)')
        def fits():
            assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
            for x in page.locator('dialog[open],dialog[open] fieldset,dialog[open] .carry-group').all():assert x.evaluate('e=>e.scrollWidth<=e.clientWidth+1')
        def assert_preview():
            expect(page.get_by_role('heading',name='Carry to Tue, Jan 5, 2027?')).to_be_focused()
            groups=page.locator('dialog .carry-group')
            incoming=groups.nth(0);changes=groups.nth(1)
            expect(incoming.locator('li').filter(has_text='Finish grant application')).to_contain_text('09:00–09:40')
            expect(incoming.locator('li').filter(has_text='Reconcile receipts')).to_contain_text('No slot')
            inv=changes.locator('li').filter(has_text='Send invoice')
            expect(inv).to_contain_text('Was 09:00–09:35');expect(inv).to_contain_text('Now 10:00–10:35')
            call=changes.locator('li').filter(has_text='Call supplier')
            expect(call).to_contain_text('Was 10:00–10:30');expect(call).to_contain_text('Now: No slot')
            expect(page.locator('.carry-conflict')).to_contain_text('1 existing task loses its slot.')
            expect(page.locator('.carry-conflict')).to_contain_text('Longest gap left: 10:35–11:00 (25m).')
        w=fixture();pick(w);prior=raw();expect(page.locator('#notice')).to_be_empty(timeout=6500)
        # This shortcut selects only overflow, not every unfinished task.
        shortcut=btn('Find another day for this work')
        shortcut.focus();page.keyboard.press('Enter')
        assert selected()==['grant','audit'];click('Preview destination');assert_preview()
        page.keyboard.press('Enter');assert raw()==prior and page.locator('dialog[open]').count()==1
        for width in [1280,768,390,320]:
            page.set_viewport_size({'width':width,'height':844 if width<700 else 900});fits()
            if width in (1280,390,320):
                page.screenshot(path=qa/f'carry-{width}.png')
        page.keyboard.press('Escape');expect(shortcut).to_be_focused();assert raw()==prior
        # An alternate destination and back must keep selection and never create an abandoned day.
        click('Carry forward');assert selected()==['grant','audit','letter']
        page.locator('input[value=letter]').uncheck();page.get_by_label('Destination date').fill(FRESH)
        click('Preview destination');expect(page.locator('.carry-meta')).to_contain_text('New day with default hours')
        expect(page.locator('.carry-group').first.locator('li').nth(1)).to_contain_text('09:40–10:55')
        page.keyboard.press('Tab');expect(btn('Close dialog')).to_be_focused()
        page.keyboard.press('Tab');expect(btn('Move selected work')).to_be_focused()
        page.keyboard.press('Tab');expect(btn('Change date or tasks')).to_be_focused();page.keyboard.press('Enter')
        assert selected()==['grant','audit'];assert page.get_by_label('Destination date').input_value()==FRESH
        expect(page.get_by_label('Destination date')).to_be_focused()
        page.get_by_label('Destination date').fill(DEST);page.locator('input[value=grant]').uncheck();page.locator('input[value=audit]').uncheck()
        click('Preview destination');expect(page.locator('#error')).to_contain_text('Select unfinished work');assert raw()==prior
        for k in ['grant','audit']:page.locator(f'input[value={k}]').check()
        click('Preview destination');assert_preview();click('Move selected work')
        expect(page.locator('.dateline')).to_contain_text('5 January 2027')
        actual=json.loads(raw());assert FRESH not in actual['days']
        assert actual['days'][SRC]['tasks']==[w['days'][SRC]['tasks'][2]]
        assert actual['days'][DEST]['tasks']==w['days'][DEST]['tasks']+w['days'][SRC]['tasks'][:2]
        assert actual['days'][DEST]['anchors']==w['days'][DEST]['anchors'] and actual['days'][SRC]['anchors']==w['days'][SRC]['anchors']
        expect(page.locator('.offgrid').get_by_text('Call supplier',exact=True)).to_be_visible()
        expect(page.locator('.slot').filter(has_text='Send invoice')).to_contain_text('10:00–10:35')
        expect(page.locator('.slot').filter(has_text='Lab handoff')).to_contain_text('09:40–10:00')
        expect(page.locator('.slot').filter(has_text='Finish grant application')).to_contain_text('Start with paragraph two.')
        with tempfile.TemporaryDirectory() as tmp:
            click('Backup')
            with page.expect_download() as dl:click('Download backup')
            dest=Path(tmp)/'moved.json';dl.value.save_as(dest);assert json.loads(dest.read_text())==actual
            click('Day plan')
        click('Undo last change');assert json.loads(raw())==w
        expect(page.locator('.dateline')).to_contain_text('4 January 2027')
        # Another tab saves between preview and confirm using the real UI: user's newer text wins.
        click('Find another day for this work');click('Preview destination');assert_preview()
        ctx2=ctx.new_page();ctx2.goto((ROOT/'index.html').as_uri())
        ctx2.get_by_role('button',name='+ Task',exact=True).click()
        ctx2.get_by_label('Task name').fill('New work from second tab')
        ctx2.get_by_role('button',name='Add task',exact=True).click();from_other=raw()
        click('Move selected work');expect(page.locator('#error')).to_contain_text('Another tab changed')
        assert raw()==from_other and json.loads(raw())['selected']==SRC
        click('Cancel');page.reload();expect(page.get_by_text('New work from second tab',exact=True)).to_be_visible();ctx2.close()
        # Long imported text at 320px, fully booked destination, last representable day.
        long=fixture();long['days'][SRC]['tasks'][0]['title']='W'*120
        long['days'][DEST]['tasks'][0]['title']='I'*120;long['days'][DEST]['cursor']=660
        pick(long);click('Find another day for this work');fits();click('Preview destination');fits()
        expect(page.locator('.carry-conflict')).to_contain_text('2 tasks you’re moving have no slot.')
        expect(page.locator('.carry-group').nth(1)).to_contain_text('2 existing tasks remain without a slot, unchanged.')
        click('Cancel');long['days']={'2199-12-31':long['days'][SRC]};long['selected']='2199-12-31'
        pick(long);now=raw();click('Carry forward');expect(page.locator('#notice')).to_contain_text('last date');assert raw()==now
        # Example must not write to or restore into the real workspace.
        fresh=ctx.new_page();fresh.goto((ROOT/'index.html').as_uri())
        fresh.get_by_role('button',name='Change date',exact=True).click();fresh.get_by_label('Date',exact=True).fill('2188-04-03');fresh.get_by_role('button',name='Open day').click()
        untouched=raw();fresh.get_by_role('button',name='Try a sample day').click();fresh.get_by_role('button',name='Carry forward').click()
        fresh.get_by_role('button',name='Preview destination').click();fresh.get_by_role('button',name='Move selected work').click()
        fresh.get_by_role('button',name='Exit example').click();assert raw()==untouched;fresh.close()
        assert not bad and not external,(bad,external)
        print('PASS: offline file entry + validated v1 backup, overflow-only selection and full queue, exact before/after clock ranges, unslotted & displaced work, preview is non-writing, keyboard heading/back/Escape and restored focus, alternate date and selection, empty-selection rejection, zero abandoned dates, commit + validated backup export + exact undo, real two-tab stale commit rejection, 320px long titles, finished day, maximum date, demo isolation, zero external requests/page errors. Chromium',b.version)
        b.close()

if __name__=='__main__':run()
