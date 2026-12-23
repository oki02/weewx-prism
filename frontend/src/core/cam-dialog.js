// Webcam image large in a dialog: click on an element with [data-cam-zoom] (a link to the image or the
// webcam page – without JavaScript the link still works).
import site from './site.js';
import { chartDialog } from './chart-dialog.js';
import { camTime, camTimeText, loadCam, loadedUrl } from './webcam.js';
import { t } from './i18n.js';

const cam = site.features.webcam;
let dialog = null;

function create() {
  const el = document.createElement('dialog');
  el.className = 'chart-dialog cam-dialog glass glass--strong';
  el.id = 'cam-dialog';
  el.setAttribute('aria-labelledby', 'cam-dialog-title');
  el.innerHTML = `
    <header class="chart-dialog__head">
      <h2 id="cam-dialog-title">${t('webcam.dialog_title')}</h2>
      <button type="button" class="icon-btn" data-close aria-label="${t('common.close')}">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>
      </button>
    </header>
    <img class="cam-dialog__img" alt="${t('home.cam_alt')}" width="1920" height="1080" decoding="async">
    <p class="chart-dialog__sub cam-dialog__caption"><span id="cam-dialog-time">${t('webcam.live')}</span>
      · <a href="./webcam.html#zeitraffer">${t('home.timelapse')}</a></p>`;
  document.body.append(el);
  return chartDialog(el);
}

export function initCamZoom() {
  if (!cam?.enabled) return;
  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-cam-zoom]');
    if (!trigger || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return; // opening in a new tab stays possible
    e.preventDefault();
    dialog ??= create();
    dialog.open(trigger);
    const img = dialog.el.querySelector('img');
    const time = dialog.el.querySelector('#cam-dialog-time');
    loadCam(img, cam, {
      onload: async () => {
        const d = await camTime(loadedUrl(img));
        time.textContent = d ? t('webcam.live_at', { time: camTimeText(d) }) : t('webcam.live');
      },
      onerror: () => { time.textContent = t('home.cam_error'); },
    });
  });
}
