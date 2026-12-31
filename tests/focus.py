"""Keyboard-visible focus rings stay distinguishable from rendered control surfaces."""
import math, os, re
from pathlib import Path
from playwright.sync_api import sync_playwright
root=Path(__file__).resolve().parents[1]
(root/'qa').mkdir(exist_ok=True)
def rgb(s): 
    return [float(x)/255 for x in re.findall(r'\d+(?:\.\d+)?',s)[:3]]
def luminance(c): 
    return sum(w*(v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4) for w,v in zip((.2126,.7152,.0722),rgb(c)))
def contrast(a,b):
    x,y=sorted([luminance(a),luminance(b)])
    return (y+.05)/(x+.05)
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM') or None)
    page=browser.new_page(viewport={'width':1280,'height':900})
    minimum={}
    def results(name, control):
        # Inspect computed styles on the actual focus-visible element. Compare with every
        # opaque ancestor surface surrounding the ring, and with the control's own fill.
        values=control.evaluate("""e=>{let s=getComputedStyle(e),bg=[];
          for(let n=e;n;n=n.parentElement){let c=getComputedStyle(n).backgroundColor;
          if(c!=='rgba(0, 0, 0, 0)'&&c!=='transparent')bg.push(c);
          if(n.classList.contains('top')||n.id==='view'||n.tagName==='MAIN'||n.tagName==='DIALOG'||n===document.body)break}
          if(!bg.length)bg.push(getComputedStyle(document.documentElement).backgroundColor);
          return {ring:s.outlineColor,width:s.outlineWidth,offset:s.outlineOffset,style:s.outlineStyle,visible:e.matches(':focus-visible'),bg}}""")
        assert values['visible'] and values['style']=='solid' and values['width']=='3px' and values['offset']=='2px',(name,values)
        ratio=min(contrast(values['ring'],bg) for bg in values['bg'])
        assert ratio>=3,(name,ratio,values)
        minimum[name]=min(minimum.get(name,math.inf),ratio)
    def role(name):return page.get_by_role('button',name=name,exact=True)
    for width in (1280,390,320):
        page.set_viewport_size({'width':width,'height':900})
        page.goto((root/'index.html').as_uri())
        page.keyboard.press('Tab') # skip link
        # DOM keyboard order is consistent even when the toolbar's layout wraps.
        for name in ('Day plan','Daybook','Backup','Help'):
            page.keyboard.press('Tab')
            assert role(name).evaluate('e=>document.activeElement===e'),(width,name)
            results(name+' idle',role(name))
            if name=='Daybook':
                page.keyboard.press('Enter');assert role(name).get_attribute('aria-current')=='page'
                results(name+' selected',role(name))
                page.screenshot(path=str(root/'qa'/f'daybook-focus-{width}.png'))
        page.mouse.move(0,page.viewport_size['height']-1)
        page.keyboard.press('Enter') # Help dialog
        close=page.get_by_role('button',name='Got it')
        assert close.is_visible()
        page.keyboard.press('Shift+Tab');button=page.locator('dialog :focus')
        results('Help dialog',button)
        page.keyboard.press('Escape')
        role('Day plan').click()
        role('Agenda').click();page.keyboard.press('Tab')
        assert role('Task queue').evaluate('e=>document.activeElement===e')
        results('Task queue inactive',role('Task queue'));page.keyboard.press('Enter')
        results('Task queue selected',role('Task queue'))
        page.screenshot(path=str(root/'qa'/f'queue-focus-{width}.png'))
    print('PASS: 3px keyboard rings, 2px offset, rendered color contrast >=3:1 at 1280/390/320 CSS px.')
    print('; '.join(f'{name}: {v:.2f}:1' for name,v in minimum.items()))
    browser.close()
