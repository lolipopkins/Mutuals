from common import *
import tempfile
errors=[]; fails=[]
def check(name, cond, detail=''):
    print(('PASS ' if cond else 'FAIL ')+name+(' '+str(detail) if detail and not cond else ''))
    if not cond: fails.append(name)
def mk(d, followers, following):
    T=1790000000
    json.dump([{"title":"","media_list_data":[],"string_list_data":[{"href":f"https://www.instagram.com/{u}","value":u,"timestamp":T}]} for u in followers], open(f'{d}/followers_1.json','w'))
    json.dump({"relationships_following":[{"title":u,"string_list_data":[{"href":f"https://www.instagram.com/_u/{u}","timestamp":T}]} for u in following]}, open(f'{d}/following.json','w'))
    return [f'{d}/followers_1.json', f'{d}/following.json']
cases={'all_mutual':(['a','b','c'],['a','b','c']),'no_overlap':(['a','b'],['c','d','e']),'no_followers':([],['x','y']),'no_following':(['x','y'],[]),
       'one_each':(['a'],['b']),'huge_skew':([f'f{i}' for i in range(5000)],['f1','zz']),'subset':([f'f{i}' for i in range(300)],[f'f{i}' for i in range(20)]),
       'weird':(['A.B_c','UPPER','with space','way_too_long_username_over_thirty_chars_x','ok.name'],['a.b_c','upper'])}
srv=server()
try:
  with sync_playwright() as p:
    b=p.chromium.launch(); ims=[]
    for name,(fo,fg) in cases.items():
        c=ctx(b,390,700); pg=page_for(c,errors); d=tempfile.mkdtemp(); pg.set_input_files('#file', mk(d,fo,fg)); pg.wait_for_selector('.result')
        pg.click('[data-act=import-commit]'); pg.wait_for_selector('.hero'); pg.wait_for_timeout(200)
        svg=pg.inner_html('.venn'); nums=[num(x) for x in pg.eval_on_selector_all('.legend b','e=>e.map(x=>x.textContent)')]
        norm=lambda L:{u.lower() for u in L if __import__('re').fullmatch(r'[a-z0-9._]{1,30}',u.lower())}
        F,G=norm(fo),norm(fg); want=[len(G-F),len(F&G),len(F-G)]
        check(f'{name}: counts {nums}', nums==want, want); check(f'{name}: diagram has no NaN', 'NaN' not in svg and 'Infinity' not in svg)
        pg.click('#tabbar [data-tab=review]'); pg.wait_for_timeout(200)
        if pg.locator('[data-act=tip-done]').count(): pg.click('[data-act=tip-done]'); pg.wait_for_timeout(300)
        pg.click('#tabbar [data-tab=home]'); pg.wait_for_timeout(150); pg.screenshot(path=f'{SHOTS}/edge-{name}.png', clip={'x':0,'y':0,'width':390,'height':430}); ims.append(f'{SHOTS}/edge-{name}.png'); c.close()
    from PIL import Image
    I=[Image.open(i).resize((234,258)) for i in ims]; S=Image.new('RGB',(238*4,262*2),'#888')
    for k,i in enumerate(I): S.paste(i,((k%4)*238,(k//4)*262))
    S.save(f'{SHOTS}/sheet-edges.png'); b.close()
finally: srv.terminate()
print('console errors:', errors); print('FAILED:', fails)
