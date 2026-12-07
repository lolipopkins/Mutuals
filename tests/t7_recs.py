from common import *
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
G="async(us)=>{const m=await import('./js/guess.js');return us.map(u=>{const g=m.guessType(u);return g?g.type:'none'})}"
AT="new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('snap');g.onsuccess=()=>r(g.result.at/1000)}})"
AWAY="""()=>{Object.defineProperty(document,'visibilityState',{configurable:true,get:()=>window.__vs||'visible'});
 window.__vs='hidden';document.dispatchEvent(new Event('visibilitychange'));window.__vs='visible';document.dispatchEvent(new Event('visibilitychange'));}"""
NOLINK="document.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(a&&/instagram/.test(a.href))e.preventDefault()},true)"
def tab(pg,t): pg.click(f'#tabbar [data-tab={t}]'); pg.wait_for_timeout(150)
def card(pg): return pg.get_attribute('.card:not(.ghost)','data-u')
def overflow(pg): return pg.evaluate("document.documentElement.scrollWidth>innerWidth || [...document.querySelectorAll('.page *, .sheet *')].some(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('.segs,.chips,.vlist,.venn')})")
def expected(t, at, scope='notback', quiet='12', age='1', skip=(), kinds=None, gone=(), use_act=True):
    month=30*86400; base=t['following'] if scope=='all' else t['notback']
    ageCut=float('inf') if age=='any' else at-int(age)*month; quietCut=0 if quiet in ('never','off') else at-int(quiet)*month; out=[]
    for u in base:
        if u in gone or u in t.get('close', []): continue
        if kinds and kinds[u] in skip: continue
        if t['times'][u] and t['times'][u] > ageCut: continue
        x=t['act'].get(u) if use_act else None
        if use_act and quiet!='off' and x and (quiet=='never' or x[4]>=quietCut): continue
        out.append(u)
    out.sort(key=lambda u:(((t['act'].get(u) if use_act else None) or [0]*5)[4], t['times'][u], u)); return out
def btn_count(pg):
    txt=pg.inner_text('[data-act=rec-apply]'); return 0 if 'No accounts' in txt else num(txt.split()[1])
