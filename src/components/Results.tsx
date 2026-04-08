import React from 'react';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, BarChart, Bar
} from 'recharts';
import type { AnalysisResult } from '../types';

interface ResultsProps {
  result: AnalysisResult;
}

const RGBHistogramChart: React.FC<{ r: number[]; g: number[]; b: number[] }> = ({ r, g, b }) => {
  const step = 4;
  const data = [];
  for (let i = 0; i < 256; i += step) {
    let rSum = 0, gSum = 0, bSum = 0;
    for (let j = i; j < Math.min(i + step, 256); j++) {
      rSum += r[j];
      gSum += g[j];
      bSum += b[j];
    }
    data.push({
      intensity: i,
      red: rSum,
      green: gSum,
      blue: bSum,
    });
  }

  return (
    <div className="chart-container">
      <h3>RGB Histogram</h3>
      <ResponsiveContainer width="100%" height={250}>
        <LineChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#333" />
          <XAxis dataKey="intensity" label={{ value: 'Intensity', position: 'bottom', style: { fill: '#aaa', fontSize: 12 } }} tick={{ fill: '#888', fontSize: 10 }} />
          <YAxis tick={{ fill: '#888', fontSize: 10 }} />
          <Tooltip contentStyle={{ backgroundColor: '#222', border: '1px solid #444' }} />
          <Legend />
          <Line type="monotone" dataKey="red" stroke="#ff4444" dot={false} strokeWidth={2} fill="rgba(255,68,68,0.15)" />
          <Line type="monotone" dataKey="green" stroke="#44ff44" dot={false} strokeWidth={2} fill="rgba(68,255,68,0.15)" />
          <Line type="monotone" dataKey="blue" stroke="#4488ff" dot={false} strokeWidth={2} fill="rgba(68,136,255,0.15)" />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
};

const HueHistogramChart: React.FC<{ bins: number[] }> = ({ bins }) => {
  const data = bins.map((count, hue) => ({
    hue,
    count,
    fill: `hsl(${hue * 2}, 80%, 50%)`,
  }));

  return (
    <div className="chart-container">
      <h3>HSV Hue Histogram</h3>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data} margin={{ top: 5, right: 5, bottom: 5, left: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#333" />
          <XAxis dataKey="hue" label={{ value: 'Hue (0-180)', position: 'bottom', style: { fill: '#aaa', fontSize: 12 } }} tick={{ fill: '#888', fontSize: 10 }} interval={19} />
          <YAxis tick={{ fill: '#888', fontSize: 10 }} />
          <Tooltip contentStyle={{ backgroundColor: '#222', border: '1px solid #444' }} />
          <Bar dataKey="count">
            {data.map((entry, index) => (
              <rect key={index} fill={entry.fill} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

const StatsPanel: React.FC<{ stats: AnalysisResult['stats']; tLineDetected: boolean }> = ({ stats, tLineDetected }) => {
  return (
    <div className="stats-panel">
      <h3>Analysis Statistics</h3>
      <div className="stats-grid">
        <div className="stat-item">
          <span className="stat-label">Dominant Color</span>
          <div className="color-swatch-row">
            <div className="color-swatch" style={{ backgroundColor: stats.dominantColor }} />
            <span className="stat-value">{stats.dominantColor}</span>
          </div>
        </div>
        <div className="stat-item">
          <span className="stat-label">Mean RGB</span>
          <span className="stat-value" style={{ color: `rgb(${stats.meanR},${stats.meanG},${stats.meanB})` }}>
            ({stats.meanR}, {stats.meanG}, {stats.meanB})
          </span>
        </div>
        <div className="stat-item">
          <span className="stat-label">Red/Pink Pixel %</span>
          <div className="progress-bar-container">
            <div
              className="progress-bar"
              style={{ width: `${Math.min(stats.redPinkPercentage, 100)}%` }}
            />
            <span className="progress-label">{stats.redPinkPercentage}%</span>
          </div>
        </div>
        <div className="stat-item result-indicator">
          <span className="stat-label">T-Line Status</span>
          <span className={`result-badge ${tLineDetected ? 'positive' : 'negative'}`}>
            {tLineDetected ? 'T-Line Detected (Positive)' : 'T-Line Not Detected (Negative)'}
          </span>
        </div>
      </div>
    </div>
  );
};

export const Results: React.FC<ResultsProps> = ({ result }) => {
  return (
    <div className="results">
      {result.warnings.length > 0 && (
        <div className="warnings-panel">
          {result.warnings.map((w, i) => (
            <div key={i} className={`warning ${w.includes('blurry') ? 'warning-warn' : w.includes('NEGATIVE') ? 'warning-info' : 'warning-note'}`}>
              {w}
            </div>
          ))}
        </div>
      )}

      <div className="images-grid">
        <div className="image-card">
          <h3>Analyzed Image</h3>
          <img src={result.annotatedImage} alt="Analyzed" className="result-image" />
        </div>
        <div className="image-card">
          <h3>T-Line Crop</h3>
          <img src={result.croppedTLine} alt="T-line crop" className="result-image cropped" />
        </div>
      </div>

      <RGBHistogramChart r={result.rgbHistogram.r} g={result.rgbHistogram.g} b={result.rgbHistogram.b} />
      <HueHistogramChart bins={result.hueHistogram.bins} />
      <StatsPanel stats={result.stats} tLineDetected={result.tLineDetected} />
    </div>
  );
};
