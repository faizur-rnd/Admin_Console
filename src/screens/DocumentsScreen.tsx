import React, { useEffect, useMemo, useState } from 'react';
import {
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Plus,
  Search,
  LayoutGrid,
  List,
  Star,
  Download,
  Trash2,
  Shield,
  Users,
  Clock,
  Tag,
  Upload,
  Check,
  Edit3,
  History,
  Copy,
  RotateCcw,
} from 'lucide-react';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { AppDocument } from '../types';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  DangerBtn,
  StatusLabel,
  Drawer,
  Modal,
  InputClass,
  SelectClass,
  EmptyStateCard,
} from '../components/ui';
import { downloadTextFile, formatIsoDateNow, formatTimestampNow, generateId } from '../lib/utils';

type ViewMode = 'list' | 'grid';
type SortMode = 'updated' | 'name' | 'size';
type InspectorTab = 'editor' | 'details' | 'versions' | 'access';

interface DocVersionEntry {
  version: string;
  content: string;
  author: string;
  savedAt: string;
}

const DEFAULT_FOLDERS = ['Governance', 'Security & Audits', 'Legal & Contracts', 'Operations Runbooks'];

const CATEGORY_DEFAULT_FOLDER: Record<AppDocument['category'], string> = {
  Policy: 'Governance',
  Audit: 'Security & Audits',
  Contract: 'Legal & Contracts',
  Runbook: 'Operations Runbooks',
};

const DEFAULT_CONTENT_BY_DOC: Record<string, string> = {
  'doc-1': `# SOC 2 Type II Bridge Letter (2026)\n\nPeriod Covered: October 1, 2026 – December 31, 2026\nOwner: Security & Compliance\n\n## Summary\nNo material changes have occurred to the internal control environment since the last examination report. Dual-control approvals, MFA enforcement, and append-only audit logging remain continuously active across all production tenants.\n`,
  'doc-2': `# Vendor Onboarding Policy v3\n\n## Approval Gate Requirements\n1. Security questionnaire and SOC 2 evidence uploaded.\n2. Legal MSA redlines approved.\n3. Procurement sign-off in Workflows & Tasks for contracts above $25,000.\n`,
  'doc-3': `# Master Services Agreement Summary\n\nCustomer: Meridian Global Holdings\nTerm: 24 Months\nSLA Target: 99.95% uptime\n\nRenewal notice window: 60 days prior to expiration.\n`,
  'doc-4': `# SSO Certificate Rotation Runbook\n\n1. Generate new X.509 signing certificate in IdP.\n2. Upload secondary certificate in Platform Administration.\n3. Verify login handshake with a staging admin account.\n4. Retire expired primary certificate and log completion in Audit & Security.\n`,
};

function parseSizeKb(size: string): number {
  const num = parseFloat(size.replace(/[^0-9.]/g, '')) || 0;
  if (size.toUpperCase().includes('GB')) return num * 1024 * 1024;
  if (size.toUpperCase().includes('MB')) return num * 1024;
  return num;
}

function formatTotalSize(kb: number): string {
  if (kb >= 1024 * 1024) return `${(kb / (1024 * 1024)).toFixed(2)} GB`;
  if (kb >= 1024) return `${(kb / 1024).toFixed(1)} MB`;
  return `${Math.round(kb)} KB`;
}

function bumpMinorVersion(v: string): string {
  const m = v.match(/v?(\d+)\.(\d+)/i);
  if (!m) return 'v1.1';
  return `v${m[1]}.${Number(m[2]) + 1}`;
}

function inferExtension(name: string): string {
  const parts = name.split('.');
  if (parts.length < 2) return 'DOC';
  return parts[parts.length - 1].toUpperCase().slice(0, 4);
}

