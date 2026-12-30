import React, { useState, useMemo, useRef, useEffect, useCallback } from 'react';
import {
  Plus,
  Play,
  Save,
  Undo2,
  Redo2,
  ZoomIn,
  ZoomOut,
  Maximize2,
  LayoutGrid,
  Upload,
  Download,
  Copy,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  GitBranch,
  History,
  Settings2,
  ShieldCheck,
  Webhook,
  Clock,
  Bell,
  Database,
  Zap,
  Link2,
  Unlink,
  Rocket,
  Layers,
  ListTree,
  RotateCcw,
  Check,
  X,
  FileCode2,
} from 'lucide-react';
import type {
  ConditionOperator,
  FlowEdge,
  FlowNode,
  WorkflowDef,
  WorkflowNodeType,
  WorkflowVersion,
  AutomationRun,
} from '../types';
import {
  NODE_HEIGHT,
  NODE_PALETTE,
  NODE_TYPE_META,
  NODE_WIDTH,
  WORKFLOW_TEMPLATES,
  cloneTemplateGraph,
  type NodePaletteItem,
  type WorkflowTemplateDef,
} from '../data/workflowTemplates';
import {
  autoLayoutGraph,
  bumpMinorVersion,
  hydrateWorkflow,
  inferNodeType,
  simulateWorkflowRun,
  snapCoord,
  validateImportedWorkflowJson,
  validateWorkflowGraph,
  type SimulationResult,
} from '../lib/workflowEngine';
import { copyToClipboard, downloadTextFile, formatTimestampNow, generateId } from '../lib/utils';
import {
  Card,
  DangerBtn,
  InputClass,
  Modal,
  PrimaryBtn,
  SecondaryBtn,
  SelectClass,
  StatusLabel,
  SubNavBar,
} from './ui';

interface WorkflowBuilderProps {
  navItems: Array<{ id: string; label: string; active: boolean; onClick: () => void }>;
  workflows: WorkflowDef[];
  legacyNodes: FlowNode[];
  selectedWorkflowId: string;
  onSelectWorkflow: (id: string) => void;
  onSaveWorkflow: (updated: WorkflowDef, alsoSyncLegacy?: FlowNode[]) => void;
  onCreateWorkflow: (created: WorkflowDef) => void;
  onLogRun: (run: AutomationRun) => void;
  onOpenRunHistory: () => void;
  onToast: (text: string, tone?: 'default' | 'success' | 'warning' | 'danger' | 'info') => void;
  currentUserName: string;
}

interface GraphSnapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

function NodeIcon({ type, className = 'w-4 h-4' }: { type: WorkflowNodeType; className?: string }) {
  switch (type) {
    case 'trigger':
      return <Webhook className={className} />;
    case 'condition':
      return <GitBranch className={className} />;
    case 'approval':
      return <ShieldCheck className={className} />;
    case 'delay':
      return <Clock className={className} />;
    case 'notify':
      return <Bell className={className} />;
    case 'sync':
      return <Database className={className} />;
    default:
      return <Zap className={className} />;
  }
}

function buildEdgePath(from: FlowNode, to: FlowNode, branch?: FlowEdge['branch']): {
  d: string;
  midX: number;
  midY: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
} {
  const fromType = inferNodeType(from);
  const startX = (from.x ?? 40) + NODE_WIDTH;
  let startY = (from.y ?? 140) + NODE_HEIGHT / 2;
  if (fromType === 'condition') {
    if (branch === 'true') startY = (from.y ?? 140) + NODE_HEIGHT * 0.34;
    else if (branch === 'false') startY = (from.y ?? 140) + NODE_HEIGHT * 0.68;
  }
  const endX = to.x ?? 340;
  const endY = (to.y ?? 140) + NODE_HEIGHT / 2;
  const dx = Math.max(56, Math.abs(endX - startX) * 0.5);

  if (endX < startX + 20) {
    // Backward / wrap-around connector curve
    const drop = Math.max(from.y ?? 140, to.y ?? 140) + NODE_HEIGHT + 44;
    const d = `M ${startX} ${startY} C ${startX + 60} ${startY}, ${startX + 60} ${drop}, ${(startX + endX) / 2} ${drop} S ${endX - 60} ${endY}, ${endX} ${endY}`;
    return { d, midX: (startX + endX) / 2, midY: drop - 6, startX, startY, endX, endY };
  }

  const c1x = startX + dx;
  const c2x = endX - dx;
  const d = `M ${startX} ${startY} C ${c1x} ${startY}, ${c2x} ${endY}, ${endX} ${endY}`;
  const midX = (startX + c1x + c2x + endX) / 4;
  const midY = (startY + startY + endY + endY) / 4;
  return { d, midX, midY, startX, startY, endX, endY };
}

