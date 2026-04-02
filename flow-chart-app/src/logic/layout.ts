import type { ParsedFlow, NodePosition, PhaseRow, LayoutResult } from '../types';

export const NODE_W = 140;
export const NODE_H = 50;
export const COL_W = 180;
export const ROW_H = 100;
export const PADDING = 60;
export const PHASE_LABEL_W = 80;
export const HEADER_H = 32;

export function computeLayout(parsed: ParsedFlow): LayoutResult {
  const { columns, phases, nodes, edges, nodeMap } = parsed;

  if (nodes.length === 0) {
    return { nodePositions: {}, totalWidth: 400, totalHeight: 300, phaseRows: [], rankY: {}, maxRank: 0 };
  }

  const inDegree: Record<string, number> = {};
  const successors: Record<string, string[]> = {};
  const predecessors: Record<string, string[]> = {};
  for (const n of nodes) { inDegree[n.id] = 0; successors[n.id] = []; predecessors[n.id] = []; }

  for (const e of edges) {
    if (nodeMap[e.from] && nodeMap[e.to]) {
      inDegree[e.to] = (inDegree[e.to] ?? 0) + 1;
      successors[e.from].push(e.to);
      predecessors[e.to].push(e.from);
    }
  }

  // BFS でランク付け（最長パス）
  const rank: Record<string, number> = {};
  const queue: string[] = [];
  for (const n of nodes) {
    if ((inDegree[n.id] ?? 0) === 0) { rank[n.id] = 0; queue.push(n.id); }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const next of (successors[cur] ?? [])) {
      const newRank = (rank[cur] ?? 0) + 1;
      if (rank[next] === undefined || rank[next] < newRank) {
        rank[next] = newRank;
        queue.push(next);
      }
    }
  }

  let maxRank = 0;
  for (const n of nodes) {
    if (rank[n.id] === undefined) rank[n.id] = 0;
    if (rank[n.id] > maxRank) maxRank = rank[n.id];
  }

  const sorted = [...nodes].sort((a, b) => (rank[a.id] ?? 0) - (rank[b.id] ?? 0));

  const rankUsed: Record<number, Record<number, number>> = {};
  const tempPositions: Record<string, { col: number; row: number; subRow: number }> = {};

  for (const n of sorted) {
    const r = rank[n.id] ?? 0;
    const colIdx = columns.indexOf(n.assignee);
    const col = colIdx >= 0 ? colIdx : 0;

    if (!rankUsed[r]) rankUsed[r] = {};
    const subRow = rankUsed[r][col] ?? 0;
    rankUsed[r][col] = subRow + 1;

    tempPositions[n.id] = { col, row: r, subRow };
  }

  const rankHeight: Record<number, number> = {};
  for (const r in rankUsed) {
    rankHeight[Number(r)] = Math.max(...Object.values(rankUsed[Number(r)]));
  }

  const rankY: Record<number, number> = {};
  let cumY = PADDING + HEADER_H;
  for (let r = 0; r <= maxRank; r++) {
    rankY[r] = cumY;
    cumY += ROW_H * (rankHeight[r] ?? 1);
  }

  const nodePositions: Record<string, NodePosition> = {};
  for (const n of nodes) {
    const { col, row, subRow } = tempPositions[n.id];
    const x = PADDING + PHASE_LABEL_W + col * COL_W + (COL_W - NODE_W) / 2;
    const y = (rankY[row] ?? 0) + subRow * ROW_H;
    nodePositions[n.id] = { x, y };
  }

  // 工程ラベルの行範囲を計算
  const phaseRows: PhaseRow[] = [];
  if (phases.length > 0) {
    const nodesByPhase: Record<string, string[]> = {};
    for (const n of nodes) {
      const ph = n.phase ?? '__none__';
      if (!nodesByPhase[ph]) nodesByPhase[ph] = [];
      nodesByPhase[ph].push(n.id);
    }

    const phaseOrder: string[] = [];
    for (const n of sorted) {
      if (n.phase && !phaseOrder.includes(n.phase)) phaseOrder.push(n.phase);
    }

    for (const ph of phaseOrder) {
      const ids = nodesByPhase[ph] ?? [];
      if (ids.length === 0) continue;
      const ys = ids.map(id => nodePositions[id]?.y ?? 0);
      const minY = Math.min(...ys);
      const maxY = Math.max(...ys) + NODE_H;
      phaseRows.push({ label: ph, y: minY, height: maxY - minY });
    }
  }

  const totalWidth = PADDING * 2 + PHASE_LABEL_W + columns.length * COL_W;
  const totalHeight = cumY + PADDING;

  return { nodePositions, totalWidth, totalHeight, phaseRows, rankY, maxRank };
}
