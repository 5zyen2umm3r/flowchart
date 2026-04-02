import type { RefObject } from 'react';
import type { ParsedFlow } from '../types';
import { toMermaid } from '../logic/mermaid';

interface Props {
  svgRef: RefObject<SVGSVGElement | null>;
  parsed: ParsedFlow;
}

export default function DownloadPanel({ svgRef, parsed }: Props) {
  function downloadSvg() {
    const svg = svgRef.current;
    if (!svg) return;
    const svgStr = new XMLSerializer().serializeToString(svg);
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
