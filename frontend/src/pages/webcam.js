// Webcam: live image (uploaded by the camera) and time-lapse videos (one per day).
import { loaded, site } from '../page.js';
import { camTime, camTimeText, loadCam, loadedUrl, safeUrl } from '../core/webcam.js';
import { initCamZoom } from '../core/cam-dialog.js';
import { t } from '../core/i18n.js';

const cfg = site.features.webcam;
const $ = (s) => document.querySelector(s);
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

// Live image
function refreshLive() {
  loadCam($('#live'), cfg, {
    onload: async (img) => {
      const d = await camTime(loadedUrl(img));
      $('#live-caption').textContent = d ? t('webcam.live_at', { time: camTimeText(d) }) : t('webcam.live');
    },
    onerror: () => { $('#live-caption').textContent = t('webcam.live_error'); },
  });
}
refreshLive();
setInterval(() => document.visibilityState === 'visible' && refreshLive(), cfg.refresh_s * 1000);

// Time-lapse: one video per day, starting yesterday
const yesterday = new Date(Date.now() - 864e5);
const tl = $('#tl-date');
if (cfg.timelapse_url && safeUrl(cfg.timelapse_url)) {
  Object.assign(tl, { min: cfg.timelapse_since, max: ymd(yesterday), value: ymd(yesterday) });
  const setVideo = () => {
    const [Y, M, D] = tl.value.split('-');
    const url = cfg.timelapse_url.replace('{DD}', D).replace('{MM}', M).replace('{YYYY}', Y);
    if (safeUrl(url)) $('#tl-video').src = url;
  };
  tl.addEventListener('change', setVideo);
  setVideo();
} else {
  $('#zeitraffer').hidden = true;
}

loaded();

initCamZoom();
