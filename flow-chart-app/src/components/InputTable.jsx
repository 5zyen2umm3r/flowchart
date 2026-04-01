import React, { useRef, useState, useCallback } from 'react';
import { inferType, parseBranchesFromCsvCols } from '../logic/rowsToParsed.js';

const EMPTY_ROW = (type = 'node') => ({
  id: '', label: '', assignee: '', branches: [], type, _key: Math.random()
});

/**
 * 行の種別を表示用背景色に変換
 */
function rowBg(row) {
  const t = inferType(row);
  if (t === 'phase')    return '#e8f4fd';
  if (t === 'assignee') return '#f0fdf4';
  if (t === 'terminal') return '#fef9c3';
  if (t === 'inflow')   return '#fdf4ff';
  return '#ffffff';
}

export default function InputTable({ rows, onChange }) {
  const fileRef = useRef();
  const [dragOver, setDragOver] = useState(false);
  const [activeIdx, setActiveIdx] = useState(null);

  const update = useCallback((idx, field, value) => {
    onChange(rows.map((r, i) => i === idx ? { ...r, [field]: value, type: undefined } : r));
  }, [rows, onChange]);

  const updateBranch = useCallback((rowIdx, bi, field, value) => {
    onChange(rows.map((r, i) => {
      if (i !== rowIdx) return r;
      const branches = r.branches.map((b, j) => j === bi ? { ...b, [field]: value } : b);
      return { ...r, branches };
    }));
  }, [rows, onChange]);

  const addBranch = useCallback((rowIdx) => {
    onChange(rows.map((r, i) => i !== rowIdx ? r : { ...r, branches: [...r.branches, { condition: '', target: '' }] }));
  }, [rows, onChange]);

  const removeBranch = useCallback((rowIdx, bi) => {
    onChange(rows.map((r, i) => i !== rowIdx ? r : { ...r, branches: r.branches.filter((_, j) => j !== bi) }));
  }, [rows, onChange]);

  // 選択行の下に挿入（選択なければ末尾）
  const insertRow = useCallback((type = 'node') => {
    const insertAt = activeIdx !== null ? activeIdx + 1 : rows.length;
    const next = [...rows];
    next.splice(insertAt, 0, EMPTY_ROW(type));
    onChange(next);
    setActiveIdx(insertAt);
  }, [rows, onChange, activeIdx]);

  const removeRow = useCallback((idx) => {
    onChange(rows.filter((_, i) => i !== idx));
    setActiveIdx(prev => prev === idx ? null : prev > idx ? prev - 1 : prev);
  }, [rows, onChange]);

  function loadCsv(text) {
    const lines = text.split(/\r?\n/);
    const newRows = [];
    for (const line of lines) {
      const cols = parseCsvLine(line);
      const [c0 = '', c1 = '', c2 = '', ...rest] = cols;

      if (cols.every(c => c === '')) {
        newRows.push(EMPTY_ROW('terminal'));
        continue;
      }
      if (c0 === '' && c1 === '' && c2 !== '') {
        newRows.push({ ...EMPTY_ROW('assignee'), assignee: c2 });
        continue;
      }
      if (c0 === '' && c1 !== '') {
        newRows.push({ ...EMPTY_ROW('phase'), label: c1 });
        continue;
      }
      if (c0 !== '' && c1 === '' && c2 === '') {
        newRows.push({ ...EMPTY_ROW('inflow'), id: c0 });
        continue;
      }
      if (c0 !== '' && c1 !== '') {
        const branches = parseBranchesFromCsvCols(rest);
        newRows.push({ ...EMPTY_ROW('node'), id: c0, label: c1, assignee: c2, branches });
      }
    }
    onChange(newRows.filter(Boolean));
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
      const t = inferType(r);
      if (t === 'terminal') return '';
      if (t === 'assignee') return `,,${r.assignee}`;
      if (t === 'phase')    return `,${r.label}`;
      if (t === 'inflow')   return r.id;
      // ノード: 分岐は "条件:分岐先ID" 形式
      const branchCols = (r.branches || [])
        .filter(b => b.target)
        .map(b => b.condition ? `${b.condition}:${b.target}` : `:${b.target}`)
        .join(',');
      return [r.id, r.label, r.assignee, ...(branchCols ? [branchCols] : [])].join(',');
    });
    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url; a.download = 'flow.csv'; a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="input-panel">
      <div className="input-toolbar">
        <button onClick={() => insertRow('node')}>+ ノード</button>
        <button onClick={() => insertRow('phase')}>+ 工程</button>
        <button onClick={() => insertRow('assignee')}>+ 担当列</button>
        <button onClick={() => insertRow('terminal')}>+ 終端</button>
        <button onClick={() => insertRow('inflow')}>+ 流入先</button>
        <span className="toolbar-sep" />
        <button onClick={() => fileRef.current.click()}>CSVを開く</button>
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
              <th style={{ width: 52 }}>ID</th>
              <th>作業</th>
              <th style={{ width: 76 }}>担当</th>
              <th>分岐 (条件:先ID)</th>
              <th style={{ width: 32 }}></th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row, idx) => {
              const t = inferType(row);
              const isActive = activeIdx === idx;
              return (
                <tr
                  key={row._key}
                  style={{ background: rowBg(row) }}
                  className={isActive ? 'row-active' : ''}
                  onClick={() => setActiveIdx(idx)}
                >
                  {/* ID */}
                  <td>
                    <input value={row.id} onChange={e => update(idx, 'id', e.target.value)}
                      placeholder="ID" onClick={e => e.stopPropagation()} />
                  </td>

                  {/* 作業/工程名 */}
                  <td>
                    <input value={row.label} onChange={e => update(idx, 'label', e.target.value)}
                      placeholder="作業名/工程名" style={{ width: '100%' }}
                      onClick={e => e.stopPropagation()} />
                    {t !== 'node' && <span className="row-hint row-type-hint">{
                      t === 'terminal' ? '終端' : t === 'inflow' ? '流入先' : t === 'assignee' ? '担当列' : t === 'phase' ? '工程' : ''
                    }</span>}
                  </td>

                  {/* 担当 */}
                  <td>
                    <input value={row.assignee} onChange={e => update(idx, 'assignee', e.target.value)}
                      placeholder="担当" onClick={e => e.stopPropagation()} />
                  </td>

                  {/* 分岐 */}
                  <td onClick={e => e.stopPropagation()}>
                    {t === 'node' && (
                      <div className="branches">
                        {(row.branches || []).map((b, bi) => (
                          <div key={bi} className="branch-row">
                            <input
                              value={b.condition}
                              onChange={e => updateBranch(idx, bi, 'condition', e.target.value)}
                              placeholder="条件"
                              style={{ width: 64 }}
                            />
                            <span className="branch-sep">:</span>
                            <input
                              value={b.target}
                              onChange={e => updateBranch(idx, bi, 'target', e.target.value)}
                              placeholder="先ID"
                              style={{ width: 48 }}
                            />
                            <button onClick={() => removeBranch(idx, bi)} className="btn-small btn-danger">✕</button>
                          </div>
                        ))}
                        <button onClick={() => addBranch(idx)} className="btn-small">+ 分岐</button>
                      </div>
                    )}
                  </td>

                  {/* 削除 */}
                  <td>
                    <button onClick={e => { e.stopPropagation(); removeRow(idx); }}
                      className="btn-small btn-danger" title="削除">✕</button>
                  </td>
                </tr>
              );
            })}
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
