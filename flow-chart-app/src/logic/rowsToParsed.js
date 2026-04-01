/**
 * InputTableのrows配列をパース済み構造に変換する
 *
 * 分岐形式: "条件:分岐先ID" (例: "OK:B1")
 * 条件なし(":分岐先ID" or "分岐先ID"のみ) → 並列
 * 分岐ノードの直後の通常ノード → else先として自動接続
 */
export function rowsToParsed(rows) {
  const columns = [];
  const phases = [];
  const nodes = [];
  const edges = [];
  const nodeMap = {};

  let currentPhase = null;
  let prevNodeId = null;
  // 直前ノードが分岐を持つ場合、else先として次ノードを接続するか
  let prevHadBranches = false;

  for (let ri = 0; ri < rows.length; ri++) {
    const row = rows[ri];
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
      const branches = parseBranches(row.branches || []);

      if (assignee && !columns.includes(assignee)) columns.push(assignee);

      const node = { id, label, assignee, phase: currentPhase, branches };
      nodes.push(node);
      nodeMap[id] = node;

      // 直前ノードからのエッジ
      if (prevNodeId !== null) {
        if (prevHadBranches) {
          // 分岐ノードの直後 → else接続
          edges.push({ from: prevNodeId, to: id, condition: 'else', parallel: false, isElse: true });
        } else {
          edges.push({ from: prevNodeId, to: id, condition: '', parallel: false });
        }
      }

      // 分岐エッジ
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

/**
 * row の内容から種別を推定する
 */
export function inferType(row) {
  if (row.type) return row.type; // 明示指定があればそれを使う
  const hasId = !!row.id;
  const hasLabel = !!row.label;
  const hasAssignee = !!row.assignee;

  if (!hasId && !hasLabel && !hasAssignee) return 'terminal';
  if (!hasId && !hasLabel && hasAssignee) return 'assignee';
  if (!hasId && hasLabel && !hasAssignee) return 'phase';
  if (hasId && !hasLabel && !hasAssignee) return 'inflow';
  return 'node';
}

/**
 * branches配列をパースする
 * 入力形式: [{ condition: "OK:B1" | "OK", target: "B1" | "" }, ...]
 * または新形式: condition フィールドに "条件:分岐先ID" が入っている場合
 */
function parseBranches(branches) {
  return branches.map(b => {
    // "条件:分岐先ID" 形式
    if (b.condition && b.condition.includes(':') && !b.target) {
      const colonIdx = b.condition.indexOf(':');
      const cond = b.condition.slice(0, colonIdx).trim();
      const target = b.condition.slice(colonIdx + 1).trim();
      return { condition: cond, target };
    }
    return { condition: b.condition || '', target: b.target || '' };
  }).filter(b => b.target);
}

/**
 * CSV行から branches を解析する（CSVロード用）
 * 形式: "OK:B1" または旧形式 "OK,B1"
 */
export function parseBranchesFromCsvCols(cols) {
  const branches = [];
  // 新形式: 各列が "条件:分岐先ID"
  for (const col of cols) {
    if (!col) continue;
    if (col.includes(':')) {
      const colonIdx = col.indexOf(':');
      const cond = col.slice(0, colonIdx).trim();
      const target = col.slice(colonIdx + 1).trim();
      if (target) branches.push({ condition: cond, target });
    } else {
      // 旧形式フォールバック: 2列ペア
      // この場合は単独列なので並列扱い
      branches.push({ condition: '', target: col });
    }
  }
  return branches;
}
