"""Real keyboard/calendar, agenda/queue, proportional geometry and responsive UI."""
from datetime import datetime, timezone
from pathlib import Path
import os
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
qa=root/'qa'
qa.mkdir(exist_ok=True)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
    ctx=browser.new_context(viewport={'width':1280,'height':900},timezone_id='UTC',reduced_motion='reduce')
    pg=ctx.new_page(); errors=[]; external=[]
    pg.on('pageerror',lambda e: errors.append(str(e)))
    pg.on('request',lambda r: external.append(r.url) if not r.url.startswith(('file:','blob:','data:')) else None)
    pg.clock.set_fixed_time(datetime(2026,12,29,13,50,tzinfo=timezone.utc))
    pg.goto((root/'index.html').as_uri())
    def btn(name):return pg.get_by_role('button',name=name,exact=True)
    def snapshot(name):pg.screenshot(path=str(qa/(name+'.png')))
    def store():return pg.evaluate("localStorage.getItem('rejoinary-v1')")
    def focus():return pg.evaluate('document.activeElement.dataset.id')
    def goto_date(key):
        btn('Change date').click();pg.get_by_label('Date',exact=True).fill(key);btn('Open day').click()
    assert pg.get_by_role('heading',name='Tuesday').is_visible()
    snapshot('after-first-use')
    initial=store();selected=pg.locator('.calday[aria-current=date]')
    assert pg.locator('.calday[tabindex="0"]').count()==1
    selected.focus();pg.keyboard.press('End');assert focus()=='2027-01-03';pg.keyboard.press('Home')
    assert focus()=='2026-12-28' and store()==initial
    pg.keyboard.press('ArrowUp');assert focus()=='2026-12-21';pg.keyboard.press('ArrowRight');pg.keyboard.press('Enter')
    assert pg.locator('.dateline').inner_text()=='22 December 2026'
    pg.reload();assert selected.get_attribute('data-id')=='2026-12-22'
    goto_date('2028-02-29'); selected.focus();pg.keyboard.press('ArrowRight');assert focus()=='2028-03-01'
    for k,arrow,key in [('1900-01-01','Previous month','ArrowLeft'),('2199-12-31','Next month','ArrowRight')]:
        goto_date(k);assert btn(arrow).is_disabled();selected.focus();pg.keyboard.press(key);assert focus()==k
    saved=store();btn('Try a sample day').click();btn('Repair my day').click()
    for k,v in [('at','13:15'),('logged','15'),('note','Check the figure in section two.')]:
        if k=='logged':pg.locator('[name=task]').select_option('proposal')
        pg.locator('[name='+k+']').fill(v)
    btn('Preview changes').click();assert pg.locator('dialog').is_visible();snapshot('repair-preview')
    btn('Apply repair').click();expect(pg.locator('#notice')).to_be_empty(timeout=7000)
    assert store()==saved and pg.locator('.time').filter(has_text='14:30–15:00').count()==1
    # Position & widths derive from clock time, using the 13:00–17:00 sample.
    chart=pg.locator('.ruler svg')
    elapsed=chart.locator('rect.elapsed-block');cut=chart.locator('line.cut')
    assert abs(float(elapsed.get_attribute('width'))-50/240*1000)<.001
    assert abs(float(cut.get_attribute('x1'))-50/240*1000)<.001
    first=chart.locator('rect.fixed-block').first
    assert abs(float(first.get_attribute('x'))-90/240*1000)<.001
    assert abs(float(first.get_attribute('width'))-30/240*1000)<.001
    pg.locator('h1').click();snapshot('after-agenda')
    for size in [320,360,390,660,768,1024,1280]:
        pg.set_viewport_size({'width':size,'height':844 if size<700 else 900})
        assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if size==390:snapshot('after-mobile')
    btn('Task queue').click();expect(btn('Task queue')).to_be_focused();assert pg.locator('.tasklist .task').count()==5
    pg.evaluate("window.dispatchEvent(new Event('beforeprint'))");assert pg.locator('.timeline').is_visible()
    pg.evaluate("window.dispatchEvent(new Event('afterprint'))");assert pg.locator('.tasklist').is_visible()
    pg.locator('h1').click();snapshot('queue-view')
    btn('Agenda').click();overflow=pg.locator('.offgrid .task').first
    overflow.get_by_role('button',name='Edit').click();old=pg.get_by_label('Task name').input_value()
    pg.get_by_label('Task name').fill('Renamed fixed-size work');btn('Save changes').click()
    assert overflow.get_by_text('Renamed fixed-size work').is_visible()
    btn('Undo last change').click();assert overflow.get_by_text(old).is_visible();btn('Exit example').click()
    assert store()==saved
    assert not errors,errors
    assert not external,external
    print('PASS: empty first use; one calendar tab stop; cross-month arrows/Home/End without creating days; Enter commits; persistence; leap and boundary dates; proportional chart geometry; direct overflow edit/undo; keyboard mode focus; print from queue returns to queue; sample isolation; no horizontal overflow (320/360/390/660/768/1024/1280); no external requests or JS errors. Chromium',browser.version)
    browser.close()
