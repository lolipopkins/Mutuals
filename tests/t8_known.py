from common import *
import re, urllib.parse
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
def tab(pg,t): pg.click(f'#tabbar [data-tab={t}]'); pg.wait_for_timeout(150)
def setup(b, famous, mode='ok'):
    c=ctx(b,393,852); hits=[]
    def handler(route):
        q=urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query).get('query',[''])[0]
        users=re.findall(r'"([a-z0-9._]+)"', q.split('VALUES ?ig {')[1].split('}')[0]); hits.append(users)
        if mode=='down': return route.fulfill(status=503, body='busy')
        rows=[{"ig":{"type":"literal","value":u},"itemLabel":{"type":"literal","value":famous[u][0]},"itemDescription":{"type":"literal","value":famous[u][1]}} for u in users if u in famous]
        route.fulfill(status=200, headers={'content-type':'application/sparql-results+json'}, body=json.dumps({"head":{"vars":["ig","itemLabel","itemDescription"]},"results":{"bindings":rows}}))
    c.route('https://query.wikidata.org/**', handler)
    pg=page_for(c,errors); imp(pg,'typical.zip'); return c,pg,hits
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); t=truth('typical')
    nb=sorted(t['notback'], key=lambda u:(t['times'][u],u))
    famous={nb[0]:['Mara Voss','American horror illustrator'], nb[3]:['Grimlight Studio','independent film company'], t['mutual'][5]:['Sol Ferreira','Brazilian actor'], 'not.followed':['Nobody','x']}
    c,pg,hits=setup(b,famous)
    tab(pg,'people'); pg.wait_for_timeout(800); check('off by default: Wikidata is never contacted', hits==[] and pg.locator('.tag-known').count()==0)
    tab(pg,'more'); txt=pg.inner_text('.page'); check('setting explains what Wikidata sees and its limits', 'Wikidata sees those usernames' in txt and "most accounts won't get one" in txt)
    pg.click('[data-name=known][data-value=on]'); pg.wait_for_timeout(22*900+1500)
    asked=[u for h in hits for u in h]
    check('asks about every account you follow, once, in batches of 40 or fewer', sorted(asked)==sorted(t['following']) and all(len(h)<=40 for h in hits), (len(asked),len(t['following']),max(len(h) for h in hits)))
    check('review queue accounts are asked about first', hits[0]==nb[:40], hits[0][:3])
    st=pg.inner_text('#known-status'); check('status: how many checked and found', f"{len(t['following'])} accounts checked, 3 listed on Wikidata" in st, st)
    tab(pg,'people'); pg.click('[data-act=sort]'); pg.wait_for_timeout(200)   # oldest first
    row=pg.inner_text('#vlist .row'); check('row: well-known tag with name and description', 'Well known' in row and 'Mara Voss, American horror illustrator' in row, row)
    chip=pg.inner_text('[data-act=type][data-type=known]'); check('chip: Well known 2 among accounts not following back', 'Well known' in chip and chip.strip().endswith('2'), chip)
    pg.click('[data-act=type][data-type=known]'); pg.wait_for_timeout(150); check('filter: shows exactly the listed accounts', sorted(collect(pg))==sorted([nb[0],nb[3]]))
    pg.evaluate("document.querySelector('#view').scrollTop=0"); pg.wait_for_timeout(80); pg.screenshot(path=f'{SHOTS}/known-people.png')
    pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); txt=pg.inner_text('.profile')
    check('profile: name, description and source', 'From Wikidata' in txt and 'Well-known account' in txt and ('Mara Voss' in txt or 'Grimlight Studio' in txt), txt[:260]); pg.wait_for_timeout(350); pg.screenshot(path=f'{SHOTS}/known-profile.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    tab(pg,'review')
    if pg.locator('[data-act=tip-done]').count(): pg.click('[data-act=tip-done]'); pg.wait_for_timeout(350)
    if pg.locator('[data-act=practice][data-dir=none]').count(): pg.click('[data-act=practice][data-dir=none]'); pg.wait_for_timeout(200)
    txt=pg.inner_text('.card:not(.ghost)'); check('review card: describes the account and says how often you interacted', 'Mara Voss' in txt and 'American horror illustrator. From Wikidata' in txt and 'interacted with this account' in txt, txt)
    pg.screenshot(path=f'{SHOTS}/known-review.png')
    pg.click('[data-act=review-mode][data-mode=rec]'); pg.wait_for_selector('.recprefs'); before=pg.inner_text('[data-act=rec-apply]')
    pg.click('[data-act=rec-skip][data-type=known]'); pg.wait_for_timeout(150); after=pg.inner_text('[data-act=rec-apply]')
    check('recommendations: can leave out well-known accounts', num(before.split()[1])-num(after.split()[1])==2, (before,after)); pg.click('[data-act=rec-apply]'); pg.wait_for_timeout(350)
    n=len(hits); pg.reload(); pg.wait_for_selector('.hero'); tab(pg,'people'); pg.wait_for_timeout(1500)
    check('kept on the device: no new lookups after reload', len(hits)==n and pg.locator('.chip-type[data-type=known]').count()==1, (len(hits),n))
    tab(pg,'more'); pg.click('[data-name=known][data-value=off]'); pg.wait_for_timeout(150); tab(pg,'people'); pg.wait_for_timeout(300)
    check('off again: descriptions hidden, no lookups', pg.locator('.tag-known').count()==0 and len(hits)==n); c.close()
    c,pg,hits=setup(b,famous,'down'); tab(pg,'more'); pg.click('[data-name=known][data-value=on]'); pg.wait_for_timeout(2500)
    st=pg.inner_text('#known-status'); check('service unavailable: one attempt, plain message, app keeps working', len(hits)==1 and "couldn't be reached" in st, (len(hits),st))
    tab(pg,'people'); check('service unavailable: lists still work', pg.locator('#vlist .row').count()>5); c.close(); b.close()
finally: srv.terminate()
errs=[e for e in errors if '503' not in e]
print('console errors:', errs); print('FAILED:', fails)
