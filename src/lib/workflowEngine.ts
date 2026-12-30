import type {
  ConditionOperator,
  FlowEdge,
  FlowNode,
  WorkflowDef,
  WorkflowNodeType,
} from '../types';
import { GRID_SNAP, NODE_HEIGHT, NODE_WIDTH, WORKFLOW_GRAPH_SEEDS } from '../data/workflowTemplates';

export function inferNodeType(node: FlowNode): WorkflowNodeType {
  if (node.nodeType) return node.nodeType;
  if (node.stage === 'trigger') return 'trigger';
  if (node.stage === 'approval') return 'approval';
  if (node.stage === 'sync') return 'sync';
  return 'action';
}

export function snapCoord(value: number): number {
  return Math.max(20, Math.round(value / GRID_SNAP) * GRID_SNAP);
}

export function autoLayoutGraph(nodes: FlowNode[], edges: FlowEdge[]): FlowNode[] {
  if (nodes.length === 0) return [];
  const adj = new Map<string, string[]>();
  const inDegree = new Map<string, number>();
  nodes.forEach(n => {
    adj.set(n.id, []);
    inDegree.set(n.id, 0);
  });
  edges.forEach(e => {
    if (adj.has(e.from) && inDegree.has(e.to)) {
      adj.get(e.from)!.push(e.to);
      inDegree.set(e.to, (inDegree.get(e.to) || 0) + 1);
    }
  });

  const roots = nodes.filter(n => inferNodeType(n) === 'trigger' || (inDegree.get(n.id) || 0) === 0);
  const level = new Map<string, number>();
  const queue: string[] = [];
  roots.forEach(r => {
    if (!level.has(r.id)) {
      level.set(r.id, 0);
      queue.push(r.id);
    }
  });

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const curLvl = level.get(cur) || 0;
    for (const nxt of adj.get(cur) || []) {
      const nextLvl = curLvl + 1;
      if (!level.has(nxt) || (level.get(nxt)! < nextLvl && nextLvl <= nodes.length)) {
        level.set(nxt, nextLvl);
        queue.push(nxt);
      }
    }
  }

  let fallbackLvl = Math.max(0, ...Array.from(level.values()));
  nodes.forEach(n => {
    if (!level.has(n.id)) {
      level.set(n.id, ++fallbackLvl);
    }
  });

  const buckets = new Map<number, FlowNode[]>();
  nodes.forEach(n => {
    const l = level.get(n.id) || 0;
    if (!buckets.has(l)) buckets.set(l, []);
    buckets.get(l)!.push(n);
  });

  const maxBucketSize = Math.max(1, ...Array.from(buckets.values()).map(b => b.length));
  const rowGap = 160;
  const colGap = 300;
  const totalHeight = (maxBucketSize - 1) * rowGap + NODE_HEIGHT;

  const posMap = new Map<string, { x: number; y: number }>();
  Array.from(buckets.entries())
    .sort((a, b) => a[0] - b[0])
    .forEach(([lvl, bucket]) => {
      const bucketHeight = (bucket.length - 1) * rowGap + NODE_HEIGHT;
      const startY = Math.max(40, Math.round((totalHeight - bucketHeight) / 2) + 40);
      bucket.forEach((n, idx) => {
        posMap.set(n.id, {
          x: snapCoord(40 + lvl * colGap),
          y: snapCoord(startY + idx * rowGap),
        });
      });
    });

  return nodes.map(n => {
    const p = posMap.get(n.id);
    return p ? { ...n, x: p.x, y: p.y } : n;
  });
}

