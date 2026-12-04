"""Derive offline audio references without editing the bundled Quran text.

The recordings use Kufan (6236) file references; KFGQPC Warsh/Qalun use
Medinan boundaries. Word alignment is only metadata, never a text rewrite.
"""
import json
import re
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

def normalize(text):
    text = re.sub(r'[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0640]', '', text)
    text = text.translate(str.maketrans({'أ':'ا','إ':'ا','آ':'ا','ٱ':'ا','ى':'ي','ے':'ي','ؤ':'و','ئ':'ي','ء':''}))
    return ''.join(c for c in text if '\u0621' <= c <= '\u064a')

hafs = json.loads((ROOT / 'public/data/quran-hafs-fr.json').read_text())
output = {}
for riwaya in ['warsh', 'qalun']:
    data = json.loads((ROOT / f'public/data/{riwaya}-data.json').read_text())
    surahs = {}
    for surah in range(1, 115):
        source = []
        for verse in hafs[str(surah)]['arabic']:
            if surah == 1 and verse['numberInSurah'] == 1:
                continue # Header Basmala, not part of the Medinan numbered text.
            source.extend((normalize(w), verse['numberInSurah']) for w in verse['text'].split() if normalize(w))
        native = [v for v in data if v['sura_no'] == surah]
        target = []
        for v in native:
            target.extend((normalize(m.group()), v['aya_no'], m.start()) for m in re.finditer(r'\S+', v['aya_text']) if normalize(m.group()))
        assigned = [None] * len(target)
        matcher = SequenceMatcher(None, [w[0] for w in source], [w[0] for w in target], autojunk=False)
        for tag, i, end_i, j, end_j in matcher.get_opcodes():
            for k in range(j, end_j):
                if tag == 'equal':
                    idx = i + k - j
                elif end_i > i:
                    idx = i + min(end_i - i - 1, (k-j) * (end_i-i) // max(1, end_j-j))
                else:
                    idx = min(i, len(source)-1)
                assigned[k] = source[idx][1]
        assert all(x is not None for x in assigned)
        assert assigned == sorted(assigned), (riwaya, surah, 'nonmonotonic alignment')
        by_verse = {}
        for index, (_, native_no, offset) in enumerate(target):
            runs = by_verse.setdefault(str(native_no), [])
            audio_no = assigned[index]
            if not runs or runs[-1][0] != audio_no:
                runs.append([audio_no, offset])
        for v in native:
            runs = by_verse[str(v['aya_no'])]
            runs[0][1] = 0
            for idx, run in enumerate(runs):
                run.append(runs[idx+1][1] if idx+1 < len(runs) else len(v['aya_text']))
                run.append(int(str(v['page']).split('-')[0]))
        covered = {run[0] for runs in by_verse.values() for run in runs}
        expected = set(range(2 if surah == 1 else 1, len(hafs[str(surah)]['arabic'])+1))
        assert covered == expected, (riwaya, surah, expected-covered)
        surahs[str(surah)] = by_verse
    output[riwaya] = surahs
(ROOT / 'src/data/riwaya-audio-map.json').write_text(json.dumps(output, ensure_ascii=False, separators=(',', ':'))+'\n')
print('Generated complete Warsh/Qalun correspondence for all 114 surahs.')
