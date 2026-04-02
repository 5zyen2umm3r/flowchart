import { useRef, useState, useMemo } from 'react';
import InputTable from './components/InputTable';
import FlowChart from './components/FlowChart';
import DownloadPanel from './components/DownloadPanel';
import { rowsToParsed } from './logic/rowsToParsed';
import type { Row } from './types';

const SAMPLE_ROWS: Row[] = [
  { _key: 1,  label: '受付',     id: '',   assignee: '',             branches: [] },
  { _key: 2,  label: '申請受付', id: 'A1', assignee: '受付担当',     branches: [] },
  { _key: 3,  label: '内容確認', id: 'A2', assignee: '受付担当',     branches: [
    { condition: 'OK', target: 'B1' },
    { condition: 'NG', target: 'A3' },
  ]},
  { _key: 4,  label: '',         id: '',   assignee: '',             branches: [] },
  { _key: 5,  label: '差し戻し', id: 'A3', assignee: '受付担当',     branches: [] },
  { _key: 6,  label: '',         id: '',   assignee: '',             branches: [] },
  { _key: 7,  label: '審査',     id: '',   assignee: '',             branches: [] },
  { _key: 8,  label: '一次審査', id: 'B1', assignee: '審査担当',     branches: [] },
  { _key: 9,  label: '承認',     id: 'B2', assignee: 'マネージャー', branches: [] },
  { _key: 10, label: '完了通知', id: 'B3', assignee: '受付担当',     branches: [] },
];

export default function App() {
  const [rows, setRows] = useState<Row[]>(SAMPLE_ROWS);
  const svgRef = useRef<SVGSVGElement>(null);
  const parsed = useMemo(() => rowsToParsed(rows), [rows]);

  return (
    <div className="app-layout">
      <header className="app-header">
        <h1>業務フローチャート</h1>
        <DownloadPanel svgRef={svgRef} parsed={parsed} />
      </header>
      <div className="app-body">
        <div className="left-panel">
          <InputTable rows={rows} onChange={setRows} />
        </div>
        <div className="right-panel">
          <div className="chart-scroll">
            <FlowChart parsed={parsed} svgRef={svgRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