export function hydrateWorkflow(wf: WorkflowDef, legacyNodes?: FlowNode[]): {
  nodes: FlowNode[];
  edges: FlowEdge[];
  version: string;
  description: string;
  samplePayload: string;
  updatedAt: string;
} {
  const seed = WORKFLOW_GRAPH_SEEDS[wf.id];
  if (wf.nodes && wf.nodes.length > 0) {
    const edges = wf.edges ? wf.edges : buildLinearEdges(wf.nodes);
    const missingCoords = wf.nodes.some(n => typeof n.x !== 'number' || typeof n.y !== 'number');
    return {
      nodes: missingCoords ? autoLayoutGraph(wf.nodes, edges) : wf.nodes,
      edges,
      version: wf.version || seed?.version || 'v1.0',
      description: wf.description || seed?.description || 'Enterprise automation pipeline.',
      samplePayload:
        wf.samplePayload ||
        seed?.samplePayload ||
        JSON.stringify({ event: 'workflow.triggered', amount: 15000, riskScore: 42 }, null, 2),
      updatedAt: wf.updatedAt || seed?.updatedAt || 'Today',
    };
  }

  if (seed) {
    return {
      nodes: seed.nodes.map(n => ({ ...n, config: n.config ? { ...n.config } : undefined })),
      edges: seed.edges.map(e => ({ ...e })),
      version: wf.version || seed.version,
      description: wf.description || seed.description,
      samplePayload: wf.samplePayload || seed.samplePayload,
      updatedAt: wf.updatedAt || seed.updatedAt,
    };
  }

  const baseNodes =
    legacyNodes && legacyNodes.length > 0
      ? legacyNodes.map(n => ({ ...n, nodeType: inferNodeType(n), enabled: n.enabled ?? true }))
      : [
          {
            id: `${wf.id}_trigger`,
            stage: 'trigger' as const,
            nodeType: 'trigger' as const,
            title: 'Trigger Event',
            subtitle: wf.trigger,
            accent: 'bg-[#21865B] dark:bg-[#5AC99A]',
            description: `Entry point for ${wf.name}.`,
            retryStrategy: 'No retry (event driven)',
            timeoutSec: 15,
            enabled: true,
            config: { triggerMode: 'webhook' as const, eventKey: 'record.created', hmacRequired: true, onError: 'fail' as const },
          },
          {
            id: `${wf.id}_sync`,
            stage: 'sync' as const,
            nodeType: 'sync' as const,
            title: 'Audit Log & Sync',
            subtitle: 'SOC 2 Audit Vault',
            accent: 'bg-[#172C35] dark:bg-[#72BDE8]',
            description: 'Records execution state and checksum.',
            retryStrategy: 'Exponential backoff (3x)',
            timeoutSec: 45,
            enabled: true,
            config: { destination: 'SOC 2 Audit Vault', writeChecksum: true, onError: 'fail' as const },
          },
        ];

  const edges = buildLinearEdges(baseNodes);
  return {
    nodes: autoLayoutGraph(baseNodes, edges),
    edges,
    version: wf.version || 'v1.0',
    description: wf.description || 'Enterprise automation pipeline.',
    samplePayload:
      wf.samplePayload ||
      JSON.stringify({ event: 'record.created', amount: 18500, riskScore: 35, discrepancyCount: 0 }, null, 2),
    updatedAt: wf.updatedAt || 'Today',
  };
}

function buildLinearEdges(nodes: FlowNode[]): FlowEdge[] {
  const out: FlowEdge[] = [];
  for (let i = 0; i < nodes.length - 1; i++) {
    out.push({
      id: `edge_${nodes[i].id}_${nodes[i + 1].id}`,
      from: nodes[i].id,
      to: nodes[i + 1].id,
      branch: 'default',
    });
  }
  return out;
}

export interface ValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  nodeId?: string;
  title: string;
  detail: string;
}

