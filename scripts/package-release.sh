#!/bin/sh
# Builds the release package release/weewx-prism.zip for `weectl extension install`:
# install.py, the skin with the prebuilt website (skins/prism/www) and bin/user/prism_site.py.
set -eu
cd "$(dirname "$0")/.."
npx vite build
rm -rf release && mkdir -p release/weewx-prism
cp -R install.py LICENSE README.md bin skins release/weewx-prism/
find release/weewx-prism -name '__pycache__' -prune -exec rm -rf {} + -o -name '.DS_Store' -exec rm -f {} +
(cd release && zip -qr weewx-prism.zip weewx-prism)
echo "release/weewx-prism.zip ($(du -h release/weewx-prism.zip | cut -f1))"
