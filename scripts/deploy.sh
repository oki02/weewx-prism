#!/bin/sh
# Builds the frontend and copies it next to the weewx data on your web server or bucket.
#
#   DEST=/var/www/html/weewx ./scripts/deploy.sh                 # local folder (e.g. on the weewx machine)
#   DEST=user@host:/var/www/weather ./scripts/deploy.sh          # rsync over SSH
#   RCLONE_REMOTE=r2:weather ./scripts/deploy.sh                 # rclone (S3, Cloudflare R2, …)
#
# Only needed if you build the website yourself – normally weewx writes it (see README).
# Optional: SITE_DIR=<folder with site.config.json>, BASE_PATH=/weather/ (site in a sub folder),
# DATA_ROOT=/ (weewx data somewhere else than the site's folder, default "./"), NOINDEX=1 (keep search engines out).
#
# Important: only COPIES, never deletes ("rclone copy", "rsync" without --delete). The same folder
# holds the files rendered by weewx (v2/, archive/, llms.txt, img/cam/), which must never be removed.
# Credentials come from your rclone/SSH configuration, never from this repo.
set -eu
[ -n "${DEST:-}${RCLONE_REMOTE:-}" ] || { echo "Set DEST (folder or user@host:/path) or RCLONE_REMOTE (e.g. r2:bucket)"; exit 1; }
echo "Building for ${BASE_PATH:-/} (data under ${DATA_ROOT:-./}v2/) …"
npm run build

if [ -n "${RCLONE_REMOTE:-}" ]; then
  FLAGS="--checksum ${RCLONE_FLAGS:-}"
  # 1) Hashed assets: cacheable for a year, upload first (the HTML references them)
  rclone copy dist/assets "$RCLONE_REMOTE/assets" $FLAGS --header-upload "Cache-Control: public, max-age=31536000, immutable"
  # 2) Everything else (HTML, manifest, service worker, icons): short cache time
  rclone copy dist "$RCLONE_REMOTE" $FLAGS --exclude "assets/**" --header-upload "Cache-Control: public, max-age=300"
  echo "Done: $RCLONE_REMOTE"
else
  rsync -rlt --chmod=D755,F644 dist/assets/ "$DEST/assets/"
  rsync -rlt --chmod=D755,F644 --exclude assets dist/ "$DEST/"
  echo "Done: $DEST"
fi