export function validateWorkflowGraph(nodes: FlowNode[], edges: FlowEdge[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  if (nodes.length === 0) {
    issues.push({
      id: 'empty-graph',
      severity: 'error',
      title: 'Workflow has no nodes',
      detail: 'Add at least one trigger node and one output/sync node to publish.',
    });
    return issues;
  }

  const nodeIds = new Set(nodes.map(n => n.id));
  const validEdges = edges.filter(e => nodeIds.has(e.from) && nodeIds.has(e.to));

  const triggers = nodes.filter(n => inferNodeType(n) === 'trigger');
  if (triggers.length === 0) {
    issues.push({
      id: 'no-trigger',
      severity: 'error',
      title: 'Missing trigger node',
      detail: 'Every workflow must begin with a Trigger node.',
    });
  } else if (triggers.length > 1) {
    issues.push({
      id: 'multi-trigger',
      severity: 'warning',
      nodeId: triggers[1].id,
      title: 'Multiple trigger nodes',
      detail: 'Only the primary trigger executes during sandbox simulation.',
    });
  }

  const outMap = new Map<string, FlowEdge[]>();
  const inCount = new Map<string, number>();
  nodes.forEach(n => {
    outMap.set(n.id, []);
    inCount.set(n.id, 0);
  });
  validEdges.forEach(e => {
    outMap.get(e.from)!.push(e);
    inCount.set(e.to, (inCount.get(e.to) || 0) + 1);
  });

  // Reachability check from primary trigger
  const reachable = new Set<string>();
  if (triggers[0]) {
    const queue = [triggers[0].id];
    reachable.add(triggers[0].id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      for (const e of outMap.get(cur) || []) {
        if (!reachable.has(e.to)) {
          reachable.add(e.to);
          queue.push(e.to);
        }
      }
    }
  }

  // Cycle detection via DFS
  const visiting = new Set<string>();
  const visited = new Set<string>();
  let cycleNodeId: string | undefined;
  const dfs = (id: string) => {
    if (cycleNodeId) return;
    visiting.add(id);
    for (const e of outMap.get(id) || []) {
      if (visiting.has(e.to)) {
        cycleNodeId = e.to;
        return;
      }
      if (!visited.has(e.to)) dfs(e.to);
    }
    visiting.delete(id);
    visited.add(id);
  };
  nodes.forEach(n => {
    if (!visited.has(n.id)) dfs(n.id);
  });
  if (cycleNodeId) {
    issues.push({
      id: `cycle-${cycleNodeId}`,
      severity: 'error',
      nodeId: cycleNodeId,
      title: 'Circular loop detected',
      detail: 'Remove the backward connection to keep execution acyclic and safe.',
    });
  }

  let hasSync = false;
  for (const n of nodes) {
    const nt = inferNodeType(n);
    const outEdges = outMap.get(n.id) || [];
    if (nt === 'sync') hasSync = true;

    if (!n.title.trim()) {
      issues.push({
        id: `empty-title-${n.id}`,
        severity: 'error',
        nodeId: n.id,
        title: 'Node label is empty',
        detail: 'Provide a descriptive name for audit traceability.',
      });
    }

    if (n.enabled === false) {
      issues.push({
        id: `disabled-${n.id}`,
        severity: 'warning',
        nodeId: n.id,
        title: `"${n.title}" is disabled`,
        detail: 'This step will be bypassed during test runs and execution.',
      });
    }

    if (triggers[0] && !reachable.has(n.id) && nt !== 'trigger') {
      issues.push({
        id: `orphan-${n.id}`,
        severity: 'warning',
        nodeId: n.id,
        title: `"${n.title}" is unreachable`,
        detail: 'Connect an upstream node so execution can reach this step.',
      });
    }

    if (!Number.isFinite(n.timeoutSec) || n.timeoutSec <= 0 || n.timeoutSec > 604800) {
      issues.push({
        id: `timeout-${n.id}`,
        severity: 'error',
        nodeId: n.id,
        title: `Invalid timeout on "${n.title}"`,
        detail: 'Timeout must be between 1 and 604,800 seconds.',
      });
    }

    if (nt === 'condition') {
      if (!n.config?.conditionField?.trim() || n.config?.conditionValue === undefined || n.config.conditionValue.trim() === '') {
        issues.push({
          id: `cond-expr-${n.id}`,
          severity: 'error',
          nodeId: n.id,
          title: `Incomplete rule on "${n.title}"`,
          detail: 'Specify a payload field name and comparison value.',
        });
      }
      const hasTrue = outEdges.some(e => e.branch === 'true');
      const hasFalse = outEdges.some(e => e.branch === 'false');
      if (!hasTrue || !hasFalse) {
        issues.push({
          id: `cond-branch-${n.id}`,
          severity: 'warning',
          nodeId: n.id,
          title: `Missing branch on "${n.title}"`,
          detail: `Connect both ${!hasTrue ? 'True' : ''}${!hasTrue && !hasFalse ? ' and ' : ''}${!hasFalse ? 'False' : ''} outgoing paths.`,
        });
      }
    }

    if (nt === 'approval') {
      if (!n.config?.approverRole?.trim()) {
        issues.push({
          id: `appr-role-${n.id}`,
          severity: 'error',
          nodeId: n.id,
          title: `Missing approver on "${n.title}"`,
          detail: 'Assign an approver role or group.',
        });
      }
      if (n.config?.slaHours !== undefined && (n.config.slaHours <= 0 || n.config.slaHours > 720)) {
        issues.push({
          id: `appr-sla-${n.id}`,
          severity: 'warning',
          nodeId: n.id,
          title: `Check SLA hours on "${n.title}"`,
          detail: 'SLA escalation should be between 1 and 720 hours.',
        });
      }
    }

    if (nt === 'action' && !n.config?.endpoint?.trim()) {
      issues.push({
        id: `action-ep-${n.id}`,
        severity: 'warning',
        nodeId: n.id,
        title: `No endpoint configured on "${n.title}"`,
        detail: 'Add a target endpoint or path for connector execution.',
      });
    }

    if (nt === 'notify' && !n.config?.recipient?.trim()) {
      issues.push({
        id: `notify-rec-${n.id}`,
        severity: 'warning',
        nodeId: n.id,
        title: `Missing recipient on "${n.title}"`,
        detail: 'Set a Slack channel, email, or paging group.',
      });
    }
  }

  if (!hasSync) {
    issues.push({
      id: 'no-sync',
      severity: 'warning',
      title: 'No audit sync output node',
      detail: 'Add an Audit Log & Sync node to archive completed executions.',
    });
  }

  return issues;
}

function getValueByPath(obj: unknown, path: string): unknown {
  if (!path || obj === null || typeof obj !== 'object') return undefined;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

export function evaluateCondition(
  field: string,
  op: ConditionOperator,
  expectedRaw: string,
  payload: unknown
): { matched: boolean; summary: string } {
  const actual = getValueByPath(payload, field);
  if (actual === undefined) {
    return {
      matched: false,
      summary: `${field} is undefined (expected ${op} ${expectedRaw}) → false`,
    };
  }
  const numActual = Number(actual);
  const numExpected = Number(expectedRaw);
  const numericValid = !Number.isNaN(numActual) && !Number.isNaN(numExpected) && expectedRaw.trim() !== '';

  let matched = false;
  switch (op) {
    case 'equals':
      matched = String(actual).toLowerCase() === expectedRaw.trim().toLowerCase();
      break;
    case 'not_equals':
      matched = String(actual).toLowerCase() !== expectedRaw.trim().toLowerCase();
      break;
    case 'gt':
      matched = numericValid ? numActual > numExpected : String(actual) > expectedRaw;
      break;
    case 'gte':
      matched = numericValid ? numActual >= numExpected : String(actual) >= expectedRaw;
      break;
    case 'lt':
      matched = numericValid ? numActual < numExpected : String(actual) < expectedRaw;
      break;
    case 'lte':
      matched = numericValid ? numActual <= numExpected : String(actual) <= expectedRaw;
      break;
    case 'contains':
      matched = String(actual).toLowerCase().includes(expectedRaw.trim().toLowerCase());
      break;
  }
  const opGlyph: Record<ConditionOperator, string> = {
    equals: '==',
    not_equals: '!=',
    gt: '>',
    gte: '>=',
    lt: '<',
    lte: '<=',
    contains: 'contains',
  };
  return {
    matched,
    summary: `${field} (${JSON.stringify(actual)}) ${opGlyph[op]} ${expectedRaw} → ${matched ? 'TRUE' : 'FALSE'}`,
  };
}

export interface SimulationStep {
  nodeId: string;
  nodeTitle: string;
  nodeType: WorkflowNodeType;
  status: 'passed' | 'skipped' | 'failed';
  durationMs: number;
  detail: string;
}

export interface SimulationResult {
  steps: SimulationStep[];
  overallStatus: 'Completed' | 'Failed';
  totalDurationMs: number;
  takenEdgeIds: string[];
  nodeStatuses: Record<string, 'passed' | 'skipped' | 'failed'>;
  errorMessage?: string;
}

export function simulateWorkflowRun(
  nodes: FlowNode[],
  edges: FlowEdge[],
  payload: unknown
): SimulationResult {
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  const trigger = nodes.find(n => inferNodeType(n) === 'trigger') || nodes[0];
  if (!trigger) {
    return {
      steps: [],
      overallStatus: 'Failed',
      totalDurationMs: 0,
      takenEdgeIds: [],
      nodeStatuses: {},
      errorMessage: 'No trigger node found in workflow.',
    };
  }

  const outMap = new Map<string, FlowEdge[]>();
  nodes.forEach(n => outMap.set(n.id, []));
  edges.forEach(e => {
    if (outMap.has(e.from) && nodeMap.has(e.to)) outMap.get(e.from)!.push(e);
  });

  const steps: SimulationStep[] = [];
  const takenEdgeIds: string[] = [];
  const nodeStatuses: Record<string, 'passed' | 'skipped' | 'failed'> = {};
  const visited = new Set<string>();
  const queue: string[] = [trigger.id];
  let totalDurationMs = 0;

  while (queue.length > 0 && steps.length < 40) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const node = nodeMap.get(id);
    if (!node) continue;

    const nt = inferNodeType(node);
    const outEdges = outMap.get(id) || [];

    if (node.enabled === false) {
      nodeStatuses[id] = 'skipped';
      steps.push({
        nodeId: id,
        nodeTitle: node.title,
        nodeType: nt,
        status: 'skipped',
        durationMs: 0,
        detail: 'Node is disabled — bypassed downstream.',
      });
      outEdges.forEach(e => {
        takenEdgeIds.push(e.id);
        if (!visited.has(e.to)) queue.push(e.to);
      });
      continue;
    }

    if (nt === 'condition') {
      const field = node.config?.conditionField || '';
      const op = node.config?.conditionOp || 'equals';
      const expected = node.config?.conditionValue ?? '';
      const res = evaluateCondition(field, op, expected, payload);
      const dur = 42;
      totalDurationMs += dur;
      nodeStatuses[id] = 'passed';
      steps.push({
        nodeId: id,
        nodeTitle: node.title,
        nodeType: nt,
        status: 'passed',
        durationMs: dur,
        detail: res.summary,
      });
      const wantedBranch = res.matched ? 'true' : 'false';
      const chosen = outEdges.filter(e => e.branch === wantedBranch);
      const targets = chosen.length > 0 ? chosen : outEdges.filter(e => e.branch === 'default' || !e.branch);
      targets.forEach(e => {
        takenEdgeIds.push(e.id);
        if (!visited.has(e.to)) queue.push(e.to);
      });
    } else {
      const dur =
        nt === 'trigger'
          ? 28
          : nt === 'action'
          ? 340
          : nt === 'approval'
          ? 180
          : nt === 'delay'
          ? 15
          : nt === 'notify'
          ? 110
          : 220;
      totalDurationMs += dur;
      nodeStatuses[id] = 'passed';
      const detail =
        nt === 'trigger'
          ? `Accepted ${node.config?.triggerMode || 'webhook'} event (${node.config?.eventKey || node.subtitle}).`
          : nt === 'action'
          ? `Simulated ${node.config?.httpMethod || 'POST'} ${node.config?.endpoint || '/execute'} (200 OK · ${node.config?.connector || 'Connector'}).`
          : nt === 'approval'
          ? `Simulated ${node.config?.quorum || 'Dual Control'} approval queued for ${node.config?.approverRole || 'Approvers'} (${node.config?.slaHours || 24}h SLA).`
          : nt === 'delay'
          ? `Simulated wait of ${node.config?.delayAmount || 15} ${node.config?.delayUnit || 'minutes'} (fast-forwarded).`
          : nt === 'notify'
          ? `Simulated ${node.config?.channel || 'Slack'} dispatch to ${node.config?.recipient || '#ops'}.`
          : `Simulated commit to ${node.config?.destination || 'SOC 2 Audit Vault'}${node.config?.writeChecksum ? ' with SHA-256 checksum.' : '.'}`;
      steps.push({
        nodeId: id,
        nodeTitle: node.title,
        nodeType: nt,
        status: 'passed',
        durationMs: dur,
        detail,
      });
      outEdges.forEach(e => {
        takenEdgeIds.push(e.id);
        if (!visited.has(e.to)) queue.push(e.to);
      });
    }
  }

  nodes.forEach(n => {
    if (!nodeStatuses[n.id]) {
      nodeStatuses[n.id] = 'skipped';
    }
  });

  return {
    steps,
    overallStatus: 'Completed',
    totalDurationMs,
    takenEdgeIds,
    nodeStatuses,
  };
}

export function bumpMinorVersion(ver: string): string {
  const m = ver.match(/^v?(\d+)\.(\d+)$/);
  if (!m) return 'v1.1';
  return `v${Number(m[1])}.${Number(m[2]) + 1}`;
}

export function validateImportedWorkflowJson(raw: string): {
  ok: true;
  data: { name?: string; description?: string; samplePayload?: string; nodes: FlowNode[]; edges: FlowEdge[] };
} | { ok: false; error: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { ok: false, error: 'Invalid JSON syntax. Please verify brackets, quotes, and commas.' };
  }
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: 'Expected a JSON object containing "nodes" and "edges" arrays.' };
  }
  const obj = parsed as Record<string, unknown>;
  if (!Array.isArray(obj.nodes) || obj.nodes.length === 0) {
    return { ok: false, error: 'JSON must include a non-empty "nodes" array.' };
  }
  if (!Array.isArray(obj.edges)) {
    return { ok: false, error: 'JSON must include an "edges" array.' };
  }
  for (const n of obj.nodes) {
    if (!n || typeof n !== 'object' || typeof (n as FlowNode).id !== 'string' || typeof (n as FlowNode).title !== 'string') {
      return { ok: false, error: 'Each node must have string "id" and "title" fields.' };
    }
  }
  const ids = new Set((obj.nodes as FlowNode[]).map(n => n.id));
  const sanitizedEdges: FlowEdge[] = [];
  for (const e of obj.edges) {
    if (!e || typeof e !== 'object') continue;
    const edge = e as FlowEdge;
    if (typeof edge.from === 'string' && typeof edge.to === 'string' && ids.has(edge.from) && ids.has(edge.to)) {
      sanitizedEdges.push({
        id: typeof edge.id === 'string' && edge.id ? edge.id : `imp_${edge.from}_${edge.to}`,
        from: edge.from,
        to: edge.to,
        branch: edge.branch || 'default',
        label: edge.label,
      });
    }
  }
  const normalizedNodes: FlowNode[] = (obj.nodes as FlowNode[]).map(n => ({
    ...n,
    stage: n.stage || 'task',
    nodeType: inferNodeType(n),
    subtitle: n.subtitle || '',
    accent: n.accent || 'bg-[#167C78] dark:bg-[#54B9A5]',
    description: n.description || '',
    retryStrategy: n.retryStrategy || 'Exponential backoff (3x)',
    timeoutSec: Number.isFinite(Number(n.timeoutSec)) && Number(n.timeoutSec) > 0 ? Number(n.timeoutSec) : 30,
    enabled: n.enabled !== false,
  }));

  return {
    ok: true,
    data: {
      name: typeof obj.name === 'string' ? obj.name : undefined,
      description: typeof obj.description === 'string' ? obj.description : undefined,
      samplePayload: typeof obj.samplePayload === 'string' ? obj.samplePayload : undefined,
      nodes: autoLayoutGraph(normalizedNodes, sanitizedEdges),
      edges: sanitizedEdges,
    },
  };
}
