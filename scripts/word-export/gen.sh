#!/bin/bash
# usage: gen.sh <hafs|warsh|qalun> <Nom> <nombre de processus>
# Releve les 604 pages (reprise possible : les releves sont gardes dans les fichiers permanents),
# assemble le Word complet et le depose dans /mnt/documents.
riw=$1; name=$2; workers=${3:-2}
D=/dev-server/scripts/word-export; SH=/mnt/documents/.lovable/word-shots/$riw; mkdir -p $SH /tmp/word/out
cd $D
step=$(( (604 + workers - 1) / workers ))
for pass in 1 2; do
  for w in $(seq 0 $((workers-1))); do
    a=$(( w*step + 1 )); z=$(( (w+1)*step )); [ $z -gt 604 ] && z=604
    python3 shot.py $riw $a $z $SH >> /tmp/word/log_${riw}_$w.txt 2>&1 &
  done
  wait
  n=$(ls $SH/*.json 2>/dev/null | wc -l); echo "passe $pass : $n/604"
  [ "$n" = "604" ] && break
done
[ "$n" = "604" ] || { echo "INCOMPLET $n"; exit 1; }
out=/tmp/word/out/Mushaf_memorisation_visuelle_${name}_604p.docx
python3 build2.py $riw "Mushaf $name - mémorisation visuelle (604 pages)" $out 1 604 $SH || exit 1
python3 - "$out" <<'PY' || exit 1
import zipfile,sys
z=zipfile.ZipFile(sys.argv[1]); assert z.testzip() is None
d=z.read('word/document.xml').decode(); b=d.count('w:type="page"'); m=sum(1 for n in z.namelist() if n.endswith('.jpg'))
h=d.count('w:anchor="_page_'); k=d.count('w:bookmarkStart')
print('sauts',b,'images',m,'liens',h,'signets',k); assert b>=603 and m==604 and h==604 and k==604
PY
cp $out /mnt/documents/ && ls -l /mnt/documents/$(basename $out) && echo "DEPOSE $name"
