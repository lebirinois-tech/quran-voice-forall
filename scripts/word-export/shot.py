# Releve, pour chaque page du Mushaf, la disposition de l'ecran Memorisation visuelle
# (cadres des versets, couleurs, texte Tajweed) et l'image de la page centrale.
# usage: python3 shot.py <hafs|warsh|qalun> <premiere> <derniere> <dossier>
import asyncio, sys, os, io, json
from playwright.async_api import async_playwright
from PIL import Image
from common import *
BASE=os.environ.get('BASE','http://127.0.0.1:8090')
W,H=1280,956
CSS = """
.visual-verse-play{display:none!important}
.visual-verse-text{overflow:visible!important}
[data-print-hide]{display:none!important}
.visual-memorization{max-width:none!important;padding:10px!important;background:#fbf8ee;border:3px double hsl(43,62%,45%);border-radius:14px;box-sizing:border-box}
.visual-verse-head span{font-weight:700;color:hsl(160,60%,22%)!important}
"""
PREP = """()=>{document.querySelectorAll('.visual-memorization-page [data-juz-band] button').forEach(b=>{if(!b.textContent.trim())b.setAttribute('data-print-hide','')});
document.querySelectorAll('body *').forEach(e=>{const s=getComputedStyle(e);if(s.position==='fixed'&&!e.querySelector('.visual-memorization'))e.setAttribute('data-print-hide','')});}"""
READY = """()=>document.fonts.status==='loaded'&&document.querySelectorAll('.visual-verse').length>0&&!!document.querySelector('.visual-memorization-page [data-mushaf-page-text]')&&document.querySelector('.visual-memorization-page [data-mushaf-page-text]').textContent.trim().length>20"""
CHECK = """()=>{const bad=[];document.querySelectorAll('.visual-verses, .visual-verse-text').forEach(el=>{const t=el.classList.contains('visual-verse-text')?4:1;if(el.scrollHeight>el.clientHeight+t||el.scrollWidth>el.clientWidth+t)bad.push(el.className.toString().slice(0,40))});
const t=document.querySelector('.visual-memorization-page [data-mushaf-page-text]');return {bad,cards:document.querySelectorAll('.visual-verse').length,pageOverflow:t?(t.scrollHeight>t.clientHeight+2||t.scrollWidth>t.clientWidth+2):null,font:getComputedStyle(document.querySelector('.visual-memorization')).getPropertyValue('--visual-verse-font')}}"""
FIT = """()=>{const root=document.querySelector('.visual-memorization');const cell=root.querySelector('.visual-memorization-page');const w=root.clientWidth;
const over=()=>Array.from(root.querySelectorAll('.visual-verses, .visual-verse-text')).some(el=>{const t=el.classList.contains('visual-verse-text')?4:1;return el.scrollHeight>el.clientHeight+t||el.scrollWidth>el.clientWidth+t});
const fits=(size,dense)=>{root.toggleAttribute('data-dense',dense);root.style.setProperty('--visual-verse-font',size+'px');root.style.setProperty('--visual-page-width',Math.round(Math.min(cell.clientHeight*0.7,w*0.46))+'px');
return !over()&&cell.clientHeight>=root.clientHeight*0.52};
const cur=parseInt(getComputedStyle(root).getPropertyValue('--visual-verse-font'))||11;const curDense=root.hasAttribute('data-dense');
for(let size=24;size>cur;size--){if(fits(size,false)||fits(size,true))return size}
fits(cur,curDense);return cur}"""
PAGEOVF = """()=>{const cell=document.querySelector('.visual-memorization-page');const t=cell.querySelector('[data-mushaf-page-text]');const C=cell.getBoundingClientRect();let m=-1e9;
const w=document.createTreeWalker(t,NodeFilter.SHOW_TEXT);let n;const seen=new Set();while(n=w.nextNode()){if(!n.nodeValue.trim())continue;const e=n.parentElement;if(seen.has(e))continue;seen.add(e);const r=e.getBoundingClientRect();if(!r.width||!r.height)continue;
m=Math.max(m,r.bottom-C.bottom,C.top-r.top,r.right-C.right,C.left-r.left)}return Math.round(m)}"""
SHRINKPAGE = """()=>{const t=document.querySelector('.visual-memorization-page [data-mushaf-page-text]');t.style.fontSize=(parseFloat(getComputedStyle(t).fontSize)*0.96)+'px'}"""
LAYOUT = r"""()=>{const root=document.querySelector('.visual-memorization');const R=root.getBoundingClientRect();
const hex=c=>{const m=c.match(/[\d.]+/g);if(!m)return '000000';return m.slice(0,3).map(v=>Math.round(+v).toString(16).padStart(2,'0')).join('')};
const box=e=>{const b=e.getBoundingClientRect();return [b.x-R.x,b.y-R.y,b.width,b.height]};
const cards=Array.from(root.querySelectorAll('.visual-verse')).map(el=>{const cs=getComputedStyle(el);const t=el.querySelector('.visual-verse-text');const runs=[];
const w=document.createTreeWalker(t,NodeFilter.SHOW_TEXT);let n;while(n=w.nextNode()){if(!n.nodeValue)continue;const c=hex(getComputedStyle(n.parentElement).color);if(runs.length&&runs[runs.length-1][1]===c)runs[runs.length-1][0]+=n.nodeValue;else runs.push([n.nodeValue,c])}
const tr=t.getBoundingClientRect();
return {ref:el.getAttribute('data-visual-verse'),box:box(el),bg:hex(cs.backgroundColor),border:hex(cs.borderTopColor),radius:parseFloat(cs.borderTopLeftRadius),font:parseFloat(getComputedStyle(t).fontSize),lh:parseFloat(getComputedStyle(t).lineHeight),textH:tr.height,region:el.parentElement.className.replace(/.*visual-verses--/,''),runs}});
const p=root.querySelector('.visual-memorization-page');
return {w:R.width,h:R.height,page:box(p),cards}}"""
SIG = """()=>Array.from(document.querySelectorAll('.visual-verse,.visual-memorization-page')).map(e=>{const b=e.getBoundingClientRect();return [b.x,b.y,b.width,b.height].map(Math.round).join(',')}).join('|')"""
async def settle(pg):
    prev=None
    for _ in range(40):
        await pg.evaluate("()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,120))))")
        s=await pg.evaluate(SIG)
        if s==prev: break
        prev=s