def pick(pg,name,val): pg.click(f'[data-act=rec-set][data-name={name}][data-value="{val}"]'); pg.wait_for_timeout(120)
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); t=truth('typical'); c=ctx(b,393,852); pg=page_for(c,errors); pg.evaluate(NOLINK)
    imp(pg,'typical.zip',commit=False); txt=pg.inner_text('.result')
    check('import: says which activity it found', 'Also found your likes, comments' in txt and 'story reactions' in txt and 'saved posts' in txt and 'profile searches' in txt and 'messages' in txt, txt[-200:])
    pg.click('[data-act=import-commit]'); pg.wait_for_selector('.hero'); pg.wait_for_timeout(300); at=pg.evaluate(AT)
    kinds=dict(zip(t['following'], pg.evaluate(G,t['following'])))
    want=expected(t,at); home=num(pg.inner_text('[data-act=rec-open] b'))
    check(f'home: recommended count with default preferences ({home})', home==len(want), (home,len(want)))
    pg.click('[data-act=rec-open]'); pg.wait_for_selector('.recprefs'); txt=pg.inner_text('.recprefs')
    nl=sum(v[0] for v in t['act'].values()); nc=sum(v[1] for v in t['act'].values()); ns=sum(v[2] for v in t['act'].values()); nv=sum(v[3] for v in t['act'].values()); nm=sum(v[5] for v in t['act'].values()); nq=sum(v[6] for v in t['act'].values())
    check('preferences: shown before the list, with what the export contained', f'{nl} likes' in txt and f'{nc} comments' in txt and f'{ns} story reactions' in txt and f'{nv} saves' in txt and f'{nm} messages' in txt and f'{nq} profile searches' in txt, txt[txt.find('Your export'):][:220])
    check('messages: display-name chats and group chats are not counted', nm==12*4+5 and 'jakemiller' not in txt)
    check('preferences: strangers and untitled likes are not counted', 'stranger' not in txt and nl==sum(v[0] for v in t['act'].values()))
    check('preferences: says how chats are matched and what no export has', 'A chat only counts when its name matches the username' in txt and "Story views and profile visits aren't in any export" in txt)
    check('preferences: default count', btn_count(pg)==len(want), (btn_count(pg),len(want)))
    if overflow(pg): fails.append('prefs overflow'); print('FAIL prefs sheet overflows')
    pg.wait_for_timeout(350); pg.screenshot(path=f'{SHOTS}/rec-prefs.png')
    for q in ['never','6','3','off']:
        pick(pg,'quiet',q); w=expected(t,at,quiet=q); check(f'quiet={q}: {len(w)} accounts', btn_count(pg)==len(w), (btn_count(pg),len(w)))
    pick(pg,'quiet','12')
    for a in ['any','6','12']:
        pick(pg,'age',a); w=expected(t,at,age=a); check(f'age={a}: {len(w)} accounts', btn_count(pg)==len(w), (btn_count(pg),len(w)))
    pick(pg,'age','1'); pick(pg,'scope','all'); w=expected(t,at,scope='all'); check(f'everyone I follow: {len(w)} accounts', btn_count(pg)==len(w), (btn_count(pg),len(w)))
    pick(pg,'scope','notback'); pg.click('[data-act=rec-skip][data-type=creator]'); pg.wait_for_timeout(120); w=expected(t,at,skip=('creator',),kinds=kinds)
    check(f'leave out creator guesses: {len(w)} accounts', btn_count(pg)==len(w), (btn_count(pg),len(w)))
    pg.click('[data-act=rec-skip][data-type=creator]'); pg.wait_for_timeout(120)
    pg.click('[data-act=rec-apply]'); pg.wait_for_timeout(400)
    if pg.locator('[data-act=practice][data-dir=none]').count(): pg.click('[data-act=practice][data-dir=none]'); pg.wait_for_timeout(200)
    want=expected(t,at)
    check('run: header and summary', f'{len(want)} accounts recommended to unfollow' in pg.inner_text('.lt') and 'no interactions in a year' in pg.inner_text('.recbar'), pg.inner_text('.recbar'))
    check('run: first card is the least-contacted, longest-followed account', card(pg)==want[0], (card(pg),want[0]))
    check('run: card says you never interacted', "You've never interacted with this account" in pg.inner_text('.card:not(.ghost)'), pg.inner_text('.card:not(.ghost)'))
    if overflow(pg): fails.append('run overflow'); print('FAIL run overflows')
    pg.screenshot(path=f'{SHOTS}/rec-run.png')
    # ask mode: returns from Instagram -> asks
    pg.click('.deck-actions .btn-open'); pg.evaluate(AWAY); pg.wait_for_timeout(200); check('run: asks by default after returning', 'Did you unfollow' in pg.inner_text('.card:not(.ghost)'))
    pg.click('[data-act=confirm-no]'); pg.wait_for_timeout(120)
    # assume mode
    pg.click('[data-act=rec-prefs]'); pg.wait_for_selector('.recprefs'); pick(pg,'auto','yes'); pg.click('[data-act=rec-apply]'); pg.wait_for_timeout(400)
    first=card(pg); pg.click('.deck-actions .btn-open'); pg.evaluate(AWAY); pg.wait_for_timeout(250)
    check('run: "assume I unfollowed" marks and moves on without a question', card(pg)==want[1] and f'Marked @{first} as unfollowed' in pg.inner_text('#toast-root') and f'{len(want)-1} accounts' in pg.inner_text('.lt'), (card(pg),pg.inner_text('#toast-root')))
    pg.click('[data-act=toast-action]'); pg.wait_for_timeout(200); check('run: undo brings the account back', card(pg)==first)
    pg.click('.deck-actions [data-act=keep]'); pg.wait_for_timeout(200); gone={first}; want=expected(t,at,gone=gone)
    check('run: keep removes an account from recommendations', card(pg)==want[0] and f'{len(want)} accounts' in pg.inner_text('.lt'))
    pg.click('[data-act=rec-all]'); pg.wait_for_selector('#vlist'); got=collect(pg); check('see all: the same accounts, in the same order', got==want, (len(got),len(want)))
    pg.evaluate("document.querySelector('#view').scrollTop=0"); pg.wait_for_timeout(80); check('see all: rows give the reason', 'No interactions' in pg.inner_text('#vlist .row .meta'), pg.inner_text('#vlist .row .meta'))
    check('close friends are never recommended', t['close'][0] in t['notback'] and t['close'][0] not in got)
    # profile shows your activity toward an account you liked long ago
    old=next(u for u in t['notback'] if u in t['act'] and t['act'][u][0]==2); pg.click('[data-act=custom-clear]'); pg.click('[data-filter=all]'); pg.fill('#q',old); pg.wait_for_timeout(150)
    pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); txt=pg.inner_text('.profile'); check('profile: "You interacted with this account 2 times"', 'You interacted with this account 2 times' in txt and '2 likes' in txt, txt[:200]); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    # an account you message: the profile says so, and message text is never stored
    chat=next(u for u,v in t['act'].items() if v[5]==17); pg.fill('#q',chat); pg.wait_for_timeout(150); pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); txt=pg.inner_text('.profile')
    check('messages: profile says "You interacted with this account 17 times" with 17 messages', 'You interacted with this account 17 times' in txt and '17 messages' in txt, txt[:200]); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    dump=pg.evaluate("new Promise(r=>{const q=indexedDB.open('mutuals');q.onsuccess=()=>{const g=q.result.transaction('kv').objectStore('kv').get('snap');g.onsuccess=()=>r(JSON.stringify(g.result))}})")
    check('messages: no message text is stored', 'secret text' not in dump and 'Jake Miller' not in dump)
    sr=next(u for u,v in t['act'].items() if v[6]==1 and v[5]==0); pg.fill('#q',sr); pg.wait_for_timeout(150); pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile')
    check('searches: counted as "1 profile search"', '1 profile search' in pg.inner_text('.profile') and 'interacted with this account once' in pg.inner_text('.profile'), pg.inner_text('.profile')[:160]); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    pg.fill('#q',t['close'][0]); pg.wait_for_timeout(150); pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); check('close friends: marked on the profile', 'On your Close Friends or Favorites list' in pg.inner_text('.profile')); pg.keyboard.press('Escape'); pg.wait_for_timeout(350); pg.fill('#q','')
    tab(pg,'more'); pg.click('[data-act=report]'); pg.wait_for_selector('.topic'); txt=pg.inner_text('.sheet')
    check('import report: files used, chats matched, and what was not read', 'liked_posts.json' in txt and 'Chats: 4 of 7 matched' in txt and 'your_instagram_activity/other_activity: 2 files' in txt and 'messages (other than inbox chats)' in txt, txt[:500])
    pg.wait_for_timeout(350); pg.screenshot(path=f'{SHOTS}/report.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(350); tab(pg,'people')
    # one-by-one mode still intact
    tab(pg,'review')
    if pg.locator('[data-act=tip-done]').count(): pg.click('[data-act=tip-done]'); pg.wait_for_timeout(350)
    pg.click('[data-act=review-mode][data-mode=all]'); pg.wait_for_timeout(200); check('one by one: unchanged, with progress bar', pg.locator('.progress').count()==1 and "who don't follow you back" in pg.inner_text('.lt'))
    seen_inter=False
    for i in range(140):
        u=card(pg); x=t['act'].get(u)
        if x:
            n=x[0]+x[1]+x[2]+x[3]+x[5]+x[6]; txt=pg.inner_text('.card:not(.ghost)'); seen_inter=(('once' if n==1 else f'{n} times') in txt and 'You interacted with this account' in txt); break
        pg.click('.deck-actions [data-act=skip]'); pg.wait_for_timeout(40)
    check('one by one: card shows "You interacted with this account N times"', seen_inter)
    tab(pg,'people'); pg.fill('#q',''); pg.wait_for_timeout(100); pg.click('[data-filter=all]')
    for i in range(4):
        if pg.inner_text('#sort-label')=='Least contact': break
        pg.click('[data-act=sort]'); pg.wait_for_timeout(80)
    got=collect(pg); cnt=[(lambda x:x[0]+x[1]+x[2]+x[3]+x[5]+x[6])(t['act'].get(u) or [0]*7) for u in got]; check('people: can sort by least contact', pg.inner_text('#sort-label')=='Least contact' and cnt==sorted(cnt) and len(got)==len(t['notback'])-0, (pg.inner_text('#sort-label'),cnt[:5]))
    # a later export without activity keeps the old activity
    imp(pg,'second.zip'); pg.evaluate(NOLINK); pg.click('[data-act=rec-open]'); pg.wait_for_selector('.recprefs')
    check('newer export without likes keeps the earlier activity', f'{nl} likes' in pg.inner_text('.recprefs') and pg.locator('[data-name=quiet]').count()==5); c.close()
    # ---- export without any activity ----
    c=ctx(b,393,852); pg=page_for(c,errors); t2=truth('oldshape'); imp(pg,'oldshape.zip'); at=pg.evaluate(AT); pg.click('[data-act=rec-open]'); pg.wait_for_selector('.recprefs'); txt=pg.inner_text('.recprefs')
    w=expected(t2,at,use_act=False)
    check('no activity in export: says so and offers the steps', 'has no likes or comments' in txt and pg.locator('[data-name=quiet]').count()==0 and pg.locator('.recprefs [data-act=topic][data-id=recs]').count()==1)
    check(f'no activity in export: goes by follow dates ({len(w)})', btn_count(pg)==len(w), (btn_count(pg),len(w)))
    pg.click('.recprefs [data-act=topic]'); pg.wait_for_timeout(350); g=pg.inner_text('.sheet'); check('guide: explains which categories to add', 'tick Followers and following, Likes, Comments, Story interactions and Messages' in g, g[:200]); c.close()
    # ---- small screen ----
    c=ctx(b,375,667); pg=page_for(c,errors); imp(pg,'typical.zip'); pg.click('[data-act=rec-open]'); pg.wait_for_selector('.recprefs'); bad=overflow(pg); pg.click('[data-act=rec-apply]'); pg.wait_for_timeout(350)
    if pg.locator('[data-act=practice][data-dir=none]').count(): pg.click('[data-act=practice][data-dir=none]'); pg.wait_for_timeout(200)
    fits=pg.evaluate("(()=>{const a=document.querySelector('.deck-actions').getBoundingClientRect();const t=document.querySelector('#tabbar').getBoundingClientRect();return a.bottom<=t.top})()")
    check('small iPhone: preferences and run fit', not bad and not overflow(pg) and fits, (bad,fits)); pg.screenshot(path=f'{SHOTS}/rec-run-se.png'); c.close()
    b.close()
finally: srv.terminate()
errs=[e for e in errors if 'scheme does not have a registered handler' not in e]
print('console errors:', errs); print('FAILED:', fails)
