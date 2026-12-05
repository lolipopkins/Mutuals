from common import *
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
G="async(us)=>{const m=await import('./js/guess.js');return us.map(u=>{const g=m.guessType(u);return g?g.type:'none'})}"
CASES={'business':['spooky.shop','deadmeat_official','ghoulstore','nightmare_toys','bloodybrand.co','fangoria.mag','horror_hq','screamtv','thestudios','dreadpress'],
 'creator':['horrorart','jen.draws','inkbyluna','darkillustration','sfx_makeup_jo','gore.fx','myart','popart99','tattoosbyrae','spookystudio','pixel_dev','voidfilms','artsy.kai'],
 'fan':['horror.daily','scarymemes','ghostface_fanpage','slasher.edits','creepyfacts','halloweenclub','horrornation'],
 'none':['bart.simpson','martin_k','sweetheart22','pinkluna','devilgirl','arthur.m','stewart_j','husband.of.jen','think.dark','jenny_k','eclipse.sol','bishop_t','brandon.lee','smartguy','party.girl','link_zelda','luna.uk','cart_man']}
def tab(pg,t): pg.click(f'#tabbar [data-tab={t}]'); pg.wait_for_timeout(150)
def chipn(pg,k):
    loc=pg.locator(f'[data-act=type][data-type={k}] i'); return num(loc.inner_text()) if loc.count() else 0
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); t=truth('typical'); c=ctx(b,393,852); pg=page_for(c,errors)
    for want,us in CASES.items():
        got=pg.evaluate(G,us); bad=[u for u,g in zip(us,got) if g!=want]; check(f'guess: {want} examples ({len(us)})', not bad, bad)
    imp(pg,'typical.zip'); tab(pg,'people'); pg.wait_for_selector('#vlist')
    kinds=dict(zip(t['notback'], pg.evaluate(G,t['notback']))); want={k:sum(1 for v in kinds.values() if v==k) for k in ['business','creator','fan','none']}
    got={k:chipn(pg,k) for k in want}; check('chips: counts match the guesser', got==want, (got,want))
    check('chips: add up to the list', sum(got.values())==len(t['notback']))
    pg.click('[data-act=type][data-type=creator]'); pg.wait_for_timeout(120); shown=collect(pg)
    check('filter: Creator? shows exactly the creator guesses', sorted(shown)==sorted(u for u,v in kinds.items() if v=='creator'), len(shown))
    pg.evaluate("document.querySelector('#view').scrollTop=0"); pg.wait_for_timeout(80)
    check('rows: guess is marked with a question mark', pg.inner_text('#vlist .row .tag-guess')=='Creator?'); pg.screenshot(path=f'{SHOTS}/guess-people.png')
    u=pg.get_attribute('#vlist .row','data-u'); pg.click('#vlist .row .row-text'); pg.wait_for_selector('.profile'); txt=pg.inner_text('.facts')
    check('profile: says it is a guess and why', 'Looks like a creator or artist' in txt and 'in the username' in txt, txt); pg.wait_for_timeout(350); pg.screenshot(path=f'{SHOTS}/guess-profile.png')
    pg.click('[data-act=keep-toggle]'); pg.wait_for_timeout(100); pg.click('[data-act=label][data-label=Business]'); pg.wait_for_timeout(120)
    check('profile: your own label replaces the guess', 'Business, your label' in pg.inner_text('.facts'), pg.inner_text('.facts')); pg.keyboard.press('Escape'); pg.wait_for_timeout(350)
    pg.click('[data-act=type][data-type=creator]'); pg.wait_for_timeout(100); pg.click('[data-act=type][data-type=none]'); pg.wait_for_timeout(120)
    check('filter: No hint shows only accounts without a guess', sorted(collect(pg))==sorted(u for u,v in kinds.items() if v=='none'))
    pg.click('[data-act=seg][data-seg=followers]'); pg.wait_for_timeout(150); check('filter: clears when the list changes', pg.locator('.chip-type.on').count()==0 and pg.locator('.chip-type').count()>=2)
    tab(pg,'review'); pg.click('[data-act=tip-done]'); pg.wait_for_timeout(350); pg.click('[data-act=practice][data-dir=none]'); pg.wait_for_timeout(150)
    pg.click('[data-act=order]'); pg.click('[data-act=order]'); pg.wait_for_timeout(150)
    check('review: order button offers personal-looking first', 'Personal-looking first' in pg.inner_text('.deck-foot'))
    first=pg.get_attribute('.card:not(.ghost)','data-u'); check('review: first card has no guess', kinds[first]=='none', (first,kinds[first]))
    nn=want['none']-0
    for i in range(3): pg.click('.deck-actions [data-act=skip]'); pg.wait_for_timeout(80)
    pg.click('[data-act=order]'); pg.wait_for_timeout(120)  # back to oldest
    pg.reload(); pg.wait_for_selector('.hero'); tab(pg,'review')
    # find a card that has a guess to check the line on the card
    for i in range(40):
        if pg.locator('.card-guess').count(): break
        pg.click('.deck-actions [data-act=skip]'); pg.wait_for_timeout(60)
    check('review: card explains its guess', pg.locator('.card-guess').count()==1 and 'A guess from the word' in pg.inner_text('.card-guess')); pg.screenshot(path=f'{SHOTS}/guess-review.png')
    c.close()
    c=ctx(b); pg=page_for(c,errors); t0=time.time(); imp(pg,'large.zip'); tab(pg,'people'); pg.wait_for_selector('.chip-type'); dt=time.time()-t0
    pg.click('[data-act=seg][data-seg=followers]'); t1=time.time(); pg.wait_for_selector('.chip-type'); pg.click('[data-act=type][data-type=creator]'); pg.wait_for_selector('#vlist .row .tag-guess'); d2=time.time()-t1
    check(f'large: 35,000 followers guessed and filtered in {d2*1000:.0f} ms', d2<2.5); c.close(); b.close()
finally: srv.terminate()
print('console errors:', errors); print('FAILED:', fails)
