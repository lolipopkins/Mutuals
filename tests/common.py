import json, subprocess, time, sys, os
from playwright.sync_api import sync_playwright
import pathlib
APP=str(pathlib.Path(__file__).resolve().parent.parent); URL='http://localhost:8765/'; DATA=f'{APP}/tests/data'; SHOTS=f'{APP}/tests/shots'
os.makedirs(SHOTS, exist_ok=True)
IOS_UA='Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1'
def server():
    p=subprocess.Popen([sys.executable,'-m','http.server','8765','--directory',APP],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    time.sleep(0.8); return p
def ctx(browser, w=390, h=844, dark=False, ua=IOS_UA):
    return browser.new_context(viewport={'width':w,'height':h}, device_scale_factor=2, is_mobile=True, has_touch=True, user_agent=ua, color_scheme='dark' if dark else 'light', reduced_motion='reduce')
def page_for(c, errors):
    pg=c.new_page()
    pg.on('console', lambda m: errors.append(m.text) if m.type=='error' else None)
    pg.on('pageerror', lambda e: errors.append('PAGEERROR '+str(e)))
    pg.goto(URL); pg.wait_for_selector('.lt')
    return pg
def imp(pg, *files, commit=True):
    pg.set_input_files('#file', [f'{DATA}/{f}' for f in files])
    pg.wait_for_selector('.result', timeout=60000)
    if commit and pg.locator('[data-act=import-commit]').count():
        pg.click('[data-act=import-commit]'); pg.wait_for_selector('.hero', timeout=60000); pg.wait_for_timeout(350)
def truth(tag): return json.load(open(f'{DATA}/{tag}.truth.json'))
def num(s): return int(s.replace(',','').strip())
def collect(pg):
    """Scroll the virtual list end to end and return every username shown."""
    seen=[]; pg.evaluate("document.querySelector('#view').scrollTop=0"); pg.wait_for_timeout(60)
    while True:
        seen += pg.eval_on_selector_all('#vlist .row', 'els=>els.map(e=>e.dataset.u)')
        done = pg.evaluate("(()=>{const v=document.querySelector('#view');const b=v.scrollTop; v.scrollTop+=v.clientHeight*0.8; return v.scrollTop===b})()")
        pg.wait_for_timeout(40)
        if done: break
    out=[]; s=set()
    for u in seen:
        if u not in s: s.add(u); out.append(u)
    return out
