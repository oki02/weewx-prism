// "Background" choice on the "More" page: automatic or fixed to one sky mood.
import { SKIES, fixedSky, fixSky } from './sky.js';
import { t } from './i18n.js';

export function initSkyPicker(root = document.getElementById('sky-picker')) {
  if (!root) return;
  const opts = [['', t('sky.auto')], ...Object.entries(SKIES)];
  const cur = fixedSky() || '';
  root.insertAdjacentHTML('beforeend', opts.map(([v, label]) =>
    `<label class="chip"><input type="radio" name="sky" value="${v}"${v === cur ? ' checked' : ''}>${label}</label>`).join(''));
  root.addEventListener('change', (e) => fixSky(e.target.value || null));
}
