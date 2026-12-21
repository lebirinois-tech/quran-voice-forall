# Word export
- Captures are cached under `/mnt/documents/.lovable/word-shots/`, never only in `/tmp`: `/tmp` is wiped on every sandbox pause and a full run was lost that way.
- Run `prepare.sh`, then `gen.sh <riwaya> <Name> <workers>`; reruns resume from the cache.