export const DocumentsScreen: React.FC = () => {
  const { state, updateState, toast } = useApp();
  const { displayName } = useAuth();

  const contentStoreKey = `admcon:${state.orgProfile.tenantId}:doc_contents_v2`;
  const [docContents, setDocContents] = useState<Record<string, { content: string; versions: DocVersionEntry[] }>>(() => {
    try {
      const raw = localStorage.getItem(contentStoreKey);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return {};
  });

  useEffect(() => {
    try {
      localStorage.setItem(contentStoreKey, JSON.stringify(docContents));
    } catch {
      // ignore quota error
    }
  }, [docContents, contentStoreKey]);

  const [selectedFolder, setSelectedFolder] = useState<string>('ALL');
  const [customFolders, setCustomFolders] = useState<string[]>([]);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');

  const [searchQuery, setSearchQuery] = useState('');
  const [classFilter, setClassFilter] = useState<'All' | AppDocument['classification']>('All');
  const [sortMode, setSortMode] = useState<SortMode>('updated');
  const [viewMode, setViewMode] = useState<ViewMode>('list');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkFolder, setBulkFolder] = useState<string>('Governance');

  const [uploadOpen, setUploadOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [docName, setDocName] = useState('');
  const [docCategory, setDocCategory] = useState<AppDocument['category']>('Policy');
  const [docFolder, setDocFolder] = useState<string>('Governance');
  const [docClass, setDocClass] = useState<AppDocument['classification']>('Internal');
  const [docVersion, setDocVersion] = useState('v1.0');
  const [docTags, setDocTags] = useState('');
  const [docBody, setDocBody] = useState('');
  const [docSize, setDocSize] = useState('12 KB');

  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('editor');
  const [editorDraft, setEditorDraft] = useState('');
  const [newShareInput, setNewShareInput] = useState('');
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);

  const docsWithMeta = useMemo(
    () =>
      state.documents.map(doc => ({
        ...doc,
        folder: doc.folder || CATEGORY_DEFAULT_FOLDER[doc.category] || 'Governance',
        version: doc.version || 'v1.0',
        tags: doc.tags || [doc.category.toLowerCase(), doc.classification.toLowerCase()],
        sharedWith: doc.sharedWith || ['Executive Admins', doc.owner],
      })),
    [state.documents]
  );

  const allFolders = useMemo(() => {
    const set = new Set<string>([...DEFAULT_FOLDERS, ...customFolders]);
    docsWithMeta.forEach(d => {
      if (d.folder) set.add(d.folder);
    });
    return Array.from(set);
  }, [customFolders, docsWithMeta]);

  const filteredDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = docsWithMeta.filter(doc => {
      const matchFolder =
        selectedFolder === 'ALL'
          ? true
          : selectedFolder === 'STARRED'
          ? Boolean(doc.starred)
          : doc.folder === selectedFolder;
      const matchClass = classFilter === 'All' || doc.classification === classFilter;
      const matchQ =
        !q ||
        doc.name.toLowerCase().includes(q) ||
        doc.owner.toLowerCase().includes(q) ||
        doc.category.toLowerCase().includes(q) ||
        (doc.tags || []).some(t => t.toLowerCase().includes(q));
      return matchFolder && matchClass && matchQ;
    });

    return [...list].sort((a, b) => {
      if (sortMode === 'name') return a.name.localeCompare(b.name);
      if (sortMode === 'size') return parseSizeKb(b.size) - parseSizeKb(a.size);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [docsWithMeta, selectedFolder, classFilter, searchQuery, sortMode]);

  const selectedDoc = useMemo(
    () => docsWithMeta.find(d => d.id === selectedDocId) || null,
    [docsWithMeta, selectedDocId]
  );

  const getDocContent = (doc: AppDocument) =>
    docContents[doc.id]?.content ??
    DEFAULT_CONTENT_BY_DOC[doc.id] ??
    doc.description ??
    `# ${doc.name}\n\nCreated in ${doc.folder || 'Governance'} by ${doc.owner}.\n`;

  const getDocVersions = (doc: AppDocument): DocVersionEntry[] =>
    docContents[doc.id]?.versions ?? [
      {
        version: doc.version || 'v1.0',
        content: getDocContent(doc),
        author: doc.owner,
        savedAt: doc.updatedAt,
      },
    ];

  const openDocument = (doc: AppDocument, tab: InspectorTab = 'editor') => {
    setSelectedDocId(doc.id);
    setEditorDraft(getDocContent(doc));
    setInspectorTab(tab);
  };

  const totalKb = useMemo(() => docsWithMeta.reduce((sum, d) => sum + parseSizeKb(d.size), 0), [docsWithMeta]);
  const quotaPct = Math.min(100, Math.max(2, Math.round((totalKb / (5 * 1024 * 1024)) * 1000) / 10));
  const starredCount = docsWithMeta.filter(d => d.starred).length;

  const logDocAudit = (title: string, meta: string, category: 'info' | 'success' | 'warning' = 'info') => {
    updateState(prev => ({
      ...prev,
      activities: [
        {
          id: generateId('ev'),
          title,
          meta,
          category,
          actor: displayName,
          timestamp: formatTimestampNow(),
        },
        ...prev.activities,
      ],
    }));
  };

  const toggleStar = (id: string) => {
    updateState(prev => ({
      ...prev,
      documents: prev.documents.map(doc => (doc.id === id ? { ...doc, starred: !doc.starred } : doc)),
    }));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  const handleFilePick = (file: File | undefined) => {
    if (!file) return;
    setDocName(file.name);
    setDocSize(
      file.size > 1024 * 1024
        ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.max(1, Math.round(file.size / 1024))} KB`
    );
    if (file.type.startsWith('text/') || /\.(md|txt|json|csv|xml|yml|yaml)$/i.test(file.name)) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setDocBody(reader.result.slice(0, 60000));
        }
      };
      reader.readAsText(file);
    }
  };

  const handleCreateDoc = (e: React.FormEvent) => {
    e.preventDefault();
    if (!docName.trim()) return;
    const tags = docTags.split(',').map(t => t.trim()).filter(Boolean);
    const id = generateId('doc');
    const content = docBody.trim() || `# ${docName.trim()}\n\nAuthored by ${displayName} on ${formatIsoDateNow()}.\n`;
    const byteKb = Math.max(1, Math.round(new Blob([content]).size / 1024));
    const created: AppDocument = {
      id,
      name: docName.trim(),
      category: docCategory,
      folder: docFolder,
      owner: displayName,
      size: docBody.trim() ? `${byteKb} KB` : docSize,
      updatedAt: formatIsoDateNow(),
      classification: docClass,
      version: docVersion.trim() || 'v1.0',
      description: content.slice(0, 140),
      tags: tags.length > 0 ? tags : [docCategory.toLowerCase()],
      starred: false,
      sharedWith: ['Executive Admins', displayName],
    };

    updateState(prev => ({ ...prev, documents: [created, ...prev.documents] }));
    setDocContents(prev => ({
      ...prev,
      [id]: {
        content,
        versions: [{ version: created.version || 'v1.0', content, author: displayName, savedAt: formatTimestampNow() }],
      },
    }));
    logDocAudit(`Document created: ${created.name}`, `Folder: ${docFolder} · ${created.classification}`, 'success');
    setDocName('');
    setDocTags('');
    setDocBody('');
    setDocVersion('v1.0');
    setUploadOpen(false);
    openDocument(created, 'editor');
    toast(`Created "${created.name}"`, 'success');
  };

  const handleSaveContent = () => {
    if (!selectedDoc) return;
    const nextVersion = bumpMinorVersion(selectedDoc.version || 'v1.0');
    const existingVersions = getDocVersions(selectedDoc);
    const newEntry: DocVersionEntry = {
      version: nextVersion,
      content: editorDraft,
      author: displayName,
      savedAt: formatTimestampNow(),
    };
    const nextSize = `${Math.max(1, Math.round(new Blob([editorDraft]).size / 1024))} KB`;

    setDocContents(prev => ({
      ...prev,
      [selectedDoc.id]: {
        content: editorDraft,
        versions: [newEntry, ...existingVersions].slice(0, 15),
      },
    }));
    updateState(prev => ({
      ...prev,
      documents: prev.documents.map(doc =>
        doc.id === selectedDoc.id
          ? { ...doc, version: nextVersion, size: nextSize, updatedAt: formatIsoDateNow(), description: editorDraft.slice(0, 140) }
          : doc
      ),
    }));
    logDocAudit(`Document updated: ${selectedDoc.name}`, `Saved ${nextVersion} by ${displayName}`, 'info');
    toast(`Saved ${nextVersion}`, 'success');
  };

  const handleRestoreVersion = (entry: DocVersionEntry) => {
    if (!selectedDoc) return;
    setEditorDraft(entry.content);
    setInspectorTab('editor');
    toast(`Loaded ${entry.version} into editor — click Save Version to commit`, 'info');
  };

  const handleUpdateMeta = (id: string, patch: Partial<AppDocument>) => {
    updateState(prev => ({
      ...prev,
      documents: prev.documents.map(doc => (doc.id === id ? { ...doc, ...patch, updatedAt: formatIsoDateNow() } : doc)),
    }));
    toast('Document updated', 'success');
  };

  const handleDuplicateDoc = (doc: AppDocument) => {
    const id = generateId('doc');
    const content = getDocContent(doc);
    const copy: AppDocument = {
      ...doc,
      id,
      name: `${doc.name.replace(/(\.[^.]+)$/, '')}_copy${doc.name.match(/(\.[^.]+)$/)?.[1] || ''}`,
      owner: displayName,
      version: 'v1.0',
      updatedAt: formatIsoDateNow(),
    };
    updateState(prev => ({ ...prev, documents: [copy, ...prev.documents] }));
    setDocContents(prev => ({
      ...prev,
      [id]: { content, versions: [{ version: 'v1.0', content, author: displayName, savedAt: formatTimestampNow() }] },
    }));
    toast(`Duplicated as "${copy.name}"`, 'success');
  };

  const handleDownloadFile = (doc: AppDocument) => {
    const body = getDocContent(doc);
    const lower = doc.name.toLowerCase();
    const isHtml = lower.endsWith('.html');
    const filename =
      lower.endsWith('.md') || lower.endsWith('.txt') || isHtml ? doc.name : `${doc.name}.txt`;
    downloadTextFile(
      filename,
      body,
      isHtml ? 'text/html;charset=utf-8' : 'text/plain;charset=utf-8'
    );
    toast(`Downloaded "${filename}"`, 'success');
  };

  const handleDeleteDoc = (id: string) => {
    const target = state.documents.find(d => d.id === id);
    updateState(prev => ({ ...prev, documents: prev.documents.filter(doc => doc.id !== id) }));
    setSelectedIds(prev => prev.filter(x => x !== id));
    setDeleteConfirmId(null);
    if (selectedDocId === id) setSelectedDocId(null);
    if (target) {
      logDocAudit(`Document removed: ${target.name}`, `Removed by ${displayName}`, 'warning');
      toast(`Removed "${target.name}"`, 'info');
    }
  };

  const handleBulkMove = () => {
    updateState(prev => ({
      ...prev,
      documents: prev.documents.map(doc =>
        selectedIds.includes(doc.id) ? { ...doc, folder: bulkFolder, updatedAt: formatIsoDateNow() } : doc
      ),
    }));
    toast(`Moved ${selectedIds.length} document(s) to ${bulkFolder}`, 'success');
    setSelectedIds([]);
  };

  const handleBulkDelete = () => {
    const count = selectedIds.length;
    updateState(prev => ({
      ...prev,
      documents: prev.documents.filter(doc => !selectedIds.includes(doc.id)),
    }));
    logDocAudit(`Bulk deleted ${count} document(s)`, `Executed by ${displayName}`, 'warning');
    setSelectedIds([]);
    toast(`Deleted ${count} document(s)`, 'info');
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newFolderName.trim();
    if (!cleaned) return;
    if (!allFolders.includes(cleaned)) setCustomFolders(prev => [...prev, cleaned]);
    setSelectedFolder(cleaned);
    setDocFolder(cleaned);
    setNewFolderName('');
    setNewFolderOpen(false);
    toast(`Folder "${cleaned}" created`, 'success');
  };

  const handleAddShare = () => {
    if (!selectedDoc || !newShareInput.trim()) return;
    const next = Array.from(new Set([...(selectedDoc.sharedWith || []), newShareInput.trim()]));
    handleUpdateMeta(selectedDoc.id, { sharedWith: next });
    setNewShareInput('');
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ph-text-primary)]">
            Document Workspace
          </h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Author, edit, version, organize, and govern policies, contracts, audits, and runbooks in place.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportToCsv(
                'adm-con-document-index.csv',
                ['Name', 'Folder', 'Category', 'Classification', 'Version', 'Owner', 'Updated', 'Size'],
                filteredDocs.map(d => [d.name, d.folder || '', d.category, d.classification, d.version || 'v1.0', d.owner, d.updatedAt, d.size])
              );
              toast('Document index exported (CSV)', 'success');
            }}
            className={SecondaryBtn}
          >
            <Download className="w-4 h-4" /> Export Index
          </button>
          <button type="button" onClick={() => setUploadOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> New Document
          </button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Folder Sidebar */}
        <Card className="lg:col-span-3 p-4 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <span className="text-[12px] font-semibold text-[var(--ph-text-muted)] uppercase tracking-wider">Folders</span>
            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="inline-flex items-center gap-1 text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
            >
              <FolderPlus className="w-3.5 h-3.5" /> New
            </button>
          </div>

          <nav aria-label="Document folders" className="flex flex-col gap-0.5">
            <button
              type="button"
              onClick={() => setSelectedFolder('ALL')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                selectedFolder === 'ALL' ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]' : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <FolderOpen className="w-4 h-4 shrink-0" />
                <span className="truncate">All Documents</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{docsWithMeta.length}</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedFolder('STARRED')}
              className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                selectedFolder === 'STARRED' ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]' : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)]'
              }`}
            >
              <span className="flex items-center gap-2 min-w-0">
                <Star className="w-4 h-4 shrink-0" />
                <span className="truncate">Starred</span>
              </span>
              <span className="font-mono text-[11px] tabular-nums">{starredCount}</span>
            </button>

            <div className="my-2 border-t border-[var(--ph-border)]" />

            {allFolders.map(folder => {
              const count = docsWithMeta.filter(d => d.folder === folder).length;
              return (
                <button
                  key={folder}
                  type="button"
                  onClick={() => setSelectedFolder(folder)}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                    selectedFolder === folder ? 'bg-[var(--ph-selected-bg)] text-[var(--ph-brand)]' : 'text-[var(--ph-text-secondary)] hover:bg-[var(--ph-surface-secondary)]'
                  }`}
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Folder className="w-4 h-4 shrink-0" />
                    <span className="truncate">{folder}</span>
                  </span>
                  <span className="font-mono text-[11px] tabular-nums">{count}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-4 border-t border-[var(--ph-border)] flex flex-col gap-2">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-medium">Storage Used</span>
              <span className="font-mono text-[var(--ph-text-muted)] tabular-nums">{formatTotalSize(totalKb)}</span>
            </div>
            <div className="h-2 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
              <div className="h-full rounded-full bg-[var(--ph-brand)]" style={{ width: `${Math.max(4, quotaPct)}%` }} />
            </div>
          </div>
        </Card>

        {/* Browser */}
        <div className="lg:col-span-9 flex flex-col gap-4 min-w-0">
          <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search documents, owners, or tags…"
                className={`${InputClass} pl-9 py-1.5 text-[13px]`}
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter by classification"
                value={classFilter}
                onChange={e => setClassFilter(e.target.value as typeof classFilter)}
                className={`${SelectClass} py-1.5 text-[12.5px]`}
              >
                <option value="All">All Classifications</option>
                <option value="Internal">Internal</option>
                <option value="Confidential">Confidential</option>
                <option value="Restricted">Restricted</option>
              </select>
              <select
                aria-label="Sort documents"
                value={sortMode}
                onChange={e => setSortMode(e.target.value as SortMode)}
                className={`${SelectClass} py-1.5 text-[12.5px]`}
              >
                <option value="updated">Newest Updated</option>
                <option value="name">Name (A–Z)</option>
                <option value="size">Largest Size</option>
              </select>
              <div className="inline-flex items-center p-0.5 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
                <button type="button" onClick={() => setViewMode('list')} aria-label="List view" className={`p-1.5 rounded-md ${viewMode === 'list' ? 'bg-[var(--ph-surface)] text-[var(--ph-brand)] shadow-xs' : 'text-[var(--ph-text-muted)]'}`}>
                  <List className="w-4 h-4" />
                </button>
                <button type="button" onClick={() => setViewMode('grid')} aria-label="Grid view" className={`p-1.5 rounded-md ${viewMode === 'grid' ? 'bg-[var(--ph-surface)] text-[var(--ph-brand)] shadow-xs' : 'text-[var(--ph-text-muted)]'}`}>
                  <LayoutGrid className="w-4 h-4" />
                </button>
              </div>
            </div>
          </Card>

          {/* Bulk Action Bar */}
          {selectedIds.length > 0 && (
            <Card className="px-4 py-2.5 bg-[var(--ph-selected-bg)] border-[var(--ph-brand)] flex flex-wrap items-center justify-between gap-3 text-[13px]">
              <span className="font-medium text-[var(--ph-text-primary)]">{selectedIds.length} selected</span>
              <div className="flex flex-wrap items-center gap-2">
                <select aria-label="Target folder for bulk move" value={bulkFolder} onChange={e => setBulkFolder(e.target.value)} className={`${SelectClass} py-1 text-[12px]`}>
                  {allFolders.map(f => <option key={f} value={f}>{f}</option>)}
                </select>
                <button type="button" onClick={handleBulkMove} className={`${SecondaryBtn} py-1 px-3 text-[12px]`}>Move</button>
                <button type="button" onClick={handleBulkDelete} className={`${DangerBtn} py-1 px-3 text-[12px]`}>Delete</button>
                <button type="button" onClick={() => setSelectedIds([])} className="text-[12px] font-medium text-[var(--ph-text-secondary)] hover:underline">Clear</button>
              </div>
            </Card>
          )}

          {filteredDocs.length === 0 ? (
            <EmptyStateCard
              icon={<FileText className="w-5 h-5" />}
              title="No matching documents"
              description="Try adjusting your filters or author a new document right inside the workspace."
              actionLabel="New Document"
              onAction={() => setUploadOpen(true)}
            />
          ) : viewMode === 'list' ? (
            <Card className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                  <tr>
                    <th className="px-4 py-3 w-10">
                      <input
                        type="checkbox"
                        aria-label="Select all visible documents"
                        checked={filteredDocs.length > 0 && selectedIds.length === filteredDocs.length}
                        onChange={e => setSelectedIds(e.target.checked ? filteredDocs.map(d => d.id) : [])}
                        className="rounded accent-[var(--ph-brand)]"
                      />
                    </th>
                    <th className="px-4 py-3 font-medium">Document</th>
                    <th className="px-4 py-3 font-medium">Folder</th>
                    <th className="px-4 py-3 font-medium">Classification</th>
                    <th className="px-4 py-3 font-medium text-right">Size</th>
                    <th className="px-4 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ph-border)]">
                  {filteredDocs.map(doc => (
                    <tr
                      key={doc.id}
                      onClick={() => openDocument(doc, 'editor')}
                      className="hover:bg-[var(--ph-surface-secondary)]/70 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3.5" onClick={e => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          aria-label={`Select ${doc.name}`}
                          checked={selectedIds.includes(doc.id)}
                          onChange={() => toggleSelect(doc.id)}
                          className="rounded accent-[var(--ph-brand)]"
                        />
                      </td>
                      <td className="px-4 py-3.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-9 h-9 rounded-lg bg-[var(--ph-selected-bg)] text-[var(--ph-brand)] flex items-center justify-center font-mono text-[10px] font-semibold shrink-0">
                            {inferExtension(doc.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--ph-text-primary)] truncate">{doc.name}</div>
                            <div className="text-[11.5px] text-[var(--ph-text-muted)] flex items-center gap-1.5 mt-0.5">
                              <span>{doc.owner}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono">{doc.version}</span>
                              <span aria-hidden="true">·</span>
                              <span>{doc.updatedAt}</span>
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-[var(--ph-text-secondary)] whitespace-nowrap">{doc.folder}</td>
                      <td className="px-4 py-3.5"><StatusLabel status={doc.classification} /></td>
                      <td className="px-4 py-3.5 text-right font-mono text-[12px] text-[var(--ph-text-secondary)] tabular-nums">{doc.size}</td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                        <div className="inline-flex items-center gap-1">
                          <button type="button" onClick={() => openDocument(doc, 'editor')} aria-label={`Edit ${doc.name}`} className="p-1.5 rounded-md text-[var(--ph-text-muted)] hover:text-[var(--ph-brand)]">
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button type="button" onClick={() => toggleStar(doc.id)} aria-label={`Toggle star for ${doc.name}`} className={`p-1.5 rounded-md ${doc.starred ? 'text-amber-500' : 'text-[var(--ph-text-muted)]'}`}>
                            <Star className={`w-4 h-4 ${doc.starred ? 'fill-current' : ''}`} />
                          </button>
                          <button type="button" onClick={() => handleDownloadFile(doc)} aria-label={`Download ${doc.name}`} className="p-1.5 rounded-md text-[var(--ph-text-muted)] hover:text-[var(--ph-text-primary)]">
                            <Download className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredDocs.map(doc => (
                <div
                  key={doc.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => openDocument(doc, 'editor')}
                  onKeyDown={e => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      openDocument(doc, 'editor');
                    }
                  }}
                  className="bg-[var(--ph-surface)] border border-[var(--ph-border)] hover:border-[var(--ph-brand)] rounded-xl p-4 flex flex-col gap-3 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="w-10 h-10 rounded-lg bg-[var(--ph-selected-bg)] text-[var(--ph-brand)] flex items-center justify-center font-mono text-[11px] font-semibold shrink-0">
                      {inferExtension(doc.name)}
                    </span>
                    <button
                      type="button"
                      onClick={e => { e.stopPropagation(); toggleStar(doc.id); }}
                      className={`p-1 rounded-md ${doc.starred ? 'text-amber-500' : 'text-[var(--ph-text-muted)]'}`}
                    >
                      <Star className={`w-4 h-4 ${doc.starred ? 'fill-current' : ''}`} />
                    </button>
                  </div>
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold truncate">{doc.name}</div>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5 truncate">{doc.folder} · {doc.version}</div>
                  </div>
                  <div className="pt-3 mt-auto border-t border-[var(--ph-border)] flex items-center justify-between">
                    <StatusLabel status={doc.classification} />
                    <span className="font-mono text-[11.5px] text-[var(--ph-text-secondary)] tabular-nums">{doc.size}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Create / Upload Document Drawer */}
      <Drawer open={uploadOpen} onClose={() => setUploadOpen(false)} title="New Document" subtitle="Document Workspace">
        <form onSubmit={handleCreateDoc} className="flex flex-col gap-4 text-[13px]">
          <div
            onDragOver={e => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={e => { e.preventDefault(); setDragOver(false); handleFilePick(e.dataTransfer.files?.[0]); }}
            className={`border border-dashed rounded-xl p-4 text-center transition-colors ${dragOver ? 'border-[var(--ph-brand)] bg-[var(--ph-selected-bg)]' : 'border-[var(--ph-border-strong)] bg-[var(--ph-surface-secondary)]'}`}
          >
            <Upload className="w-5 h-5 text-[var(--ph-brand)] mx-auto mb-1.5" />
            <div className="font-medium">Drop a file to import content &amp; metadata</div>
            <label htmlFor="doc-file-picker" className={`${SecondaryBtn} mt-2 cursor-pointer py-1 px-3 text-[12px]`}>
              Choose File
            </label>
            <input id="doc-file-picker" type="file" onChange={e => handleFilePick(e.target.files?.[0])} className="sr-only" />
          </div>

          <div>
            <label htmlFor="doc-name" className="block font-medium mb-1">Document Name *</label>
            <input id="doc-name" required value={docName} onChange={e => setDocName(e.target.value)} placeholder="Incident_Response_Policy.md" className={InputClass} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="doc-folder" className="block font-medium mb-1">Folder</label>
              <select id="doc-folder" value={docFolder} onChange={e => setDocFolder(e.target.value)} className={`${SelectClass} w-full py-2`}>
                {allFolders.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>
            <div>
              <label htmlFor="doc-cat" className="block font-medium mb-1">Category</label>
              <select id="doc-cat" value={docCategory} onChange={e => setDocCategory(e.target.value as AppDocument['category'])} className={`${SelectClass} w-full py-2`}>
                <option value="Policy">Policy</option>
                <option value="Audit">Audit</option>
                <option value="Contract">Contract</option>
                <option value="Runbook">Runbook</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="doc-class" className="block font-medium mb-1">Classification</label>
              <select id="doc-class" value={docClass} onChange={e => setDocClass(e.target.value as AppDocument['classification'])} className={`${SelectClass} w-full py-2`}>
                <option value="Internal">Internal</option>
                <option value="Confidential">Confidential</option>
                <option value="Restricted">Restricted</option>
              </select>
            </div>
            <div>
              <label htmlFor="doc-tags" className="block font-medium mb-1">Tags</label>
              <input id="doc-tags" value={docTags} onChange={e => setDocTags(e.target.value)} placeholder="soc2, security" className={InputClass} />
            </div>
          </div>

          <div>
            <label htmlFor="doc-body" className="block font-medium mb-1">Document Content</label>
            <textarea id="doc-body" rows={6} value={docBody} onChange={e => setDocBody(e.target.value)} placeholder="Write policy notes, runbook steps, or contract terms…" className={`${InputClass} font-mono text-[12.5px]`} />
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setUploadOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}><Check className="w-4 h-4" /> Create Document</button>
          </div>
        </form>
      </Drawer>

      {/* Live Document Editor & Inspector Drawer */}
      <Drawer
        open={Boolean(selectedDoc)}
        onClose={() => setSelectedDocId(null)}
        title={selectedDoc?.name || 'Document'}
        subtitle={selectedDoc ? `${selectedDoc.folder} · ${selectedDoc.version} · ${selectedDoc.size}` : undefined}
      >
        {selectedDoc && (
          <div className="flex flex-col gap-4 h-full text-[13px]">
            <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
              {(
                [
                  { id: 'editor', label: 'Editor', icon: Edit3 },
                  { id: 'details', label: 'Metadata', icon: Shield },
                  { id: 'versions', label: `Versions (${getDocVersions(selectedDoc).length})`, icon: History },
                  { id: 'access', label: 'Access', icon: Users },
                ] as const
              ).map(t => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setInspectorTab(t.id)}
                    className={`flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-md text-[12px] font-medium whitespace-nowrap transition-colors ${
                      inspectorTab === t.id ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" /> {t.label}
                  </button>
                );
              })}
            </div>

            {inspectorTab === 'editor' && (
              <div className="flex flex-col gap-3 flex-1">
                <textarea
                  aria-label="Document content editor"
                  rows={14}
                  value={editorDraft}
                  onChange={e => setEditorDraft(e.target.value)}
                  className={`${InputClass} font-mono text-[12.5px] leading-relaxed flex-1`}
                />
                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--ph-border)]">
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => handleDownloadFile(selectedDoc)} className={SecondaryBtn}>
                      <Download className="w-4 h-4" /> Download
                    </button>
                    <button type="button" onClick={() => handleDuplicateDoc(selectedDoc)} className={SecondaryBtn}>
                      <Copy className="w-4 h-4" /> Duplicate
                    </button>
                  </div>
                  <button type="button" onClick={handleSaveContent} className={PrimaryBtn}>
                    <Check className="w-4 h-4" /> Save {bumpMinorVersion(selectedDoc.version || 'v1.0')}
                  </button>
                </div>
              </div>
            )}

            {inspectorTab === 'details' && (
              <div className="flex flex-col gap-4">
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="insp-folder" className="block text-[11.5px] text-[var(--ph-text-muted)] mb-1">Folder</label>
                    <select id="insp-folder" value={selectedDoc.folder} onChange={e => handleUpdateMeta(selectedDoc.id, { folder: e.target.value })} className={`${SelectClass} w-full py-1.5 text-[12.5px]`}>
                      {allFolders.map(f => <option key={f} value={f}>{f}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="insp-class" className="block text-[11.5px] text-[var(--ph-text-muted)] mb-1">Classification</label>
                    <select id="insp-class" value={selectedDoc.classification} onChange={e => handleUpdateMeta(selectedDoc.id, { classification: e.target.value as AppDocument['classification'] })} className={`${SelectClass} w-full py-1.5 text-[12.5px]`}>
                      <option value="Internal">Internal</option>
                      <option value="Confidential">Confidential</option>
                      <option value="Restricted">Restricted</option>
                    </select>
                  </div>
                </div>
                <div>
                  <div className="text-[11.5px] text-[var(--ph-text-muted)] flex items-center gap-1 mb-1">
                    <Tag className="w-3.5 h-3.5" /> Tags
                  </div>
                  <input
                    value={(selectedDoc.tags || []).join(', ')}
                    onChange={e =>
                      handleUpdateMeta(selectedDoc.id, {
                        tags: e.target.value.split(',').map(x => x.trim()).filter(Boolean),
                      })
                    }
                    className={InputClass}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4 pt-3 border-t border-[var(--ph-border)]">
                  <div>
                    <div className="text-[11.5px] text-[var(--ph-text-muted)]">Owner</div>
                    <div className="font-medium mt-0.5">{selectedDoc.owner}</div>
                  </div>
                  <div>
                    <div className="text-[11.5px] text-[var(--ph-text-muted)]">Updated</div>
                    <div className="font-medium mt-0.5 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-[var(--ph-text-muted)]" /> {selectedDoc.updatedAt}
                    </div>
                  </div>
                </div>
                <div className="pt-4 border-t border-[var(--ph-border)] flex justify-between">
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(selectedDoc.id)}
                    className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ph-error)] hover:underline"
                  >
                    <Trash2 className="w-4 h-4" /> Delete document
                  </button>
                </div>
              </div>
            )}

            {inspectorTab === 'versions' && (
              <div className="flex flex-col gap-2.5">
                {getDocVersions(selectedDoc).map(ver => (
                  <div key={`${ver.version}-${ver.savedAt}`} className="p-3.5 rounded-xl border border-[var(--ph-border)] bg-[var(--ph-surface-secondary)] flex items-center justify-between gap-3">
                    <div>
                      <div className="font-mono font-semibold text-[var(--ph-text-primary)]">{ver.version}</div>
                      <div className="text-[11.5px] text-[var(--ph-text-muted)]">{ver.author} · {ver.savedAt}</div>
                    </div>
                    <button type="button" onClick={() => handleRestoreVersion(ver)} className={`${SecondaryBtn} py-1 px-2.5 text-[12px]`}>
                      <RotateCcw className="w-3.5 h-3.5" /> Load
                    </button>
                  </div>
                ))}
              </div>
            )}

            {inspectorTab === 'access' && (
              <div className="flex flex-col gap-4">
                <div className="flex gap-2">
                  <input
                    value={newShareInput}
                    onChange={e => setNewShareInput(e.target.value)}
                    placeholder="Add team, group, or user name…"
                    list="doc-share-options"
                    className={`${InputClass} py-1.5 text-[12.5px]`}
                  />
                  <datalist id="doc-share-options">
                    {state.accessGroups.map(g => <option key={g.id} value={g.name} />)}
                    {state.users.map(u => <option key={u.id} value={u.name} />)}
                  </datalist>
                  <button type="button" onClick={handleAddShare} className={PrimaryBtn}>Grant</button>
                </div>
                <div className="divide-y divide-[var(--ph-border)] border border-[var(--ph-border)] rounded-xl">
                  {(selectedDoc.sharedWith || []).map(member => (
                    <div key={member} className="px-3.5 py-2.5 flex items-center justify-between">
                      <span className="font-medium">{member}</span>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateMeta(selectedDoc.id, {
                            sharedWith: (selectedDoc.sharedWith || []).filter(m => m !== member),
                          })
                        }
                        className="text-[12px] text-[var(--ph-error)] hover:underline"
                      >
                        Revoke
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </Drawer>

      {/* New Folder Modal */}
      <Modal open={newFolderOpen} onClose={() => setNewFolderOpen(false)} title="Create Folder" maxWidth="max-w-sm">
        <form onSubmit={handleCreateFolder} className="flex flex-col gap-4">
          <input required value={newFolderName} onChange={e => setNewFolderName(e.target.value)} placeholder="e.g. Board Materials" className={InputClass} aria-label="Folder name" />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setNewFolderOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Create Folder</button>
          </div>
        </form>
      </Modal>

      {/* Delete Modal */}
      <Modal open={Boolean(deleteConfirmId)} onClose={() => setDeleteConfirmId(null)} title="Delete Document?" maxWidth="max-w-sm">
        <p className="text-[13px] text-[var(--ph-text-secondary)] mb-5">
          Removes the document and its local revision history from this workspace.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteConfirmId(null)} className={SecondaryBtn}>Cancel</button>
          <button type="button" onClick={() => deleteConfirmId && handleDeleteDoc(deleteConfirmId)} className={DangerBtn}>Delete</button>
        </div>
      </Modal>
    </div>
  );
};
