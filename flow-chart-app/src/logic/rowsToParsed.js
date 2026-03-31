/**
 * InputTableのrows配列をパース済み構造に変換する
 */
export function rowsToParsed(rows) {
  const columns = [];
  const phases = [];
  const nodes = [];
  const edges = [];
  const nodeMap = {};

  let currentPhase = null;
  let prevNodeId = null;

  for (const row of rows) {
    const type = row.type || 'node';

    if (type === 'terminal') {
      prevNodeId = null;
      continue;
    }

    if (type === 'assignee') {
      if (row.assignee && !columns.includes(row.assignee)) columns.push(row.assignee);
      continue;
    }

    if (type === 'phase') {
      currentPhase = row.label || null;
      if (currentPhase && !phases.find(p => p.label === currentPhase)) {
        phases.push({ label: currentPhase });
      }
      continue;
    }

    if (type === 'inflow') {
      // 直前ノード → 指定IDへのエッジ
      if (prevNodeId !== null && row.id) {
        edges.push({ from: prevNodeId, to: row.id, condition: '', parallel: false });
      }
      prevNodeId = null;
      continue;
    }

    if (type === 'node' && row.id && row.label) {
      const { id, label, assignee = '', branches = [] } = row;

      if (assignee && !columns.includes(assignee)) columns.push(assignee);

      const node = { id, label, assignee, phase: currentPhase, branches };
      nodes.push(node);
      nodeMap[id] = node;

      // 直前ノードからのエッジ（分岐なし直結）
      if (prevNodeId !== null) {
        edges.push({ from: prevNodeId, to: id, condition: '', parallel: false });
      }

      // 分岐エッジ
      for (const b of branches) {
        if (b.target) {
          edges.push({ from: id, to: b.target, condition: b.condition, parallel: b.condition === '' });
        }
      }

      // 分岐がある場合は次の行への自動接続をしない
      prevNodeId = branches.length === 0 ? id : null;
    }
  }

  return { columns, phases, nodes, edges, nodeMap };
}
