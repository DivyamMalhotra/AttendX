// A chart drawn with Chart.js. React owns the canvas; Chart.js draws on it and is cleaned up when it leaves.
import { useEffect, useRef, useState } from 'react';

/** Chart.js is served by this server (/vendor/chart.umd.js) and loaded only when a chart is first needed. */
export function loadChartLibrary() {
  if (window.Chart) return Promise.resolve(window.Chart);
  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = '/vendor/chart.umd.js';
    script.onload = () => resolve(window.Chart);
    script.onerror = () => reject(new Error('Charts could not be loaded.'));
    document.head.appendChild(script);
  });
}

export const BAR = { plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } };
export const PERCENT = { scales: { y: { min: 0, max: 100 } } };

/**
 * Give either one series (`values`, `label`, `color`) or several (`datasets`: [{ label, values, color }]).
 * `library` is the loaded Chart.js; without it (it failed to load) a short note is shown instead.
 */
export function Chart({ library, type, labels, values, label, color, datasets, options, height = 200, title }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!library) return undefined;
    const series = (datasets || [{ label, values, color }]).map(d => (type === 'line'
      ? { label: d.label, data: d.values, borderColor: d.color, backgroundColor: d.color, spanGaps: true, tension: 0.25 }
      : { label: d.label, data: d.values, backgroundColor: d.color }));
    const chart = new library(canvas.current, { type, data: { labels, datasets: series }, options });
    return () => chart.destroy();
  }, [library]);   // draws once the library has arrived
  if (!library) return <p className="muted small">The chart could not be loaded.</p>;
  return <canvas ref={canvas} height={height} aria-label={title} role="img" />;
}

/** Loads Chart.js once and gives it to the screen (null while loading or if it failed). */
export function useChartLibrary() {
  // Chart.js is itself a function, so it is wrapped: React would otherwise call it as if it were an updater.
  const [library, setLibrary] = useState(() => window.Chart || null);
  useEffect(() => { if (!library) loadChartLibrary().then(lib => setLibrary(() => lib)).catch(() => {}); }, []);
  return library;
}
