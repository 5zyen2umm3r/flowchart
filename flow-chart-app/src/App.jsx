import React, { useRef, useState, useMemo } from 'react';
import InputTable from './components/InputTable.jsx';
import FlowChart from './components/FlowChart.jsx';
import DownloadPanel from './components/DownloadPanel.jsx';
import { rowsToParsed } from './logic/rowsToParsed.js';

const SAMPLE_ROWS = [
  { _key: 1,  type: 'phase',    id: '',   label: '受付',     assignee: '',         branches: [] },
  { _key: 2,  type: 'node',     id: 'A1', label: '申請受付', assignee: '受付担当', branches: [] },
  { _key: 3,  type: 'node',     id: 'A2', label: '内容確認', assignee: '受付担当', branches: [
    { condition: 'OK', target: 'B1' },
    { condition: 'NG', target: 'A3' },
  ]},
  { _key: 4,  type: 'terminal', id: '',   label: '',         assignee: '',         branches: [] },
  { _key: 5,  type: 'node',     id: 'A3', label: '差し戻し', assignee: '受付担当', branches: [] },
  { _key: 6,  type: 'terminal', id: '',   label: '',         assignee: '',         branches: [] },
  { _key: 7,  type: 'phase',    id: '',   label: '審査',     assignee: '',         branches: [] },
  { _key: 8,  type: 'node',     id: 'B1', label: '一次審査', assignee: '審査担当', branches: [] },
  { _key: 9,  type: 'node',     id: 'B2', label: '承認',     assignee: 'マネージャー', branches: [] },
  { _key: 10, type: 'node',     id: 'B3', label: '完了通知', assignee: '受付担当', branches: [] },
];

export default function App() {
  const [rows, setRows] = useState(SAMPLE_ROWS);
  const svgRef = useRef();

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
