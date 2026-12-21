#!/bin/bash
# Prepare la copie rapide de l'application, les polices et le serveur local (port 8090).
set -e
mkdir -p /tmp/word && cd /dev-server
[ -f /tmp/word/dist/index.html ] || bunx vite build --outDir /tmp/word/dist --emptyOutDir > /tmp/word/build.log 2>&1
cd /tmp/word && mkdir -p old old_Warsh old_Qaloun out
(cd old && unzip -qo /mnt/documents/Mushaf_memorisation_visuelle_Hafs_A4.docx word/fontTable.xml 'word/fonts/*' word/_rels/fontTable.xml.rels)
for r in Warsh Qaloun; do (cd old_$r && unzip -qo /mnt/documents/Mushaf_memorisation_visuelle_${r}_A4.docx word/fontTable.xml 'word/fonts/*' word/_rels/fontTable.xml.rels); done
if ! curl -s -o /dev/null "http://127.0.0.1:8090/"; then nohup python3 /dev-server/scripts/word-export/serve.py > /tmp/word/serve.log 2>&1 & fi
for i in $(seq 1 30); do curl -s -o /dev/null "http://127.0.0.1:8090/" && break; python3 -c "import time; time.sleep(0.3)"; done
curl -s -o /dev/null -w 'serveur %{http_code}\n' "http://127.0.0.1:8090/surah/2?page=3"
