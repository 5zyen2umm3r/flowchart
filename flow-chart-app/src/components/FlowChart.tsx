import { useMemo } from 'react';
import type { RefObject } from 'react';
import type { ParsedFlow, FlowEdge, FlowNode } from '../types';
import { computeLayout, NODE_W, NODE_H, COL_W, PADDING, PHASE_LABEL_W } from '../logic/layout';

const COLORS = [
  '#dbeafe', '#dcfce7', '#fef9c3', '#fce7f3', '#ede9fe',
  '#ffedd5', '#e0f2fe', '#f0fdf4', '#fdf4ff', '#fff7ed',
];

const R = 6;

type ExitSide = 'bottom' | 'left' | 'right';

function elbow(x1: number, y1: number, x2: number, y2: number, exitSide: ExitSide): string {
  const r = R;

  if (exitSide === 'bottom') {
    if (Math.abs(x1 - x2) < 1) return `M ${x1} ${y1} L ${x2} ${y2}`;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const sign = dx > 0 ? 1 : -1;
    const rr = Math.min(r, Math.abs(dx) / 2, Math.abs(my - y1), Math.abs(y2 - my));
    return [
      `M ${x1} ${y1}`,
      `L ${x1} ${my - rr}`,
      `Q ${x1} ${my} ${x1 + sign * rr} ${my}`,
      `L ${x2 - sign * rr} ${my}`,
      `Q ${x2} ${my} ${x2} ${my + rr}`,
      `L ${x2} ${y2}`,
    ].join(' ');
  }

  if (exitSide === 'right') {
    const rr = Math.min(r, Math.abs(x2 - x1), Math.abs(y2 - y1));
    const signY = y2 > y1 ? 1 : -1;
    return [
      `M ${x1} ${y1}`,
      `L ${x2 - rr} ${y1}`,
      `Q ${x2} ${y1} ${x2} ${y1 + signY * rr}`,
      `L ${x2} ${y2}`,
    ].join(' ');
  }

  // left
  const rr = Math.min(r, Math.abs(x1 - x2), Math.abs(y2 - y1));
  const signY = y2 > y1 ? 1 : -1;
  return [
    `M ${x1} ${y1}`,
    `L ${x2 + rr} ${y1}`,
    `Q ${x2} ${y1} ${x2} ${y1 + signY * rr}`,
    `L ${x2} ${y2}`,
  ].join(' ');
}

interface Props {
  parsed: ParsedFlow;
  svgRef: RefObject<SVGSVGElement | null>;
}

