// Compact widget for embedding with <iframe src="/widget.html" width="320" height="120">.
import '../styles/tokens.css';
import '../styles/glass.css';
import '../styles/pages.css';
import { poll } from '../core/api.js';
import { num, time, compass } from '../core/format.js';
import { skyFor, setSky } from '../core/sky.js';

poll(['current.json'], ({ current: c }) => {
  const v = c.current; const u = c.units;
  setSky(skyFor(c).sky);
  document.getElementById('w-temp').textContent = `${num(v.outTemp)} ${u.temperature}`;
  document.getElementById('w-meta').textContent = `${num(v.outHumidity, 0)} % · ${num(v.windSpeed, 0)} ${u.speed} ${compass(v.windDir)} · ${time(c.generated)}`;
  document.body.dataset.loaded = 'true';
});
