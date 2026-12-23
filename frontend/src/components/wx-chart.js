// <wx-chart> – time series chart for all periods. ApexCharts is only loaded
// once the chart becomes visible (saves ~150 kB on the first load).
import { num, time, date } from '../core/format.js';
import { ICON_EXPAND } from '../core/chart-dialog.js';
import { t } from '../core/i18n.js';

/** true if the chart would show something with this data (for optional charts). */
export const hasData = (cfg, data) => cfg.series.some((s) => (data.series[s.key] || []).some(([, v]) => v !== null && v !== 0));

let apexPromise = null;
const loadApex = () => (apexPromise ??= import('apexcharts').then((m) => m.default));

class WxChart extends HTMLElement {
  #chart = null;
  #pending = null;
  #observer = null;
  #last = null;

  connectedCallback() {
    this.classList.add('chart', 'glass');
    this.#observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting) && this.#pending) this.#render();
    }, { rootMargin: '200px' });
    this.#observer.observe(this);
  }

  /** last data (for full screen/redraw) */
  get last() { return this.#last; }

  disconnectedCallback() {
    this.#observer?.disconnect();
    this.#chart?.destroy();
  }

  /**
   * @param {object} cfg   chart definition (see core/charts.js)
   * @param {object} data  JSON with `series` (day/week/month/year.json or archive)
   * @param {object} units units (current.json → units)
   */
  update(cfg, data, units) {
    this.#pending = { cfg, data, units };
    this.dataset.rendered = 'false';
    if (!this.querySelector('.chart__body')) {
      this.innerHTML = `<div class="chart__head"><h3 class="chart__title"></h3></div><div class="chart__body" role="img"></div>`;
    }
    this.querySelector('.chart__title').textContent = cfg.title;
    // Optional "full screen" button – fires `chart-expand`, the page then opens the dialog
    let btn = this.querySelector('.chart__expand');
    if (cfg.expandable && !btn) {
      this.querySelector('.chart__head').insertAdjacentHTML('beforeend',
        `<button type="button" class="icon-btn chart__expand">${ICON_EXPAND}</button>`);
      btn = this.querySelector('.chart__expand');
      btn.addEventListener('click', () => this.dispatchEvent(new CustomEvent('chart-expand', {
        bubbles: true, detail: { ...this.#last, button: btn },
      })));
    } else if (!cfg.expandable && btn) {
      btn.remove();
      btn = null;
    }
    if (btn) {
      btn.setAttribute('aria-label', t('common.show_fullscreen', { title: cfg.title }));
      btn.title = t('common.fullscreen');
    }
    this.#last = { cfg, data, units };
    // Reserve the height in advance, so nothing jumps when rendering later
    this.querySelector('.chart__body').style.minHeight = `${(cfg.height ?? 200) + 15}px`; // ApexCharts itself sets min-height = height + 15
    this.querySelector('.chart__body').setAttribute('aria-label', `${cfg.title}${cfg.caption ? `, ${cfg.caption}` : ''}`);
    const rect = this.getBoundingClientRect();
    /** resolves once the (visible) chart is drawn */
    this.ready = rect.top < innerHeight + 200 && rect.bottom > -200 ? this.#render().catch(() => {}) : Promise.resolve();
  }

  async #render() {
    const { cfg, data, units } = this.#pending;
    this.#pending = null;
    const unit = units[cfg.unit] ?? '';
    const digits = cfg.digits ?? 1;
    const series = cfg.series
      .map((s) => ({
        name: s.name, color: s.color, type: s.type,
        data: (data.series[s.key] || []).map(([t, v]) => [t * 1000, v]),
      }))
      .filter((s) => s.data.some(([, v]) => v !== null));

    const all = series.flatMap((s) => s.data.map(([t]) => t));
    const spanDays = all.length ? (Math.max(...all) - Math.min(...all)) / 864e5 : 1;
    // For date axes ApexCharts passes (value, timestamp) – the timestamp is reliable
    const fmtX = cfg.xFormat ?? (spanDays > 2 ? date : time);
    const xLabel = (v, ts) => fmtX((ts ?? v) / 1000);
    const xTip = spanDays > 2 ? (v) => `${date(v / 1000)}${spanDays < 40 ? ` ${time(v / 1000)}` : ''}` : (v) => time(v / 1000);

    this.#chart?.destroy();
    this.#chart = null;
    if (!series.length) {
      this.querySelector('.chart__body').innerHTML = `<p class="chart__empty">${t('common.no_data')}</p>`;
      this.dataset.rendered = 'true';
      return;
    }
    this.querySelector('.chart__body').innerHTML = '';

    // Category axis (e.g. one block of bars per year): label exactly below each group,
    // hover marks the whole group. Values are matched via their timestamps.
    let categories = null;
    if (cfg.category) {
      const ts = [...new Set(all)].sort((a, b) => a - b);
      categories = ts.map((t) => fmtX(t / 1000));
      for (const s of series) {
        const byTs = new Map(s.data);
        s.data = ts.map((t) => byTs.get(t) ?? null);
      }
    }

    const ApexCharts = await loadApex();
    const isBar = cfg.type === 'bar';
    const isScatter = cfg.type === 'scatter';
    this.#chart = new ApexCharts(this.querySelector('.chart__body'), {
      chart: {
        type: cfg.type, height: cfg.height ?? 200, background: 'transparent', foreColor: 'rgba(255,255,255,.78)',
        toolbar: { show: false }, zoom: { enabled: false }, animations: { enabled: false }, fontFamily: 'inherit',
        // On mobile the address bar changes the window height while scrolling → no redraw for that,
        // only when the width of the container changes
        redrawOnWindowResize: false, redrawOnParentResize: true,
        // Category axis: put the tooltip next to the group, not over the bars
        events: categories ? { mouseMove: (e) => this.#placeTip(e, categories.length) } : {},
      },
      theme: { mode: 'dark' },
      series,
      stroke: { curve: 'smooth', width: isBar || isScatter ? 0 : series.map((s) => (s.type === 'column' ? 0 : 2)) },
      markers: { size: isScatter ? 3 : 0, strokeWidth: 0 },
      fill: cfg.type === 'area'
        ? { type: 'gradient', gradient: { opacityFrom: 0.45, opacityTo: 0, stops: [0, 90] } }
        : { opacity: isBar ? 0.9 : 1 },
      dataLabels: { enabled: false },
      grid: { borderColor: 'rgba(255,255,255,.14)', strokeDashArray: 3 },
      legend: { show: series.length > 1, position: 'top', horizontalAlign: 'right' },
      xaxis: categories ? {
        type: 'category', categories,
        axisBorder: { show: false }, axisTicks: { show: false },
        crosshairs: { fill: { type: 'solid', color: 'rgba(255,255,255,.08)' } },
      } : {
        type: 'datetime',
        labels: { formatter: xLabel, datetimeUTC: false, hideOverlappingLabels: true },
        tickAmount: cfg.xTicks ?? 6,
        axisBorder: { show: false }, axisTicks: { show: false },
      },
      yaxis: cfg.yLabels
        ? { min: cfg.min, max: cfg.max, tickAmount: cfg.yTicks, labels: { formatter: cfg.yLabels } }
        : { labels: { formatter: (v) => num(v, cfg.axisDigits ?? (digits > 0 && cfg.unit !== 'pressure' ? 1 : 0)) }, forceNiceScale: true, min: cfg.min },
      tooltip: {
        theme: 'dark', shared: true, intersect: false,
        x: { formatter: categories ? (v, o) => categories[o?.dataPointIndex] ?? v : cfg.xFormat ? (v) => cfg.xFormat(v / 1000) : xTip },
        y: { formatter: (v) => (v === null || v === undefined ? '–' : cfg.tip ? cfg.tip(v) : `${num(v, digits)} ${unit}`) },
      },
      plotOptions: { bar: { borderRadius: 3, columnWidth: '70%' } },
    });
    await this.#chart.render();
    this.#tipObserver?.disconnect();
    this.#tipObserver = null;
    const tip = categories && this.querySelector('.apexcharts-tooltip');
    if (tip) {
      // ApexCharts sets the position itself on every move (sometimes delayed) → keep our position
      this.#tipObserver = new MutationObserver(() => this.#applyTip(tip));
      this.#tipObserver.observe(tip, { attributes: true, attributeFilter: ['style'] });
    }
    this.dataset.rendered = 'true';
  }

  #tipObserver = null;
  #tipPos = null;

  #applyTip(tip) {
    if (!this.#tipPos) return;
    const [left, top] = this.#tipPos;
    if (tip.style.left !== left) tip.style.left = left;
    if (tip.style.top !== top) tip.style.top = top;
  }

  /** Tooltip to the right of the hovered group (not enough room → left), at the top of the plot area */
  #placeTip(e, n) {
    const tip = this.querySelector('.apexcharts-tooltip');
    const grid = this.querySelector('.apexcharts-grid')?.getBoundingClientRect();
    const box = this.querySelector('.apexcharts-canvas')?.getBoundingClientRect();
    const x = e?.touches?.[0]?.clientX ?? e?.changedTouches?.[0]?.clientX ?? e?.clientX;
    if (!tip || !grid || !box || x === undefined || !grid.width) return;
    const slot = grid.width / n;
    const i = Math.min(n - 1, Math.max(0, Math.floor((x - grid.left) / slot)));
    const g0 = grid.left - box.left + i * slot + slot * 0.15; // bars take 70 % of the slot (columnWidth)
    const g1 = g0 + slot * 0.7;
    const w = tip.offsetWidth;
    let left = g1 + 8;
    if (left + w > box.width) left = g0 - 8 - w;
    if (left < 0) left = Math.max(0, Math.min(box.width - w, g1 + 8));
    this.#tipPos = [`${left}px`, `${grid.top - box.top}px`];
    this.#applyTip(tip);
  }
}
customElements.define('wx-chart', WxChart);
