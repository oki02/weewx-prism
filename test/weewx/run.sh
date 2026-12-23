#!/bin/sh
# Renders the skin to /out. The test database is created while building the image (Dockerfile/seed.py).
# The extension climate_extremes is tested in its own repo (weewx-climate-extremes).
# PRISM_LANG=de renders the texts (now.md, llms.txt, definitions) in another language.
set -e
test -f /data/bin/user/climate_extremes.py || { echo "climate_extremes.py missing – clone the repo weewx-climate-extremes next to this repo or set CLIMATE_EXTREMES"; exit 1; }
python - "${PRISM_LANG:-en}" <<'PY'
import sys, configobj
c = configobj.ConfigObj('/data/weewx.conf', encoding='utf-8', interpolation=False)
lang = sys.argv[1]
c['StdReport']['Prism']['lang'] = lang
c['StdReport']['Prism']['Site']['language'] = 'de-AT' if lang == 'de' else 'en-GB'
c.write()
PY
# Legal text of the example station (path in [[[Site]]] imprint, relative to WEEWX_ROOT)
mkdir -p /data/prism && printf '<h2>Imprint</h2>\n<p>Example Station, Example Street 1, Exampleton</p>\n' > /data/prism/imprint.html
find /out -mindepth 1 -delete
weectl report run --config=/data/weewx.conf Prism 2>&1 | grep -v "Posting not enabled"
echo "--- generated files ---"
cd /out && find . -type f | sort
