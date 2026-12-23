"""Installer for Prism (weewx 5, also weewx >= 4.5).

    weectl extension install https://github.com/oki02/weewx-prism/releases/latest/download/weewx-prism.zip

Installs the skin to skins/prism (with the prebuilt website in skins/prism/www), the module
bin/user/prism_site.py, and adds a report [[Prism]] to weewx.conf that writes data and website to
public_html/prism. Then adapt [[Prism]] → [[[Extras]]] and [[[Site]]] in weewx.conf (docs/CONFIGURATION.md).
Requires the extension weewx-climate-extremes.

The archive of the repository itself (…/archive/refs/heads/main.zip) has no prebuilt website: then only the
data is generated, and the website is built with Node (see README.md).
"""
import os

from weecfg.extension import ExtensionInstaller

VERSION = '0.1.0'
HERE = os.path.dirname(os.path.abspath(__file__))


def loader():
    return PrismInstaller()


def skin_files():
    """(destination folder, [files]) for every folder of skins/prism – weewx copies files, not folders."""
    groups = {}
    for root, dirs, names in os.walk(os.path.join(HERE, 'skins', 'prism')):
        dirs.sort()
        for name in sorted(names):
            if not name.startswith('.'):
                rel = os.path.relpath(os.path.join(root, name), HERE).replace(os.sep, '/')
                groups.setdefault(rel.rsplit('/', 1)[0], []).append(rel)
    return [('bin/user', ['bin/user/prism_site.py'])] + sorted(groups.items())


class PrismInstaller(ExtensionInstaller):
    def __init__(self):
        super().__init__(
            version=VERSION,
            name='prism',
            description='Fast, modern website for weewx: data-only skin (JSON) plus a prebuilt static website.',
            author='weewx-prism contributors',
            author_email='',
            config={
                'StdReport': {
                    'Prism': {
                        'skin': 'prism',
                        'HTML_ROOT': 'prism',
                        'lang': 'en',
                        'enable': 'true',
                        'Extras': {
                            'station_name': 'My Weather Station',
                            'station_url': 'https://weather.example.com/prism',
                            'hardware': 'unknown',
                            'data_since': '2024-01-01',
                            'update_interval_min': '5',
                        },
                        'Site': {
                            'language': 'en-GB',
                            'place': '',
                            'country': '',
                            'description': '',
                            'about': '',
                            'archive': 'true',
                            'almanac': 'true',
                            'webcam': {'enabled': 'false'},
                        },
                    },
                },
            },
            files=skin_files(),
        )
