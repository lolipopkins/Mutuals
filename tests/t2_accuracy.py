from common import *
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
SEG={'notback':'notback','fans':'fans','mutual':'mutual','following':'following','followers':'followers'}
def verify_lists(pg, t, tag, segs=SEG):
    pg.click('[data-tab=people]'); pg.wait_for_selector('#vlist')
    for seg,key in segs.items():
        pg.click(f'[data-act=seg][data-seg={seg}]'); pg.wait_for_timeout(120)
        if seg=='notback': pg.click('[data-filter=all]'); pg.wait_for_timeout(80)
        got=sorted(collect(pg)); check(f'{tag}: {seg} list exact ({len(got)})', got==t[key], f'got {len(got)} want {len(t[key])}')
def legend(pg):
    pg.click('[data-tab=home]'); pg.wait_for_selector('.legend')
    return [num(x) for x in pg.eval_on_selector_all('.legend b','e=>e.map(x=>x.textContent)')]
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch()
    # --- typical zip (2026 shapes, 3 MB of unrelated media in the archive) ---
    c=ctx(b); pg=page_for(c,errors); t=truth('typical')
    imp(pg,'typical.zip',commit=False)
    tot=[num(x) for x in pg.eval_on_selector_all('.totals b','e=>e.map(x=>x.textContent)')]
    check('typical: confirm totals', tot==[len(t['followers']),len(t['following'])], tot)
    pg.click('[data-act=import-commit]'); pg.wait_for_selector('.hero')
    check('typical: dashboard counts', legend(pg)==[len(t['notback']),len(t['mutual']),len(t['fans'])])
    cells=[pg.inner_text('.cell[data-seg=followers] b'), pg.inner_text('.cell[data-seg=following] b'), pg.inner_text('.cell[data-act=ratio] b')]
    check('typical: followers/following cells', num(cells[0])==len(t['followers']) and num(cells[1])==len(t['following']), cells)
    check('typical: ratio', cells[2]==f"{len(t['followers'])/len(t['following']):.2f}", cells[2])
    verify_lists(pg,t,'typical')
    # pending requests segment and hashtags/blocked/close friends ignored
    pg.click('[data-act=seg][data-seg=pending]'); pg.wait_for_timeout(100)
    check('typical: pending requests', sorted(collect(pg))==t['pending'])
    allnames=set(t['followers'])|set(t['following'])
    check('typical: no leakage from hashtags/blocked/close friends', not ({'horrorart','blocked_guy','someone_close'} & allnames))
    # search + sort
    pg.click('[data-act=seg][data-seg=following]'); pg.fill('#q','nova'); pg.wait_for_timeout(120)
    got=sorted(collect(pg)); check('search filters by substring', got==sorted(u for u in t['following'] if 'nova' in u), len(got))
    pg.fill('#q',''); pg.click('[data-act=sort]'); pg.click('[data-act=sort]'); pg.wait_for_timeout(100)   # -> A to Z
    got=collect(pg); check('sort A to Z', got==sorted(t['following']))
    for i in range(4):
        if pg.inner_text('#sort-label')=='Newest': break
        pg.click('[data-act=sort]'); pg.wait_for_timeout(100)
    got=collect(pg); ts=[t['times'][u] for u in got]; check('sort newest first', ts==sorted(ts,reverse=True))
    # timestamps: followed date shown matches truth
    pg.click('[data-act=seg][data-seg=notback]'); pg.wait_for_timeout(100)
    u=pg.eval_on_selector('#vlist .row','e=>e.dataset.u'); pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile')
    import datetime
    want=datetime.datetime.fromtimestamp(t['times'][u]).strftime('%b %-d, %Y')
    check('profile shows correct follow date', want in pg.inner_text('.facts'), (want, pg.inner_text('.facts')))
    check('profile states unavailable fields honestly', "aren't available" in pg.inner_text('.unavail'))
    href=pg.get_attribute('.profile .btn-open','href'); check('deep link uses app scheme on iPhone', href==f'instagram://user?username={u}', href)
    pg.click('.grab'); pg.wait_for_timeout(350)
    # --- persistence across reload, then offline ---
    pg.reload(); pg.wait_for_selector('.hero'); check('persists after reload', legend(pg)==[len(t['notback']),len(t['mutual']),len(t['fans'])])
    pg.wait_for_timeout(1500); c.set_offline(True); pg.reload(); pg.wait_for_selector('.hero'); check('works offline', legend(pg)[0]==len(t['notback'])); c.set_offline(False)
    # --- second export: change tracking ---
    t2=json.load(open(f'{DATA}/second.truth.json'))
    imp(pg,'second.zip'); pg.click('[data-tab=activity]'); pg.wait_for_selector('.group')
    cells=dict(zip(pg.eval_on_selector_all('[data-act=change]','e=>e.map(x=>x.dataset.key)'), [num(x) for x in pg.eval_on_selector_all('[data-act=change] b','e=>e.map(x=>x.textContent)')]))
    check('changes: counts', cells=={'gained':7,'lost':5,'followed':1,'unfollowed':10}, cells)
    for key in ['lost','gained','unfollowed','followed']:
        pg.click('[data-tab=activity]'); pg.click(f'[data-act=change][data-key={key}]'); pg.wait_for_selector('#vlist')
        check(f'changes: {key} names exact', sorted(collect(pg))==sorted(t2[key]))
    pg.click('[data-tab=home]'); txt=pg.inner_text('.page'); check('home shows lost followers after 2 imports', 'Lost followers since' in txt)
    # re-import the same file: no duplicate history
    imp(pg,'second.zip'); pg.click('[data-tab=activity]'); check('same file twice adds no change block', pg.locator('[data-act=change][data-key=lost]').count()==1)
    c.close()
    # --- loose JSON files, old shape, HTML ---
    c=ctx(b); pg=page_for(c,errors); imp(pg,'followers_1.json','following.json'); check('loose json: counts', legend(pg)==[len(t['notback']),len(t['mutual']),len(t['fans'])]); c.close()
    for tag in ['oldshape','htmlfmt']:
        c=ctx(b); pg=page_for(c,errors); tt=truth(tag); imp(pg,f'{tag}.zip')
        check(f'{tag}: counts', legend(pg)==[len(tt['notback']),len(tt['mutual']),len(tt['fans'])], legend(pg)); verify_lists(pg,tt,tag,{'notback':'notback','fans':'fans'})
        if tag=='htmlfmt':
            pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); check('html: dates parsed', 'Aug 1, 2026' in pg.inner_text('.facts'), pg.inner_text('.facts'))
        c.close()
    # --- error handling ---
    c=ctx(b); pg=page_for(c,errors)
    imp(pg,'nolists.zip',commit=False); check('error: zip without lists', 'No followers or following lists' in pg.inner_text('.result'))
    imp(pg,'notazip.zip',commit=False); check('error: broken zip', "couldn't be opened" in pg.inner_text('.result'))
    imp(pg,'followers_1.json',commit=False); check('error: only followers', 'not your following list' in pg.inner_text('.result'), pg.inner_text('.result')[:80])
    check('error: nothing imported', pg.locator('.setup').count()==1)
    c.close()
    # --- large account: 35k followers, 30k following, followers split over 4 files ---
    c=ctx(b); pg=page_for(c,errors); tl=truth('large'); t0=time.time(); imp(pg,'large.zip'); dt=time.time()-t0
    check(f'large: import under 8s ({dt:.1f}s)', dt<8)
    check('large: counts', legend(pg)==[len(tl['notback']),len(tl['mutual']),len(tl['fans'])], legend(pg))
    pg.click('[data-tab=people]'); pg.wait_for_selector('#vlist'); pg.click('[data-act=seg][data-seg=followers]'); pg.wait_for_timeout(200)
    n=pg.locator('#vlist .row').count(); check(f'large: list is virtualised ({n} rows in DOM for 35,000)', n<60)
    t0=time.time(); pg.fill('#q','luna'); pg.wait_for_timeout(50); pg.wait_for_selector('#vlist .row'); check(f'large: search responds ({(time.time()-t0)*1000:.0f} ms)', time.time()-t0<1)
    ms=pg.evaluate("""async()=>{const v=document.querySelector('#view');const t=performance.now();for(let i=0;i<60;i++){v.scrollTop+=900;await new Promise(r=>requestAnimationFrame(r));}return (performance.now()-t)/60}""")
    check(f'large: scroll frame time {ms:.1f} ms', ms<34)
    pg.fill('#q',''); pg.click('[data-act=seg][data-seg=notback]'); pg.click('[data-filter=all]'); pg.wait_for_timeout(200)
    got=sorted(collect(pg)) if False else None
    cnt=pg.inner_text('#list-count'); check('large: not-following-back count label', num(cnt.split()[0])==len(tl['notback']), cnt)
    c.close(); b.close()
finally: srv.terminate()
print('console errors:', errors); print('FAILED:', fails)
