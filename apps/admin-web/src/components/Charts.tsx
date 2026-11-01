// ====================================================================
// ÉVANGILE CONNECT — GRAPHIQUES SVG LÉGERS (sans dépendance)
// Palette catégorielle validée (CVD) : variables --chart-1..5.
// Chaque graphique expose une alternative textuelle (table masquée).
// ====================================================================

import React, { useId, useState } from 'react';
import { formatNumber } from '../lib/format';

export interface Datum {
  label: string;
  value: number;
}

const CHART_VARS = ['var(--chart-1)', 'var(--chart-2)', 'var(--chart-3)', 'var(--chart-4)', 'var(--chart-5)'];
export const chartColor = (i: number) => CHART_VARS[i % CHART_VARS.length];

function niceMax(v: number): number {
  if (v <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

const SrTable: React.FC<{ caption: string; data: Datum[] }> = ({ caption, data }) => (
  <table className="sr-only">
    <caption>{caption}</caption>
    <tbody>
      {data.map((d) => (
        <tr key={d.label}>
          <th scope="row">{d.label}</th>
          <td>{d.value}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

/** Histogramme vertical à une série (évolution par période). */
export const BarChart: React.FC<{ data: Datum[]; label: string; height?: number; color?: string }> = ({
  data,
  label,
  height = 200,
  color = 'var(--chart-1)',
}) => {
  const [hover, setHover] = useState<number | null>(null);
  const width = 600;
  const padL = 32;
  const padB = 26;
  const padT = 12;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const plotH = height - padB - padT;
  const slot = (width - padL) / Math.max(1, data.length);
  const barW = Math.max(4, Math.min(36, slot * 0.6));
  const ticks = [0, max / 2, max];
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <div className="chart">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={label} className="chart-svg">
        {ticks.map((t) => {
          const y = padT + plotH - (t / max) * plotH;
          return (
            <g key={t}>
              <line x1={padL} x2={width} y1={y} y2={y} className="chart-grid" />
              <text x={padL - 6} y={y + 4} textAnchor="end" className="chart-axis">
                {formatNumber(Math.round(t))}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => {
          const h = (d.value / max) * plotH;
          const x = padL + i * slot + (slot - barW) / 2;
          const y = padT + plotH - h;
          const r = Math.min(4, barW / 2, h);
          return (
            <g key={`${d.label}-${i}`} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)}>
              <rect x={padL + i * slot} y={padT} width={slot} height={plotH} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padT + plotH} Z`}
                  fill={color}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              )}
              {i % labelEvery === 0 && (
                <text x={padL + i * slot + slot / 2} y={height - 8} textAnchor="middle" className="chart-axis">
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {hover !== null && data[hover] && (
        <div className="chart-tooltip" style={{ left: `${((padL + hover * slot + slot / 2) / width) * 100}%` }}>
          <strong>{formatNumber(data[hover].value)}</strong>
          <span>{data[hover].label}</span>
        </div>
      )}
      <SrTable caption={label} data={data} />
    </div>
  );
};

/** Courbe + aire (une série). */
export const AreaChart: React.FC<{ data: Datum[]; label: string; height?: number }> = ({ data, label, height = 200 }) => {
  const gid = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const width = 600;
  const padL = 32;
  const padB = 26;
  const padT = 12;
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const plotH = height - padB - padT;
  const n = Math.max(1, data.length - 1);
  const px = (i: number) => padL + (i / n) * (width - padL - 8);
  const py = (v: number) => padT + plotH - (v / max) * plotH;
  const line = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${px(i)},${py(d.value)}`).join(' ');
  const area = `${line} L${px(data.length - 1)},${padT + plotH} L${px(0)},${padT + plotH} Z`;
  const labelEvery = Math.ceil(data.length / 8);

  return (
    <div className="chart">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        className="chart-svg"
       
        onMouseLeave={() => setHover(null)}
        onMouseMove={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const x = ((e.clientX - rect.left) / rect.width) * width;
          const i = Math.round(((x - padL) / (width - padL - 8)) * n);
          setHover(Math.max(0, Math.min(data.length - 1, i)));
        }}
      >
        <defs>
          <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.28" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, max / 2, max].map((t) => (
          <g key={t}>
            <line x1={padL} x2={width} y1={py(t)} y2={py(t)} className="chart-grid" />
            <text x={padL - 6} y={py(t) + 4} textAnchor="end" className="chart-axis">
              {formatNumber(Math.round(t))}
            </text>
          </g>
        ))}
        {data.length > 0 && (
          <>
            <path d={area} fill={`url(#${gid})`} />
            <path d={line} fill="none" stroke="var(--chart-1)" strokeWidth={2} vectorEffect="non-scaling-stroke" />
          </>
        )}
        {hover !== null && data[hover] && (
          <>
            <line x1={px(hover)} x2={px(hover)} y1={padT} y2={padT + plotH} className="chart-crosshair" />
            <circle cx={px(hover)} cy={py(data[hover].value)} r={4} fill="var(--chart-1)" stroke="var(--surface)" strokeWidth={2} />
          </>
        )}
        {data.map((d, i) =>
          i % labelEvery === 0 ? (
            <text key={`${d.label}-${i}`} x={px(i)} y={height - 8} textAnchor="middle" className="chart-axis">
              {d.label}
            </text>
          ) : null,
        )}
      </svg>
      {hover !== null && data[hover] && (
        <div className="chart-tooltip" style={{ left: `${(px(hover) / width) * 100}%` }}>
          <strong>{formatNumber(data[hover].value)}</strong>
          <span>{data[hover].label}</span>
        </div>
      )}
      <SrTable caption={label} data={data} />
    </div>
  );
};

/** Anneau de répartition avec légende étiquetée (identité jamais portée par la seule couleur). */
export const DonutChart: React.FC<{
  data: (Datum & { color?: string })[];
  label: string;
  centerLabel?: string;
}> = ({ data, label, centerLabel = 'Total' }) => {
  const total = data.reduce((s, d) => s + d.value, 0);
  const r = 52;
  const c = 2 * Math.PI * r;
  let offset = 0;
  const gap = data.filter((d) => d.value > 0).length > 1 ? 2 : 0;
  return (
    <div className="donut">
      <svg viewBox="0 0 140 140" role="img" aria-label={label} className="donut-svg">
        <circle cx={70} cy={70} r={r} fill="none" stroke="var(--surface-sunken)" strokeWidth={16} />
        {total > 0 &&
          data.map((d, i) => {
            if (d.value <= 0) return null;
            const len = (d.value / total) * c;
            const el = (
              <circle
                key={d.label}
                cx={70}
                cy={70}
                r={r}
                fill="none"
                stroke={d.color ?? chartColor(i)}
                strokeWidth={16}
                strokeDasharray={`${Math.max(0, len - gap)} ${c}`}
                strokeDashoffset={-offset}
                transform="rotate(-90 70 70)"
              >
                <title>
                  {d.label} : {d.value}
                </title>
              </circle>
            );
            offset += len;
            return el;
          })}
        <text x={70} y={68} textAnchor="middle" className="donut-total">
          {formatNumber(total)}
        </text>
        <text x={70} y={86} textAnchor="middle" className="chart-axis">
          {centerLabel}
        </text>
      </svg>
      <ul className="legend">
        {data.map((d, i) => (
          <li key={d.label}>
            <span className="legend-swatch" style={{ background: d.color ?? chartColor(i) }} aria-hidden="true" />
            <span className="legend-label">{d.label}</span>
            <span className="legend-value">
              {formatNumber(d.value)}
              {total > 0 && <small> · {Math.round((d.value / total) * 100)}%</small>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
};

/** Barres horizontales classées (répartition par groupe, par plan…). */
export const HBarList: React.FC<{ data: Datum[]; label: string; color?: string; format?: (n: number) => string }> = ({
  data,
  label,
  color = 'var(--chart-1)',
  format = formatNumber,
}) => {
  const max = Math.max(1, ...data.map((d) => d.value));
  return (
    <div className="hbar" role="list" aria-label={label}>
      {data.map((d) => (
        <div className="hbar-row" role="listitem" key={d.label}>
          <span className="hbar-label" title={d.label}>
            {d.label}
          </span>
          <span className="hbar-track">
            <span className="hbar-fill" style={{ width: `${(d.value / max) * 100}%`, background: color }} />
          </span>
          <span className="hbar-value">{format(d.value)}</span>
        </div>
      ))}
    </div>
  );
};

/** Jauge de progression (objectif). */
export const Progress: React.FC<{ value: number; max: number; label: string }> = ({ value, max, label }) => {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <span className="progress-fill" style={{ width: `${pct}%` }} />
    </div>
  );
};
