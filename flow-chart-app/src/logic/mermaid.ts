import type { ParsedFlow } from '../types';

/** パース済みデータからMermaid記法のテキストを生成する */
export function toMermaid(parsed: ParsedFlow): string {
  const { columns, nodes, edges, nodeMap } = parsed;

  const lines = ['flowchart TD'];

  const byAssignee: Record<string, typeof nodes> = {};
  for (const n of nodes) {
    const a = n.assignee || '未定';
    if (!byAssignee[a]) byAssignee[a] = [];
    byAssignee[a].push(n);
  }

  for (const col of columns) {
    const ns = byAssignee[col] ?? [];
    if (ns.length === 0) continue;
    lines.push(`  subgraph ${sanitizeId(col)}["${col}"]`);
    for (const n of ns) {
      lines.push(`    ${sanitizeId(n.id)}["${n.label}"]`);
    }
    lines.push('  end');
  }

  for (const e of edges) {
    if (!nodeMap[e.from] || !nodeMap[e.to]) continue;
    const label = e.condition ? `|"${e.condition}"|` : '';
    const arrow = e.parallel ? '-.->' : '-->';
    lines.push(`  ${sanitizeId(e.from)} ${arrow}${label} ${sanitizeId(e.to)}`);
  }

  return lines.join('\n');
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_\u3040-\u9FFF]/g, '_');
}
