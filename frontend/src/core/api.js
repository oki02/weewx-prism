// Loading of the weewx data. The only place that calls fetch().
import { DATA_BASE, UPDATE_INTERVAL_S } from './config.js';

/** Loads a file from /v2/ (e.g. 'current.json'). Throws on HTTP errors. */
export async function load(name) {
  const res = await fetch(DATA_BASE + name, { cache: 'no-cache' });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  return res.json();
}

/**
 * Loads several files and repeats that in step with the station and when returning to the tab.
 * onData receives an object { current, day, ... } – only when something changed.
 *
 * Timing: the next request comes shortly after the expected next upload
 * (generated + UPDATE_INTERVAL_S + buffer). If nothing new is there yet, it asks again at
 * short intervals. So the values are fresh without needless requests.
 * Returns a function that stops polling.
 */
export function poll(names, onData, onError = console.error) {
  let lastGenerated; // undefined = nothing rendered yet
  let timer = null;
  let stopped = false;

  function schedule(ms) {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(tick, ms);
  }

  async function tick() {
    // do not poll in the background – except the first time: a prerendered page
    // (speculation rules) is still "hidden" and should be ready anyway
    if (document.visibilityState !== 'visible' && lastGenerated !== undefined) return;
    try {
      const entries = await Promise.all(names.map(async (n) => [n.replace(/\.json$/, ''), await load(n)]));
      const data = Object.fromEntries(entries);
      const generated = Object.values(data).map((d) => d?.generated ?? '').join('|');
      const changed = generated !== lastGenerated;
      if (changed) {
        lastGenerated = generated;
        onData(data);
      }
      schedule(nextDelay(Math.max(...Object.values(data).map((d) => d?.generated ?? 0)), changed));
    } catch (err) {
      onError(err);
      schedule(MAX_DELAY_MS);
    }
  }

  const onVisible = () => document.visibilityState === 'visible' && tick();
  document.addEventListener('visibilitychange', onVisible);
  tick();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisible);
  };
}

const BUFFER_S = 20; // the weewx run + upload take a few seconds
const MIN_DELAY_MS = 15_000;
const MAX_DELAY_MS = Math.max(60_000, UPDATE_INTERVAL_S * 1000);

/** Delay until the next request (ms), aligned with the expected next upload. */
export function nextDelay(generated, changed, now = Date.now() / 1000) {
  if (!generated) return MAX_DELAY_MS;
  const expected = generated + UPDATE_INTERVAL_S + BUFFER_S;
  const ms = (expected - now) * 1000;
  // already overdue (upload late / station offline): ask again at short intervals
  if (ms < MIN_DELAY_MS) return changed ? MIN_DELAY_MS : Math.min(MAX_DELAY_MS, 30_000);
  return Math.min(ms, MAX_DELAY_MS);
}
