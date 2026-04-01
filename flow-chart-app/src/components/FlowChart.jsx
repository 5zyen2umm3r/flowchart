import React, { useMemo } from 'react';
import { computeLayout, NODE_W, NODE_H, COL_W, PADDING, PHASE_LABEL_W } from '../logic/layout.js';

const COLORS = [
  '#dbeafe', '#dcfce7', '#fef9c3', '#fce7f3', '#ede9fe',
  '#ffedd5', '#e0f2fe', '#f0fdf4', '#fdf4ff', '#fff7ed',
];

const R = 6; // フィレット半径

/**
 * カギ線パスを生成する（直角 + フィレット）
 *
 * exitSide: 'bottom' | 'left' | 'right'  (fromノードの出口)
 * entrySide: 'top' | 'left' | 'right'    (toノードの入口)
 */
function elbow(x1, y1, x2, y2, exitSide, entrySide) {
  // 出口座標
  let sx = x1, sy = y1;
  // 入口座標
  let ex = x2, ey = y2;

  const r = R;

  if (exitSide === 'bottom' && entrySide === 'top') {
    // 同列 or 近い列: 下→上
    if (Math.abs(sx - ex) < 1) {
      // 完全同列: 直線
      return `M ${sx} ${sy} L ${ex} ${ey}`;
    }
    const my = (sy + ey) / 2;
    const dx = ex - sx;
    const sign = dx > 0 ? 1 : -1;
    const rr = Math.min(r, Math.abs(dx) / 2, Math.abs(my - sy), Math.abs(ey - my));
    return [
      `M ${sx} ${sy}`,
      `L ${sx} ${my - rr}`,
      `Q ${sx} ${my} ${sx + sign * rr} ${my}`,
      `L ${ex - sign * rr} ${my}`,
      `Q ${ex} ${my} ${ex} ${my + rr}`,
      `L ${ex} ${ey}`,
    ].join(' ');
  }

  if (exitSide === 'right' && entrySide === 'top') {
    // 右横から出て上から入る
    const midX = ex;
    const rr = Math.min(r, Math.abs(ex - sx), Math.abs(ey - sy));
    const dy = ey - sy;
    const signY = dy > 0 ? 1 : -1;
    return [
      `M ${sx} ${sy}`,
      `L ${midX - rr} ${sy}`,
      `Q ${midX} ${sy} ${midX} ${sy + signY * rr}`,
      `L ${ex} ${ey}`,
    ].join(' ');
  }

  if (exitSide === 'left' && entrySide === 'top') {
    // 左横から出て上から入る
    const midX = ex;
    const rr = Math.min(r, Math.abs(sx - ex), Math.abs(ey - sy));
    const dy = ey - sy;
    const signY = dy > 0 ? 1 : -1;
    return [
      `M ${sx} ${sy}`,
      `L ${midX + rr} ${sy}`,
      `Q ${midX} ${sy} ${midX} ${sy + signY * rr}`,
      `L ${ex} ${ey}`,
    ].join(' ');
  }

  // フォールバック: 下→上 汎用
  const my = (sy + ey) / 2;
  const dx = ex - sx;
  const sign = dx > 0 ? 1 : -1;
  const rr = Math.min(r, Math.abs(dx) / 2, Math.abs(my - sy) || 1, Math.abs(ey - my) || 1);
  if (Math.abs(dx) < 1) return `M ${sx} ${sy} L ${ex} ${ey}`;
  return [
    `M ${sx} ${sy}`,
    `L ${sx} ${my - rr}`,
    `Q ${sx} ${my} ${sx + sign * rr} ${my}`,
    `L ${ex - sign * rr} ${my}`,
    `Q ${ex} ${my} ${ex} ${my + rr}`,
    `L ${ex} ${ey}`,
  ].join(' ');
}