export const WorkflowBuilder: React.FC<WorkflowBuilderProps> = ({
  navItems,
  workflows,
  legacyNodes,
  selectedWorkflowId,
  onSelectWorkflow,
  onSaveWorkflow,
  onCreateWorkflow,
  onLogRun,
  onOpenRunHistory,
  onToast,
  currentUserName,
}) => {
  const activeWf = useMemo(
    () => workflows.find(w => w.id === selectedWorkflowId) || workflows[0],
    [workflows, selectedWorkflowId]
  );

  const [nodes, setNodes] = useState<FlowNode[]>([]);
  const [edges, setEdges] = useState<FlowEdge[]>([]);
  const [wfDescription, setWfDescription] = useState('');
  const [version, setVersion] = useState('v1.0');
  const [samplePayload, setSamplePayload] = useState('{}');
  const [isDirty, setIsDirty] = useState(false);

  const [undoStack, setUndoStack] = useState<GraphSnapshot[]>([]);
  const [redoStack, setRedoStack] = useState<GraphSnapshot[]>([]);

  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [connectSource, setConnectSource] = useState<{
    fromId: string;
    branch: FlowEdge['branch'];
  } | null>(null);
  const [newConnTargetId, setNewConnTargetId] = useState<string>('');
  const [newConnBranch, setNewConnBranch] = useState<FlowEdge['branch']>('default');

  const [leftTab, setLeftTab] = useState<'palette' | 'outline'>('palette');
  const [inspectorTab, setInspectorTab] = useState<'config' | 'test' | 'checks' | 'versions'>('config');

  const [zoom, setZoom] = useState<number>(0.92);
  const [snapEnabled, setSnapEnabled] = useState<boolean>(true);
  const [showLeftPane, setShowLeftPane] = useState<boolean>(true);

  const [simResult, setSimResult] = useState<SimulationResult | null>(null);
  const [activeSimNodeId, setActiveSimNodeId] = useState<string | null>(null);
  const [isSimulating, setIsSimulating] = useState<boolean>(false);
  const [revealedSteps, setRevealedSteps] = useState<number>(0);

  const [publishOpen, setPublishOpen] = useState(false);
  const [publishNote, setPublishNote] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [templateWfName, setTemplateWfName] = useState('');
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(WORKFLOW_TEMPLATES[0].id);

  const canvasViewportRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{
    nodeId: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);
  const simTimersRef = useRef<number[]>([]);
  const loadedWfKeyRef = useRef<string>('');

  const clearSimTimers = useCallback(() => {
    simTimersRef.current.forEach(id => window.clearTimeout(id));
    simTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearSimTimers();
  }, [clearSimTimers]);

  // Hydrate draft state whenever switching workflows
  useEffect(() => {
    if (!activeWf) return;
    const key = activeWf.id;
    if (loadedWfKeyRef.current === key) return;
    loadedWfKeyRef.current = key;
    const hydrated = hydrateWorkflow(activeWf, key === workflows[0]?.id ? legacyNodes : undefined);
    setNodes(hydrated.nodes);
    setEdges(hydrated.edges);
    setWfDescription(hydrated.description);
    setVersion(hydrated.version);
    setSamplePayload(hydrated.samplePayload);
    setSelectedNodeId(hydrated.nodes[0]?.id || null);
    setSelectedEdgeId(null);
    setConnectSource(null);
    setUndoStack([]);
    setRedoStack([]);
    setSimResult(null);
    setActiveSimNodeId(null);
    setRevealedSteps(0);
    setIsSimulating(false);
    clearSimTimers();
    setIsDirty(false);
  }, [activeWf, legacyNodes, workflows, clearSimTimers]);

  const pushHistory = useCallback((prevNodes: FlowNode[], prevEdges: FlowEdge[]) => {
    setUndoStack(stack => [
      ...stack.slice(-29),
      {
        nodes: prevNodes.map(n => ({ ...n, config: n.config ? { ...n.config } : undefined })),
        edges: prevEdges.map(e => ({ ...e })),
      },
    ]);
    setRedoStack([]);
  }, []);

  const commitGraph = useCallback(
    (nextNodes: FlowNode[], nextEdges: FlowEdge[], recordUndo = true) => {
      if (recordUndo) {
        pushHistory(nodes, edges);
      }
      setNodes(nextNodes);
      setEdges(nextEdges);
      setIsDirty(true);
    },
    [nodes, edges, pushHistory]
  );

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setUndoStack(s => s.slice(0, -1));
    setRedoStack(s => [...s, { nodes, edges }]);
    setNodes(prev.nodes);
    setEdges(prev.edges);
    setIsDirty(true);
    onToast('Undid last canvas change', 'info');
  }, [undoStack, nodes, edges, onToast]);

  const handleRedo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setRedoStack(s => s.slice(0, -1));
    setUndoStack(s => [...s, { nodes, edges }]);
    setNodes(next.nodes);
    setEdges(next.edges);
    setIsDirty(true);
    onToast('Redid canvas change', 'info');
  }, [redoStack, nodes, edges, onToast]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inEditable =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (e.key === 'Escape') {
        if (connectSource) {
          setConnectSource(null);
          return;
        }
        setSelectedEdgeId(null);
      }
      if (!inEditable && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [connectSource, handleUndo, handleRedo]);

  const issues = useMemo(() => validateWorkflowGraph(nodes, edges), [nodes, edges]);
  const errorCount = issues.filter(i => i.severity === 'error').length;
  const warningCount = issues.filter(i => i.severity === 'warning').length;

  const issuesByNode = useMemo(() => {
    const map = new Map<string, { errors: number; warnings: number }>();
    issues.forEach(i => {
      if (!i.nodeId) return;
      const cur = map.get(i.nodeId) || { errors: 0, warnings: 0 };
      if (i.severity === 'error') cur.errors += 1;
      else cur.warnings += 1;
      map.set(i.nodeId, cur);
    });
    return map;
  }, [issues]);

  const selectedNode = useMemo(
    () => nodes.find(n => n.id === selectedNodeId) || null,
    [nodes, selectedNodeId]
  );
  const selectedEdge = useMemo(
    () => edges.find(e => e.id === selectedEdgeId) || null,
    [edges, selectedEdgeId]
  );

  // Canvas dimensions based on node bounds
  const canvasSize = useMemo(() => {
    const maxX = Math.max(1080, ...nodes.map(n => (n.x ?? 40) + NODE_WIDTH + 140));
    const maxY = Math.max(460, ...nodes.map(n => (n.y ?? 40) + NODE_HEIGHT + 120));
    return { width: maxX, height: maxY };
  }, [nodes]);

  // Pointer dragging for nodes
  const handleNodePointerDown = (e: React.PointerEvent, node: FlowNode) => {
    if ((e.target as HTMLElement).closest('button[data-port="true"]')) return;
    if (connectSource) {
      e.stopPropagation();
      completeConnection(node.id);
      return;
    }
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    dragRef.current = {
      nodeId: node.id,
      startClientX: e.clientX,
      startClientY: e.clientY,
      origX: node.x ?? 40,
      origY: node.y ?? 140,
      moved: false,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) return;
    const dx = (e.clientX - d.startClientX) / zoom;
    const dy = (e.clientY - d.startClientY) / zoom;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      if (!d.moved) {
        pushHistory(nodes, edges);
        d.moved = true;
      }
      const nextX = snapEnabled ? snapCoord(d.origX + dx) : Math.max(16, Math.round(d.origX + dx));
      const nextY = snapEnabled ? snapCoord(d.origY + dy) : Math.max(16, Math.round(d.origY + dy));
      setNodes(prev => prev.map(n => (n.id === d.nodeId ? { ...n, x: nextX, y: nextY } : n)));
      setIsDirty(true);
    }
  };

  const handleCanvasPointerUp = () => {
    dragRef.current = null;
  };

  const completeConnection = (targetId: string) => {
    if (!connectSource) return;
    const { fromId, branch } = connectSource;
    setConnectSource(null);
    if (fromId === targetId) {
      onToast('Cannot connect a node to itself', 'warning');
      return;
    }
    const exists = edges.some(e => e.from === fromId && e.to === targetId && e.branch === branch);
    if (exists) {
      onToast('Connection already exists', 'info');
      return;
    }
    const fromNode = nodes.find(n => n.id === fromId);
    const label =
      branch === 'true'
        ? fromNode?.config?.trueLabel || 'True'
        : branch === 'false'
        ? fromNode?.config?.falseLabel || 'False'
        : branch === 'fallback'
        ? 'Fallback'
        : undefined;
    const created: FlowEdge = {
      id: generateId('edge'),
      from: fromId,
      to: targetId,
      branch: branch || 'default',
      label,
    };
    commitGraph(nodes, [...edges, created]);
    setSelectedEdgeId(created.id);
    onToast('Nodes connected', 'success');
  };

  const addNodeFromPalette = (item: NodePaletteItem) => {
    const id = generateId('n');
    const anchor = selectedNode || nodes[nodes.length - 1];
    const x = anchor ? snapCoord((anchor.x ?? 40) + 300) : 60;
    const y = anchor ? snapCoord((anchor.y ?? 140) + (nodes.length % 2 === 0 ? 0 : 80)) : 140;
    const newNode: FlowNode = {
      id,
      stage: item.stage,
      nodeType: item.nodeType,
      title: item.label,
      subtitle: item.defaultSubtitle,
      accent: item.accent,
      description: item.description,
      retryStrategy: item.defaultRetry,
      timeoutSec: item.defaultTimeout,
      x,
      y,
      enabled: true,
      config: { ...item.defaultConfig },
    };
    const nextEdges = [...edges];
    if (anchor && item.nodeType !== 'trigger') {
      const anchorType = inferNodeType(anchor);
      if (anchorType === 'condition') {
        const hasTrue = edges.some(e => e.from === anchor.id && e.branch === 'true');
        const branch: FlowEdge['branch'] = hasTrue ? 'false' : 'true';
        nextEdges.push({
          id: generateId('edge'),
          from: anchor.id,
          to: id,
          branch,
          label: branch === 'true' ? anchor.config?.trueLabel || 'True' : anchor.config?.falseLabel || 'False',
        });
      } else {
        nextEdges.push({
          id: generateId('edge'),
          from: anchor.id,
          to: id,
          branch: 'default',
        });
      }
    }
    commitGraph([...nodes, newNode], nextEdges);
    setSelectedNodeId(id);
    setSelectedEdgeId(null);
    setInspectorTab('config');
    onToast(`Added ${item.label} node`, 'success');
  };

  const updateSelectedNode = (patch: Partial<FlowNode>) => {
    if (!selectedNode) return;
    setNodes(prev => prev.map(n => (n.id === selectedNode.id ? { ...n, ...patch } : n)));
    setIsDirty(true);
  };

  const updateSelectedConfig = (patch: Partial<NonNullable<FlowNode['config']>>) => {
    if (!selectedNode) return;
    const nextConfig = { ...(selectedNode.config || {}), ...patch };
    setNodes(prev =>
      prev.map(n => (n.id === selectedNode.id ? { ...n, config: nextConfig } : n))
    );
    // Keep branch edge labels synchronized when editing condition trueLabel/falseLabel
    if (patch.trueLabel !== undefined || patch.falseLabel !== undefined) {
      setEdges(prev =>
        prev.map(e => {
          if (e.from !== selectedNode.id) return e;
          if (e.branch === 'true' && patch.trueLabel !== undefined) {
            return { ...e, label: patch.trueLabel || 'True' };
          }
          if (e.branch === 'false' && patch.falseLabel !== undefined) {
            return { ...e, label: patch.falseLabel || 'False' };
          }
          return e;
        })
      );
    }
    setIsDirty(true);
  };

  const duplicateSelectedNode = () => {
    if (!selectedNode) return;
    const copy: FlowNode = {
      ...selectedNode,
      id: generateId('n'),
      title: `${selectedNode.title} (Copy)`,
      x: snapCoord((selectedNode.x ?? 40) + 40),
      y: snapCoord((selectedNode.y ?? 140) + 140),
      config: selectedNode.config ? { ...selectedNode.config } : undefined,
    };
    commitGraph([...nodes, copy], edges);
    setSelectedNodeId(copy.id);
    onToast(`Duplicated "${selectedNode.title}"`, 'info');
  };

  const deleteSelectedNode = () => {
    if (!selectedNode) return;
    if (nodes.length <= 1) {
      onToast('A workflow must keep at least one node', 'warning');
      return;
    }
    const nextNodes = nodes.filter(n => n.id !== selectedNode.id);
    const nextEdges = edges.filter(e => e.from !== selectedNode.id && e.to !== selectedNode.id);
    commitGraph(nextNodes, nextEdges);
    setSelectedNodeId(nextNodes[0]?.id || null);
    onToast(`Removed "${selectedNode.title}"`, 'warning');
  };

  const handleAutoLayout = () => {
    const laidOut = autoLayoutGraph(nodes, edges);
    commitGraph(laidOut, edges);
    onToast('Auto-aligned workflow layout', 'info');
  };

  const handleFitView = () => {
    const vp = canvasViewportRef.current;
    if (!vp) return;
    const fitX = (vp.clientWidth - 24) / canvasSize.width;
    const fitY = (vp.clientHeight - 24) / canvasSize.height;
    const next = Math.max(0.55, Math.min(1.1, Number(Math.min(fitX, fitY).toFixed(2))));
    setZoom(next);
  };

  const handleSaveDraft = () => {
    if (!activeWf) return;
    const updated: WorkflowDef = {
      ...activeWf,
      description: wfDescription,
      version,
      nodes,
      edges,
      samplePayload,
      updatedAt: formatTimestampNow(),
      hasUnpublishedChanges: true,
    };
    onSaveWorkflow(updated, activeWf.id === workflows[0]?.id ? nodes : undefined);
    setIsDirty(false);
    onToast(`Saved draft of "${activeWf.name}" (${version})`, 'success');
  };

  const handleConfirmPublish = () => {
    if (!activeWf) return;
    if (errorCount > 0) {
      setPublishOpen(false);
      setInspectorTab('checks');
      onToast(`Resolve ${errorCount} validation error(s) before publishing`, 'danger');
      return;
    }
    const nextVer = bumpMinorVersion(version);
    const snapshot: WorkflowVersion = {
      id: generateId('ver'),
      version: nextVer,
      publishedAt: formatTimestampNow(),
      publishedBy: currentUserName,
      note: publishNote.trim() || `Published ${nextVer} with ${nodes.length} nodes`,
      nodes: nodes.map(n => ({ ...n, config: n.config ? { ...n.config } : undefined })),
      edges: edges.map(e => ({ ...e })),
    };
    const updated: WorkflowDef = {
      ...activeWf,
      description: wfDescription,
      version: nextVer,
      status: 'Active',
      nodes,
      edges,
      samplePayload,
      updatedAt: snapshot.publishedAt,
      hasUnpublishedChanges: false,
      versions: [snapshot, ...(activeWf.versions || [])].slice(0, 15),
    };
    setVersion(nextVer);
    setIsDirty(false);
    setPublishNote('');
    setPublishOpen(false);
    onSaveWorkflow(updated, activeWf.id === workflows[0]?.id ? nodes : undefined);
    onToast(`Published "${activeWf.name}" ${nextVer}`, 'success');
  };

  const handleRestoreVersion = (ver: WorkflowVersion) => {
    commitGraph(
      ver.nodes.map(n => ({ ...n, config: n.config ? { ...n.config } : undefined })),
      ver.edges.map(e => ({ ...e }))
    );
    setSelectedNodeId(ver.nodes[0]?.id || null);
    setSelectedEdgeId(null);
    onToast(`Loaded ${ver.version} into draft canvas (save or publish to commit)`, 'info');
  };

  const handleRunSimulation = () => {
    if (!activeWf) return;
    clearSimTimers();
    let parsed: unknown;
    try {
      parsed = JSON.parse(samplePayload);
    } catch {
      setInspectorTab('test');
      onToast('Sample JSON payload is invalid — fix syntax before running', 'danger');
      return;
    }
    setInspectorTab('test');
    const result = simulateWorkflowRun(nodes, edges, parsed);
    setSimResult(result);
    setIsSimulating(true);
    setRevealedSteps(0);
    setActiveSimNodeId(result.steps[0]?.nodeId || null);

    result.steps.forEach((step, idx) => {
      const t = window.setTimeout(() => {
        setActiveSimNodeId(step.nodeId);
        setRevealedSteps(idx + 1);
      }, 260 * (idx + 1));
      simTimersRef.current.push(t);
    });

    const endTimer = window.setTimeout(() => {
      setIsSimulating(false);
      setActiveSimNodeId(null);
      const runEntry: AutomationRun = {
        id: generateId('RUN').toUpperCase().slice(0, 10),
        workflow: activeWf.name,
        trigger: 'Sandbox · Payload Sim',
        startedAt: formatTimestampNow(),
        duration: `${(result.totalDurationMs / 1000).toFixed(2)}s`,
        status: result.overallStatus,
        errorMessage: result.errorMessage,
      };
      onLogRun(runEntry);
      onToast(
        `Simulation finished — ${result.steps.length} step(s) traced in ${(result.totalDurationMs / 1000).toFixed(2)}s`,
        result.overallStatus === 'Completed' ? 'success' : 'danger'
      );
    }, 260 * (result.steps.length + 1));
    simTimersRef.current.push(endTimer);
  };

  const handleExportJson = () => {
    if (!activeWf) return;
    const payload = JSON.stringify(
      {
        name: activeWf.name,
        version,
        description: wfDescription,
        exportedAt: new Date().toISOString(),
        samplePayload,
        nodes,
        edges,
      },
      null,
      2
    );
    const slug = activeWf.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
    downloadTextFile(`${slug}-${version}.json`, payload, 'application/json');
    onToast(`Exported ${slug}-${version}.json`, 'success');
  };

  const handleApplyImport = () => {
    const res = validateImportedWorkflowJson(importText);
    if (!res.ok) {
      setImportError(res.error);
      return;
    }
    setImportError(null);
    commitGraph(res.data.nodes, res.data.edges);
    if (res.data.description) setWfDescription(res.data.description);
    if (res.data.samplePayload) setSamplePayload(res.data.samplePayload);
    setSelectedNodeId(res.data.nodes[0]?.id || null);
    setImportOpen(false);
    setImportText('');
    onToast(`Imported ${res.data.nodes.length} nodes and ${res.data.edges.length} connections`, 'success');
  };

  const handleCreateFromTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    const tpl: WorkflowTemplateDef =
      WORKFLOW_TEMPLATES.find(t => t.id === selectedTemplateId) || WORKFLOW_TEMPLATES[0];
    const wfId = generateId('wf');
    const graph = cloneTemplateGraph(tpl, wfId);
    const name = templateWfName.trim() || `${tpl.name} (Draft)`;
    const created: WorkflowDef = {
      id: wfId,
      name,
      description: tpl.description,
      trigger: tpl.triggerLabel,
      owner: currentUserName,
      runs30d: 0,
      successRate: '—',
      status: 'Draft',
      lastRun: 'Never',
      version: 'v1.0',
      updatedAt: formatTimestampNow(),
      hasUnpublishedChanges: true,
      samplePayload: tpl.samplePayload,
      nodes: graph.nodes,
      edges: graph.edges,
      versions: [],
    };
    loadedWfKeyRef.current = '';
    onCreateWorkflow(created);
    setTemplatesOpen(false);
    setTemplateWfName('');
    onToast(`Created "${name}" from ${tpl.name}`, 'success');
  };

  const applyPayloadPreset = (mode: 'high' | 'low' | 'default') => {
    if (!activeWf) return;
    if (mode === 'default') {
      const hydrated = hydrateWorkflow(activeWf);
      setSamplePayload(hydrated.samplePayload);
      return;
    }
    if (activeWf.id === 'wf-1') {
      setSamplePayload(
        JSON.stringify(
          {
            event: 'vendor.created',
            vendor: { name: mode === 'high' ? 'Offshore Holdings LLC' : 'Acme Office Supply', country: 'US' },
            contractValue: mode === 'high' ? 125000 : 4200,
            riskScore: mode === 'high' ? 84 : 28,
            costCenter: 'CC-4210',
          },
          null,
          2
        )
      );
    } else if (activeWf.id === 'wf-2') {
      setSamplePayload(
        JSON.stringify(
          {
            event: 'po.draft_submitted',
            poNumber: mode === 'high' ? 'PO-9102' : 'PO-9103',
            amount: mode === 'high' ? 68000 : 9500,
            currency: 'USD',
            department: 'Operations',
          },
          null,
          2
        )
      );
    } else {
      setSamplePayload(
        JSON.stringify(
          {
            event: 'workflow.triggered',
            amount: mode === 'high' ? 50000 : 4500,
            riskScore: mode === 'high' ? 85 : 22,
            discrepancyCount: mode === 'high' ? 4 : 0,
            errorCount: mode === 'high' ? 14 : 1,
          },
          null,
          2
        )
      );
    }
  };

  const jsonSyntaxError = useMemo(() => {
    try {
      JSON.parse(samplePayload);
      return null;
    } catch {
      return 'Invalid JSON syntax';
    }
  }, [samplePayload]);

  const paletteGroups = useMemo(() => {
    const order: NodePaletteItem['category'][] = [
      'Triggers',
      'Logic & Flow',
      'Actions & Gates',
      'Outputs',
    ];
    return order.map(cat => ({
      category: cat,
      items: NODE_PALETTE.filter(p => p.category === cat),
    }));
  }, []);

  if (!activeWf) return null;

  const versions = activeWf.versions || [];
  const takenEdgeSet = new Set(simResult && revealedSteps > 0 ? simResult.takenEdgeIds : []);
  const outgoingEdges = selectedNode ? edges.filter(e => e.from === selectedNode.id) : [];

  return (
    <div className="flex flex-col gap-4">
      <SubNavBar items={navItems} hint={`WORK-02 · Workflow Studio · ${version}`} />

      {/* Top Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[var(--ph-border)]">
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
            <label htmlFor="wb-wf-switcher" className="sr-only">
              Select workflow
            </label>
            <select
              id="wb-wf-switcher"
              value={activeWf.id}
              onChange={e => onSelectWorkflow(e.target.value)}
              className={`${SelectClass} max-w-[290px] truncate`}
            >
              {workflows.map(w => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setTemplatesOpen(true)}
              className={`${SecondaryBtn} px-3 py-1.5 text-[12px]`}
              title="New workflow from template"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
          </div>

          <div className="flex items-center gap-2 text-[12px] text-[var(--ph-text-secondary)]">
            <StatusLabel status={activeWf.status} />
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{version}</span>
            <span aria-hidden="true">·</span>
            <span className={isDirty ? 'text-[var(--ph-warning)] font-medium' : 'text-[var(--ph-text-muted)]'}>
              {isDirty ? 'Unsaved draft' : 'Synced'}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleUndo}
            disabled={undoStack.length === 0}
            className={`${SecondaryBtn} px-2.5 py-1.5 disabled:opacity-40`}
            aria-label="Undo last change"
            title="Undo (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={handleRedo}
            disabled={redoStack.length === 0}
            className={`${SecondaryBtn} px-2.5 py-1.5 disabled:opacity-40`}
            aria-label="Redo change"
            title="Redo (Ctrl+Shift+Z)"
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <span className="w-px h-5 bg-[var(--ph-border)] mx-1 hidden sm:inline-block" aria-hidden="true" />

          <button
            type="button"
            onClick={() => {
              setImportError(null);
              setImportOpen(true);
            }}
            className={`${SecondaryBtn} px-3 py-1.5 text-[12px]`}
          >
            <Upload className="w-3.5 h-3.5" /> Import
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className={`${SecondaryBtn} px-3 py-1.5 text-[12px]`}
          >
            <Download className="w-3.5 h-3.5" /> Export
          </button>
          <button
            type="button"
            onClick={handleRunSimulation}
            disabled={isSimulating}
            className={`${SecondaryBtn} px-3 py-1.5 text-[12px]`}
          >
            <Play className="w-3.5 h-3.5" /> {isSimulating ? 'Running…' : 'Test Run'}
          </button>
          <button
            type="button"
            onClick={handleSaveDraft}
            className={`${SecondaryBtn} px-3 py-1.5 text-[12px]`}
          >
            <Save className="w-3.5 h-3.5" /> Save Draft
          </button>
          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className={`${PrimaryBtn} px-3.5 py-1.5 text-[12px]`}
          >
            <Rocket className="w-3.5 h-3.5" /> Publish
          </button>
        </div>
      </div>

      {/* Main 3-Pane Commercial Studio */}
      <div
        className={`grid grid-cols-1 gap-4 items-stretch ${
          showLeftPane ? 'xl:grid-cols-[240px_1fr_344px]' : 'xl:grid-cols-[1fr_344px]'
        }`}
      >
        {/* Left Pane: Node Library & Outline */}
        {showLeftPane && (
          <Card className="flex flex-col overflow-hidden min-h-[540px] max-h-[680px]">
            <div className="p-2 border-b border-[var(--ph-border)] flex items-center gap-1 bg-[var(--ph-surface-secondary)]">
              <button
                type="button"
                onClick={() => setLeftTab('palette')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                  leftTab === 'palette'
                    ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs'
                    : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" /> Add Nodes
              </button>
              <button
                type="button"
                onClick={() => setLeftTab('outline')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2 py-1.5 rounded-md text-[12px] font-medium transition-colors whitespace-nowrap ${
                  leftTab === 'outline'
                    ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs'
                    : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
                }`}
              >
                <ListTree className="w-3.5 h-3.5" /> Outline ({nodes.length})
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 flex flex-col gap-4">
              {leftTab === 'palette' ? (
                paletteGroups.map(group => (
                  <div key={group.category}>
                    <div className="text-[11px] font-semibold text-[var(--ph-text-muted)] mb-2 px-1">
                      {group.category}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {group.items.map(item => {
                        const meta = NODE_TYPE_META[item.nodeType];
                        return (
                          <button
                            key={item.nodeType}
                            type="button"
                            onClick={() => addNodeFromPalette(item)}
                            className="w-full text-left p-2.5 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface)] hover:border-[var(--ph-brand)] hover:bg-[var(--ph-surface-secondary)] transition-colors flex items-center gap-2.5 group"
                          >
                            <span
                              className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 ${meta.badgeBg} ${meta.badgeText}`}
                            >
                              <NodeIcon type={item.nodeType} className="w-3.5 h-3.5" />
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="text-[12.5px] font-medium text-[var(--ph-text-primary)] truncate">
                                {item.label}
                              </div>
                              <div className="text-[11px] text-[var(--ph-text-muted)] truncate">
                                {item.defaultSubtitle}
                              </div>
                            </div>
                            <Plus className="w-3.5 h-3.5 text-[var(--ph-text-muted)] opacity-0 group-hover:opacity-100 shrink-0 transition-opacity" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              ) : (
                <div className="flex flex-col gap-1">
                  {nodes.map((n, idx) => {
                    const nt = inferNodeType(n);
                    const meta = NODE_TYPE_META[nt];
                    const nIssues = issuesByNode.get(n.id);
                    const active = n.id === selectedNodeId;
                    return (
                      <button
                        key={n.id}
                        type="button"
                        onClick={() => {
                          setSelectedNodeId(n.id);
                          setSelectedEdgeId(null);
                          setInspectorTab('config');
                        }}
                        className={`w-full text-left px-2.5 py-2 rounded-lg border transition-colors flex items-center gap-2 ${
                          active
                            ? 'border-[var(--ph-brand)] bg-[var(--ph-selected-bg)]'
                            : 'border-transparent hover:bg-[var(--ph-surface-secondary)]'
                        }`}
                      >
                        <span className="font-mono text-[11px] text-[var(--ph-text-muted)] tabular-nums w-4">
                          {idx + 1}.
                        </span>
                        <span className={`${meta.badgeText} shrink-0`}>
                          <NodeIcon type={nt} className="w-3.5 h-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className={`text-[12.5px] font-medium truncate ${n.enabled === false ? 'line-through opacity-60' : ''}`}>
                            {n.title || 'Untitled node'}
                          </div>
                          <div className="text-[11px] text-[var(--ph-text-muted)] truncate">{meta.label}</div>
                        </div>
                        {nIssues?.errors ? (
                          <AlertCircle className="w-3.5 h-3.5 text-[var(--ph-error)] shrink-0" />
                        ) : nIssues?.warnings ? (
                          <AlertTriangle className="w-3.5 h-3.5 text-[var(--ph-warning)] shrink-0" />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </Card>
        )}

        {/* Center Pane: Interactive SVG DAG Canvas */}
        <Card className="flex flex-col overflow-hidden min-h-[540px] max-h-[680px] relative">
          {connectSource && (
            <div className="px-4 py-2 bg-[var(--ph-selected-bg)] border-b border-[var(--ph-brand)] flex items-center justify-between text-[12px] text-[var(--ph-brand)] font-medium z-20">
              <span className="flex items-center gap-2">
                <Link2 className="w-3.5 h-3.5" />
                Select a target node to connect{' '}
                {connectSource.branch && connectSource.branch !== 'default'
                  ? `(${connectSource.branch.toUpperCase()} branch)`
                  : 'output'}{' '}
                — or press Esc to cancel
              </span>
              <button
                type="button"
                onClick={() => setConnectSource(null)}
                className="underline hover:opacity-80"
              >
                Cancel
              </button>
            </div>
          )}

          {/* Selected Edge Mini Bar */}
          {selectedEdge && !connectSource && (
            <div className="px-4 py-2 bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-2 text-[12px] z-20">
              <div className="flex items-center gap-2">
                <span className="font-medium text-[var(--ph-text-primary)]">Connection:</span>
                <select
                  aria-label="Connection branch type"
                  value={selectedEdge.branch || 'default'}
                  onChange={e => {
                    const nextBranch = e.target.value as FlowEdge['branch'];
                    commitGraph(
                      nodes,
                      edges.map(edge =>
                        edge.id === selectedEdge.id
                          ? {
                              ...edge,
                              branch: nextBranch,
                              label:
                                nextBranch === 'true'
                                  ? 'True'
                                  : nextBranch === 'false'
                                  ? 'False'
                                  : nextBranch === 'fallback'
                                  ? 'Fallback'
                                  : undefined,
                            }
                          : edge
                      )
                    );
                  }}
                  className={`${SelectClass} py-1 px-2 text-[12px]`}
                >
                  <option value="default">Default path</option>
                  <option value="true">True branch</option>
                  <option value="false">False branch</option>
                  <option value="fallback">Fallback / Error</option>
                </select>
                <input
                  aria-label="Connection label"
                  value={selectedEdge.label || ''}
                  onChange={e => {
                    const val = e.target.value;
                    setEdges(prev =>
                      prev.map(edge => (edge.id === selectedEdge.id ? { ...edge, label: val } : edge))
                    );
                    setIsDirty(true);
                  }}
                  placeholder="Optional label"
                  className="rounded-md border border-[var(--ph-border)] bg-[var(--ph-surface)] px-2 py-1 text-[12px] w-32"
                />
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    commitGraph(
                      nodes,
                      edges.filter(edge => edge.id !== selectedEdge.id)
                    );
                    setSelectedEdgeId(null);
                    onToast('Removed connection', 'warning');
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[12px] font-medium text-[var(--ph-error)] hover:bg-[var(--ph-error-bg)]"
                >
                  <Unlink className="w-3.5 h-3.5" /> Remove Link
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedEdgeId(null)}
                  className="p-1 text-[var(--ph-text-muted)] hover:text-[var(--ph-text-primary)]"
                  aria-label="Close connection editor"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Scrollable Zoomable Dot-Grid Surface */}
          <div
            ref={canvasViewportRef}
            className="flex-1 overflow-auto dot-canvas relative select-none"
            onPointerMove={handleCanvasPointerMove}
            onPointerUp={handleCanvasPointerUp}
            onPointerLeave={handleCanvasPointerUp}
            onClick={() => {
              setSelectedEdgeId(null);
              if (connectSource) setConnectSource(null);
            }}
          >
            <div
              style={{
                width: `${canvasSize.width * zoom}px`,
                height: `${canvasSize.height * zoom}px`,
                position: 'relative',
              }}
            >
              <div
                style={{
                  width: `${canvasSize.width}px`,
                  height: `${canvasSize.height}px`,
                  transform: `scale(${zoom})`,
                  transformOrigin: '0 0',
                  position: 'relative',
                }}
              >
                {/* SVG Connector Layer */}
                <svg
                  width={canvasSize.width}
                  height={canvasSize.height}
                  className="absolute inset-0 pointer-events-none"
                  aria-hidden="true"
                >
                  <defs>
                    <marker
                      id="wf-arrow-default"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--ph-border-strong)" />
                    </marker>
                    <marker
                      id="wf-arrow-active"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--ph-brand)" />
                    </marker>
                    <marker
                      id="wf-arrow-true"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--ph-success)" />
                    </marker>
                    <marker
                      id="wf-arrow-false"
                      viewBox="0 0 10 10"
                      refX="8"
                      refY="5"
                      markerWidth="6"
                      markerHeight="6"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 1.5 L 8 5 L 0 8.5 z" fill="var(--ph-warning)" />
                    </marker>
                  </defs>

                  {edges.map(edge => {
                    const from = nodes.find(n => n.id === edge.from);
                    const to = nodes.find(n => n.id === edge.to);
                    if (!from || !to) return null;
                    const geo = buildEdgePath(from, to, edge.branch);
                    const isSelected = edge.id === selectedEdgeId;
                    const isTaken = takenEdgeSet.has(edge.id);
                    const dimForSim = simResult && revealedSteps > 0 && !isTaken;

                    const stroke =
                      isSelected || isTaken
                        ? 'var(--ph-brand)'
                        : edge.branch === 'true'
                        ? 'var(--ph-success)'
                        : edge.branch === 'false'
                        ? 'var(--ph-warning)'
                        : 'var(--ph-border-strong)';

                    const marker =
                      isSelected || isTaken
                        ? 'url(#wf-arrow-active)'
                        : edge.branch === 'true'
                        ? 'url(#wf-arrow-true)'
                        : edge.branch === 'false'
                        ? 'url(#wf-arrow-false)'
                        : 'url(#wf-arrow-default)';

                    return (
                      <g key={edge.id} style={{ opacity: dimForSim ? 0.28 : 1 }}>
                        {/* Clickable wide hit target */}
                        <path
                          d={geo.d}
                          fill="none"
                          stroke="transparent"
                          strokeWidth={16}
                          className="pointer-events-auto cursor-pointer"
                          onClick={ev => {
                            ev.stopPropagation();
                            setSelectedEdgeId(edge.id);
                          }}
                        />
                        <path
                          d={geo.d}
                          fill="none"
                          stroke={stroke}
                          strokeWidth={isSelected || isTaken ? 2.6 : 1.8}
                          strokeDasharray={edge.branch === 'fallback' ? '6 4' : undefined}
                          markerEnd={marker}
                        />
                      </g>
                    );
                  })}
                </svg>

                {/* Edge Labels Layer */}
                {edges.map(edge => {
                  const from = nodes.find(n => n.id === edge.from);
                  const to = nodes.find(n => n.id === edge.to);
                  if (!from || !to || !edge.label) return null;
                  const geo = buildEdgePath(from, to, edge.branch);
                  const isTaken = takenEdgeSet.has(edge.id);
                  const dimForSim = simResult && revealedSteps > 0 && !isTaken;
                  return (
                    <button
                      key={`lbl-${edge.id}`}
                      type="button"
                      onClick={ev => {
                        ev.stopPropagation();
                        setSelectedEdgeId(edge.id);
                      }}
                      style={{
                        left: `${geo.midX}px`,
                        top: `${geo.midY}px`,
                        transform: 'translate(-50%, -50%)',
                        opacity: dimForSim ? 0.35 : 1,
                      }}
                      className={`absolute px-2 py-0.5 rounded-md border text-[10.5px] font-medium whitespace-nowrap transition-colors ${
                        edge.id === selectedEdgeId
                          ? 'bg-[var(--ph-brand)] text-[var(--ph-brand-contrast)] border-[var(--ph-brand)]'
                          : edge.branch === 'true'
                          ? 'bg-[var(--ph-surface)] text-[var(--ph-success)] border-[var(--ph-border)]'
                          : edge.branch === 'false'
                          ? 'bg-[var(--ph-surface)] text-[var(--ph-warning)] border-[var(--ph-border)]'
                          : 'bg-[var(--ph-surface)] text-[var(--ph-text-secondary)] border-[var(--ph-border)]'
                      }`}
                    >
                      {edge.label}
                    </button>
                  );
                })}

                {/* Node Cards Layer */}
                {nodes.map(node => {
                  const nt = inferNodeType(node);
                  const meta = NODE_TYPE_META[nt];
                  const isSelected = node.id === selectedNodeId;
                  const nIssues = issuesByNode.get(node.id);
                  const isSimActive = activeSimNodeId === node.id;
                  const simStatus =
                    simResult && revealedSteps > 0 ? simResult.nodeStatuses[node.id] : undefined;
                  const stepInfo = simResult?.steps
                    .slice(0, revealedSteps)
                    .find(s => s.nodeId === node.id);

                  return (
                    <div
                      key={node.id}
                      role="button"
                      tabIndex={0}
                      onPointerDown={e => handleNodePointerDown(e, node)}
                      onClick={e => {
                        e.stopPropagation();
                        if (!connectSource) {
                          setSelectedNodeId(node.id);
                          setSelectedEdgeId(null);
                        }
                      }}
                      onKeyDown={e => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          if (connectSource) completeConnection(node.id);
                          else {
                            setSelectedNodeId(node.id);
                            setSelectedEdgeId(null);
                          }
                        }
                      }}
                      style={{
                        left: `${node.x ?? 40}px`,
                        top: `${node.y ?? 140}px`,
                        width: `${NODE_WIDTH}px`,
                        minHeight: `${NODE_HEIGHT}px`,
                      }}
                      className={`absolute rounded-xl bg-[var(--ph-surface)] border transition-shadow cursor-grab active:cursor-grabbing outline-none ${
                        isSimActive
                          ? 'border-[var(--ph-brand)] ring-2 ring-[var(--ph-brand)]/40 shadow-lg'
                          : isSelected
                          ? 'border-[var(--ph-brand)] ring-2 ring-[var(--ph-focus-ring)]/25 shadow-md'
                          : connectSource && connectSource.fromId !== node.id
                          ? 'border-dashed border-[var(--ph-brand)] hover:ring-2 hover:ring-[var(--ph-brand)]/30'
                          : nIssues?.errors
                          ? 'border-[var(--ph-error)]'
                          : 'border-[var(--ph-border)] hover:border-[var(--ph-border-strong)] shadow-[var(--shadow-subtle)]'
                      } ${node.enabled === false ? 'opacity-60' : ''} ${
                        simResult && revealedSteps > 0 && simStatus === 'skipped' && !isSimActive
                          ? 'opacity-50'
                          : ''
                      }`}
                    >
                      {/* Top Color Strip */}
                      <div className={`h-1.5 rounded-t-[11px] ${meta.barClass}`} />

                      {/* Input Port */}
                      {nt !== 'trigger' && (
                        <span
                          aria-hidden="true"
                          className="w-2.5 h-2.5 rounded-full bg-[var(--ph-surface)] border-2 border-[var(--ph-border-strong)] absolute -left-1.5 top-1/2 -translate-y-1/2"
                        />
                      )}

                      <div className="p-3.5 flex flex-col gap-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[var(--ph-text-muted)]">
                            <span className={meta.badgeText}>
                              <NodeIcon type={nt} className="w-3.5 h-3.5" />
                            </span>
                            {meta.label}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {nIssues?.errors ? (
                              <span
                                title={`${nIssues.errors} validation error(s)`}
                                className="text-[var(--ph-error)]"
                              >
                                <AlertCircle className="w-3.5 h-3.5" />
                              </span>
                            ) : nIssues?.warnings ? (
                              <span
                                title={`${nIssues.warnings} warning(s)`}
                                className="text-[var(--ph-warning)]"
                              >
                                <AlertTriangle className="w-3.5 h-3.5" />
                              </span>
                            ) : null}
                            <span className="font-mono text-[10.5px] text-[var(--ph-text-muted)] tabular-nums">
                              {node.timeoutSec}s
                            </span>
                          </div>
                        </div>

                        <div className="text-[13.5px] font-semibold text-[var(--ph-text-primary)] leading-snug truncate">
                          {node.title || 'Untitled node'}
                        </div>
                        <div className="text-[11.5px] text-[var(--ph-text-secondary)] truncate">
                          {nt === 'condition' && node.config?.conditionField
                            ? `${node.config.conditionField} ${node.config.conditionOp || '=='} ${node.config.conditionValue ?? ''}`
                            : node.subtitle}
                        </div>

                        {stepInfo && (
                          <div className="pt-1.5 mt-0.5 border-t border-[var(--ph-border)] flex items-center justify-between text-[11px]">
                            <span
                              className={
                                stepInfo.status === 'passed'
                                  ? 'text-[var(--ph-success)] font-medium'
                                  : stepInfo.status === 'failed'
                                  ? 'text-[var(--ph-error)] font-medium'
                                  : 'text-[var(--ph-text-muted)]'
                              }
                            >
                              {stepInfo.status === 'passed'
                                ? 'Passed'
                                : stepInfo.status === 'failed'
                                ? 'Failed'
                                : 'Skipped'}
                            </span>
                            <span className="font-mono tabular-nums text-[var(--ph-text-muted)]">
                              {stepInfo.durationMs}ms
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Output Port Buttons (supports real interactive wiring) */}
                      {nt === 'condition' ? (
                        <>
                          <button
                            type="button"
                            data-port="true"
                            onClick={e => {
                              e.stopPropagation();
                              setConnectSource({ fromId: node.id, branch: 'true' });
                            }}
                            title={`Connect ${node.config?.trueLabel || 'True'} branch`}
                            aria-label={`Connect true branch from ${node.title}`}
                            className="w-4 h-4 rounded-full bg-[var(--ph-success)] text-white border-2 border-[var(--ph-surface)] absolute -right-2 top-[34%] -translate-y-1/2 flex items-center justify-center hover:scale-110 transition-transform"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            data-port="true"
                            onClick={e => {
                              e.stopPropagation();
                              setConnectSource({ fromId: node.id, branch: 'false' });
                            }}
                            title={`Connect ${node.config?.falseLabel || 'False'} branch`}
                            aria-label={`Connect false branch from ${node.title}`}
                            className="w-4 h-4 rounded-full bg-[var(--ph-warning)] text-white border-2 border-[var(--ph-surface)] absolute -right-2 top-[68%] -translate-y-1/2 flex items-center justify-center hover:scale-110 transition-transform"
                          >
                            <Plus className="w-2.5 h-2.5" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          data-port="true"
                          onClick={e => {
                            e.stopPropagation();
                            setConnectSource({ fromId: node.id, branch: 'default' });
                          }}
                          title="Connect to another node"
                          aria-label={`Connect output from ${node.title}`}
                          className="w-4 h-4 rounded-full bg-[var(--ph-brand)] text-[var(--ph-brand-contrast)] border-2 border-[var(--ph-surface)] absolute -right-2 top-1/2 -translate-y-1/2 flex items-center justify-center hover:scale-110 transition-transform"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Canvas Controls Footer */}
          <div className="px-3.5 py-2.5 border-t border-[var(--ph-border)] bg-[var(--ph-surface)] flex flex-wrap items-center justify-between gap-2 text-[12px]">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowLeftPane(v => !v)}
                className="px-2 py-1 rounded-md border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)] text-[var(--ph-text-secondary)] whitespace-nowrap"
              >
                {showLeftPane ? 'Hide Palette' : 'Show Palette'}
              </button>
              <button
                type="button"
                onClick={() => setZoom(z => Math.max(0.55, Number((z - 0.1).toFixed(2))))}
                className="p-1.5 rounded-md border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)]"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-2 py-1 rounded-md border border-[var(--ph-border)] font-mono text-[11.5px] tabular-nums hover:bg-[var(--ph-surface-secondary)]"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom(z => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
                className="p-1.5 rounded-md border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)]"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleFitView}
                className="p-1.5 rounded-md border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)]"
                aria-label="Fit view"
                title="Fit canvas to viewport"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleAutoLayout}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[var(--ph-border)] hover:bg-[var(--ph-surface-secondary)] whitespace-nowrap"
              >
                <LayoutGrid className="w-3.5 h-3.5" /> Auto Layout
              </button>
              <button
                type="button"
                onClick={() => setSnapEnabled(s => !s)}
                className={`px-2 py-1 rounded-md border whitespace-nowrap ${
                  snapEnabled
                    ? 'border-[var(--ph-brand)] bg-[var(--ph-selected-bg)] text-[var(--ph-brand)] font-medium'
                    : 'border-[var(--ph-border)] text-[var(--ph-text-secondary)]'
                }`}
              >
                Snap Grid
              </button>
            </div>

            <div className="flex items-center gap-3 text-[11.5px] text-[var(--ph-text-muted)] font-mono tabular-nums">
              <span>{nodes.length} nodes</span>
              <span aria-hidden="true">·</span>
              <span>{edges.length} links</span>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setInspectorTab('checks')}
                className={
                  errorCount > 0
                    ? 'text-[var(--ph-error)] font-medium hover:underline'
                    : warningCount > 0
                    ? 'text-[var(--ph-warning)] font-medium hover:underline'
                    : 'text-[var(--ph-success)] font-medium hover:underline'
                }
              >
                {errorCount > 0
                  ? `${errorCount} error(s)`
                  : warningCount > 0
                  ? `${warningCount} warning(s)`
                  : 'Checks passed'}
              </button>
            </div>
          </div>
        </Card>

        {/* Right Pane: Tabbed Contextual Inspector */}
        <Card className="flex flex-col overflow-hidden min-h-[540px] max-h-[680px]">
          <div className="p-2 border-b border-[var(--ph-border)] grid grid-cols-4 gap-1 bg-[var(--ph-surface-secondary)]">
            {[
              { id: 'config', label: 'Config', icon: Settings2 },
              { id: 'test', label: 'Test', icon: Play },
              {
                id: 'checks',
                label: errorCount > 0 ? `Checks (${errorCount})` : 'Checks',
                icon: AlertTriangle,
              },
              { id: 'versions', label: 'Versions', icon: History },
            ].map(tab => {
              const Icon = tab.icon;
              const active = inspectorTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setInspectorTab(tab.id as typeof inspectorTab)}
                  className={`inline-flex items-center justify-center gap-1 px-1.5 py-1.5 rounded-md text-[11.5px] font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs'
                      : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            {/* CONFIG TAB */}
            {inspectorTab === 'config' &&
              (selectedNode ? (
                (() => {
                  const nt = inferNodeType(selectedNode);
                  const meta = NODE_TYPE_META[nt];
                  const cfg = selectedNode.config || {};
                  return (
                    <>
                      <div className="flex items-start justify-between gap-2 pb-3 border-b border-[var(--ph-border)]">
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-[var(--ph-brand)]">{meta.label} Node</div>
                          <h2 className="text-[15px] font-semibold truncate">{selectedNode.title || 'Untitled'}</h2>
                        </div>
                        <label className="inline-flex items-center gap-1.5 text-[12px] text-[var(--ph-text-secondary)] cursor-pointer shrink-0">
                          <input
                            type="checkbox"
                            checked={selectedNode.enabled !== false}
                            onChange={e => updateSelectedNode({ enabled: e.target.checked })}
                            className="accent-[var(--ph-brand)]"
                          />
                          Enabled
                        </label>
                      </div>

                      <div>
                        <label htmlFor="wb-node-title" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                          Label
                        </label>
                        <input
                          id="wb-node-title"
                          value={selectedNode.title}
                          onChange={e => updateSelectedNode({ title: e.target.value })}
                          className={InputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="wb-node-subtitle" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                          Subtitle
                        </label>
                        <input
                          id="wb-node-subtitle"
                          value={selectedNode.subtitle}
                          onChange={e => updateSelectedNode({ subtitle: e.target.value })}
                          className={InputClass}
                        />
                      </div>

                      <div>
                        <label htmlFor="wb-node-desc" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                          Description
                        </label>
                        <textarea
                          id="wb-node-desc"
                          rows={2}
                          value={selectedNode.description}
                          onChange={e => updateSelectedNode({ description: e.target.value })}
                          className={InputClass}
                        />
                      </div>

                      {/* Type-Specific Settings */}
                      <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-3">
                        <div className="text-[11.5px] font-semibold text-[var(--ph-text-primary)]">
                          {meta.label} Settings
                        </div>

                        {nt === 'trigger' && (
                          <>
                            <div>
                              <label htmlFor="wb-trig-mode" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Trigger Mode
                              </label>
                              <select
                                id="wb-trig-mode"
                                value={cfg.triggerMode || 'webhook'}
                                onChange={e => updateSelectedConfig({ triggerMode: e.target.value as 'webhook' | 'schedule' | 'event' | 'manual' })}
                                className={`${SelectClass} w-full`}
                              >
                                <option value="webhook">Webhook (HTTP POST)</option>
                                <option value="schedule">Schedule (Cron UTC)</option>
                                <option value="event">Internal Event Bus</option>
                                <option value="manual">Manual / API Dispatch</option>
                              </select>
                            </div>
                            {cfg.triggerMode === 'schedule' ? (
                              <div>
                                <label htmlFor="wb-trig-cron" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Cron Expression (UTC)
                                </label>
                                <input
                                  id="wb-trig-cron"
                                  value={cfg.scheduleCron || '0 * * * *'}
                                  onChange={e => updateSelectedConfig({ scheduleCron: e.target.value })}
                                  className={`${InputClass} font-mono text-[13px]`}
                                />
                              </div>
                            ) : (
                              <div>
                                <label htmlFor="wb-trig-event" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Event Key
                                </label>
                                <input
                                  id="wb-trig-event"
                                  value={cfg.eventKey || 'vendor.created'}
                                  onChange={e => updateSelectedConfig({ eventKey: e.target.value })}
                                  className={`${InputClass} font-mono text-[13px]`}
                                />
                              </div>
                            )}
                            {cfg.triggerMode !== 'schedule' && cfg.triggerMode !== 'manual' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const url = `https://hooks.admcon.example/v1/workflows/${activeWf.id}`;
                                  const ok = await copyToClipboard(url);
                                  onToast(ok ? 'Copied preview webhook endpoint' : 'Could not copy endpoint', ok ? 'info' : 'danger');
                                }}
                                className={`${SecondaryBtn} text-[12px] py-1.5 justify-between`}
                              >
                                <span className="truncate font-mono text-[11px]">Copy preview webhook URL</span>
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                              </button>
                            )}
                            <label className="inline-flex items-center gap-2 text-[12px] text-[var(--ph-text-secondary)]">
                              <input
                                type="checkbox"
                                checked={Boolean(cfg.hmacRequired)}
                                onChange={e => updateSelectedConfig({ hmacRequired: e.target.checked })}
                                className="accent-[var(--ph-brand)]"
                              />
                              Require HMAC-SHA256 signature
                            </label>
                          </>
                        )}

                        {nt === 'condition' && (
                          <>
                            <div>
                              <label htmlFor="wb-cond-field" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Payload Field (dot path)
                              </label>
                              <input
                                id="wb-cond-field"
                                value={cfg.conditionField || ''}
                                onChange={e => updateSelectedConfig({ conditionField: e.target.value })}
                                placeholder="e.g., riskScore or amount"
                                className={`${InputClass} font-mono text-[13px]`}
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label htmlFor="wb-cond-op" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Operator
                                </label>
                                <select
                                  id="wb-cond-op"
                                  value={cfg.conditionOp || 'gte'}
                                  onChange={e => updateSelectedConfig({ conditionOp: e.target.value as ConditionOperator })}
                                  className={`${SelectClass} w-full`}
                                >
                                  <option value="equals">equals (==)</option>
                                  <option value="not_equals">not equals (!=)</option>
                                  <option value="gt">greater (&gt;)</option>
                                  <option value="gte">at least (&gt;=)</option>
                                  <option value="lt">less (&lt;)</option>
                                  <option value="lte">at most (&lt;=)</option>
                                  <option value="contains">contains</option>
                                </select>
                              </div>
                              <div>
                                <label htmlFor="wb-cond-val" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Value
                                </label>
                                <input
                                  id="wb-cond-val"
                                  value={cfg.conditionValue ?? ''}
                                  onChange={e => updateSelectedConfig({ conditionValue: e.target.value })}
                                  className={`${InputClass} font-mono text-[13px]`}
                                />
                              </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label htmlFor="wb-cond-t" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  True Label
                                </label>
                                <input
                                  id="wb-cond-t"
                                  value={cfg.trueLabel || 'True'}
                                  onChange={e => updateSelectedConfig({ trueLabel: e.target.value })}
                                  className={InputClass}
                                />
                              </div>
                              <div>
                                <label htmlFor="wb-cond-f" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  False Label
                                </label>
                                <input
                                  id="wb-cond-f"
                                  value={cfg.falseLabel || 'False'}
                                  onChange={e => updateSelectedConfig({ falseLabel: e.target.value })}
                                  className={InputClass}
                                />
                              </div>
                            </div>
                          </>
                        )}

                        {nt === 'approval' && (
                          <>
                            <div>
                              <label htmlFor="wb-app-role" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Approver Group / Role
                              </label>
                              <input
                                id="wb-app-role"
                                value={cfg.approverRole || ''}
                                onChange={e => updateSelectedConfig({ approverRole: e.target.value })}
                                className={InputClass}
                              />
                            </div>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label htmlFor="wb-app-quorum" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Quorum
                                </label>
                                <select
                                  id="wb-app-quorum"
                                  value={cfg.quorum || 'Dual Control'}
                                  onChange={e => updateSelectedConfig({ quorum: e.target.value as 'Single' | 'Dual Control' | 'Majority (2/3)' })}
                                  className={`${SelectClass} w-full`}
                                >
                                  <option>Single</option>
                                  <option>Dual Control</option>
                                  <option>Majority (2/3)</option>
                                </select>
                              </div>
                              <div>
                                <label htmlFor="wb-app-sla" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  SLA (hours)
                                </label>
                                <input
                                  id="wb-app-sla"
                                  type="number"
                                  min={1}
                                  max={720}
                                  value={cfg.slaHours ?? 24}
                                  onChange={e => updateSelectedConfig({ slaHours: Number(e.target.value) || 24 })}
                                  className={`${InputClass} font-mono tabular-nums`}
                                />
                              </div>
                            </div>
                            <div>
                              <label htmlFor="wb-app-esc" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Escalate To (on breach)
                              </label>
                              <input
                                id="wb-app-esc"
                                value={cfg.escalateTo || ''}
                                onChange={e => updateSelectedConfig({ escalateTo: e.target.value })}
                                className={InputClass}
                              />
                            </div>
                          </>
                        )}

                        {nt === 'action' && (
                          <>
                            <div>
                              <label htmlFor="wb-act-conn" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Connector (Preview)
                              </label>
                              <select
                                id="wb-act-conn"
                                value={cfg.connector || 'REST HTTP Connector'}
                                onChange={e => updateSelectedConfig({ connector: e.target.value })}
                                className={`${SelectClass} w-full`}
                              >
                                <option>REST HTTP Connector</option>
                                <option>D&amp;B + Sanctions API</option>
                                <option>NetSuite ERP (Preview)</option>
                                <option>Tax Sub-Ledger API</option>
                                <option>Internal Policy Engine</option>
                              </select>
                            </div>
                            <div className="grid grid-cols-[90px_1fr] gap-2">
                              <div>
                                <label htmlFor="wb-act-method" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Method
                                </label>
                                <select
                                  id="wb-act-method"
                                  value={cfg.httpMethod || 'POST'}
                                  onChange={e => updateSelectedConfig({ httpMethod: e.target.value as 'GET' | 'POST' | 'PUT' | 'PATCH' })}
                                  className={`${SelectClass} w-full`}
                                >
                                  <option>GET</option>
                                  <option>POST</option>
                                  <option>PUT</option>
                                  <option>PATCH</option>
                                </select>
                              </div>
                              <div>
                                <label htmlFor="wb-act-ep" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Endpoint
                                </label>
                                <input
                                  id="wb-act-ep"
                                  value={cfg.endpoint || ''}
                                  onChange={e => updateSelectedConfig({ endpoint: e.target.value })}
                                  className={`${InputClass} font-mono text-[12px]`}
                                />
                              </div>
                            </div>
                            <label className="inline-flex items-center gap-2 text-[12px] text-[var(--ph-text-secondary)]">
                              <input
                                type="checkbox"
                                checked={Boolean(cfg.idempotent)}
                                onChange={e => updateSelectedConfig({ idempotent: e.target.checked })}
                                className="accent-[var(--ph-brand)]"
                              />
                              Send idempotency key header
                            </label>
                          </>
                        )}

                        {nt === 'delay' && (
                          <div className="grid grid-cols-2 gap-2">
                            <div>
                              <label htmlFor="wb-del-amt" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Duration
                              </label>
                              <input
                                id="wb-del-amt"
                                type="number"
                                min={1}
                                value={cfg.delayAmount ?? 15}
                                onChange={e => updateSelectedConfig({ delayAmount: Math.max(1, Number(e.target.value) || 1) })}
                                className={`${InputClass} font-mono tabular-nums`}
                              />
                            </div>
                            <div>
                              <label htmlFor="wb-del-unit" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Unit
                              </label>
                              <select
                                id="wb-del-unit"
                                value={cfg.delayUnit || 'minutes'}
                                onChange={e => updateSelectedConfig({ delayUnit: e.target.value as 'minutes' | 'hours' | 'days' })}
                                className={`${SelectClass} w-full`}
                              >
                                <option value="minutes">minutes</option>
                                <option value="hours">hours</option>
                                <option value="days">days</option>
                              </select>
                            </div>
                          </div>
                        )}

                        {nt === 'notify' && (
                          <>
                            <div className="grid grid-cols-2 gap-2">
                              <div>
                                <label htmlFor="wb-not-ch" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Channel
                                </label>
                                <select
                                  id="wb-not-ch"
                                  value={cfg.channel || 'Slack'}
                                  onChange={e => updateSelectedConfig({ channel: e.target.value as 'Email' | 'Slack' | 'In-App' | 'PagerDuty' })}
                                  className={`${SelectClass} w-full`}
                                >
                                  <option>Slack</option>
                                  <option>Email</option>
                                  <option>In-App</option>
                                  <option>PagerDuty</option>
                                </select>
                              </div>
                              <div>
                                <label htmlFor="wb-not-rec" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                  Recipient
                                </label>
                                <input
                                  id="wb-not-rec"
                                  value={cfg.recipient || ''}
                                  onChange={e => updateSelectedConfig({ recipient: e.target.value })}
                                  className={InputClass}
                                />
                              </div>
                            </div>
                            <div>
                              <label htmlFor="wb-not-tpl" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Message Template
                              </label>
                              <input
                                id="wb-not-tpl"
                                value={cfg.template || ''}
                                onChange={e => updateSelectedConfig({ template: e.target.value })}
                                className={InputClass}
                              />
                            </div>
                          </>
                        )}

                        {nt === 'sync' && (
                          <>
                            <div>
                              <label htmlFor="wb-sync-dest" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                                Destination
                              </label>
                              <input
                                id="wb-sync-dest"
                                value={cfg.destination || ''}
                                onChange={e => updateSelectedConfig({ destination: e.target.value })}
                                className={InputClass}
                              />
                            </div>
                            <label className="inline-flex items-center gap-2 text-[12px] text-[var(--ph-text-secondary)]">
                              <input
                                type="checkbox"
                                checked={Boolean(cfg.writeChecksum)}
                                onChange={e => updateSelectedConfig({ writeChecksum: e.target.checked })}
                                className="accent-[var(--ph-brand)]"
                              />
                              Write immutable SHA-256 checksum
                            </label>
                          </>
                        )}
                      </div>

                      {/* Connections Manager (keyboard accessible alternative to drag wiring) */}
                      <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-2">
                        <div className="text-[11.5px] font-semibold text-[var(--ph-text-primary)]">
                          Outgoing Connections ({outgoingEdges.length})
                        </div>
                        {outgoingEdges.length > 0 && (
                          <div className="flex flex-col gap-1.5">
                            {outgoingEdges.map(edge => {
                              const tgt = nodes.find(n => n.id === edge.to);
                              return (
                                <div
                                  key={edge.id}
                                  className="px-2.5 py-1.5 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] flex items-center justify-between gap-2 text-[12px]"
                                >
                                  <span className="truncate">
                                    {edge.label ? `${edge.label} → ` : '→ '}
                                    <strong>{tgt?.title || edge.to}</strong>
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      commitGraph(
                                        nodes,
                                        edges.filter(x => x.id !== edge.id)
                                      );
                                      onToast('Removed connection', 'warning');
                                    }}
                                    className="text-[var(--ph-text-muted)] hover:text-[var(--ph-error)] shrink-0"
                                    aria-label={`Disconnect from ${tgt?.title || edge.to}`}
                                  >
                                    <Unlink className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-1.5">
                          <select
                            aria-label="Connect to target node"
                            value={newConnTargetId}
                            onChange={e => setNewConnTargetId(e.target.value)}
                            className={`${SelectClass} flex-1 min-w-[130px] text-[12px] py-1.5`}
                          >
                            <option value="">Target node…</option>
                            {nodes
                              .filter(n => n.id !== selectedNode.id)
                              .map(n => (
                                <option key={n.id} value={n.id}>
                                  {n.title}
                                </option>
                              ))}
                          </select>
                          {nt === 'condition' && (
                            <select
                              aria-label="Branch path"
                              value={newConnBranch}
                              onChange={e => setNewConnBranch(e.target.value as FlowEdge['branch'])}
                              className={`${SelectClass} text-[12px] py-1.5`}
                            >
                              <option value="true">True</option>
                              <option value="false">False</option>
                            </select>
                          )}
                          <button
                            type="button"
                            disabled={!newConnTargetId}
                            onClick={() => {
                              if (!newConnTargetId) return;
                              const branch: FlowEdge['branch'] =
                                nt === 'condition'
                                  ? newConnBranch === 'false'
                                    ? 'false'
                                    : 'true'
                                  : 'default';
                              const dup = edges.some(
                                e => e.from === selectedNode.id && e.to === newConnTargetId && e.branch === branch
                              );
                              if (dup) {
                                onToast('Connection already exists', 'info');
                                return;
                              }
                              commitGraph(nodes, [
                                ...edges,
                                {
                                  id: generateId('edge'),
                                  from: selectedNode.id,
                                  to: newConnTargetId,
                                  branch,
                                  label:
                                    branch === 'true'
                                      ? cfg.trueLabel || 'True'
                                      : branch === 'false'
                                      ? cfg.falseLabel || 'False'
                                      : undefined,
                                },
                              ]);
                              setNewConnTargetId('');
                              onToast('Connected node', 'success');
                            }}
                            className={`${SecondaryBtn} px-2.5 py-1.5 text-[12px] disabled:opacity-40`}
                          >
                            Link
                          </button>
                        </div>
                      </div>

                      {/* Reliability */}
                      <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-3">
                        <div className="text-[11.5px] font-semibold text-[var(--ph-text-primary)]">
                          Reliability &amp; Error Handling
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label htmlFor="wb-timeout" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                              Timeout (sec)
                            </label>
                            <input
                              id="wb-timeout"
                              type="number"
                              min={1}
                              max={604800}
                              value={selectedNode.timeoutSec}
                              onChange={e => updateSelectedNode({ timeoutSec: Number(e.target.value) })}
                              className={`${InputClass} font-mono tabular-nums`}
                            />
                          </div>
                          <div>
                            <label htmlFor="wb-onerr" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                              On Error
                            </label>
                            <select
                              id="wb-onerr"
                              value={cfg.onError || 'fail'}
                              onChange={e => updateSelectedConfig({ onError: e.target.value as 'fail' | 'continue' | 'fallback' })}
                              className={`${SelectClass} w-full`}
                            >
                              <option value="fail">Halt workflow</option>
                              <option value="continue">Continue</option>
                              <option value="fallback">Fallback path</option>
                            </select>
                          </div>
                        </div>
                        <div>
                          <label htmlFor="wb-retry" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                            Retry Strategy
                          </label>
                          <select
                            id="wb-retry"
                            value={selectedNode.retryStrategy}
                            onChange={e => updateSelectedNode({ retryStrategy: e.target.value })}
                            className={`${SelectClass} w-full`}
                          >
                            <option>No retry (event driven)</option>
                            <option>Linear retry (2x)</option>
                            <option>Exponential backoff (2x)</option>
                            <option>Exponential backoff (3x)</option>
                            <option>Exponential backoff (5x)</option>
                            <option>Escalate after 24h</option>
                          </select>
                        </div>
                      </div>

                      <div className="pt-3 border-t border-[var(--ph-border)] flex items-center gap-2 mt-auto">
                        <button type="button" onClick={duplicateSelectedNode} className={`${SecondaryBtn} flex-1 py-1.5 text-[12px]`}>
                          <Copy className="w-3.5 h-3.5" /> Duplicate
                        </button>
                        <button
                          type="button"
                          onClick={deleteSelectedNode}
                          disabled={nodes.length <= 1}
                          className={`${DangerBtn} flex-1 py-1.5 text-[12px] disabled:opacity-40`}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Delete
                        </button>
                      </div>
                    </>
                  );
                })()
              ) : (
                <div className="py-12 text-center text-[13px] text-[var(--ph-text-muted)]">
                  Select a node on the canvas to edit its properties.
                </div>
              ))}

            {/* TEST TAB */}
            {inspectorTab === 'test' && (
              <div className="flex flex-col gap-3">
                <div className="text-[12px] text-[var(--ph-text-secondary)]">
                  Local sandbox simulation — evaluates your real branching rules without calling external systems.
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" onClick={() => applyPayloadPreset('default')} className={`${SecondaryBtn} px-2.5 py-1 text-[11.5px]`}>
                    Default
                  </button>
                  <button type="button" onClick={() => applyPayloadPreset('high')} className={`${SecondaryBtn} px-2.5 py-1 text-[11.5px]`}>
                    High Risk / Value
                  </button>
                  <button type="button" onClick={() => applyPayloadPreset('low')} className={`${SecondaryBtn} px-2.5 py-1 text-[11.5px]`}>
                    Fast Track
                  </button>
                </div>
                <div>
                  <label htmlFor="wb-sample-json" className="block text-[12px] font-medium text-[var(--ph-text-secondary)] mb-1">
                    Sample Trigger Payload (JSON)
                  </label>
                  <textarea
                    id="wb-sample-json"
                    rows={8}
                    value={samplePayload}
                    onChange={e => {
                      setSamplePayload(e.target.value);
                      setIsDirty(true);
                    }}
                    className={`${InputClass} font-mono text-[11.5px] leading-relaxed`}
                  />
                  {jsonSyntaxError && (
                    <div className="mt-1 text-[11.5px] text-[var(--ph-error)]">{jsonSyntaxError}</div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleRunSimulation}
                  disabled={isSimulating || Boolean(jsonSyntaxError)}
                  className={`${PrimaryBtn} w-full`}
                >
                  <Play className="w-4 h-4" /> {isSimulating ? 'Simulating…' : 'Run Sandbox Simulation'}
                </button>

                {simResult && (
                  <div className="pt-3 border-t border-[var(--ph-border)] flex flex-col gap-2">
                    <div className="flex items-center justify-between text-[12px]">
                      <span className="font-semibold text-[var(--ph-text-primary)]">Execution Trace</span>
                      <span className="font-mono tabular-nums text-[var(--ph-text-muted)]">
                        {simResult.totalDurationMs}ms total
                      </span>
                    </div>
                    <div className="flex flex-col gap-1.5">
                      {simResult.steps.slice(0, revealedSteps).map((step, i) => (
                        <button
                          key={`${step.nodeId}-${i}`}
                          type="button"
                          onClick={() => setSelectedNodeId(step.nodeId)}
                          className="w-full text-left p-2.5 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] hover:border-[var(--ph-brand)] transition-colors"
                        >
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            <span className="text-[12px] font-medium truncate">
                              {i + 1}. {step.nodeTitle}
                            </span>
                            <span className="font-mono text-[10.5px] text-[var(--ph-text-muted)] tabular-nums shrink-0">
                              {step.durationMs}ms
                            </span>
                          </div>
                          <div className="text-[11px] text-[var(--ph-text-secondary)] leading-snug">
                            {step.detail}
                          </div>
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={onOpenRunHistory}
                      className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline text-left mt-1"
                    >
                      Open full run history →
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* CHECKS TAB */}
            {inspectorTab === 'checks' && (
              <div className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-[12px] pb-2 border-b border-[var(--ph-border)]">
                  <span className="font-semibold">Pre-flight Validation</span>
                  <span className="font-mono tabular-nums text-[var(--ph-text-muted)]">
                    {errorCount} err · {warningCount} warn
                  </span>
                </div>
                {issues.length === 0 ? (
                  <div className="p-4 rounded-lg bg-[var(--ph-success-bg)] text-[var(--ph-success)] text-[13px] flex items-start gap-2.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    <div>
                      <div className="font-semibold">Ready to publish</div>
                      <div className="text-[12px] opacity-90 mt-0.5">
                        All nodes, connections, timeouts, and routing rules passed validation.
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {issues.map(issue => (
                      <button
                        key={issue.id}
                        type="button"
                        onClick={() => {
                          if (issue.nodeId) {
                            setSelectedNodeId(issue.nodeId);
                            setInspectorTab('config');
                          }
                        }}
                        className={`w-full text-left p-3 rounded-lg border transition-colors ${
                          issue.severity === 'error'
                            ? 'bg-[var(--ph-error-bg)] border-[var(--ph-error)]/40 text-[var(--ph-error)]'
                            : 'bg-[var(--ph-warning-bg)] border-[var(--ph-warning)]/40 text-[var(--ph-warning)]'
                        }`}
                      >
                        <div className="flex items-start gap-2">
                          {issue.severity === 'error' ? (
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                          ) : (
                            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          )}
                          <div className="min-w-0">
                            <div className="text-[12.5px] font-semibold">{issue.title}</div>
                            <div className="text-[11.5px] opacity-90 mt-0.5">{issue.detail}</div>
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* VERSIONS TAB */}
            {inspectorTab === 'versions' && (
              <div className="flex flex-col gap-3">
                <div className="text-[12px] text-[var(--ph-text-secondary)]">
                  Published snapshots are saved whenever you click <strong>Publish</strong>.
                </div>
                {versions.length === 0 ? (
                  <div className="p-4 rounded-lg border border-dashed border-[var(--ph-border-strong)] text-center text-[12.5px] text-[var(--ph-text-muted)]">
                    No published snapshots yet. Current draft is <span className="font-mono">{version}</span>.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {versions.map(v => (
                      <div
                        key={v.id}
                        className="p-3 rounded-lg border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] flex flex-col gap-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[12.5px] font-semibold text-[var(--ph-text-primary)]">
                            {v.version}
                          </span>
                          <span className="text-[11px] text-[var(--ph-text-muted)]">{v.publishedAt}</span>
                        </div>
                        <div className="text-[12px] text-[var(--ph-text-secondary)]">{v.note}</div>
                        <div className="flex items-center justify-between text-[11px] text-[var(--ph-text-muted)] pt-1">
                          <span>
                            {v.publishedBy} · {v.nodes.length} nodes
                          </span>
                          <button
                            type="button"
                            onClick={() => handleRestoreVersion(v)}
                            className="inline-flex items-center gap-1 text-[var(--ph-brand)] font-medium hover:underline"
                          >
                            <RotateCcw className="w-3 h-3" /> Restore
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Publish Modal */}
      <Modal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title={`Publish ${activeWf.name}`}
        subtitle={`Release ${bumpMinorVersion(version)}`}
      >
        <div className="flex flex-col gap-4">
          {errorCount > 0 ? (
            <div className="p-3 rounded-lg bg-[var(--ph-error-bg)] text-[var(--ph-error)] text-[13px] flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                Cannot publish yet: <strong>{errorCount} blocking error(s)</strong> found in your graph. Open the Checks tab to resolve them.
              </div>
            </div>
          ) : (
            <div className="p-3 rounded-lg bg-[var(--ph-success-bg)] text-[var(--ph-success)] text-[13px] flex items-start gap-2">
              <Check className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                Pre-flight validation passed ({nodes.length} nodes, {edges.length} connections
                {warningCount > 0 ? `, ${warningCount} advisory warning(s)` : ''}).
              </div>
            </div>
          )}

          <div>
            <label htmlFor="wb-pub-note" className="block text-[13px] font-medium mb-1">
              Release Note
            </label>
            <textarea
              id="wb-pub-note"
              rows={3}
              value={publishNote}
              onChange={e => setPublishNote(e.target.value)}
              placeholder="e.g., Added risk threshold condition and dual-control SLA escalation"
              className={InputClass}
            />
          </div>

          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setPublishOpen(false)} className={SecondaryBtn}>
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmPublish}
              className={PrimaryBtn}
            >
              {errorCount > 0 ? 'Inspect Errors' : `Publish ${bumpMinorVersion(version)}`}
            </button>
          </div>
        </div>
      </Modal>

      {/* Import JSON Modal */}
      <Modal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        title="Import Workflow JSON"
        subtitle="Schema validated"
      >
        <div className="flex flex-col gap-4">
          <p className="text-[13px] text-[var(--ph-text-secondary)]">
            Paste a workflow JSON exported from this builder. Nodes and connections are validated and auto-aligned on import.
          </p>
          <div>
            <label htmlFor="wb-import-json" className="block text-[13px] font-medium mb-1">
              Workflow JSON Definition
            </label>
            <textarea
              id="wb-import-json"
              rows={8}
              value={importText}
              onChange={e => {
                setImportText(e.target.value);
                setImportError(null);
              }}
              placeholder='{"nodes": [...], "edges": [...]}'
              className={`${InputClass} font-mono text-[12px]`}
            />
            {importError && (
              <div className="mt-1.5 text-[12px] text-[var(--ph-error)] flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {importError}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setImportOpen(false)} className={SecondaryBtn}>
              Cancel
            </button>
            <button type="button" onClick={handleApplyImport} className={PrimaryBtn}>
              <FileCode2 className="w-4 h-4" /> Validate &amp; Import
            </button>
          </div>
        </div>
      </Modal>

      {/* New from Template Modal */}
      <Modal
        open={templatesOpen}
        onClose={() => setTemplatesOpen(false)}
        title="Create Workflow from Template"
        subtitle="Workflow Studio"
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleCreateFromTemplate} className="flex flex-col gap-4">
          <div>
            <label htmlFor="wb-tpl-name" className="block text-[13px] font-medium mb-1">
              Workflow Name
            </label>
            <input
              id="wb-tpl-name"
              value={templateWfName}
              onChange={e => setTemplateWfName(e.target.value)}
              placeholder="e.g., APAC Vendor Compliance Gate"
              className={InputClass}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {WORKFLOW_TEMPLATES.map(tpl => {
              const selected = tpl.id === selectedTemplateId;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => setSelectedTemplateId(tpl.id)}
                  className={`text-left p-3.5 rounded-xl border transition-colors ${
                    selected
                      ? 'border-[var(--ph-brand)] bg-[var(--ph-selected-bg)]'
                      : 'border-[var(--ph-border)] hover:border-[var(--ph-border-strong)] bg-[var(--ph-surface)]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--ph-text-muted)] mb-1">
                    <span>{tpl.category}</span>
                    <span className="font-mono tabular-nums">{tpl.nodes.length} nodes</span>
                  </div>
                  <div className="text-[13.5px] font-semibold text-[var(--ph-text-primary)]">{tpl.name}</div>
                  <p className="text-[12px] text-[var(--ph-text-secondary)] mt-1 leading-snug">
                    {tpl.description}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setTemplatesOpen(false)} className={SecondaryBtn}>
              Cancel
            </button>
            <button type="submit" className={PrimaryBtn}>
              Create &amp; Open
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
