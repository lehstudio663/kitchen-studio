#!/bin/sh
# This environment zeroes the head of a blob between `git add` and the push: five commits went out with 131,072 NUL
# bytes at the start of a source file, and the guard that reads the index saw a clean file every time. Rewriting the
# object from the file on disk is what fixes it, and doing it by hand after every add is a waste of the run.
#
#   sh scripts/fix-nul-blobs.sh          after `git add`, before `git commit`  (repairs the staged blobs)
#   sh scripts/fix-nul-blobs.sh --head   after the commit, before the push     (checks the committed tree)
set -e
mode=staged
[ "$1" = "--head" ] && mode=head
if [ "$mode" = head ]; then
  files=$(git ls-tree -r --name-only HEAD)
else
  files=$(git diff --cached --name-only --diff-filter=ACMR)
fi
bad=0
for f in $files; do
  case "$f" in *.png|*.jpg|*.jpeg|*.woff|*.woff2|*.ttf|*.otf|*.zip|*.pdf|*.glb|*.apk) continue;; esac
  if [ "$mode" = head ]; then
    blob=$(git cat-file -s "HEAD:$f" 2>/dev/null) || continue
    nonnul=$(git show "HEAD:$f" | tr -d '\0' | wc -c)
  else
    blob=$(git cat-file -s ":$f" 2>/dev/null) || continue
    nonnul=$(git show ":$f" | tr -d '\0' | wc -c)
  fi
  if [ "$blob" != "$nonnul" ]; then
    if [ "$mode" = head ]; then
      echo "CORRUPT IN HEAD: $f ($blob bytes, $nonnul not NUL) - repair the blobs and amend before pushing"
      bad=1
    else
      disk=$(wc -c < "$f")
      sha=$(git hash-object -w --path="$f" "$f")
      git update-index --cacheinfo 100644,"$sha","$f"
      now=$(git show ":$f" | tr -d '\0' | wc -c)
      echo "repaired: $f (disk $disk, blob was $blob/$nonnul clean, now $now)"
      [ "$now" = "$blob" ] || { echo "STILL CORRUPT: $f"; bad=1; }
    fi
  fi
done
[ "$bad" = 0 ] || exit 1
node scripts/guard-files.mjs $( [ "$mode" = head ] && echo --head )
