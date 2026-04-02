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

  // 工程境界を強制する: 工程が変わったら前工程の最大rankより下に押し下げる
  // 入力順（nodes配列の順）で工程の切り替わりを検出し、各工程の最小rankを調整する
  const phaseOrder: string[] = [];
  for (const n of nodes) {
    if (n.phase && !phaseOrder.includes(n.phase)) phaseOrder.push(n.phase);
  }

  if (phaseOrder.length > 1) {
    // 工程ごとの現在の最小rank・最大rankを収集
    const phaseMinRank: Record<string, number> = {};
    const phaseMaxRank: Record<string, number> = {};
    for (const n of nodes) {
      const ph = n.phase ?? '';
      const r = rank[n.id] ?? 0;
      if (ph) {
        phaseMinRank[ph] = Math.min(phaseMinRank[ph] ?? Infinity, r);
        phaseMaxRank[ph] = Math.max(phaseMaxRank[ph] ?? -Infinity, r);
      }
    }

    // 工程順に、前工程の最大rankを下回らないようにオフセットを加算
    let floorRank = 0;
    for (let pi = 0; pi < phaseOrder.length; pi++) {
      const ph = phaseOrder[pi];
      const curMin = phaseMinRank[ph] ?? 0;
      if (curMin <= floorRank) {
        // この工程のノードを全て押し下げる
        const shift = floorRank - curMin + 1;
        for (const n of nodes) {
          if (n.phase === ph) {
            rank[n.id] = (rank[n.id] ?? 0) + shift;
          }
        }
        // 更新後の最大rankを再計算
        phaseMaxRank[ph] = (phaseMaxRank[ph] ?? 0) + shift;
      }
      floorRank = phaseMaxRank[ph] ?? floorRank;
    }

    // maxRankを再計算
    maxRank = 0;
    for (const n of nodes) {
      if ((rank[n.id] ?? 0) > maxRank) maxRank = rank[n.id] ?? 0;
    }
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

  // 実際に使われているrankだけを昇順で列挙してY座標を割り当てる
  const usedRanks = Array.from(
    new Set(nodes.map(n => rank[n.id] ?? 0))
  ).sort((a, b) => a - b);

  const rankY: Record<number, number> = {};
  let cumY = PADDING + HEADER_H;
  for (const r of usedRanks) {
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
  // 工程の境界はrank境界で切る（ノードのY座標ではなくrankYベース）
  const phaseRows: PhaseRow[] = [];
  if (phases.length > 0) {
    // 各ノードが属するrankを工程ごとに収集
    const ranksByPhase: Record<string, number[]> = {};
    for (const n of nodes) {
      if (!n.phase) continue;
      if (!ranksByPhase[n.phase]) ranksByPhase[n.phase] = [];
      const r = rank[n.id] ?? 0;
      if (!ranksByPhase[n.phase].includes(r)) ranksByPhase[n.phase].push(r);
    }

    const phaseOrder_: string[] = [];
    for (const n of sorted) {
      if (n.phase && !phaseOrder_.includes(n.phase)) phaseOrder_.push(n.phase);
    }

    for (let pi = 0; pi < phaseOrder_.length; pi++) {
      const ph = phaseOrder_[pi];
      const ranks = ranksByPhase[ph] ?? [];
      if (ranks.length === 0) continue;

      const minRank = Math.min(...ranks);
      const maxRank_ = Math.max(...ranks);

      // 開始Y: そのrankのY座標
      const startY = rankY[minRank] ?? 0;

      // 終了Y: 次の工程の最小rankのY座標、なければcumY
      let endY: number;
      const nextPh = phaseOrder_[pi + 1];
      if (nextPh) {
        const nextRanks = ranksByPhase[nextPh] ?? [];
        const nextMinRank = nextRanks.length > 0 ? Math.min(...nextRanks) : maxRank + 1;
        endY = rankY[nextMinRank] ?? cumY;
      } else {
        // 最後の工程: 最終rankのノード下端まで
        endY = (rankY[maxRank_] ?? 0) + ROW_H * (rankHeight[maxRank_] ?? 1);
      }

      phaseRows.push({ label: ph, y: startY, height: endY - startY });
    }
  }

  const totalWidth = PADDING * 2 + PHASE_LABEL_W + columns.length * COL_W;
  const totalHeight = cumY + PADDING;

  return { nodePositions, totalWidth, totalHeight, phaseRows, rankY, maxRank };
}
