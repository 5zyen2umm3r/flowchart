import React from 'react';
import { toMermaid } from '../logic/mermaid.js';

export default function DownloadPanel({ svgRef, parsed }) {
  function downloadSvg() {
    const svg = svgRef.current;
    if (!svg) return;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(svg);
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'flowchart.svg'; a.click();
    URL.revokeObjectURL(url);
  }

  function downloadMermaid() {
    const text = toMermaid(parsed);
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'flowchart.mmd'; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="download-panel">
      <button onClick={downloadSvg} className="btn-download">SVGをダウンロード</button>
      <button onClick={downloadMermaid} className="btn-download">Mermaid(.mmd)をダウンロード</button>
    </div>
  );
}
