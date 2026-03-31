import React, { useMemo } from 'react';
import { computeLayout, NODE_W, NODE_H, COL_W, PADDING, PHASE_LABEL_W } from '../logic/layout.js';

const COLORS = [
  '#dbeafe', '#dcfce7', '#fef9c3', '#fce7f3', '#ede9fe',
  '#ffedd5', '#e0f2fe', '#f0fdf4', '#fdf4ff', '#fff7ed',
];

export default function FlowChart({ parsed, svgRef }) {
  const { columns, nodes, edges, nodeMap } = parsed;
  const layout = useMemo(() => computeLayout(parsed), [parsed]);
  const { nodePositions, totalWidth, totalHeight, phaseRows } = layout;

  if (nodes.length === 0) {
    return (
      <svg ref={svgRef} width={400} height={200} style={{ background: '#f8fafc' }}>
        <text x={200} y={100} textAnchor="middle" fill="#94a3b8" fontSize={14}>
          左のテーブルにデータを入力してください
        </text>
      </svg>
    );
  }

  // エッジのパス計算
  function edgePath(e) {
    const from = nodePositions[e.from];
    const to = nodePositions[e.to];
    if (!from || !to) return null;

    const x1 = from.x + NODE_W / 2;
    const y1 = from.y + NODE_H;
    const x2 = to.x + NODE_W / 2;
    const y2 = to.y;

    if (Math.abs(x1 - x2) < 2) {
      // 同一列: 直線
      return `M ${x1} ${y1} L ${x2} ${y2}`;
    }
    // 異なる列: ベジェ曲線
    const cy = (y1 + y2) / 2;
    return `M ${x1} ${y1} C ${x1} ${cy}, ${x2} ${cy}, ${x2} ${y2}`;
  }

  const colColors = {};
  columns.forEach((c, i) => { colColors[c] = COLORS[i % COLORS.length]; });

  return (
    <svg
      ref={svgRef}
      width={totalWidth}
      height={totalHeight}
      style={{ background: '#f8fafc', display: 'block' }}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#64748b" />
        </marker>
        <marker id="arrow-parallel" markerWidth="8" markerHeight="8" refX="6" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#94a3b8" />
        </marker>
      </defs>

      {/* 工程ラベル帯 */}
      {phaseRows.map((ph, i) => (
        <g key={i}>
          <rect
            x={PADDING}
            y={ph.y - 8}
            width={PHASE_LABEL_W - 4}
            height={ph.height + 16}
            rx={4}
            fill="#e2e8f0"
            stroke="#cbd5e1"
            strokeWidth={1}
          />
          <text
            x={PADDING + (PHASE_LABEL_W - 4) / 2}
            y={ph.y + ph.height / 2}
            textAnchor="middle"
            dominantBaseline="middle"
            fontSize={11}
            fill="#475569"
            fontWeight="600"
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}
          >
            {ph.label}
          </text>
        </g>
      ))}

      {/* 担当列ヘッダー */}
      {columns.map((col, i) => {
        const x = PADDING + PHASE_LABEL_W + i * COL_W;
        return (
          <g key={col}>
            {/* 列背景 */}
            <rect
              x={x}
              y={PADDING}
              width={COL_W}
              height={totalHeight - PADDING * 2}
              fill={colColors[col]}
              opacity={0.3}
              stroke="#e2e8f0"
              strokeWidth={1}
            />
            {/* ヘッダー */}
            <rect x={x} y={PADDING} width={COL_W} height={32} fill={colColors[col]} stroke="#e2e8f0" strokeWidth={1} />
            <text x={x + COL_W / 2} y={PADDING + 16} textAnchor="middle" dominantBaseline="middle"
              fontSize={13} fontWeight="700" fill="#1e293b">
              {col}
            </text>
          </g>
        );
      })}

      {/* エッジ */}
      {edges.map((e, i) => {
        const path = edgePath(e);
        if (!path) return null;
        const isParallel = e.parallel;
        return (
          <g key={i}>
            <path
              d={path}
              fill="none"
              stroke={isParallel ? '#94a3b8' : '#64748b'}
              strokeWidth={isParallel ? 1.5 : 2}
              strokeDasharray={isParallel ? '5,3' : undefined}
              markerEnd={isParallel ? 'url(#arrow-parallel)' : 'url(#arrow)'}
            />
            {e.condition && (() => {
              const from = nodePositions[e.from];
              const to = nodePositions[e.to];
              if (!from || !to) return null;
              const mx = (from.x + NODE_W / 2 + to.x + NODE_W / 2) / 2;
              const my = (from.y + NODE_H + to.y) / 2;
              return (
                <g>
                  <rect x={mx - 30} y={my - 9} width={60} height={18} rx={4} fill="white" stroke="#e2e8f0" strokeWidth={1} />
                  <text x={mx} y={my} textAnchor="middle" dominantBaseline="middle" fontSize={10} fill="#475569">
                    {e.condition}
                  </text>
                </g>
              );
            })()}
          </g>
        );
      })}

      {/* ノード */}
      {nodes.map(n => {
        const pos = nodePositions[n.id];
        if (!pos) return null;
        const fill = colColors[n.assignee] || '#fff';
        const hasBranches = n.branches && n.branches.length > 0;

        if (hasBranches) {
          // ひし形（分岐ノード）
          const cx = pos.x + NODE_W / 2;
          const cy = pos.y + NODE_H / 2;
          const hw = NODE_W / 2;
          const hh = NODE_H / 2;
          const points = `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;
          return (
            <g key={n.id}>
              <polygon points={points} fill={fill} stroke="#64748b" strokeWidth={2} />
              <text x={cx} y={cy} textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#1e293b">
                {n.label}
              </text>
              <text x={cx} y={cy + hh + 12} textAnchor="middle" fontSize={9} fill="#94a3b8">{n.id}</text>
            </g>
          );
        }

        return (
          <g key={n.id}>
            <rect x={pos.x} y={pos.y} width={NODE_W} height={NODE_H} rx={8}
              fill={fill} stroke="#64748b" strokeWidth={2} />
            <text x={pos.x + NODE_W / 2} y={pos.y + NODE_H / 2 - 6}
              textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight="600" fill="#1e293b">
              {n.label}
            </text>
            <text x={pos.x + NODE_W / 2} y={pos.y + NODE_H / 2 + 10}
              textAnchor="middle" fontSize={9} fill="#94a3b8">{n.id}</text>
          </g>
        );
      })}
    </svg>
  );
}
