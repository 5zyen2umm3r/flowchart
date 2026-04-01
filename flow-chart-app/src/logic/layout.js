/**
 * ノードのレイアウト計算
 * 各ノードに (x, y) を割り当てる
 *
 * アルゴリズム:
 *  - トポロジカル順にノードを並べ、各ノードのrank(行)を決定
 *  - 担当列のインデックスでx座標を決定
 *  - 同一rankに複数ノードがある場合は列方向に並べる
 */

export const NODE_W = 140;
export const NODE_H = 50;
export const COL_W = 180;
export const ROW_H = 100;
export const PADDING = 60;
export const PHASE_LABEL_W = 80;
export const HEADER_H = 32; // 列ヘッダの高さ（FlowChart.jsx と合わせること）

export function computeLayout(parsed) {
  const { columns, phases, nodes, edges, nodeMap } = parsed;

  if (nodes.length === 0) return { nodePositions: {}, totalWidth: 400, totalHeight: 300, phaseRows: [] };

  // 各ノードの入次数と後継を計算
  const inDegree = {};
  const successors = {};
  const predecessors = {};
  for (const n of nodes) { inDegree[n.id] = 0; successors[n.id] = []; predecessors[n.id] = []; }

  for (const e of edges) {
    if (nodeMap[e.from] && nodeMap[e.to]) {
      inDegree[e.to] = (inDegree[e.to] || 0) + 1;
      successors[e.from].push(e.to);
      predecessors[e.to].push(e.from);
    }
  }

  // BFS でランク付け（最長パス）
  const rank = {};
  const queue = [];
  for (const n of nodes) {
    if ((inDegree[n.id] || 0) === 0) { rank[n.id] = 0; queue.push(n.id); }
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    for (const next of (successors[cur] || [])) {
      const newRank = (rank[cur] || 0) + 1;
      if (rank[next] === undefined || rank[next] < newRank) {
        rank[next] = newRank;
        queue.push(next);
      }
    }
  }

  // ランクが未定義のノードに対してフォールバック
  let maxRank = 0;
  for (const n of nodes) {
    if (rank[n.id] === undefined) rank[n.id] = 0;
    if (rank[n.id] > maxRank) maxRank = rank[n.id];
  }

  // 同一ランク内で同一列のノードをずらす
  // rankRow[rank][colIdx] = count
  const rankColCount = {};
  const nodePositions = {};

  // ノードをrank順にソート
  const sorted = [...nodes].sort((a, b) => rank[a.id] - rank[b.id]);

  // 各rankで使用済み列を追跡
  const rankUsed = {}; // rank -> { colIdx -> subRow }

  for (const n of sorted) {
    const r = rank[n.id];
    const colIdx = columns.indexOf(n.assignee);
    const col = colIdx >= 0 ? colIdx : 0;

    if (!rankUsed[r]) rankUsed[r] = {};
    const subRow = rankUsed[r][col] || 0;
    rankUsed[r][col] = subRow + 1;

    nodePositions[n.id] = { col, row: r, subRow };
  }

  // 各rankの高さ（subRowの最大値+1）
  const rankHeight = {};
  for (const r in rankUsed) {
    const maxSub = Math.max(...Object.values(rankUsed[r]));
    rankHeight[r] = maxSub;
  }

  // 累積Y座標
  const rankY = {};
  let cumY = PADDING + HEADER_H; // ヘッダ分だけ下にずらす
  for (let r = 0; r <= maxRank; r++) {
    rankY[r] = cumY;
    cumY += ROW_H * (rankHeight[r] || 1);
  }

  // 最終座標
  const finalPositions = {};
  for (const n of nodes) {
    const { col, row, subRow } = nodePositions[n.id];
    const x = PADDING + PHASE_LABEL_W + col * COL_W + (COL_W - NODE_W) / 2;
    const y = rankY[row] + subRow * ROW_H;
    finalPositions[n.id] = { x, y };
  }

  // 工程ラベルの行範囲を計算
  const phaseRows = [];
  if (phases.length > 0) {
    let currentPhase = null;
    let phaseStartY = PADDING;

    const nodesByPhase = {};
    for (const n of nodes) {
      const ph = n.phase || '__none__';
      if (!nodesByPhase[ph]) nodesByPhase[ph] = [];
      nodesByPhase[ph].push(n.id);
    }

    // 工程の出現順に処理
    const phaseOrder = [];
    for (const n of sorted) {
      const ph = n.phase || null;
      if (ph && !phaseOrder.includes(ph)) phaseOrder.push(ph);
    }
    if (!phaseOrder.length) {
      // 工程なし
    } else {
      for (let i = 0; i < phaseOrder.length; i++) {
        const ph = phaseOrder[i];
        const ids = nodesByPhase[ph] || [];
        if (ids.length === 0) continue;
        const ys = ids.map(id => finalPositions[id]?.y ?? 0);
        const minY = Math.min(...ys);
        const maxY = Math.max(...ys) + NODE_H;
        phaseRows.push({ label: ph, y: minY, height: maxY - minY });
      }
    }
  }

  const totalWidth = PADDING * 2 + PHASE_LABEL_W + columns.length * COL_W;
  const totalHeight = cumY + PADDING;

  return { nodePositions: finalPositions, totalWidth, totalHeight, phaseRows, rankY, maxRank };
}