async def main():
    riw=sys.argv[1]; a=int(sys.argv[2]); z=int(sys.argv[3]); out=sys.argv[4]
    os.makedirs(out,exist_ok=True)
    async with async_playwright() as p:
        b=await p.chromium.launch()
        c=await b.new_context(viewport={'width':W,'height':H},device_scale_factor=1.5,locale='fr-FR',service_workers='block')
        await c.add_init_script(init_script(riw))
        pg=await c.new_page()
        for n in range(a,z+1):
            f=f'{out}/{n:03d}.json'
            if os.path.exists(f): continue
            for attempt in range(3):
                try:
                    await pg.goto(f'{BASE}/surah/{surah_for(n)}?page={n}')
                    await pg.wait_for_function(READY,timeout=30000)
                    await pg.add_style_tag(content=CSS)
                    await pg.evaluate(PREP)
                    await settle(pg)
                    await pg.evaluate(FIT)
                    await settle(pg)
                    info=await pg.evaluate(CHECK)
                    info['pageClip']=await pg.evaluate(PAGEOVF); info['pageShrinks']=0
                    while info['pageClip']>0 and info['pageShrinks']<25:
                        await pg.evaluate(SHRINKPAGE); info['pageShrinks']+=1
                        info['pageClip']=await pg.evaluate(PAGEOVF)
                    layout=await pg.evaluate(LAYOUT)
                    layout['check']=info; layout['surah']=surah_for(n)
                    pb=await pg.locator('.visual-memorization-page').bounding_box()
                    ppng=await pg.screenshot(clip=pb)
                    Image.open(io.BytesIO(ppng)).convert('RGB').save(f'{out}/{n:03d}_page.jpg','JPEG',quality=82,optimize=True)
                    if os.environ.get('FULL'):
                        rb=await pg.locator('.visual-memorization').bounding_box()
                        Image.open(io.BytesIO(await pg.screenshot(clip=rb))).convert('RGB').save(f'{out}/{n:03d}_full.jpg','JPEG',quality=80)
                    json.dump(layout,open(f+'.tmp','w'),ensure_ascii=False); os.replace(f+'.tmp',f)
                    print(n,surah_for(n),info,flush=True)
                    break
                except Exception as e:
                    print('RETRY',n,attempt,str(e)[:200],flush=True)
            else:
                print('FAILED',n,flush=True)
        await b.close()
if __name__=="__main__": asyncio.run(main())
