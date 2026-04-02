import type { Row, RowType, Branch, FlowNode, FlowEdge, Phase, ParsedFlow } from '../types';

/**
 * InputTableのrows配列をパース済み構造に変換する
 *
 * 分岐形式: "条件:分岐先ID" (例: "OK:B1")
 * 条件なし(":分岐先ID") → 並列
 * 分岐ノードの直後の通常ノード → else先として自動接続
 */
export function rowsToParsed(rows: Row[]): ParsedFlow {
  const columns: string[] = [];
  const phases: Phase[] = [];
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const nodeMap: Record<string, FlowNode> = {};

  let currentPhase: string | null = null;
  let prevNodeId: string | null = null;
  let prevHadBranches = false;

  for (const row of rows) {
    const type = inferType(row);

    if (type === 'terminal') {
      prevNodeId = null;
      prevHadBranches = false;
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
      if (prevNodeId !== null && row.id) {
        edges.push({ from: prevNodeId, to: row.id, condition: '', parallel: false });
      }
      prevNodeId = null;
      prevHadBranches = false;
      continue;
    }

    if (type === 'node' && row.id && row.label) {
      const { id, label, assignee = '' } = row;
      const branches = parseBranches(row.branches ?? []);

      if (assignee && !columns.includes(assignee)) columns.push(assignee);

      const node: FlowNode = { id, label, assignee, phase: currentPhase, branches };
      nodes.push(node);
      nodeMap[id] = node;

      if (prevNodeId !== null) {
        if (prevHadBranches) {
          edges.push({ from: prevNodeId, to: id, condition: 'else', parallel: false, isElse: true });
        } else {
          edges.push({ from: prevNodeId, to: id, condition: '', parallel: false });
        }
      }

      for (const b of branches) {
        if (b.target) {
          edges.push({ from: id, to: b.target, condition: b.condition, parallel: b.condition === '' });
        }
      }

      prevNodeId = id;
      prevHadBranches = branches.length > 0;
    }
  }

  return { columns, phases, nodes, edges, nodeMap };
}

/** row の内容から種別を推定する */
export function inferType(row: Row): RowType {
  if (row.type) return row.type;
  const hasId = !!row.id;
  const hasLabel = !!row.label;
  const hasAssignee = !!row.assignee;

  if (!hasId && !hasLabel && !hasAssignee) return 'terminal';
  if (!hasId && !hasLabel && hasAssignee)  return 'assignee';
  if (!hasId && hasLabel  && !hasAssignee) return 'phase';
  if (hasId  && !hasLabel && !hasAssignee) return 'inflow';
  return 'node';
}

/** branches配列をパースする（"条件:分岐先ID" 形式対応） */
function parseBranches(branches: Branch[]): Branch[] {
  return branches.map(b => {
    if (b.condition && b.condition.includes(':') && !b.target) {
      const colonIdx = b.condition.indexOf(':');
      const cond = b.condition.slice(0, colonIdx).trim();
      const target = b.condition.slice(colonIdx + 1).trim();
      return { condition: cond, target };
    }
    return { condition: b.condition ?? '', target: b.target ?? '' };
  }).filter(b => b.target !== '');
}

/** CSV列から branches を解析する（CSVロード用） */
export function parseBranchesFromCsvCols(cols: string[]): Branch[] {
  const branches: Branch[] = [];
  for (const col of cols) {
    if (!col) continue;
    if (col.includes(':')) {
      const colonIdx = col.indexOf(':');
      const cond = col.slice(0, colonIdx).trim();
      const target = col.slice(colonIdx + 1).trim();
      if (target) branches.push({ condition: cond, target });
    } else {
      branches.push({ condition: '', target: col });
    }
  }
  return branches;
}
