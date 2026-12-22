# Assemble le document Word modifiable (A4 paysage) a partir des releves de shot.py.
# usage: python3 build2.py <hafs|warsh|qalun> <titre> <sortie.docx> <premiere> <derniere> [dossier des releves]
import sys, os, json, zipfile, re
from xml.sax.saxutils import escape
riw, title, out, first, last = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
SHOTS = sys.argv[6] if len(sys.argv)>6 else f'/tmp/word/shots/{riw}'
OLD = {'hafs':'/tmp/word/old','warsh':'/tmp/word/old_Warsh','qalun':'/tmp/word/old_Qaloun'}[riw]
ft = open(OLD+'/word/fontTable.xml',encoding='utf8').read()
FONT = re.search(r'w:name="([^"]*)"',ft).group(1)
EMU=360000; PW,PH=29.7,21.0; CW=28.2
SHRINK=float(os.environ.get('SHRINK','1.0'))
def emu(cm): return round(cm*EMU)
NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture" xmlns:wps="http://schemas.microsoft.com/office/word/2010/wordprocessingShape" xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006"'
CT='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Default Extension="odttf" ContentType="application/vnd.openxmlformats-officedocument.obfuscatedFont"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/word/fontTable.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.fontTable+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>'
RELS='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>'
STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="16"/><w:szCs w:val="16"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>'
SETTINGS='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:embedTrueTypeFonts/><w:saveSubsetFonts/></w:settings>'
CORE=f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title>{escape(title)}</dc:title><dc:creator>Quran Accès Pour Tous</dc:creator></cp:coreProperties>'
BODYPR='<wps:bodyPr rot="0" vert="horz" wrap="square" lIns="36000" tIns="10800" rIns="36000" bIns="10800" anchor="ctr" anchorCtr="0"><a:noAutofit/></wps:bodyPr>'
ident=[0]
def anchor(x,y,w,h,inner,name,behind=0):
    ident[0]+=1; i=ident[0]
    pre,post=('<mc:AlternateContent><mc:Choice Requires="wps">','</mc:Choice></mc:AlternateContent>') if 'wps:wsp' in inner else ('','')
    return (f'<w:r>{pre}<w:drawing><wp:anchor distT="0" distB="0" distL="0" distR="0" simplePos="0" relativeHeight="{251658240+i}" behindDoc="{behind}" locked="0" layoutInCell="1" allowOverlap="1"><wp:simplePos x="0" y="0"/><wp:positionH relativeFrom="page"><wp:posOffset>{x}</wp:posOffset></wp:positionH><wp:positionV relativeFrom="page"><wp:posOffset>{y}</wp:posOffset></wp:positionV><wp:extent cx="{w}" cy="{h}"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:wrapNone/><wp:docPr id="{i}" name="{escape(name)}"/><wp:cNvGraphicFramePr/>{inner}</wp:anchor></w:drawing>{post}</w:r>')
def shape(w,h,adj,fill,line,txt=None):
    tb=' txBox="1"' if txt is not None else ''
    body=f'<wps:txbx><w:txbxContent>{txt}</w:txbxContent></wps:txbx>' if txt is not None else ''
    return (f'<a:graphic><a:graphicData uri="http://schemas.microsoft.com/office/word/2010/wordprocessingShape"><wps:wsp><wps:cNvSpPr{tb}/><wps:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{w}" cy="{h}"/></a:xfrm><a:prstGeom prst="roundRect"><a:avLst><a:gd name="adj" fmla="val {adj}"/></a:avLst></a:prstGeom><a:solidFill><a:srgbClr val="{fill}"/></a:solidFill><a:ln w="19050"><a:solidFill><a:srgbClr val="{line}"/></a:solidFill></a:ln></wps:spPr>{body}{BODYPR}</wps:wsp></a:graphicData></a:graphic>')
def picture(w,h,rid,n):
    return (f'<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="Page {n}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="{rid}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{w}" cy="{h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic>')
def clean_runs(runs):
    res=[]
    for t,c in runs:
        t=re.sub(r'\s+',' ',t)
        if not t: continue
        if res and res[-1][1]==c: res[-1][0]+=t
        else: res.append([t,c])
    if res: res[0][0]=res[0][0].lstrip(); res[-1][0]=res[-1][0].rstrip()
    return [r for r in res if r[0]]
def card_text(c,sc):
    hp=max(12,round(c['font']*sc/12700*2*SHRINK)); line=round(c['lh']*sc/12700*20*SHRINK)
    num=c['ref'].split(':')[1]; nh=max(12,round(hp*0.72))
    runs=''.join(f'<w:r><w:rPr><w:rFonts w:ascii="{FONT}" w:hAnsi="{FONT}" w:cs="{FONT}"/><w:b/><w:bCs/><w:color w:val="{col.upper()}"/><w:sz w:val="{hp}"/><w:szCs w:val="{hp}"/><w:rtl/></w:rPr><w:t xml:space="preserve">{escape(t)}</w:t></w:r>' for t,col in clean_runs(c['runs']))
    runs+=f'<w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:b/><w:bCs/><w:color w:val="1D4ED8"/><w:sz w:val="{nh}"/><w:szCs w:val="{nh}"/></w:rPr><w:t xml:space="preserve"> ({num})</w:t></w:r>'
    return f'<w:p><w:pPr><w:bidi/><w:jc w:val="center"/><w:spacing w:before="0" w:after="0" w:line="{line}" w:lineRule="exact"/></w:pPr>{runs}</w:p>'
paras=[]; rels=[]; media=[]

