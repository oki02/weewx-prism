// Capture time of the webcam image: from the Last-Modified header (time of the upload),
// not the time the page loaded the image.
import site from './site.js';

/** @returns {Promise<Date|null>} */
export async function camTime(url) {
  try {
    const res = await fetch(url, { method: 'HEAD', cache: 'no-cache' });
    const lm = res.ok && res.headers.get('last-modified');
    return lm ? new Date(lm) : null;
  } catch {
    return null;
  }
}

/** "00:38", for older images "19.12., 23:10"; null → '' */
export function camTimeText(d, now = new Date()) {
  if (!d || Number.isNaN(d.getTime())) return '';
  const opt = { hour: '2-digit', minute: '2-digit', timeZone: site.station.timezone };
  const day = (x) => x.toLocaleDateString(site.station.language, { timeZone: site.station.timezone });
  const t = d.toLocaleTimeString(site.station.language, opt);
  return day(d) === day(now) ? t
    : `${d.toLocaleDateString(site.station.language, { day: '2-digit', month: '2-digit', timeZone: site.station.timezone })}, ${t}`;
}

// Smaller versions (latest-720.jpg …, made by scripts/cam-variants.sh) via srcset:
// the browser only loads the size it needs for the displayed width.
let variantsMissing = false; // one 404 → only the full image for the rest of the session

/** latest.jpg + 640 → latest-640.jpg */
export const variantUrl = (url, w) => url.replace(/(\.\w+)$/, `-${w}$1`);

/** Only http(s), data: and relative URLs – blocks javascript: &c. from the config. */
export const safeUrl = (u) => {
  const s = String(u);
  return !/^[a-z][a-z0-9+.-]*:/i.test(s) || /^(https?|data):/i.test(s);
};

/**
 * Loads the live image into `img`. Cache buster per refresh interval.
 * @param {HTMLImageElement} img
 * @param {{ live_image: string, refresh_s: number, live_widths?: number[] }} cam
 * @param {{ onload?: Function, onerror?: Function }} [cb]
 */
export function loadCam(img, cam, { onload, onerror, initial = false } = {}) {
  const t = Math.floor(Date.now() / (cam.refresh_s * 1000));
  const full = `${cam.live_image}?t=${t}`;
  if (!safeUrl(cam.live_image)) { onerror?.(img); return; }
  const widths = variantsMissing ? [] : cam.live_widths ?? [];
  // <picture><source srcset> (home page): the source is already in the HTML
  const source = img.parentElement?.tagName === 'PICTURE' ? img.parentElement.querySelector('source') : null;
  img.onload = () => onload?.(img);
  img.onerror = () => {
    if (source?.isConnected) {
      variantsMissing = true;
      source.remove(); // new selection → loads src (full image)
      if (img.src.startsWith('data:')) img.src = full;
      return;
    }
    if (img.hasAttribute('srcset')) {
      variantsMissing = true;
      img.removeAttribute('srcset'); // new selection → loads src (full image)
      return;
    }
    onerror?.(img);
  };
  // First load from the HTML: change nothing, only react to the (possibly finished) image
  // (the <img> stores the result in data-cam-state via its onload/onerror attributes, because it
  // is often done before this script runs)
  if (initial && source && !img.currentSrc.startsWith('data:')) {
    if (img.dataset.camState === 'load') img.onload();
    else if (img.dataset.camState === 'error') img.onerror();
    return;
  }
  if (source) {
    if (widths.length) source.srcset = [...widths.map((w) => `${variantUrl(cam.live_image, w)}?t=${t} ${w}w`), `${full} 1920w`].join(', ');
    else source.remove();
    img.src = full;
    return;
  }
  if (widths.length) {
    const shown = Math.round(img.getBoundingClientRect().width);
    img.sizes = shown > 0 ? `${shown}px` : '100vw';
    const fullW = Number(img.getAttribute('width')) || 1920;
    img.srcset = [...widths.map((w) => `${variantUrl(cam.live_image, w)}?t=${t} ${w}w`), `${full} ${fullW}w`].join(', ');
  } else {
    img.removeAttribute('srcset');
  }
  img.src = full;
}

/** URL of the image actually loaded (for Last-Modified) */
export const loadedUrl = (img) => img.currentSrc || img.src;