export default function FlowChart({ parsed, svgRef }: Props) {
  const { columns, nodes, edges, nodeMap } = parsed;
  const layout = useMemo(() => computeLayout(parsed), [parsed]);
  const { nodePositions, totalWidth, totalHeight, phaseRows } = layout;

  const colColors = useMemo(() => {
    const m: Record<string, string> = {};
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

  function getExitSide(edge: FlowEdge, fromNode: FlowNode | undefined): ExitSide {
    if (!fromNode || fromNode.branches.length === 0) return 'bottom';
    if (edge.isElse) return 'bottom';
    if (!edge.condition) return 'bottom';

    const fromColIdx = columns.indexOf(fromNode.assignee);
    const toNode = nodeMap[edge.to];
    if (!toNode) return 'bottom';
    const toColIdx = columns.indexOf(toNode.assignee);

    const branchTargets = fromNode.branches
      .filter(b => b.target && nodeMap[b.target])
      .map(b => ({
        target: b.target,
        dist: Math.abs(columns.indexOf(nodeMap[b.target]?.assignee ?? '') - fromColIdx),
        colIdx: columns.indexOf(nodeMap[b.target]?.assignee ?? ''),
      }))
      .sort((a, b) => a.dist - b.dist);

    if (branchTargets.length === 0) return 'bottom';

    const rank = branchTargets.findIndex(b => b.target === edge.to);
    if (rank === 0) return 'bottom';
    if (rank === 1) return toColIdx > fromColIdx ? 'right' : 'left';
    if (rank === 2) return toColIdx > fromColIdx ? 'left' : 'right';
    return 'bottom';
  }

  function buildEdgePath(e: FlowEdge) {
    const fromPos = nodePositions[e.from];
    const toPos = nodePositions[e.to];
    if (!fromPos || !toPos) return null;

    const fromNode = nodeMap[e.from];
    const exitSide = getExitSide(e, fromNode);

    //let sx: number, sy: number;
    let sx: number, sy: number, lx: number, ly: number;
    if (exitSide === 'bottom') {
      sx = fromPos.x + NODE_W / 2; sy = fromPos.y + NODE_H;
      lx = sx; ly = sy + NODE_H / 4;
    } else if (exitSide === 'right') {
      sx = fromPos.x + NODE_W; sy = fromPos.y + NODE_H / 2;
      lx = sx  + NODE_W / 4; ly = sy;
    } else {
      sx = fromPos.x; sy = fromPos.y + NODE_H / 2;
      lx = sx - NODE_W / 4; ly = sy;
    }

    const ex = toPos.x + NODE_W / 2;
    const ey = toPos.y;
    const path = elbow(sx, sy, ex, ey, exitSide);
    //return { path, lx: (sx + ex) / 2, ly: (sy + ey) / 2 };
    return { path, lx, ly}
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

      {phaseRows.map((ph, i) => (
        <g key={i}>
          <rect x={PADDING} y={ph.y - 8} width={PHASE_LABEL_W - 4} height={ph.height + 16}
            rx={4} fill="#e2e8f0" stroke="#cbd5e1" strokeWidth={1} />
          <text x={PADDING + (PHASE_LABEL_W - 4) / 2} y={ph.y + ph.height / 2}
            textAnchor="middle" dominantBaseline="middle" fontSize={11} fill="#475569" fontWeight="600"
            style={{ writingMode: 'vertical-rl', textOrientation: 'mixed' }}>
            {ph.label}
          </text>
        </g>
      ))}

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

      {edges.map((e, i) => {
        const built = buildEdgePath(e);
        if (!built) return null;
        const { path, lx, ly } = built;
        const isParallel = e.parallel;
        const isElse = e.isElse ?? false;
        /*
        const stroke = isParallel ? '#94a3b8' : isElse ? '#f59e0b' : '#64748b';
        const markerId = isParallel ? 'arrow-parallel' : isElse ? 'arrow-else' : 'arrow';
        const dash = isParallel ? '5,3' : isElse ? '4,2' : undefined;
        */
        const stroke = '#64748b';
        const markerId = 'arrow';
        const dash = undefined;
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

      {nodes.map(n => {
        const pos = nodePositions[n.id];
        if (!pos) return null;
        const fill = colColors[n.assignee] ?? '#fff';
        //const hasBranches = n.branches.length > 0;
        const hasCondition = n.branches.reduce((p, c) => p || Boolean(c.condition), false);

        const cx = pos.x + NODE_W / 2;
        const cy = pos.y + NODE_H / 2;
        const hw = NODE_W / 2;
        const hh = NODE_H / 2;
        if (hasCondition) {
          return (
            <g key={n.id}>
              <polygon points={`${cx},${cy - hh} ${cx + hw},${cy} ${cx},${cy + hh} ${cx - hw},${cy}`}
                fill={fill} stroke="#64748b" strokeWidth={2} />
              <text x={cx} y={cy - 5}
                textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight="600" fill="#1e293b">
                {n.label}
              </text>
              <text x={cx} y={cy + 10}
                textAnchor="middle" fontSize={9} fill="#94a3b8">{n.id}</text>
            </g>
          );
        }

        return (
          <g key={n.id}>
            <rect x={pos.x} y={pos.y} width={NODE_W} height={NODE_H} rx={6}
              fill={fill} stroke="#64748b" strokeWidth={2} />
            <text x={cx} y={cy - 5}
              textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight="600" fill="#1e293b">
              {n.label}
            </text>
            <text x={cx} y={cy + 10}
              textAnchor="middle" fontSize={9} fill="#94a3b8">{n.id}</text>
          </g>
        );
      })}
    </svg>
  );
}
