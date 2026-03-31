import React, { useRef, useState } from 'react';

/**
 * 入力テーブルコンポーネント
 * 行: { id, label, assignee, branches: [{condition, target}] }
 * 特殊行: type='phase'|'assignee'|'terminal'|'inflow'
 */

const EMPTY_ROW = () => ({ id: '', label: '', assignee: '', branches: [], _key: Math.random() });

export default function InputTable({ rows, onChange }) {
  const fileRef = useRef();
  const [dragOver, setDragOver] = useState(false);

  function updateRow(idx, field, value) {
    const next = rows.map((r, i) => i === idx ? { ...r, [field]: value } : r);
    onChange(next);
  }

  function updateBranch(rowIdx, branchIdx, field, value) {
    const next = rows.map((r, i) => {
      if (i !== rowIdx) return r;
      const branches = r.branches.map((b, j) => j === branchIdx ? { ...b, [field]: value } : b);
      return { ...r, branches };
    });
    onChange(next);
  }

  function addBranch(rowIdx) {
    const next = rows.map((r, i) => {
      if (i !== rowIdx) return r;
      return { ...r, branches: [...r.branches, { condition: '', target: '' }] };
    });
    onChange(next);
  }

  function removeBranch(rowIdx, branchIdx) {
    const next = rows.map((r, i) => {
      if (i !== rowIdx) return r;
      return { ...r, branches: r.branches.filter((_, j) => j !== branchIdx) };
    });
    onChange(next);
  }

  function addRow(type = 'node') {
    const row = EMPTY_ROW();
    row.type = type;
    onChange([...rows, row]);
  }

  function removeRow(idx) {
    onChange(rows.filter((_, i) => i !== idx));
  }

  function moveRow(idx, dir) {
    const next = [...rows];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    onChange(next);
  }

  function loadCsv(text) {
    const lines = text.split(/\r?\n/);
    const newRows = [];
    for (const line of lines) {
      const cols = parseCsvLine(line);
      const [c0 = '', c1 = '', c2 = '', ...rest] = cols;

      if (cols.every(c => c === '')) {
        newRows.push({ ...EMPTY_ROW(), type: 'terminal' });
        continue;
      }
      if (c0 === '' && c1 === '' && c2 !== '') {
        newRows.push({ ...EMPTY_ROW(), type: 'assignee', assignee: c2 });
        continue;
      }
      if (c0 === '' && c1 !== '') {
        newRows.push({ ...EMPTY_ROW(), type: 'phase', label: c1 });
        continue;
      }
      if (c0 !== '' && c1 === '' && c2 === '') {
        newRows.push({ ...EMPTY_ROW(), type: 'inflow', id: c0 });
        continue;
      }
      if (c0 !== '' && c1 !== '') {
        const branches = [];
        for (let j = 0; j < rest.length; j += 2) {
          const condition = rest[j] ?? '';
          const target = rest[j + 1] ?? '';
          if (target !== '') branches.push({ condition, target });
        }
        newRows.push({ ...EMPTY_ROW(), type: 'node', id: c0, label: c1, assignee: c2, branches });
      }
    }
    onChange(newRows.filter(r => r));
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => loadCsv(ev.target.result);
    reader.readAsText(file, 'UTF-8');
  }

  function handleFileChange(e) {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => loadCsv(ev.target.result);
    reader.readAsText(file, 'UTF-8');
    e.target.value = '';
  }

  function exportCsv() {
    const lines = rows.map(r => {
      if (r.type === 'terminal') return '';
      if (r.type === 'assignee') return `,,${r.assignee}`;
      if (r.type === 'phase') return `,${r.label}`;
      if (r.type === 'inflow') return r.id;
      const branchCols = r.branches.flatMap(b => [b.condition, b.target]).join(',');
      return [r.id, r.label, r.assignee, ...(branchCols ? [branchCols] : [])].join(',');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'flow.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  const typeLabel = { node: 'ノード', phase: '工程', assignee: '担当列', terminal: '終端', inflow: '流入先' };
  const typeColor = { node: '#fff', phase: '#e8f4fd', assignee: '#f0fdf4', terminal: '#fef9c3', inflow: '#fdf4ff' };

  return (
    <div className="input-panel">
      <div className="input-toolbar">
        <button onClick={() => addRow('node')}>+ ノード</button>
        <button onClick={() => addRow('phase')}>+ 工程</button>
        <button onClick={() => addRow('assignee')}>+ 担当列</button>
        <button onClick={() => addRow('terminal')}>+ 終端</button>
        <button onClick={() => addRow('inflow')}>+ 流入先</button>
        <button onClick={() => fileRef.current.click()} style={{ marginLeft: 8 }}>CSVを開く</button>
        <button onClick={exportCsv}>CSVを保存</button>
        <input ref={fileRef} type="file" accept=".csv" style={{ display: 'none' }} onChange={handleFileChange} />
      </div>

      <div
        className={`table-drop-zone${dragOver ? ' drag-over' : ''}`}
        onDragOver={e => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
      >
        {dragOver && <div className="drop-overlay">CSVをドロップ</div>}
        <table className="input-table">
          <thead>
            <tr>
              <th style={{ width: 60 }}>種別</th>
              <th style={{ width: 60 }}>ID</th>
              <th>作業名/工程名</th>
              <th style={{ width: 80 }}>担当</th>
              <th>分岐</th>
              <th style={{ width: 64 }}>操作</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => (
              <tr key={row._key} style={{ background: typeColor[row.type] || '#fff' }}>
                <td>
                  <select value={row.type || 'node'} onChange={e => updateRow(idx, 'type', e.target.value)} className="type-select">
                    <option value="node">ノード</option>
                    <option value="phase">工程</option>
                    <option value="assignee">担当列</option>
                    <option value="terminal">終端</option>
                    <option value="inflow">流入先</option>
                  </select>
                </td>
                <td>
                  {(row.type === 'node' || row.type === 'inflow') &&
                    <input value={row.id} onChange={e => updateRow(idx, 'id', e.target.value)} placeholder="ID" />}
                </td>
                <td>
                  {(row.type === 'node' || row.type === 'phase') &&
                    <input value={row.label} onChange={e => updateRow(idx, 'label', e.target.value)}
                      placeholder={row.type === 'phase' ? '工程名' : '作業名'} style={{ width: '100%' }} />}
                </td>
                <td>
                  {(row.type === 'node' || row.type === 'assignee') &&
                    <input value={row.assignee} onChange={e => updateRow(idx, 'assignee', e.target.value)} placeholder="担当" />}
                </td>
                <td>
                  {row.type === 'node' && (
                    <div className="branches">
                      {row.branches.map((b, bi) => (
                        <div key={bi} className="branch-row">
                          <input value={b.condition} onChange={e => updateBranch(idx, bi, 'condition', e.target.value)}
                            placeholder="条件(空=並列)" style={{ width: 80 }} />
                          <span>→</span>
                          <input value={b.target} onChange={e => updateBranch(idx, bi, 'target', e.target.value)}
                            placeholder="分岐先ID" style={{ width: 60 }} />
                          <button onClick={() => removeBranch(idx, bi)} className="btn-small">✕</button>
                        </div>
                      ))}
                      <button onClick={() => addBranch(idx)} className="btn-small">+ 分岐</button>
                    </div>
                  )}
                </td>
                <td>
                  <div className="row-actions">
                    <button onClick={() => moveRow(idx, -1)} className="btn-small" title="上へ">↑</button>
                    <button onClick={() => moveRow(idx, 1)} className="btn-small" title="下へ">↓</button>
                    <button onClick={() => removeRow(idx)} className="btn-small btn-danger" title="削除">✕</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="empty-hint">CSVをここにドロップするか、上のボタンで行を追加してください</div>
        )}
      </div>
    </div>
  );
}

function parseCsvLine(line) {
  const result = [];
  let current = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuote && line[i + 1] === '"') { current += '"'; i++; }
      else inQuote = !inQuote;
    } else if (ch === ',' && !inQuote) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}
