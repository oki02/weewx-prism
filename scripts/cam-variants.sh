#!/usr/bin/env bash
# Smaller webcam images for the website (srcset), e.g. latest-720.jpg, -1080.jpg and -1440.jpg.
#
#   cam-variants.sh /var/www/html/weewx/img/cam/latest.jpg [720 1080 1440]
#
# Writes next to the original. Atomic (temporary file first, then rename), so a half-written
# image is never uploaded. Errors break nothing: the frontend then falls back to the full
# image. Needs ImageMagick (magick or convert). Run it after each new webcam image.
set -u
SRC="${1:?path to the webcam image missing}"
shift
if [[ $# -gt 0 ]]; then WIDTHS=("$@"); else WIDTHS=(720 1080 1440); fi
DIR=$(dirname "$SRC")
BASE=$(basename "$SRC" .jpg)
CONVERT=$(command -v magick || command -v convert) || { echo "cam-variants: ImageMagick missing" >&2; exit 0; }

for W in "${WIDTHS[@]}"; do
  OUT="$DIR/$BASE-$W.jpg"
  TMP="$DIR/.$BASE-$W.tmp.jpg"
  if "$CONVERT" "$SRC" -resize "${W}x>" -strip -quality 72 -sampling-factor 4:2:0 -interlace JPEG "$TMP" 2>/dev/null; then
    chmod 644 "$TMP"
    mv -f "$TMP" "$OUT"
  else
    rm -f "$TMP"
    echo "cam-variants: $OUT not created" >&2
  fi
done
exit 0
