from common import *
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
NOLINK="document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a&&/instagram/.test(a.href))e.preventDefault()},true)"
AWAY="""()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__vs||'visible'});
 window.__vs='hidden';document.dispatchEvent(new Event('visibilitychange'));window.__vs='visible';document.dispatchEvent(new Event('visibilitychange'));}"""
SWIPE="""([sel,dx])=>{const el=document.querySelector(sel);const r=el.getBoundingClientRect();const x=r.left+r.width/2,y=r.top+r.height/2;
 const ev=(t,px)=>el.dispatchEvent(new PointerEvent(t,{bubbles:true,pointerId:7,clientX:px,clientY:y,button:0,pointerType:'touch'}));
 ev('pointerdown',x);for(let i=1;i<=8;i++)ev('pointermove',x+dx*i/8);ev('pointerup',x+dx);}"""
def tab(pg,t): pg.click(f'#tabbar [data-tab={t}]'); pg.wait_for_timeout(150)
def card(pg): return pg.get_attribute('.card:not(.ghost)','data-u')
def badge(pg): return num(pg.inner_text('#tabbar .badge')) if pg.locator('#tabbar .badge').count() else 0
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth>innerWidth || [...document.querySelectorAll('.page *')].some(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.segs,.chips,.vlist,.venn')})")
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); t=truth('typical')
    c=ctx(b); pg=page_for(c,errors); pg.evaluate(NOLINK)
    # ---- built-in setup guide ----
    check('setup: 4 steps on iPhone Safari, install first', pg.locator('.setup-step').count()==4 and 'Home Screen' in pg.inner_text('.setup-step.open'))
    pg.click('[data-act=guide-done][data-step=installed]'); check('setup: advances to request step', 'Ask Instagram' in pg.inner_text('.setup-step.open') and pg.locator('.setup-step.done').count()==1)
    check('setup: request step lists All time and JSON', 'All time' in pg.inner_text('.setup-step.open') and 'JSON' in pg.inner_text('.setup-step.open'))
    # leaving for Instagram: the settings to remember are shown first, and again on return
    pg.click('.setup [data-act=export-go]'); pg.wait_for_selector('.remember'); txt=pg.inner_text('.sheet')
    check('export: shows three settings before leaving', all(x in txt for x in ['Followers and following','All time','JSON']) and pg.locator('.remember li').count()==3, txt)
    check('export: link goes to Instagram export page', pg.get_attribute('.sheet [data-act=export-open]','href')=='https://accountscenter.instagram.com/info_and_permissions/dyi/')
    c.grant_permissions(['clipboard-read','clipboard-write']); pg.click('[data-act=copy-steps]'); pg.wait_for_timeout(150)
    clip=pg.evaluate('navigator.clipboard.readText()'); check('export: steps can be copied', 'Date range: All time' in clip and 'Format: JSON' in clip, clip[:60])
    pg.click('.sheet [data-act=export-open]'); pg.wait_for_timeout(100); check('export: settings stay on screen after tapping Open', pg.locator('.remember').count()==1)
    pg.evaluate(AWAY); pg.wait_for_timeout(350); check('export: asks on return and repeats the settings', 'Did you start the export?' in pg.inner_text('.sheet') and pg.locator('.remember li').count()==3)
    pg.screenshot(path=f'{SHOTS}/export-back.png')
    pg.click('.sheet [data-act=guide-done]'); pg.wait_for_timeout(400)
    check('export: confirming advances to the download step', pg.locator('#sheet-root .sheet').count()==0 and 'Download the ZIP' in pg.inner_text('.setup-step.open'))
    pg.click('[data-act=guide-done][data-step=downloaded]')
    check('setup: ends on import step', 'Import export' in pg.inner_text('.setup-step.open'))
    pg.reload(); pg.wait_for_selector('.setup'); pg.evaluate(NOLINK); check('setup: progress survives reload', pg.locator('.setup-step.done').count()==3)
    imp(pg,'typical.zip'); n=len(t['notback'])
    # ---- review flow ----
    pg.click('.next .btn'); pg.wait_for_selector('.topic'); check('review: first visit explains how it works', 'How review works' in pg.inner_text('.sheet'))
    pg.click('[data-act=tip-done]'); pg.wait_for_timeout(350)
    # first card is a practice card that teaches the swipe and saves nothing
    check('practice: example card shown first', card(pg)=='instagram' and 'Practice card' in pg.inner_text('.card.practice') and 'Swipe right to keep' in pg.inner_text('.card.practice'))
    order=pg.eval_on_selector_all('.deck-actions .round span','e=>e.map(x=>x.textContent)'); check('practice: Skip button left, Keep button right', order==['Skip','Keep'], order)
    pg.evaluate(SWIPE,['.card.swipeable',40]); pg.wait_for_timeout(150); check('practice: short swipe stays on practice', card(pg)=='instagram')
    pg.evaluate(SWIPE,['.card.swipeable',160]); pg.wait_for_timeout(250)
    check('practice: swiping right explains keep and saves nothing', 'That was a keep' in pg.inner_text('#toast-root') and badge(pg)==n and card(pg)!='instagram', pg.inner_text('#toast-root'))
    idb=pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('tags');g.onsuccess=()=>r(JSON.stringify(g.result||{}))}})")
    check('practice: @instagram not stored as kept', 'instagram' not in idb, idb)
    order=pg.eval_on_selector_all('.deck-actions > *','e=>e.map(x=>x.dataset.act)'); check('review: buttons follow swipe direction (skip, open, keep)', order==['skip','open','keep'], order)
    geo=pg.evaluate("(()=>{const k=document.querySelector('.deck-actions [data-act=keep]').getBoundingClientRect(),s=document.querySelector('.deck-actions [data-act=skip]').getBoundingClientRect();return k.left>s.right})()"); check('review: Keep is on the right of Skip', geo)
    q0=card(pg); oldest=min(t['notback'], key=lambda u:(t['times'][u],u)); check('review: starts with oldest follow', q0==oldest, (q0,oldest))
    pg.click('.deck-actions [data-act=keep]'); pg.wait_for_timeout(120); q1=card(pg)
    check('review: keep advances and lowers count', q1!=q0 and badge(pg)==n-1, badge(pg))
    pg.click('.deck-actions [data-act=skip]'); pg.wait_for_timeout(120); q2=card(pg); check('review: skip advances, count unchanged', q2!=q1 and badge(pg)==n-1)
    pg.click('[data-act=undo]'); pg.wait_for_timeout(120); check('review: undo restores skipped card', card(pg)==q1)
    pg.click('[data-act=undo]'); pg.wait_for_timeout(120); check('review: undo restores kept card', card(pg)==q0 and badge(pg)==n)
    # open in Instagram, come back, answer
    pg.click('.deck-actions .btn-open'); pg.evaluate(AWAY); pg.wait_for_timeout(150)
    check('review: asks after returning from Instagram', 'Did you unfollow' in pg.inner_text('.card:not(.ghost)'))
    pg.click('[data-act=confirm-no]'); pg.wait_for_timeout(100); check('review: "No" keeps the same card', card(pg)==q0 and badge(pg)==n)
    pg.click('.deck-actions .btn-open'); pg.evaluate(AWAY); pg.wait_for_timeout(150); pg.click('.deck-actions [data-act=mark]'); pg.wait_for_timeout(150)
    check('review: "Yes" marks and advances', card(pg)!=q0 and badge(pg)==n-1)
    # swipe the card
    cur=card(pg); pg.evaluate(SWIPE,['.card.swipeable',160]); pg.wait_for_timeout(200); check('review: swipe right keeps', card(pg)!=cur and badge(pg)==n-2)
    cur=card(pg); pg.evaluate(SWIPE,['.card.swipeable',-160]); pg.wait_for_timeout(200); check('review: swipe left skips', card(pg)!=cur and badge(pg)==n-2)
    cur=card(pg); pg.evaluate(SWIPE,['.card.swipeable',40]); pg.wait_for_timeout(200); check('review: short swipe does nothing', card(pg)==cur)
    pg.reload(); pg.wait_for_selector('.hero'); pg.evaluate(NOLINK); tab(pg,'review'); check('review: position survives reload', card(pg)==cur and badge(pg)==n-2)
    # ---- people: filters reflect state; marks are labelled, not silently applied ----
    tab(pg,'people'); chips=pg.inner_text('#filters'); check('people: filter counts', f'To review {n-2}' in chips.replace('\n',' ') and 'Kept 1' in chips.replace('\n',' ') and 'Marked 1' in chips.replace('\n',' '), chips)
    pg.click('[data-filter=marked]'); pg.wait_for_timeout(100); check('people: marked row labelled as a mark', 'Marked unfollowed' in pg.inner_text('#vlist') and collect(pg)==[q0])
    pg.click('[data-filter=review]'); pg.wait_for_timeout(100)
    u=pg.get_attribute('#vlist .row','data-u'); pg.evaluate(SWIPE,['#vlist .row-main',150]); pg.wait_for_timeout(200)
    check('people: swipe right keeps row', u not in collect(pg) and badge(pg)==n-3)
    pg.click('[data-act=toast-action]'); pg.wait_for_timeout(150); check('people: undo from toast', u in collect(pg) and badge(pg)==n-2)
    # profile sheet: keep + label, from fans list: follow-back prompt
    pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); pg.click('[data-act=keep-toggle]'); pg.wait_for_timeout(100); pg.click('[data-act=label][data-label=Creator]'); pg.wait_for_timeout(100)
    check('profile: label chip selected', pg.locator('.labels .chip.on').inner_text()=='Creator'); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    pg.click('[data-filter=kept]'); pg.wait_for_timeout(100); check('people: kept list shows label', 'Creator' in pg.inner_text('#vlist'))
    pg.click('[data-act=seg][data-seg=fans]'); pg.wait_for_timeout(100); fan=pg.get_attribute('#vlist .row','data-u'); pg.click('#vlist .pill'); pg.evaluate(AWAY); pg.wait_for_timeout(300)
    check('fans: asks whether you followed back', 'follow @'+fan+' back' in pg.inner_text('.sheet')); pg.click('.sheet [data-act=mark]'); pg.wait_for_timeout(350)
    check('fans: marked followed', 'Marked followed' in pg.inner_text('#vlist .row'))
    # mutual: no question asked
    pg.click('[data-act=seg][data-seg=mutual]'); pg.wait_for_timeout(100); pg.click('#vlist .pill'); pg.evaluate(AWAY); pg.wait_for_timeout(250); check('mutual: no prompt', pg.locator('.sheet').count()==0)
    # ---- re-import: marks get verified against Instagram's data ----
    imp(pg,'second.zip'); pg.wait_for_timeout(200); toast=pg.inner_text('#toast-root')
    check('reimport: toast reports result', 'Updated' in toast, toast)
    tab(pg,'people'); pg.click('[data-filter=marked]'); pg.wait_for_timeout(100)
    still=q0 in t['notback'][10:]  # second export removed notback[:10] from following
    check('reimport: mark kept as pending or confirmed truthfully', (q0 in collect(pg))==still)
    # ---- settings ----
    tab(pg,'more'); pg.click('[data-name=theme][data-value=dark]'); pg.wait_for_timeout(100); bg=pg.evaluate("getComputedStyle(document.body).backgroundColor"); check('theme: dark applied', bg=='rgb(0, 0, 0)', bg)
    pg.reload(); pg.wait_for_selector('.hero'); check('theme: survives reload without flash attr', pg.get_attribute('html','data-theme')=='dark'); pg.evaluate(NOLINK)
    tab(pg,'more'); pg.click('[data-name=open][data-value=web]'); tab(pg,'people'); href=pg.get_attribute('#vlist .pill','href'); check('setting: open in browser uses web link', href.startswith('https://www.instagram.com/'), href)
    # ---- backup / restore / erase ----
    tab(pg,'more'); pg.evaluate("navigator.canShare=undefined")
    with pg.expect_download() as d: pg.click('[data-act=backup]')
    path=d.value.path(); bk=json.load(open(path)); check('backup: file has lists and kept accounts', bk['mutualsBackup']==1 and len(bk['snap']['followers'])>800 and len(bk['tags'])>=2)
    pg.click('[data-act=erase-ask]'); pg.click('[data-act=erase]'); pg.wait_for_selector('.setup'); 
    check('erase: back to setup, storage empty', pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').count();g.onsuccess=()=>r(g.result)}})")==0 and pg.get_attribute('html','data-theme') is None)
    pg.set_input_files('#file', path); pg.wait_for_selector('.hero'); tab(pg,'people'); pg.click('[data-filter=kept]'); pg.wait_for_timeout(100); tags=pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('tags');g.onsuccess=()=>r(JSON.stringify(g.result))}})")
    check('restore: kept accounts and labels back', '"label":"Creator"' in tags and tags==json.dumps(bk['tags'],separators=(',',':')) and 'Kept' in pg.inner_text('#filters'), tags)
    c.close()
    # ---- installed (standalone) mode skips the install step; desktop uses web links ----
    c=ctx(b); c.add_init_script("Object.defineProperty(navigator,'standalone',{get:()=>true})"); pg=page_for(c,errors); check('standalone: 3 setup steps', pg.locator('.setup-step').count()==3 and 'Ask Instagram' in pg.inner_text('.setup-step.open')); c.close()
    c=b.new_context(viewport={'width':1280,'height':800}); pg=page_for(c,errors); imp(pg,'typical.zip'); tab(pg,'people'); check('desktop: web links', pg.get_attribute('#vlist .pill','href').startswith('https://www.instagram.com/')); c.close()
    # ---- no network requests leave the origin; CSP present ----
    c=ctx(b); reqs=[]; pg=c.new_page(); pg.on('request', lambda r: reqs.append(r.url)); pg.goto(URL); pg.wait_for_selector('.lt'); imp(pg,'typical.zip'); tab(pg,'people'); tab(pg,'review'); pg.wait_for_timeout(500)
    check('privacy: every request is same-origin', all(u.startswith(URL) for u in reqs), [u for u in reqs if not u.startswith(URL)])
    c.close()
    # ---- layout at iPhone sizes, light and dark ----
    for (w,h,nm) in [(375,667,'se'),(393,852,'16'),(430,932,'promax')]:
        for dark in (False,True):
            c=ctx(b,w,h,dark); pg=page_for(c,errors); bad=[]
            if overflow(pg): bad.append('setup')
            pg.screenshot(path=f'{SHOTS}/{nm}-{"dark" if dark else "light"}-setup.png')
            imp(pg,'typical.zip'); pg.wait_for_timeout(700)
            for tname in ['home','people','review','activity','more']:
                tab(pg,tname)
                if tname=='review' and pg.locator('[data-act=tip-done]').count():
                    pg.click('[data-act=tip-done]'); pg.wait_for_timeout(350); pg.screenshot(path=f'{SHOTS}/{nm}-{"dark" if dark else "light"}-practice.png')
                    if overflow(pg): bad.append('practice')
                    pg.click('[data-act=practice][data-dir=none]'); pg.wait_for_timeout(150)
                pg.wait_for_timeout(250)
                if overflow(pg): bad.append(tname)
                pg.screenshot(path=f'{SHOTS}/{nm}-{"dark" if dark else "light"}-{tname}.png')
            vis=pg.evaluate("(()=>{const r=document.querySelector('.deck-foot')?.getBoundingClientRect();return r?r.bottom:0})()"); tab(pg,'review')
            fits=pg.evaluate("(()=>{const a=document.querySelector('.deck-actions').getBoundingClientRect();const t=document.querySelector('#tabbar').getBoundingClientRect();return a.bottom<=t.top})()")
            if not fits: bad.append('review actions hidden behind tab bar')
            check(f'layout {w}x{h} {"dark" if dark else "light"}', not bad, bad); c.close()
    b.close()
finally: srv.terminate()
errs=[e for e in errors if 'scheme does not have a registered handler' not in e]
print('console errors:', errs); print('FAILED:', fails)
