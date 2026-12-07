from common import *
import io
from PIL import Image
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
buf=io.BytesIO(); Image.new('RGB',(320,240),'#c2185b').save(buf,'PNG'); PNG=buf.getvalue()
def tab(pg,t): pg.click(f'#tabbar [data-tab={t}]'); pg.wait_for_timeout(150)
def setup(b, mode):
    """mode: ok (image, readable), nocors (image, not readable), limit (429), mixed (every 3rd username has no photo)"""
    c=ctx(b,393,852); hits=[]
    def handler(route):
        url=route.request.url; hits.append(url); u=url.split('/instagram/')[1].split('?')[0]
        if mode=='limit': return route.fulfill(status=429, headers={'access-control-allow-origin':'*'}, body='slow down')
        if mode=='mixed' and len(hits)%3==0: return route.fulfill(status=404, headers={'access-control-allow-origin':'*'}, body='')
        # a service that doesn't allow scripts to read the image: fetch() fails, a plain <img> still loads
        if mode=='nocors' and route.request.resource_type=='fetch': return route.abort()
        route.fulfill(status=200, headers={'content-type':'image/png','cache-control':'public, max-age=86400','access-control-allow-origin':'*'}, body=PNG)
    c.route('https://unavatar.io/**', handler)
    pg=page_for(c,errors); imp(pg,'typical.zip'); return c,pg,hits
def enable(pg):
    tab(pg,'more'); pg.click('[data-name=photos][data-value=on]'); pg.wait_for_timeout(200)
def past_intro(pg):
    tab(pg,'review')
    if pg.locator('[data-act=tip-done]').count(): pg.click('[data-act=tip-done]'); pg.wait_for_timeout(350)
    if pg.locator('[data-act=practice][data-dir=none]').count(): pg.click('[data-act=practice][data-dir=none]'); pg.wait_for_timeout(150)
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); t=truth('typical')
    # ---- off by default: nothing leaves the app ----
    c,pg,hits=setup(b,'ok'); past_intro(pg); tab(pg,'people'); pg.click('#vlist .row .row-text'); pg.wait_for_timeout(600); pg.keyboard.press('Escape')
    check('off by default: no photo requests', hits==[] and pg.locator('img.pf').count()==0, hits[:2])
    tab(pg,'more'); txt=pg.inner_text('.page'); check('setting explains the third-party service before you turn it on', 'unavatar.io' in txt and 'sees the usernames' in txt and pg.locator('[data-name=photos][data-value=off].on').count()==1)
    # ---- on: loads for the review queue first, stops at the daily limit, saves on the device ----
    enable(pg); pg.wait_for_timeout(25*650+2500)
    check('daily limit: exactly 25 lookups, then stops', len(hits)==25, len(hits))
    q=sorted(t['notback'], key=lambda u:(t['times'][u],u))[:25]; asked=[h.split('/instagram/')[1].split('?')[0] for h in hits]
    check('order: next accounts in Review come first', asked==q, (asked[:3],q[:3]))
    check('requests carry only the username', all(h==f'https://unavatar.io/instagram/{u}?fallback=false' for h,u in zip(hits,asked)))
    tab(pg,'more'); st=pg.inner_text('#photo-status'); check('status: says the limit is used and how many are saved', 'used up' in st and '25 saved' in st, st)
    tab(pg,'review'); src=pg.get_attribute('.card:not(.ghost) img.pf','src'); check('review card shows the photo, stored as data on the device', src and src.startswith('data:image/jpeg'), str(src)[:40])
    pg.screenshot(path=f'{SHOTS}/photos-review.png')
    tab(pg,'people'); pg.click('[data-act=sort]'); pg.wait_for_timeout(200); n=pg.locator('#vlist img.pf').count(); check('list rows show saved photos without new lookups', n>=1 and len(hits)==25, (n,len(hits))); pg.screenshot(path=f'{SHOTS}/photos-people.png')
    pg.reload(); pg.wait_for_selector('.hero'); tab(pg,'review'); pg.wait_for_timeout(1500)
    check('photos persist after reload with no new lookups', pg.locator('.card:not(.ghost) img.pf').count()==1 and len(hits)==25, len(hits))
    tab(pg,'more'); pg.click('[data-name=photos][data-value=off]'); pg.wait_for_timeout(150); tab(pg,'review'); pg.wait_for_timeout(400)
    check('turning it off hides photos and stops lookups', pg.locator('img.pf').count()==0 and len(hits)==25)
    tab(pg,'more'); pg.click('[data-name=photos][data-value=on]'); pg.wait_for_timeout(200); pg.click('[data-act=photos-clear]'); pg.wait_for_timeout(600)
    saved=pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('photos');g.onsuccess=()=>r(Object.keys(g.result||{}).length)}})")
    check('delete saved photos empties them and does not reset the daily limit', saved==0 and len(hits)==25, (saved,len(hits)))
    pg.click('[data-act=erase-ask]'); pg.click('[data-act=erase]'); pg.wait_for_selector('.setup')
    cnt=pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').count();g.onsuccess=()=>r(g.result)}})"); pg.wait_for_timeout(700)
    cnt2=pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').count();g.onsuccess=()=>r(g.result)}})")
    check('erase all data leaves nothing behind', cnt==0 and cnt2==0, (cnt,cnt2)); c.close()
    # ---- accounts with no photo keep the letter and are not retried ----
    c,pg,hits=setup(b,'mixed'); past_intro(pg); enable(pg); pg.wait_for_timeout(25*650+2500); tab(pg,'people'); pg.click('[data-filter=all]'); pg.click('[data-act=sort]'); pg.wait_for_timeout(200)
    check('missing photos: letter stays, 25 lookups total', len(hits)==25 and pg.locator('#vlist .av').count()>pg.locator('#vlist img.pf').count()>0, len(hits))
    pg.reload(); pg.wait_for_selector('.hero'); tab(pg,'review'); pg.wait_for_timeout(1500); check('missing photos are not asked for again the same day', len(hits)==25, len(hits)); c.close()
    # ---- service says slow down ----
    c,pg,hits=setup(b,'limit'); past_intro(pg); enable(pg); pg.wait_for_timeout(3000)
    tab(pg,'more'); st=pg.inner_text('#photo-status'); check('rate limited: stops after the first refusal', len(hits)==1 and 'used up' in st, (len(hits),st)); c.close()
    # ---- service does not allow saving: still shows, says so ----
    c,pg,hits=setup(b,'nocors'); past_intro(pg); enable(pg); pg.wait_for_timeout(6000); tab(pg,'review'); pg.wait_for_timeout(300)
    src=pg.get_attribute('.card:not(.ghost) img.pf','src') if pg.locator('.card:not(.ghost) img.pf').count() else None
    check('cannot save: photo still shows straight from the service', src is not None and src.startswith('https://unavatar.io/instagram/'), str(src)[:60])
    tab(pg,'more'); check('cannot save: status says photos reload each day', "can't be saved" in pg.inner_text('#photo-status'), pg.inner_text('#photo-status')); c.close()
    b.close()
finally: srv.terminate()
errs=[e for e in errors if 'unavatar' not in e and '429' not in e and '404' not in e and 'CORS' not in e and 'net::ERR_FAILED' not in e]
print('console errors:', errs); print('FAILED:', fails)
