/**
 * CSV行をパースする（クォート対応）
 */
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

/**
 * 入力テキスト（CSV形式）をパースして構造化データを返す
 *
 * 行の種類:
 *   - 空行: 直前ノードが終端
 *   - ID のみ: 直前ノードがそのIDに流入
 *   - ,,担当名: 担当列を明示的に追加
 *   - ,工程名: 工程ラベル
 *   - ID,作業名,担当[,条件,分岐先ID,...]: 通常ノード
 *
 * @returns {{ columns: string[], phases: Phase[], nodes: Node[], edges: Edge[] }}
 *
 * Node: { id, label, assignee, phase, branches:[{condition,target}] }
 * Edge: { from, to, condition, parallel }
 * Phase: { label }
 */
export function parseInput(text) {
  const lines = text.split(/\r?\n/);
  const columns = []; // 担当の出現順
  const phases = [];  // 工程ラベル
  const nodes = [];
  const edges = [];

  let currentPhase = null;
  let prevNodeId = null;   // 直前のノードID（終端でなければ）
  let pendingInflow = null; // IDのみ行で指定された流入先

  const nodeMap = {};

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const cols = parseCsvLine(raw);
    const [c0 = '', c1 = '', c2 = '', ...rest] = cols;

    // 空行 → 直前ノードを終端に
    if (cols.every(c => c === '')) {
      prevNodeId = null;
      continue;
    }

    // ,,担当名 → 担当列の明示追加
    if (c0 === '' && c1 === '' && c2 !== '') {
      if (!columns.includes(c2)) columns.push(c2);
      continue;
    }

    // ,工程名 → 工程
    if (c0 === '' && c1 !== '') {
      currentPhase = c1;
      if (!phases.find(p => p.label === c1)) phases.push({ label: c1 });
      continue;
    }

    // IDのみ → 直前ノードがそのIDに流入
    if (c0 !== '' && c1 === '' && c2 === '') {
      if (prevNodeId !== null) {
        edges.push({ from: prevNodeId, to: c0, condition: '', parallel: false });
      }
      prevNodeId = null;
      pendingInflow = c0;
      continue;
    }

    // 通常ノード: ID, 作業名, 担当[, 条件, 分岐先, ...]
    if (c0 !== '' && c1 !== '') {
      const id = c0;
      const label = c1;
      const assignee = c2;

      if (assignee && !columns.includes(assignee)) columns.push(assignee);

      // 分岐情報をパース
      const branches = [];
      for (let j = 0; j < rest.length; j += 2) {
        const condition = rest[j] ?? '';
        const target = rest[j + 1] ?? '';
        if (target !== '') branches.push({ condition, target });
      }

      const node = { id, label, assignee, phase: currentPhase, branches };
      nodes.push(node);
      nodeMap[id] = node;

      // 直前ノードからのエッジ
      if (prevNodeId !== null) {
        edges.push({ from: prevNodeId, to: id, condition: '', parallel: false });
      }

      // pendingInflowがあればそのノードへのエッジ（逆向き: pendingInflow → id）
      if (pendingInflow !== null) {
        // pendingInflowはこのノードのIDと一致するはず
        // 実際には「直前ノード → pendingInflow(=このID)」はすでに追加済み
        pendingInflow = null;
      }

      // 分岐エッジ
      for (const b of branches) {
        edges.push({ from: id, to: b.target, condition: b.condition, parallel: b.condition === '' });
      }

      prevNodeId = branches.length === 0 ? id : null;
      continue;
    }
  }

  return { columns, phases, nodes, edges, nodeMap };
}