export default function FlowChart({ parsed, svgRef }) {
  const { columns, nodes, edges, nodeMap } = parsed;
  const layout = useMemo(() => computeLayout(parsed), [parsed]);
  const { nodePositions, totalWidth, totalHeight, phaseRows } = layout;

  const colColors = useMemo(() => {
    const m = {};
    columns.forEach((c, i) => { m[c] = COLORS[i % COLORS.length]; });
    return m;
  }, [columns]);

  if (nodes.length === 0) {
    return (
      <svg ref={svgRef} width={400} height={200} style={{ background: '#f8fafc' }}>
        <text x={200} y={100} textAnchor="middle" fill="#94a3b8" fontSize={14}>
          左のテーブルにデータを入力してください
        </text>
      </svg>
    );
  }

  /**
   * 分岐エッジの出口サイドを決定する
   *
   * ルール:
   *  1. 担当が最も近い分岐 → 下から (bottom)
   *  2. 次に近い担当 → その方向の横 (right or left)
   *  3. 最も遠い担当 → 逆方向の横
   *  4. 通常エッジ（分岐なし）→ 下から
   */
  function getExitSide(edge, fromNode) {
    if (!fromNode || !fromNode.branches || fromNode.branches.length === 0) return 'bottom';
    if (edge.isElse) return 'bottom'; // else は下から

    const fromColIdx = columns.indexOf(fromNode.assignee);
    const toNode = nodeMap[edge.to];
    if (!toNode) return 'bottom';
    const toColIdx = columns.indexOf(toNode.assignee);

    // 分岐先を列距離でソート
    const branchTargets = fromNode.branches
      .filter(b => b.target && nodeMap[b.target])
      .map(b => ({
        target: b.target,
        dist: Math.abs(columns.indexOf(nodeMap[b.target]?.assignee) - fromColIdx),
        colIdx: columns.indexOf(nodeMap[b.target]?.assignee),
      }))
      .sort((a, b) => a.dist - b.dist);

    if (branchTargets.length === 0) return 'bottom';

    const rank = branchTargets.findIndex(b => b.target === edge.to);
    if (rank === 0) return 'bottom'; // 最も近い → 下
    if (rank === 1) {
      // 2番目: その方向の横
      return toColIdx > fromColIdx ? 'right' : 'left';
    }
    if (rank === 2) {
      // 3番目: 逆方向の横
      return toColIdx > fromColIdx ? 'left' : 'right';
    }
    return 'bottom';
  }

  /**
   * エッジのSVGパスと出口/入口座標を計算
   */
  function buildEdgePath(e) {
    const fromPos = nodePositions[e.from];
    const toPos = nodePositions[e.to];
    if (!fromPos || !toPos) return null;

    const fromNode = nodeMap[e.from];
    const exitSide = getExitSide(e, fromNode);

    // 出口座標
    let sx, sy;
    if (exitSide === 'bottom') {
      sx = fromPos.x + NODE_W / 2;
      sy = fromPos.y + NODE_H;
    } else if (exitSide === 'right') {
      sx = fromPos.x + NODE_W;
      sy = fromPos.y + NODE_H / 2;
    } else { // left
      sx = fromPos.x;
      sy = fromPos.y + NODE_H / 2;
    }

    // 入口: 常に上から
    const ex = toPos.x + NODE_W / 2;
    const ey = toPos.y;

    const path = elbow(sx, sy, ex, ey, exitSide, 'top');

    // ラベル位置: パスの中間あたり
    const lx = (sx + ex) / 2;
    const ly = (sy + ey) / 2;

    return { path, lx, ly, sx, sy, ex, ey };
  }

  return (
    <svg
      ref={svgRef}
      width={totalWidth}
      height={totalHeight}
      style={{ background: '#f8fafc', display: 'block' }}
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#64748b" />
        </marker>
        <marker id="arrow-parallel" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#94a3b8" />
        </marker>
        <marker id="arrow-else" markerWidth="8" markerHeight="8" refX="7" refY="3" orient="auto">
          <path d="M0,0 L0,6 L8,3 z" fill="#f59e0b" />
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

      {/* 担当列 */}
      {columns.map((col, i) => {
        const x = PADDING + PHASE_LABEL_W + i * COL_W;
        const fill = colColors[col];
        return (
          <g key={col}>
            <rect x={x} y={PADDING} width={COL_W} height={totalHeight - PADDING * 2}
              fill={fill} opacity={0.25} stroke="#e2e8f0" strokeWidth={1} />
            <rect x={x} y={PADDING} width={COL_W} height={32} fill={fill} stroke="#e2e8f0" strokeWidth={1} />
            <text x={x + COL_W / 2} y={PADDING + 16} textAnchor="middle" dominantBaseline="middle"
              fontSize={13} fontWeight="700" fill="#1e293b">{col}</text>
          </g>
        );
      })}

      {/* エッジ */}
      {edges.map((e, i) => {
        const built = buildEdgePath(e);
        if (!built) return null;
        const { path, lx, ly } = built;
        const isParallel = e.parallel;
        const isElse = e.isElse;

        let stroke = '#64748b';
        let markerId = 'arrow';
        let dash = undefined;
        if (isParallel) { stroke = '#94a3b8'; markerId = 'arrow-parallel'; dash = '5,3'; }
        if (isElse)     { stroke = '#f59e0b'; markerId = 'arrow-else'; dash = '4,2'; }

        const label = isElse ? 'else' : e.condition;

        return (
          <g key={i}>
            <path d={path} fill="none" stroke={stroke} strokeWidth={isParallel ? 1.5 : 2}
              strokeDasharray={dash} markerEnd={`url(#${markerId})`} />
            {label && (
              <g>
                <rect x={lx - 22} y={ly - 9} width={44} height={18} rx={4}
                  fill="white" stroke="#e2e8f0" strokeWidth={1} />
                <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle"
                  fontSize={10} fill={isElse ? '#d97706' : '#475569'}>{label}</text>
              </g>
            )}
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
          const pts = `${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`;
          return (
            <g key={n.id}>
              <polygon points={pts} fill={fill} stroke="#64748b" strokeWidth={2} />
              <text x={cx} y={cy - 4} textAnchor="middle" dominantBaseline="middle"
                fontSize={11} fontWeight="600" fill="#1e293b">{n.label}</text>
              <text x={cx} y={cy + hh + 13} textAnchor="middle" fontSize={9} fill="#94a3b8">{n.id}</text>
            </g>
          );
        }

        return (
          <g key={n.id}>
            <rect x={pos.x} y={pos.y} width={NODE_W} height={NODE_H} rx={6}
              fill={fill} stroke="#64748b" strokeWidth={2} />
            <text x={pos.x + NODE_W / 2} y={pos.y + NODE_H / 2 - 5}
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
