// install.py (weectl extension install) must install every file of the skin – including the prebuilt
// website in skins/prism/www – each into its own folder, plus the module bin/user/prism_site.py.
import { test, expect } from '@playwright/test';
import { spawnSync } from 'node:child_process';
import { readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';

const walk = (dir) => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : f.startsWith('.') ? [] : [p];
});

// Loads install.py with a stand-in for weewx's installer class and prints its file list
const LIST = `
import sys, types, json
m = types.ModuleType('weecfg.extension')
class ExtensionInstaller(dict):
    def __init__(self, **kw): dict.__init__(self, **kw)
m.ExtensionInstaller = ExtensionInstaller
sys.modules['weecfg'] = types.ModuleType('weecfg'); sys.modules['weecfg.extension'] = m
import install
print(json.dumps(install.loader()['files']))
`;

test('install.py lists all skin files with the right destination', () => {
  const r = spawnSync('python3', ['-c', LIST], { encoding: 'utf8' });
  expect(r.stderr).toBe('');
  const listed = [];
  for (const [dest, files] of JSON.parse(r.stdout)) {
    for (const file of files) {
      expect(dirname(file), `${file} belongs in ${dirname(file)}, not ${dest}`).toBe(dest);
      listed.push(file);
    }
  }
  expect(listed.sort()).toEqual([...walk('skins/prism'), 'bin/user/prism_site.py'].sort());
  expect(listed, 'the prebuilt website is part of the package').toContain('skins/prism/www/index.html');
});