# ---------- Index cliquable des pages ----------
def hlink(name, text, sz=18):
    return ('<w:hyperlink w:anchor="%s" w:history="1"><w:r><w:rPr>'
            '<w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:color w:val="1D4ED8"/>'
            '<w:u w:val="single"/><w:sz w:val="%d"/><w:szCs w:val="%d"/></w:rPr>'
            '<w:t xml:space="preserve">%s</w:t></w:r></w:hyperlink>') % (name, sz, sz, escape(text))

COLS = 10
CTW = 16270 // COLS
def idx_cell(n):
    return ('<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'
            '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/>'
            '<w:jc w:val="center"/></w:pPr>%s</w:p></w:tc>') % (CTW, hlink('_page_%03d' % n, str(n)))
def blank_cell():
    return ('<w:tc><w:tcPr><w:tcW w:w="%d" w:type="dxa"/></w:tcPr>'
            '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p></w:tc>') % CTW
rows_xml = ''
for i in range(0, last - first + 1, COLS):
    nums = list(range(first + i, min(first + i + COLS, last + 1)))
    rows_xml += ('<w:tr><w:trPr><w:trHeight w:val="300"/></w:trPr>%s</w:tr>'
                 % (''.join(idx_cell(n) for n in nums) + blank_cell() * (COLS - len(nums))))
BORDERS = '<w:tblBorders>' + ''.join(
    '<w:%s w:val="single" w:sz="4" w:space="0" w:color="D9D9D9"/>' % s
    for s in ('top', 'left', 'bottom', 'right', 'insideH', 'insideV')) + '</w:tblBorders>'
GRID = '<w:tblGrid>' + ('<w:gridCol w:w="%d"/>' % CTW) * COLS + '</w:tblGrid>'
index_paras = [
    '<w:p><w:pPr><w:spacing w:before="0" w:after="120"/><w:jc w:val="center"/></w:pPr>'
    '<w:r><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/><w:color w:val="1B5E20"/></w:rPr>'
    '<w:t>Index des pages</w:t></w:r>'
    '<w:r><w:rPr><w:b/><w:sz w:val="28"/><w:szCs w:val="28"/><w:color w:val="1B5E20"/><w:rtl/></w:rPr>'
    '<w:t xml:space="preserve"> — فهرس الصفحات</w:t></w:r></w:p>',
    '<w:tbl><w:tblPr><w:tblW w:w="16270" w:type="dxa"/>%s<w:tblLayout w:type="fixed"/>'
    '<w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:left w:w="0" w:type="dxa"/>'
    '<w:bottom w:w="0" w:type="dxa"/><w:right w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>%s%s</w:tbl>'
    % (BORDERS, GRID, rows_xml),
    '<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>'
    '<w:r><w:br w:type="page"/></w:r></w:p>',
]

for n in range(first,last+1):
    d=json.load(open(f'{SHOTS}/{n:03d}.json',encoding='utf8'))
    sc=emu(CW)/d['w']; X0=emu((PW-CW)/2); FH=round(d['h']*sc); Y0=round((emu(PH)-FH)/2)
    px=lambda v: round(v*sc)
    runs=anchor(X0,Y0,emu(CW),FH,shape(emu(CW),FH,round(13.58/min(d['w'],d['h'])*100000),'FBF8EE','B88F2C'),f'Cadre page {n}',1)
    b=d['page']; rid=f'rIdP{n}'
    runs+=anchor(X0+px(b[0]),Y0+px(b[1]),px(b[2]),px(b[3]),picture(px(b[2]),px(b[3]),rid,n),f'Page {n} du Mushaf')
    rels.append(f'<Relationship Id="{rid}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/page{n:03d}.jpg"/>')
    media.append((f'word/media/page{n:03d}.jpg',f'{SHOTS}/{n:03d}_page.jpg'))
    for c in d['cards']:
        b=c['box']; w,h=px(b[2]),px(b[3])
        adj=min(50000,round(c.get('radius',10)/min(b[2],b[3])*100000))
        runs+=anchor(X0+px(b[0]),Y0+px(b[1]),w,h,shape(w,h,adj,c['bg'].upper(),c['border'].upper(),card_text(c,sc)),f'Verset {c["ref"]}')
    brk='<w:r><w:br w:type="page"/></w:r>' if n<last else ''
    bm=f'<w:bookmarkStart w:id="{9000+n}" w:name="_page_{n:03d}"/><w:bookmarkEnd w:id="{9000+n}"/>'
    paras.append(f'<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/></w:pPr>{bm}{runs}{brk}</w:p>')
doc=(f'<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document {NS}><w:body>'+''.join(index_paras)+''.join(paras)+
     '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="284" w:right="284" w:bottom="284" w:left="284" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>')
DRELS=('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rIdT" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/><Relationship Id="rIdF" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/fontTable" Target="fontTable.xml"/>'+''.join(rels)+'</Relationships>')
tmp=out+'.part'
with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml',CT); z.writestr('_rels/.rels',RELS); z.writestr('docProps/core.xml',CORE)
    z.writestr('word/document.xml',doc); z.writestr('word/styles.xml',STYLES); z.writestr('word/settings.xml',SETTINGS)
    z.writestr('word/fontTable.xml',ft); z.writestr('word/_rels/fontTable.xml.rels',open(OLD+'/word/_rels/fontTable.xml.rels',encoding='utf8').read())
    z.writestr('word/_rels/document.xml.rels',DRELS)
    for f in sorted(os.listdir(OLD+'/word/fonts')): z.write(f'{OLD}/word/fonts/{f}',f'word/fonts/{f}',zipfile.ZIP_STORED)
    for arc,src in media: z.write(src,arc,zipfile.ZIP_STORED)
os.replace(tmp,out)
print(out,os.path.getsize(out),last-first+1,'pages')
