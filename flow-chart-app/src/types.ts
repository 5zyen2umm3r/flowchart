export type RowType = 'node' | 'phase' | 'assignee' | 'terminal' | 'inflow';

export interface Branch {
  condition: string;
  target: string;
}

export interface Row {
  _key: number;
  id: string;
  label: string;
  assignee: string;
  branches: Branch[];
  type?: RowType;
}

export interface FlowNode {
  id: string;
  label: string;
  assignee: string;
  phase: string | null;
  branches: Branch[];
}

export interface FlowEdge {
  from: string;
  to: string;
  condition: string;
  parallel: boolean;
  isElse?: boolean;
}

export interface Phase {
  label: string;
}

export interface ParsedFlow {
  columns: string[];
  phases: Phase[];
  nodes: FlowNode[];
  edges: FlowEdge[];
  nodeMap: Record<string, FlowNode>;
}

export interface NodePosition {
  x: number;
  y: number;
}

export interface PhaseRow {
  label: string;
  y: number;
  height: number;
}

export interface LayoutResult {
  nodePositions: Record<string, NodePosition>;
  totalWidth: number;
  totalHeight: number;
  phaseRows: PhaseRow[];
  rankY: Record<number, number>;
  maxRank: number;
}
