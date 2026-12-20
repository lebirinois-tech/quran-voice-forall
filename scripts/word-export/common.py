import re, json
src=open('/dev-server/src/data/surahs.ts',encoding='utf8').read()
m=re.search(r'surahPageStart[^=]*=\s*\{(.*?)\};',src,re.S)
START={int(a):int(b) for a,b in re.findall(r'(\d+)\s*:\s*(\d+)',m.group(1))}
START[48]=511  # la page 510 appartient encore a la sourate 47
def surah_for(page):
    return max((s for s,p in START.items() if p<=page), key=lambda s:(START[s],s))
STYLE={'hafs':'pages-hafs','warsh':'pages-warsh','qalun':'pages-qalun'}
def init_script(riwaya):
    return f"""localStorage.setItem('quran-pages-hafs-default-v47','1');localStorage.setItem('quran-text-display-style','{STYLE[riwaya]}');localStorage.setItem('quran-visual-reading-mode','1');"""
