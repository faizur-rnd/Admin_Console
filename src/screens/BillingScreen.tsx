import React, { useEffect, useMemo, useState } from 'react';
import {
  CreditCard,
  Download,
  FileText,
  Receipt,
  Check,
  Search,
  TrendingUp,
  Users,
  Briefcase,
  Puzzle,
  Building2,
  Plus,
  Trash2,
  CheckCircle2,
  Copy,
  Send,
  Edit3,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts';
import { useApp, exportToCsv } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { HIRING_PLAN_ENTITLEMENTS } from '../lib/hiringEngine';
import type { HiringPlanId } from '../types';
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

type BillingTab = 'overview' | 'invoices' | 'plans' | 'revenue';

interface InvoiceLineItem {
  id: string;
  description: string;
  qty: number;
  unitPrice: number;
}

interface InvoiceItem {
  id: string;
  invoiceNo: string;
  customerName: string;
  billingPeriod: string;
  issueDate: string;
  dueDate: string;
  planLabel: string;
  seats: number;
  lineItems: InvoiceLineItem[];
  discount: number;
  taxRatePct: number;
  status: 'Paid' | 'Pending' | 'Overdue' | 'Draft';
  paidAt?: string;
  notes?: string;
}

interface BillingProfile {
  billingEmail: string;
  paymentMethod: string;
  cardLast4: string;
  paymentTerms: string;
  taxId: string;
  defaultTaxRate: number;
}

const PLAN_DETAILS: Record<
  HiringPlanId,
  {
    id: HiringPlanId;
    name: string;
    audience: string;
    monthly: number;
    annualPerMonth: number;
    seatsLimit: string;
    storageLimit: string;
    support: string;
    highlights: string[];
  }
> = {
  essential: {
    id: 'essential',
    name: 'Essential',
    audience: 'For early-stage teams',
    monthly: 149,
    annualPerMonth: 119,
    seatsLimit: 'Up to 25 seats',
    storageLimit: '10 GB workspace',
    support: 'Standard email support',
    highlights: [
      'Core dashboards, org hierarchy, and IAM directory',
      'Up to 5 published jobs & 250 active candidates',
      'Standard workflow approvals & audit logs',
    ],
  },
  professional: {
    id: 'professional',
    name: 'Professional',
    audience: 'For scaling operations',
    monthly: 399,
    annualPerMonth: 329,
    seatsLimit: 'Up to 150 seats',
    storageLimit: '100 GB workspace',
    support: 'Priority business support',
    highlights: [
      'Full RBAC permission matrix & access groups',
      'Up to 25 published jobs & 2,500 active candidates',
      'Shared Plugin Manager with webhooks & retries',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    audience: 'For global multi-tenant orgs',
    monthly: 980,
    annualPerMonth: 820,
    seatsLimit: 'Unlimited seats',
    storageLimit: '1 TB workspace',
    support: 'Dedicated CSM & 99.95% SLA',
    highlights: [
      'Dual-control approvals & custom retention policies',
      'Unlimited jobs, candidates, and custom workflow nodes',
      'Global operations console & dedicated audit exports',
    ],
  },
};

const BASE_REVENUE_MONTHS = [
  { month: 'Jul', recurring: 18400, expansion: 2400 },
  { month: 'Aug', recurring: 19800, expansion: 2900 },
  { month: 'Sep', recurring: 21200, expansion: 3100 },
  { month: 'Oct', recurring: 22900, expansion: 3800 },
  { month: 'Nov', recurring: 24750, expansion: 4100 },
];

const INITIAL_INVOICES: InvoiceItem[] = [
  {
    id: 'inv-2026-12',
    invoiceNo: 'INV-2026-0124',
    customerName: 'Meridian Global Holdings',
    billingPeriod: 'Dec 01 – Dec 31, 2026',
    issueDate: 'Dec 01, 2026',
    dueDate: 'Dec 31, 2026',
    planLabel: 'Professional',
    seats: 48,
    discount: 0,
    taxRatePct: 0,
    status: 'Pending',
    notes: 'Net 30 wire transfer or corporate card settlement.',
    lineItems: [
      { id: 'li-1', description: 'ADM CON Professional Platform Subscription', qty: 1, unitPrice: 399 },
      { id: 'li-2', description: 'Shared Plugin Webhook Pack (50k events)', qty: 1, unitPrice: 60 },
      { id: 'li-3', description: 'Compliance Audit Archive Retention (12 mo)', qty: 1, unitPrice: 40 },
    ],
  },
  {
    id: 'inv-2026-11',
    invoiceNo: 'INV-2026-0118',
    customerName: 'Meridian Global Holdings',
    billingPeriod: 'Nov 01 – Nov 30, 2026',
    issueDate: 'Nov 01, 2026',
    dueDate: 'Nov 30, 2026',
    planLabel: 'Professional',
    seats: 46,
    discount: 40,
    taxRatePct: 0,
    status: 'Paid',
    paidAt: 'Nov 18, 2026',
    lineItems: [
      { id: 'li-4', description: 'ADM CON Professional Platform Subscription', qty: 1, unitPrice: 399 },
      { id: 'li-5', description: 'Shared Plugin Webhook Pack (50k events)', qty: 1, unitPrice: 60 },
      { id: 'li-6', description: 'Compliance Audit Archive Retention (12 mo)', qty: 1, unitPrice: 40 },
    ],
  },
  {
    id: 'inv-2026-10',
    invoiceNo: 'INV-2026-0109',
    customerName: 'Meridian Global Holdings',
    billingPeriod: 'Oct 01 – Oct 31, 2026',
    issueDate: 'Oct 01, 2026',
    dueDate: 'Oct 31, 2026',
    planLabel: 'Professional',
    seats: 44,
    discount: 0,
    taxRatePct: 0,
    status: 'Paid',
    paidAt: 'Oct 15, 2026',
    lineItems: [
      { id: 'li-7', description: 'ADM CON Professional Platform Subscription', qty: 1, unitPrice: 399 },
      { id: 'li-8', description: 'Shared Plugin Webhook Pack (50k events)', qty: 1, unitPrice: 60 },
    ],
  },
  {
    id: 'inv-2026-09',
    invoiceNo: 'INV-2026-0097',
    customerName: 'EMEA Operations Hub',
    billingPeriod: 'Sep 01 – Sep 30, 2026',
    issueDate: 'Sep 01, 2026',
    dueDate: 'Sep 30, 2026',
    planLabel: 'Essential',
    seats: 24,
    discount: 0,
    taxRatePct: 0,
    status: 'Paid',
    paidAt: 'Sep 21, 2026',
    lineItems: [
      { id: 'li-9', description: 'ADM CON Essential Platform Subscription', qty: 1, unitPrice: 149 },
    ],
  },
];

function calcInvoiceTotals(inv: Pick<InvoiceItem, 'lineItems' | 'discount' | 'taxRatePct'>) {
  const subtotal = inv.lineItems.reduce((sum, li) => sum + Math.max(0, li.qty) * Math.max(0, li.unitPrice), 0);
  const taxable = Math.max(0, subtotal - Math.max(0, inv.discount));
  const tax = Math.round(taxable * (Math.max(0, inv.taxRatePct) / 100) * 100) / 100;
  const total = Math.round((taxable + tax) * 100) / 100;
  return { subtotal, tax, total };
}

function formatUsd(n: number): string {
  return `$${n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export const BillingScreen: React.FC = () => {
  const { state, navigate, updateState, workspaceMembers, toast } = useApp();
  const { displayName, isPlatformAdmin } = useAuth();

  const storageKey = `admcon:${state.orgProfile.tenantId}:billing_v2`;
  const [invoices, setInvoices] = useState<InvoiceItem[]>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:invoices`);
      if (raw) {
        const parsed = JSON.parse(raw) as InvoiceItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage failure
    }
    return INITIAL_INVOICES;
  });

  const [profile, setProfile] = useState<BillingProfile>(() => {
    try {
      const raw = localStorage.getItem(`${storageKey}:profile`);
      if (raw) return JSON.parse(raw) as BillingProfile;
    } catch {
      // ignore storage failure
    }
    return {
      billingEmail: `finance@${state.orgProfile.domain}`,
      paymentMethod: 'Corporate Card',
      cardLast4: '4242',
      paymentTerms: 'Net 30',
      taxId: state.orgProfile.taxId || 'EXEMPT-B2B',
      defaultTaxRate: 0,
    };
  });

  useEffect(() => {
    try {
      localStorage.setItem(`${storageKey}:invoices`, JSON.stringify(invoices));
    } catch {
      // ignore quota error
    }
  }, [invoices, storageKey]);

  useEffect(() => {
    try {
      localStorage.setItem(`${storageKey}:profile`, JSON.stringify(profile));
    } catch {
      // ignore quota error
    }
  }, [profile, storageKey]);

  const [tab, setTab] = useState<BillingTab>('overview');
  const [cadence, setCadence] = useState<'monthly' | 'annual'>('monthly');
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [invoiceStatus, setInvoiceStatus] = useState<'All' | InvoiceItem['status']>('All');
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  // Create invoice drawer state
  const [createOpen, setCreateOpen] = useState(false);
  const [newCustomer, setNewCustomer] = useState(state.orgProfile.legalName);
  const [newPeriod, setNewPeriod] = useState('Jan 01 – Jan 31, 2027');
  const [newDue, setNewDue] = useState('Jan 31, 2027');
  const [newDiscount, setNewDiscount] = useState('0');
  const [newTaxRate, setNewTaxRate] = useState(String(profile.defaultTaxRate));
  const [newNotes, setNewNotes] = useState('');
  const [newLineItems, setNewLineItems] = useState<InvoiceLineItem[]>([
    { id: 'nli-1', description: 'ADM CON Subscription Fee', qty: 1, unitPrice: 399 },
  ]);

  // Edit billing profile modal state
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [draftProfile, setDraftProfile] = useState<BillingProfile>(profile);

  const activePlanId = state.modules.hiring.settings.planId;
  const entitlement = HIRING_PLAN_ENTITLEMENTS[activePlanId] || HIRING_PLAN_ENTITLEMENTS.professional;
  const activePlanMeta = PLAN_DETAILS[activePlanId] || PLAN_DETAILS.professional;

  const activeUsers = state.users.filter(u => u.status !== 'Deactivated').length;
  const seatCount = workspaceMembers.length > 0 ? workspaceMembers.length : activeUsers;
  const activeJobs = state.modules.hiring.jobs.filter(j => j.status === 'Published').length;
  const activeCandidates = state.modules.hiring.candidates.filter(c => c.status === 'Active').length;
  const installedPlugins = state.modules.plugins.plugins.filter(p => p.installed).length;

  const selectedInvoice = useMemo(
    () => invoices.find(i => i.id === selectedInvoiceId) || null,
    [invoices, selectedInvoiceId]
  );

  const summary = useMemo(() => {
    let collected = 0;
    let outstanding = 0;
    let overdue = 0;
    invoices.forEach(inv => {
      const { total } = calcInvoiceTotals(inv);
      if (inv.status === 'Paid') collected += total;
      else if (inv.status === 'Overdue') {
        outstanding += total;
        overdue += total;
      } else if (inv.status === 'Pending') {
        outstanding += total;
      }
    });
    return { collected, outstanding, overdue };
  }, [invoices]);

  const revenueChartData = useMemo(() => {
    const planMrr = cadence === 'annual' ? activePlanMeta.annualPerMonth : activePlanMeta.monthly;
    const decRecurring = Math.max(25000, Math.round(summary.collected + planMrr * 50));
    const decExpansion = Math.max(2800, Math.round(summary.outstanding * 4 + installedPlugins * 380));
    return [
      ...BASE_REVENUE_MONTHS,
      { month: 'Dec', recurring: decRecurring, expansion: decExpansion },
    ];
  }, [activePlanMeta, cadence, installedPlugins, summary.collected, summary.outstanding]);

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return invoices.filter(inv => {
      const matchStatus = invoiceStatus === 'All' || inv.status === invoiceStatus;
      const matchQ =
        !q ||
        inv.invoiceNo.toLowerCase().includes(q) ||
        inv.customerName.toLowerCase().includes(q) ||
        inv.billingPeriod.toLowerCase().includes(q) ||
        inv.planLabel.toLowerCase().includes(q);
      return matchStatus && matchQ;
    });
  }, [invoices, invoiceSearch, invoiceStatus]);

  const logBillingAudit = (title: string, meta: string, category: 'success' | 'info' | 'warning' = 'info') => {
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

  const handlePlanChange = (nextPlan: HiringPlanId) => {
    if (!isPlatformAdmin) {
      toast('Only Platform Administrators can switch active plan entitlements.', 'warning');
      return;
    }
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        hiring: {
          ...prev.modules.hiring,
          settings: { ...prev.modules.hiring.settings, planId: nextPlan },
        },
      },
    }));
    logBillingAudit(
      `Subscription plan switched to ${PLAN_DETAILS[nextPlan].name}`,
      `Updated by ${displayName} · Billing Console`,
      'success'
    );
    toast(`Workspace plan switched to ${PLAN_DETAILS[nextPlan].name}`, 'success');
  };

  const handleCreateInvoice = (e: React.FormEvent, status: InvoiceItem['status']) => {
    e.preventDefault();
    const validLines = newLineItems.filter(li => li.description.trim() && li.qty > 0);
    if (validLines.length === 0) {
      toast('Add at least one invoice line item', 'warning');
      return;
    }
    const nextNum = 125 + invoices.length;
    const inv: InvoiceItem = {
      id: generateId('inv'),
      invoiceNo: `INV-2026-0${nextNum}`,
      customerName: newCustomer.trim() || state.orgProfile.legalName,
      billingPeriod: newPeriod.trim() || formatIsoDateNow(),
      issueDate: formatIsoDateNow(),
      dueDate: newDue.trim() || formatIsoDateNow(),
      planLabel: activePlanMeta.name,
      seats: seatCount,
      lineItems: validLines,
      discount: Math.max(0, Number(newDiscount) || 0),
      taxRatePct: Math.max(0, Math.min(40, Number(newTaxRate) || 0)),
      status,
      notes: newNotes.trim() || undefined,
    };
    const { total } = calcInvoiceTotals(inv);
    setInvoices(prev => [inv, ...prev]);
    logBillingAudit(
      `Invoice ${inv.invoiceNo} created (${status})`,
      `${inv.customerName} · ${formatUsd(total)}`,
      status === 'Pending' ? 'info' : 'success'
    );
    setCreateOpen(false);
    setNewLineItems([{ id: generateId('li'), description: 'ADM CON Subscription Fee', qty: 1, unitPrice: activePlanMeta.monthly }]);
    setNewDiscount('0');
    setNewNotes('');
    setSelectedInvoiceId(inv.id);
    toast(`${inv.invoiceNo} created (${formatUsd(total)})`, 'success');
  };

  const updateInvoiceStatus = (id: string, status: InvoiceItem['status']) => {
    const target = invoices.find(i => i.id === id);
    if (!target) return;
    setInvoices(prev =>
      prev.map(inv =>
        inv.id === id
          ? {
              ...inv,
              status,
              paidAt: status === 'Paid' ? formatIsoDateNow() : inv.paidAt,
            }
          : inv
      )
    );
    logBillingAudit(
      `Invoice ${target.invoiceNo} marked ${status}`,
      `${target.customerName} · ${formatUsd(calcInvoiceTotals(target).total)}`,
      status === 'Paid' ? 'success' : 'info'
    );
    toast(`${target.invoiceNo} marked ${status}`, 'success');
  };

  const handleDuplicateInvoice = (inv: InvoiceItem) => {
    const copy: InvoiceItem = {
      ...inv,
      id: generateId('inv'),
      invoiceNo: `INV-2026-0${125 + invoices.length}`,
      issueDate: formatIsoDateNow(),
      status: 'Draft',
      paidAt: undefined,
      lineItems: inv.lineItems.map(li => ({ ...li, id: generateId('li') })),
    };
    setInvoices(prev => [copy, ...prev]);
    setSelectedInvoiceId(copy.id);
    toast(`Duplicated as ${copy.invoiceNo}`, 'success');
  };

  const handleDeleteInvoice = (id: string) => {
    const target = invoices.find(i => i.id === id);
    setInvoices(prev => prev.filter(i => i.id !== id));
    setDeleteTargetId(null);
    if (selectedInvoiceId === id) setSelectedInvoiceId(null);
    if (target) {
      logBillingAudit(`Invoice ${target.invoiceNo} deleted`, `Removed by ${displayName}`, 'warning');
      toast(`Deleted ${target.invoiceNo}`, 'info');
    }
  };

  const handleDownloadInvoice = (inv: InvoiceItem) => {
    const { subtotal, tax, total } = calcInvoiceTotals(inv);
    const lines = [
      `ADM CON INVOICE — ${inv.invoiceNo}`,
      `Billed To: ${inv.customerName} (${state.orgProfile.tenantId})`,
      `Billing Period: ${inv.billingPeriod}`,
      `Issue Date: ${inv.issueDate} | Due Date: ${inv.dueDate}`,
      `Status: ${inv.status}${inv.paidAt ? ` (Paid ${inv.paidAt})` : ''}`,
      ``,
      `LINE ITEMS:`,
      ...inv.lineItems.map(
        li => `- ${li.description} | Qty ${li.qty} × ${formatUsd(li.unitPrice)} = ${formatUsd(li.qty * li.unitPrice)}`
      ),
      ``,
      `Subtotal: ${formatUsd(subtotal)}`,
      `Discount: -${formatUsd(inv.discount)}`,
      `Tax (${inv.taxRatePct}%): ${formatUsd(tax)}`,
      `TOTAL: ${formatUsd(total)}`,
      inv.notes ? `\nNotes: ${inv.notes}` : '',
    ];
    downloadTextFile(`${inv.invoiceNo}.txt`, lines.join('\n'), 'text/plain;charset=utf-8');
    toast(`${inv.invoiceNo} downloaded`, 'success');
  };

  const saveBillingProfile = (e: React.FormEvent) => {
    e.preventDefault();
    setProfile(draftProfile);
    setProfileModalOpen(false);
    logBillingAudit(
      'Billing profile updated',
      `${draftProfile.paymentMethod} · ${draftProfile.paymentTerms}`,
      'info'
    );
    toast('Billing profile saved', 'success');
  };

  const gridColor = state.darkMode ? '#263B40' : '#DCE6E2';
  const tickColor = state.darkMode ? '#899D98' : '#5F706D';
  const newDraftTotals = calcInvoiceTotals({
    lineItems: newLineItems,
    discount: Number(newDiscount) || 0,
    taxRatePct: Number(newTaxRate) || 0,
  });

  const quotaBars = [
    { label: 'Published Job Requisitions', used: activeJobs, max: entitlement.maxActiveJobs, icon: Briefcase },
    { label: 'Active Candidates', used: activeCandidates, max: entitlement.maxCandidates, icon: Users },
    { label: 'Installed Plugins', used: installedPlugins, max: Math.max(12, installedPlugins + 4), icon: Puzzle },
    { label: 'Registered Documents', used: state.documents.length, max: 250, icon: FileText },
  ];

  return (
    <div className="flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight text-[var(--ph-text-primary)]">
            Billing &amp; Subscriptions
          </h1>
          <p className="text-[14px] text-[var(--ph-text-secondary)] mt-1">
            Issue and settle invoices, manage plan entitlements, monitor quotas, and track recurring revenue.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              exportToCsv(
                'adm-con-invoices.csv',
                ['Invoice No', 'Customer', 'Period', 'Issue Date', 'Due Date', 'Status', 'Tax %', 'Total USD'],
                invoices.map(i => {
                  const { total } = calcInvoiceTotals(i);
                  return [i.invoiceNo, i.customerName, i.billingPeriod, i.issueDate, i.dueDate, i.status, i.taxRatePct, total.toFixed(2)];
                })
              );
              toast('Invoice ledger exported (CSV)', 'success');
            }}
            className={SecondaryBtn}
          >
            <Download className="w-4 h-4" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => {
              setNewCustomer(state.orgProfile.legalName);
              setNewTaxRate(String(profile.defaultTaxRate));
              setCreateOpen(true);
            }}
            className={PrimaryBtn}
          >
            <Plus className="w-4 h-4" /> Create Invoice
          </button>
        </div>
      </div>

      {/* Sub Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] w-fit">
        {(
          [
            { id: 'overview', label: 'Overview' },
            { id: 'invoices', label: `Invoices (${invoices.length})` },
            { id: 'plans', label: 'Plans & Quotas' },
            { id: 'revenue', label: 'Revenue Analytics' },
          ] as const
        ).map(t => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-1.5 rounded-md text-[13px] font-medium transition-colors whitespace-nowrap ${
              tab === t.id
                ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs'
                : 'text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview Tab */}
      {tab === 'overview' && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Card className="p-5">
              <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
                <span>Active Plan</span>
                <CreditCard className="w-4 h-4 text-[var(--ph-brand)]" />
              </div>
              <div className="text-[22px] font-semibold text-[var(--ph-text-primary)] mt-1.5">
                {activePlanMeta.name}
              </div>
              <div className="text-[12.5px] text-[var(--ph-text-secondary)] mt-1 tabular-nums">
                {formatUsd(cadence === 'annual' ? activePlanMeta.annualPerMonth : activePlanMeta.monthly)} / mo · {seatCount} seats
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
                <span>Collected Revenue</span>
                <CheckCircle2 className="w-4 h-4 text-[var(--ph-success)]" />
              </div>
              <div className="text-[24px] font-semibold tabular-nums text-[var(--ph-text-primary)] mt-1.5">
                {formatUsd(summary.collected)}
              </div>
              <div className="text-[12.5px] text-[var(--ph-text-secondary)] mt-1">
                {invoices.filter(i => i.status === 'Paid').length} paid invoice(s)
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
                <span>Outstanding Balance</span>
                <Receipt className="w-4 h-4 text-[var(--ph-warning)]" />
              </div>
              <div className="text-[24px] font-semibold tabular-nums text-[var(--ph-text-primary)] mt-1.5">
                {formatUsd(summary.outstanding)}
              </div>
              <div className="text-[12.5px] text-[var(--ph-text-secondary)] mt-1">
                {invoices.filter(i => i.status === 'Pending' || i.status === 'Overdue').length} open invoice(s)
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between text-[12px] text-[var(--ph-text-muted)]">
                <span>Projected MRR</span>
                <TrendingUp className="w-4 h-4 text-[var(--ph-brand)]" />
              </div>
              <div className="text-[24px] font-semibold tabular-nums text-[var(--ph-text-primary)] mt-1.5">
                ${(revenueChartData[revenueChartData.length - 1].recurring / 1000).toFixed(1)}k
              </div>
              <div className="text-[12.5px] text-[var(--ph-success)] mt-1">Live from invoice ledger</div>
            </Card>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <Card className="lg:col-span-7 p-6 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-[16px] font-semibold text-[var(--ph-text-primary)]">Usage &amp; Module Quotas</h2>
                  <p className="text-[13px] text-[var(--ph-text-secondary)] mt-0.5">
                    Live consumption across your active workspace modules.
                  </p>
                </div>
                <button type="button" onClick={() => navigate('HIRE-09')} className="text-[12.5px] font-medium text-[var(--ph-brand)] hover:underline">
                  Manage limits
                </button>
              </div>
              <div className="flex flex-col gap-4">
                {quotaBars.map(q => {
                  const Icon = q.icon;
                  const pct = Math.min(100, Math.round((q.used / Math.max(1, q.max)) * 100));
                  return (
                    <div key={q.label} className="flex flex-col gap-1.5">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="flex items-center gap-2 font-medium text-[var(--ph-text-primary)]">
                          <Icon className="w-4 h-4 text-[var(--ph-text-muted)]" />
                          {q.label}
                        </span>
                        <span className="font-mono text-[12px] text-[var(--ph-text-secondary)] tabular-nums">
                          {q.used} / {q.max} ({pct}%)
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[var(--ph-surface-secondary)] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            pct >= 90 ? 'bg-[var(--ph-error)]' : pct >= 70 ? 'bg-[var(--ph-warning)]' : 'bg-[var(--ph-brand)]'
                          }`}
                          style={{ width: `${Math.max(3, pct)}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="lg:col-span-5 p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Building2 className="w-4 h-4 text-[var(--ph-brand)]" />
                  <h2 className="text-[16px] font-semibold text-[var(--ph-text-primary)]">Billing Profile</h2>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setDraftProfile(profile);
                    setProfileModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[var(--ph-brand)] hover:underline"
                >
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 text-[13px] pt-2 border-t border-[var(--ph-border)]">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ph-text-muted)]">Legal Entity</span>
                  <span className="font-medium text-right">{state.orgProfile.legalName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ph-text-muted)]">Billing Email</span>
                  <span className="text-right truncate">{profile.billingEmail}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ph-text-muted)]">Payment Method</span>
                  <span className="font-medium text-right">
                    {profile.paymentMethod} {profile.paymentMethod === 'Corporate Card' ? `···· ${profile.cardLast4}` : ''}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ph-text-muted)]">Terms / Default Tax</span>
                  <span className="font-mono text-[12px]">{profile.paymentTerms} · {profile.defaultTaxRate}%</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ph-text-muted)]">Tax ID</span>
                  <span className="font-mono text-[12px]">{profile.taxId}</span>
                </div>
              </div>
            </Card>
          </div>

          <Card className="overflow-x-auto">
            <div className="px-5 py-4 border-b border-[var(--ph-border)] flex items-center justify-between">
              <h2 className="text-[15px] font-semibold text-[var(--ph-text-primary)]">Recent Invoices</h2>
              <button
                type="button"
                onClick={() => setTab('invoices')}
                className="text-[13px] font-medium text-[var(--ph-brand)] hover:underline"
              >
                Manage all invoices
              </button>
            </div>
            <table className="w-full text-left border-collapse text-[13px]">
              <thead className="bg-[var(--ph-surface-secondary)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                <tr>
                  <th className="px-5 py-2.5 font-medium">Invoice</th>
                  <th className="px-5 py-2.5 font-medium">Customer</th>
                  <th className="px-5 py-2.5 font-medium">Due Date</th>
                  <th className="px-5 py-2.5 font-medium">Status</th>
                  <th className="px-5 py-2.5 font-medium text-right">Total</th>
                  <th className="px-5 py-2.5 font-medium text-right">Quick Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--ph-border)]">
                {invoices.slice(0, 4).map(inv => {
                  const { total } = calcInvoiceTotals(inv);
                  return (
                    <tr
                      key={inv.id}
                      onClick={() => setSelectedInvoiceId(inv.id)}
                      className="hover:bg-[var(--ph-surface-secondary)]/70 cursor-pointer"
                    >
                      <td className="px-5 py-3 font-mono font-medium text-[var(--ph-text-primary)]">{inv.invoiceNo}</td>
                      <td className="px-5 py-3 text-[var(--ph-text-secondary)]">{inv.customerName}</td>
                      <td className="px-5 py-3 text-[var(--ph-text-secondary)]">{inv.dueDate}</td>
                      <td className="px-5 py-3">
                        <StatusLabel
                          status={inv.status}
                          tone={inv.status === 'Paid' ? 'success' : inv.status === 'Overdue' ? 'danger' : inv.status === 'Draft' ? 'neutral' : 'warning'}
                        />
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-medium">{formatUsd(total)}</td>
                      <td className="px-5 py-3 text-right" onClick={e => e.stopPropagation()}>
                        {inv.status !== 'Paid' ? (
                          <button
                            type="button"
                            onClick={() => updateInvoiceStatus(inv.id, 'Paid')}
                            className="text-[12.5px] font-medium text-[var(--ph-brand)] hover:underline"
                          >
                            Mark Paid
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDownloadInvoice(inv)}
                            className="text-[12.5px] font-medium text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]"
                          >
                            Receipt
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </Card>
        </>
      )}

      {/* Invoices Tab */}
      {tab === 'invoices' && (
        <div className="flex flex-col gap-4">
          <Card className="p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={invoiceSearch}
                onChange={e => setInvoiceSearch(e.target.value)}
                placeholder="Search invoice #, customer, or billing period…"
                className={`${InputClass} pl-9 py-1.5 text-[13px]`}
              />
            </div>
            <select
              aria-label="Filter invoices by status"
              value={invoiceStatus}
              onChange={e => setInvoiceStatus(e.target.value as typeof invoiceStatus)}
              className={`${SelectClass} py-1.5 text-[12.5px]`}
            >
              <option value="All">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Pending">Pending</option>
              <option value="Overdue">Overdue</option>
              <option value="Draft">Draft</option>
            </select>
          </Card>

          {filteredInvoices.length === 0 ? (
            <EmptyStateCard
              icon={<Receipt className="w-5 h-5" />}
              title="No matching invoices"
              description="Adjust your search or status filter, or issue a new invoice for your tenant."
              actionLabel="Create Invoice"
              onAction={() => setCreateOpen(true)}
            />
          ) : (
            <Card className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[11.5px] text-[var(--ph-text-muted)] uppercase">
                  <tr>
                    <th className="px-5 py-3 font-medium">Invoice</th>
                    <th className="px-5 py-3 font-medium">Customer</th>
                    <th className="px-5 py-3 font-medium">Period</th>
                    <th className="px-5 py-3 font-medium">Status</th>
                    <th className="px-5 py-3 font-medium text-right">Tax</th>
                    <th className="px-5 py-3 font-medium text-right">Total</th>
                    <th className="px-5 py-3 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--ph-border)]">
                  {filteredInvoices.map(inv => {
                    const { total, tax } = calcInvoiceTotals(inv);
                    return (
                      <tr
                        key={inv.id}
                        onClick={() => setSelectedInvoiceId(inv.id)}
                        className="hover:bg-[var(--ph-surface-secondary)]/70 cursor-pointer"
                      >
                        <td className="px-5 py-3.5 font-mono font-medium text-[var(--ph-text-primary)]">{inv.invoiceNo}</td>
                        <td className="px-5 py-3.5 text-[var(--ph-text-secondary)]">{inv.customerName}</td>
                        <td className="px-5 py-3.5 text-[var(--ph-text-secondary)] whitespace-nowrap">{inv.billingPeriod}</td>
                        <td className="px-5 py-3.5">
                          <StatusLabel
                            status={inv.status}
                            tone={inv.status === 'Paid' ? 'success' : inv.status === 'Overdue' ? 'danger' : inv.status === 'Draft' ? 'neutral' : 'warning'}
                          />
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[var(--ph-text-muted)]">
                          {inv.taxRatePct === 0 ? '0% (No GST)' : formatUsd(tax)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono tabular-nums font-medium">{formatUsd(total)}</td>
                        <td className="px-5 py-3.5 text-right whitespace-nowrap" onClick={e => e.stopPropagation()}>
                          <div className="inline-flex items-center gap-2">
                            {inv.status === 'Draft' && (
                              <button
                                type="button"
                                onClick={() => updateInvoiceStatus(inv.id, 'Pending')}
                                className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
                              >
                                Send
                              </button>
                            )}
                            {inv.status !== 'Paid' && (
                              <button
                                type="button"
                                onClick={() => updateInvoiceStatus(inv.id, 'Paid')}
                                className="text-[12px] font-medium text-[var(--ph-success)] hover:underline"
                              >
                                Mark Paid
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDownloadInvoice(inv)}
                              aria-label={`Download ${inv.invoiceNo}`}
                              className="p-1 text-[var(--ph-text-muted)] hover:text-[var(--ph-text-primary)]"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Card>
          )}
        </div>
      )}

      {/* Plans Tab */}
      {tab === 'plans' && (
        <div className="flex flex-col gap-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-[13.5px] text-[var(--ph-text-secondary)]">
              Compare tenant limits and switch active entitlements (Platform Admin required).
            </p>
            <div className="inline-flex items-center p-1 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
              <button
                type="button"
                onClick={() => setCadence('monthly')}
                className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${
                  cadence === 'monthly' ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)]'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setCadence('annual')}
                className={`px-3 py-1 rounded-md text-[12.5px] font-medium transition-colors ${
                  cadence === 'annual' ? 'bg-[var(--ph-surface)] text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-secondary)]'
                }`}
              >
                Annual (Save 18%)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {Object.values(PLAN_DETAILS).map(plan => {
              const isCurrent = plan.id === activePlanId;
              const price = cadence === 'annual' ? plan.annualPerMonth : plan.monthly;
              return (
                <Card
                  key={plan.id}
                  className={`p-6 flex flex-col gap-4 ${isCurrent ? 'border-[var(--ph-brand)] ring-1 ring-[var(--ph-brand)]' : ''}`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-[18px] font-semibold text-[var(--ph-text-primary)]">{plan.name}</h3>
                      {isCurrent && <StatusLabel status="Current Plan" tone="primary" />}
                    </div>
                    <p className="text-[13px] text-[var(--ph-text-muted)] mt-0.5">{plan.audience}</p>
                  </div>
                  <div className="py-3 border-y border-[var(--ph-border)]">
                    <div className="text-[30px] font-semibold tabular-nums text-[var(--ph-text-primary)]">
                      ${price}
                      <span className="text-[13px] font-normal text-[var(--ph-text-muted)]"> / month</span>
                    </div>
                    <div className="text-[12px] text-[var(--ph-text-muted)] mt-1">
                      {plan.seatsLimit} · {plan.storageLimit}
                    </div>
                  </div>
                  <ul className="flex flex-col gap-2.5 text-[13px] text-[var(--ph-text-secondary)] flex-1">
                    {plan.highlights.map(item => (
                      <li key={item} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[var(--ph-brand)] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  <button
                    type="button"
                    disabled={isCurrent}
                    onClick={() => handlePlanChange(plan.id)}
                    className={`${isCurrent ? SecondaryBtn : PrimaryBtn} w-full`}
                  >
                    {isCurrent ? 'Active Plan' : `Switch to ${plan.name}`}
                  </button>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Revenue Analytics Tab */}
      {tab === 'revenue' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <Card className="p-6 flex flex-col gap-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--ph-text-primary)]">Recurring Revenue Trend</h2>
              <p className="text-[12.5px] text-[var(--ph-text-muted)]">
                December updates dynamically as invoices are collected
              </p>
            </div>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={revenueChartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="month" stroke={tickColor} fontSize={12} />
                  <YAxis stroke={tickColor} fontSize={12} tickFormatter={v => `$${Math.round(v / 1000)}k`} />
                  <Tooltip
                    formatter={(val: unknown) => [`$${Number(val).toLocaleString()}`, 'Recurring']}
                    contentStyle={{
                      backgroundColor: 'var(--ph-surface-elevated)',
                      border: '1px solid var(--ph-border)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Area type="monotone" dataKey="recurring" stroke="#167C78" fill="#54B9A5" fillOpacity={0.22} strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card className="p-6 flex flex-col gap-4">
            <div>
              <h2 className="text-[16px] font-semibold text-[var(--ph-text-primary)]">Recurring vs. Expansion</h2>
              <p className="text-[12.5px] text-[var(--ph-text-muted)]">
                Base subscriptions compared to plugin packs and open invoice pipeline
              </p>
            </div>
            <div className="h-[260px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueChartData} margin={{ top: 10, right: 12, left: -8, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
                  <XAxis dataKey="month" stroke={tickColor} fontSize={12} />
                  <YAxis stroke={tickColor} fontSize={12} tickFormatter={v => `$${Math.round(v / 1000)}k`} />
                  <Tooltip
                    formatter={(val: unknown) => [`$${Number(val).toLocaleString()}`, '']}
                    contentStyle={{
                      backgroundColor: 'var(--ph-surface-elevated)',
                      border: '1px solid var(--ph-border)',
                      borderRadius: 10,
                      fontSize: 12,
                    }}
                  />
                  <Bar dataKey="recurring" name="Recurring" fill="#167C78" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="expansion" name="Expansion" fill="#579CCB" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      )}

      {/* Invoice Builder Drawer */}
      <Drawer open={createOpen} onClose={() => setCreateOpen(false)} title="Create Invoice" subtitle="Billing & Invoicing">
        <form onSubmit={e => handleCreateInvoice(e, 'Pending')} className="flex flex-col gap-4 text-[13px]">
          <div>
            <label htmlFor="inv-cust" className="block font-medium mb-1">Customer / Legal Entity *</label>
            <input id="inv-cust" required value={newCustomer} onChange={e => setNewCustomer(e.target.value)} className={InputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-period" className="block font-medium mb-1">Billing Period</label>
              <input id="inv-period" value={newPeriod} onChange={e => setNewPeriod(e.target.value)} className={InputClass} />
            </div>
            <div>
              <label htmlFor="inv-due" className="block font-medium mb-1">Due Date</label>
              <input id="inv-due" value={newDue} onChange={e => setNewDue(e.target.value)} className={InputClass} />
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-2 border-t border-[var(--ph-border)]">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Line Items</span>
              <button
                type="button"
                onClick={() =>
                  setNewLineItems(prev => [...prev, { id: generateId('li'), description: '', qty: 1, unitPrice: 50 }])
                }
                className="text-[12px] font-medium text-[var(--ph-brand)] hover:underline"
              >
                + Add line item
              </button>
            </div>
            {newLineItems.map(li => (
              <div key={li.id} className="grid grid-cols-12 gap-2 items-center">
                <input
                  placeholder="Description"
                  value={li.description}
                  onChange={e =>
                    setNewLineItems(prev => prev.map(x => (x.id === li.id ? { ...x, description: e.target.value } : x)))
                  }
                  className={`${InputClass} col-span-6 py-1.5 text-[12.5px]`}
                />
                <input
                  type="number"
                  min={1}
                  aria-label="Quantity"
                  value={li.qty}
                  onChange={e =>
                    setNewLineItems(prev => prev.map(x => (x.id === li.id ? { ...x, qty: Number(e.target.value) || 0 } : x)))
                  }
                  className={`${InputClass} col-span-2 py-1.5 text-[12.5px] tabular-nums`}
                />
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  aria-label="Unit price"
                  value={li.unitPrice}
                  onChange={e =>
                    setNewLineItems(prev => prev.map(x => (x.id === li.id ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))
                  }
                  className={`${InputClass} col-span-3 py-1.5 text-[12.5px] tabular-nums`}
                />
                <button
                  type="button"
                  aria-label="Remove line item"
                  disabled={newLineItems.length === 1}
                  onClick={() => setNewLineItems(prev => prev.filter(x => x.id !== li.id))}
                  className="col-span-1 p-1 text-[var(--ph-text-muted)] hover:text-[var(--ph-error)] disabled:opacity-30"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="inv-disc" className="block font-medium mb-1">Discount (USD)</label>
              <input id="inv-disc" type="number" min={0} step="0.01" value={newDiscount} onChange={e => setNewDiscount(e.target.value)} className={`${InputClass} tabular-nums`} />
            </div>
            <div>
              <label htmlFor="inv-tax" className="block font-medium mb-1">Tax / GST (%)</label>
              <input id="inv-tax" type="number" min={0} max={40} step="0.1" value={newTaxRate} onChange={e => setNewTaxRate(e.target.value)} className={`${InputClass} tabular-nums`} />
            </div>
          </div>

          <div>
            <label htmlFor="inv-notes" className="block font-medium mb-1">Notes</label>
            <textarea id="inv-notes" rows={2} value={newNotes} onChange={e => setNewNotes(e.target.value)} placeholder="Payment instructions or PO reference" className={InputClass} />
          </div>

          <div className="p-3.5 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] flex flex-col gap-1 text-[12.5px]">
            <div className="flex justify-between">
              <span className="text-[var(--ph-text-muted)]">Subtotal</span>
              <span className="font-mono tabular-nums">{formatUsd(newDraftTotals.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--ph-text-muted)]">Tax ({Number(newTaxRate) || 0}%)</span>
              <span className="font-mono tabular-nums">{formatUsd(newDraftTotals.tax)}</span>
            </div>
            <div className="flex justify-between text-[15px] font-semibold pt-1.5 border-t border-[var(--ph-border)]">
              <span>Total Due</span>
              <span className="font-mono tabular-nums">{formatUsd(newDraftTotals.total)}</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-[var(--ph-border)]">
            <button type="button" onClick={e => handleCreateInvoice(e, 'Draft')} className={SecondaryBtn}>
              Save Draft
            </button>
            <button type="submit" className={PrimaryBtn}>
              <Send className="w-4 h-4" /> Issue Invoice
            </button>
          </div>
        </form>
      </Drawer>

      {/* Invoice Inspector Drawer */}
      <Drawer
        open={Boolean(selectedInvoice)}
        onClose={() => setSelectedInvoiceId(null)}
        title={selectedInvoice?.invoiceNo || 'Invoice'}
        subtitle={selectedInvoice ? `${selectedInvoice.customerName} · ${selectedInvoice.status}` : undefined}
      >
        {selectedInvoice && (() => {
          const { subtotal, tax, total } = calcInvoiceTotals(selectedInvoice);
          return (
            <div className="flex flex-col gap-5 text-[13px]">
              <div className="flex items-start justify-between pb-4 border-b border-[var(--ph-border)]">
                <div>
                  <div className="text-[16px] font-semibold">{selectedInvoice.customerName}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">
                    Issued {selectedInvoice.issueDate} · Due {selectedInvoice.dueDate}
                  </div>
                  {selectedInvoice.paidAt && (
                    <div className="text-[12px] text-[var(--ph-success)] mt-0.5">Settled {selectedInvoice.paidAt}</div>
                  )}
                </div>
                <StatusLabel
                  status={selectedInvoice.status}
                  tone={selectedInvoice.status === 'Paid' ? 'success' : selectedInvoice.status === 'Overdue' ? 'danger' : selectedInvoice.status === 'Draft' ? 'neutral' : 'warning'}
                />
              </div>

              <div className="border border-[var(--ph-border)] rounded-xl overflow-hidden">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead className="bg-[var(--ph-surface-secondary)] text-[var(--ph-text-muted)]">
                    <tr>
                      <th className="px-3.5 py-2.5 font-medium">Item</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Qty</th>
                      <th className="px-3.5 py-2.5 font-medium text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--ph-border)]">
                    {selectedInvoice.lineItems.map(li => (
                      <tr key={li.id}>
                        <td className="px-3.5 py-2.5">{li.description}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{li.qty}</td>
                        <td className="px-3.5 py-2.5 text-right font-mono tabular-nums">{formatUsd(li.qty * li.unitPrice)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-1.5 pt-2 border-t border-[var(--ph-border)]">
                <div className="flex justify-between text-[var(--ph-text-secondary)]">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums">{formatUsd(subtotal)}</span>
                </div>
                {selectedInvoice.discount > 0 && (
                  <div className="flex justify-between text-[var(--ph-success)]">
                    <span>Discount</span>
                    <span className="font-mono tabular-nums">-{formatUsd(selectedInvoice.discount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[var(--ph-text-secondary)]">
                  <span>Tax ({selectedInvoice.taxRatePct === 0 ? 'No GST' : `${selectedInvoice.taxRatePct}%`})</span>
                  <span className="font-mono tabular-nums">{formatUsd(tax)}</span>
                </div>
                <div className="flex justify-between text-[16px] font-semibold pt-2 border-t border-[var(--ph-border)]">
                  <span>Total (USD)</span>
                  <span className="font-mono tabular-nums">{formatUsd(total)}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--ph-border)]">
                {selectedInvoice.status !== 'Paid' && (
                  <button type="button" onClick={() => updateInvoiceStatus(selectedInvoice.id, 'Paid')} className={PrimaryBtn}>
                    <CheckCircle2 className="w-4 h-4" /> Mark Paid
                  </button>
                )}
                {selectedInvoice.status === 'Pending' && (
                  <button type="button" onClick={() => updateInvoiceStatus(selectedInvoice.id, 'Overdue')} className={SecondaryBtn}>
                    Mark Overdue
                  </button>
                )}
                <button type="button" onClick={() => handleDuplicateInvoice(selectedInvoice)} className={SecondaryBtn}>
                  <Copy className="w-4 h-4" /> Duplicate
                </button>
                <button type="button" onClick={() => handleDownloadInvoice(selectedInvoice)} className={SecondaryBtn}>
                  <Download className="w-4 h-4" /> Download
                </button>
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-[var(--ph-border)]">
                <button
                  type="button"
                  onClick={() => setDeleteTargetId(selectedInvoice.id)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--ph-error)] hover:underline"
                >
                  <Trash2 className="w-4 h-4" /> Delete invoice
                </button>
                <button type="button" onClick={() => setSelectedInvoiceId(null)} className={SecondaryBtn}>
                  Close
                </button>
              </div>
            </div>
          );
        })()}
      </Drawer>

      {/* Edit Billing Profile Modal */}
      <Modal open={profileModalOpen} onClose={() => setProfileModalOpen(false)} title="Edit Billing Profile" maxWidth="max-w-md">
        <form onSubmit={saveBillingProfile} className="flex flex-col gap-3.5 text-[13px]">
          <div>
            <label htmlFor="bp-email" className="block font-medium mb-1">Billing Email</label>
            <input id="bp-email" type="email" required value={draftProfile.billingEmail} onChange={e => setDraftProfile({ ...draftProfile, billingEmail: e.target.value })} className={InputClass} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bp-method" className="block font-medium mb-1">Payment Method</label>
              <select id="bp-method" value={draftProfile.paymentMethod} onChange={e => setDraftProfile({ ...draftProfile, paymentMethod: e.target.value })} className={`${SelectClass} w-full py-2`}>
                <option>Corporate Card</option>
                <option>ACH / Bank Wire</option>
                <option>SEPA Direct Debit</option>
              </select>
            </div>
            <div>
              <label htmlFor="bp-terms" className="block font-medium mb-1">Payment Terms</label>
              <select id="bp-terms" value={draftProfile.paymentTerms} onChange={e => setDraftProfile({ ...draftProfile, paymentTerms: e.target.value })} className={`${SelectClass} w-full py-2`}>
                <option>Due on Receipt</option>
                <option>Net 15</option>
                <option>Net 30</option>
                <option>Net 45</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="bp-taxid" className="block font-medium mb-1">Tax / VAT ID</label>
              <input id="bp-taxid" value={draftProfile.taxId} onChange={e => setDraftProfile({ ...draftProfile, taxId: e.target.value })} className={InputClass} />
            </div>
            <div>
              <label htmlFor="bp-taxrate" className="block font-medium mb-1">Default Tax %</label>
              <input id="bp-taxrate" type="number" min={0} max={40} step="0.1" value={draftProfile.defaultTaxRate} onChange={e => setDraftProfile({ ...draftProfile, defaultTaxRate: Number(e.target.value) || 0 })} className={InputClass} />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-[var(--ph-border)]">
            <button type="button" onClick={() => setProfileModalOpen(false)} className={SecondaryBtn}>Cancel</button>
            <button type="submit" className={PrimaryBtn}>Save Profile</button>
          </div>
        </form>
      </Modal>

      {/* Delete Confirmation */}
      <Modal open={Boolean(deleteTargetId)} onClose={() => setDeleteTargetId(null)} title="Delete Invoice?" maxWidth="max-w-sm">
        <p className="text-[13px] text-[var(--ph-text-secondary)] mb-5">
          This permanently removes the invoice from your workspace billing ledger and logs an audit entry.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setDeleteTargetId(null)} className={SecondaryBtn}>Cancel</button>
          <button type="button" onClick={() => deleteTargetId && handleDeleteInvoice(deleteTargetId)} className={DangerBtn}>Delete</button>
        </div>
      </Modal>
    </div>
  );
};
