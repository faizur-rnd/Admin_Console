import React, { useState } from 'react';
import { Sun, Moon, Upload, AlertCircle, Inbox } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Card, PrimaryBtn, SecondaryBtn, DangerBtn, StatusLabel, Avatar, Modal, Drawer, InputClass, SelectClass } from '../components/ui';

export const ComponentShowcaseScreen: React.FC = () => {
  const { state, toggleDarkMode, toast } = useApp();
  const [modalOpen, setModalOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [tags, setTags] = useState(['Finance', 'Legal']);

  const swatches = [
    { name: 'Primary Navy', hex: '#172554', cls: 'bg-[#172554]' },
    { name: 'Primary Blue', hex: '#2563EB', cls: 'bg-[#2563EB]' },
    { name: 'Success', hex: '#16A34A', cls: 'bg-[#16A34A]' },
    { name: 'Warning', hex: '#D97706', cls: 'bg-[#D97706]' },
    { name: 'Danger', hex: '#DC2626', cls: 'bg-[#DC2626]' },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-[var(--ph-border)]">
        <div>
          <div className="font-mono text-[12px] text-blue-600 dark:text-blue-400">ADM CON · Design System Source of Truth</div>
          <h1 className="text-[28px] font-semibold tracking-tight mt-0.5">Enterprise Component Library (DS-01 – DS-24)</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">
            Complete reusable component showcase built on Navy/Blue authority tokens, Inter typography, and an 8px spatial grid.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 rounded-lg bg-[var(--ph-surface-secondary)]">
          <button
            type="button"
            onClick={() => state.darkMode && toggleDarkMode()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium ${
              !state.darkMode ? 'bg-white text-[var(--ph-text-primary)] shadow-xs' : 'text-[var(--ph-text-muted)]'
            }`}
          >
            <Sun className="w-3.5 h-3.5" /> Light
          </button>
          <button
            type="button"
            onClick={() => !state.darkMode && toggleDarkMode()}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[12px] font-medium ${
              state.darkMode ? 'bg-[#0F172A] text-white shadow-xs' : 'text-[var(--ph-text-secondary)]'
            }`}
          >
            <Moon className="w-3.5 h-3.5" /> Dark
          </button>
        </div>
      </div>

      {/* Color Tokens & Typography */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6">
          <h2 className="text-[16px] font-semibold mb-4">Color Tokens · Light &amp; Dark Themes</h2>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {swatches.map(s => (
              <div key={s.name} className="flex flex-col gap-1.5">
                <div className={`h-14 rounded-lg ${s.cls}`} />
                <div className="text-[12px] font-medium">{s.name}</div>
                <div className="font-mono text-[11px] text-[var(--ph-text-muted)]">{s.hex}</div>
              </div>
            ))}
          </div>
        </Card>

        <Card className="p-6 flex flex-col gap-2">
          <h2 className="text-[16px] font-semibold mb-2">Typography Scale · Inter · 8px Grid</h2>
          <div className="text-[32px] font-semibold leading-tight tracking-tight">Display 36px</div>
          <div className="text-[24px] font-semibold leading-tight">Page Title 24px</div>
          <div className="text-[18px] font-semibold">Section Heading 18px</div>
          <div className="text-[14px] text-[var(--ph-text-secondary)]">Body text 14px — Clear enterprise hierarchy</div>
          <div className="text-[12px] font-medium text-[var(--ph-text-muted)] uppercase tracking-wider">Label &amp; Helper 12px · Metadata</div>
        </Card>
      </div>

      {/* DS-01 Buttons & DS-08/DS-19 Badges/Avatars */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 flex flex-col gap-4">
          <h2 className="text-[16px] font-semibold">DS-01 · Buttons (Height 36px · Radius 8px)</h2>
          <div className="flex flex-wrap items-center gap-2.5">
            <button type="button" onClick={() => toast('Primary button clicked')} className={PrimaryBtn}>Primary</button>
            <button type="button" onClick={() => toast('Secondary button clicked')} className={SecondaryBtn}>Secondary</button>
            <button type="button" onClick={() => toast('Tertiary action')} className="px-3 py-2 text-[13px] font-medium text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/50 rounded-lg">Tertiary</button>
            <button type="button" onClick={() => toast('Danger button clicked', 'danger')} className={DangerBtn}>Danger</button>
            <button type="button" disabled className={PrimaryBtn}>Disabled</button>
          </div>
        </Card>

        <Card className="p-6 flex flex-col gap-4">
          <h2 className="text-[16px] font-semibold">DS-08 · Status Badges &amp; DS-19 · User Avatars</h2>
          <div className="flex flex-wrap items-center gap-2">
            <StatusLabel status="Active" />
            <StatusLabel status="Pending" />
            <StatusLabel status="Suspended" />
            <StatusLabel status="Synced" tone="info" />
          </div>
          <div className="flex items-center gap-2">
            <Avatar initials="EV" variant="navy" />
            <Avatar initials="MC" variant="blue" />
            <Avatar initials="SL" variant="slate" />
            <span className="inline-flex items-center justify-center w-8 h-8 rounded-full bg-[var(--ph-surface-secondary)] text-[11px] font-semibold text-[var(--ph-text-secondary)]">+4</span>
          </div>
        </Card>
      </div>

      {/* DS-02 / DS-03 Inputs & Selects */}
      <Card className="p-6">
        <h2 className="text-[16px] font-semibold mb-4">DS-02 · Input Fields &amp; DS-03 · Select / Multi-Select</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <label className="block text-[13px] font-medium mb-1">Organization name</label>
            <input defaultValue="Meridian Global Corp" className={InputClass} />
            <p className="text-[12px] text-[var(--ph-text-muted)] mt-1">Visible across tenant workspaces.</p>
          </div>
          <div>
            <label className="block text-[13px] font-medium mb-1">Primary role</label>
            <select className={`${SelectClass} w-full py-2`}>
              <option>Organization Admin</option>
              <option>Department Manager</option>
              <option>Compliance Auditor</option>
            </select>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {tags.map(t => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTags(prev => prev.filter(x => x !== t))}
                  className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 text-[12px] font-medium"
                >
                  {t} ×
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-[13px] font-medium mb-1 text-red-600 dark:text-red-400">API Webhook URL (Error state)</label>
            <input defaultValue="http://insecure.local" className={`${InputClass} border-red-400 focus:border-red-500 focus:ring-red-500`} />
            <p className="text-[12px] text-red-600 dark:text-red-400 mt-1">HTTPS is required for enterprise webhook endpoints.</p>
          </div>
        </div>
      </Card>

      {/* DS-18 Alert, DS-16 Empty, DS-17 Skeleton, DS-21 Upload, DS-09/10 Modal/Drawer */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 flex flex-col gap-4">
          <div className="p-3.5 rounded-lg bg-sky-50 dark:bg-sky-950/50 border border-sky-200 dark:border-sky-800 text-sky-900 dark:text-sky-200 text-[13px] flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>DS-18 · Scheduled maintenance window begins Sunday 02:00 UTC.</span>
          </div>
          <div className="p-5 rounded-lg border border-dashed border-[var(--ph-border-strong)] text-center">
            <Inbox className="w-5 h-5 mx-auto text-[var(--ph-text-muted)] mb-1" />
            <div className="text-[13px] font-medium">DS-16 · No pending items</div>
          </div>
          <div className="space-y-2 animate-pulse">
            <div className="text-[12px] text-[var(--ph-text-muted)]">DS-17 · Skeleton</div>
            <div className="h-3.5 bg-[var(--ph-surface-secondary)] rounded w-3/4" />
            <div className="h-3.5 bg-[var(--ph-surface-secondary)] rounded w-1/2" />
          </div>
        </Card>

        <Card className="p-6 flex flex-col justify-between gap-4">
          <div>
            <h2 className="text-[16px] font-semibold mb-3">DS-21 File Upload · DS-09 Modal · DS-10 Drawer</h2>
            <div className="p-6 rounded-xl border border-dashed border-[var(--ph-border-strong)] text-center bg-[var(--ph-surface-secondary)]">
              <Upload className="w-5 h-5 mx-auto text-blue-600 dark:text-blue-400 mb-2" />
              <div className="text-[13px] font-medium">Drop compliance PDF or CSV</div>
              <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">Max 25 MB · Encrypted at rest</div>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" onClick={() => setModalOpen(true)} className={SecondaryBtn}>Preview DS-09 Modal</button>
            <button type="button" onClick={() => setDrawerOpen(true)} className={PrimaryBtn}>Preview DS-10 Drawer</button>
          </div>
        </Card>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="DS-09 · Confirm Role Revocation" subtitle="Modal Preview" maxWidth="max-w-md">
        <p className="text-[14px] text-[var(--ph-text-secondary)] mb-5">
          Revoking Organization Admin privileges will immediately terminate active elevated sessions.
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={() => setModalOpen(false)} className={SecondaryBtn}>Cancel</button>
          <button
            type="button"
            onClick={() => {
              setModalOpen(false);
              toast('Modal confirmation action executed', 'warning');
            }}
            className={DangerBtn}
          >
            Revoke access
          </button>
        </div>
      </Modal>

      <Drawer open={drawerOpen} onClose={() => setDrawerOpen(false)} title="DS-10 · Record Inspector" subtitle="Slide-over Drawer">
        <p className="text-[14px] text-[var(--ph-text-secondary)] mb-4">
          Slide-over detail drawer for inspecting user permissions, audit events, or approval metadata without leaving the list.
        </p>
        <div className="p-4 rounded-xl bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)] text-[13px] space-y-2 mb-6">
          <div><strong>Record:</strong> Policy Updated</div>
          <div><strong>Actor:</strong> Elena Vance · 10:14 UTC</div>
          <div><strong>Comment:</strong> &ldquo;Verified against SOC 2 controls.&rdquo; — Marcus</div>
        </div>
        <button type="button" onClick={() => setDrawerOpen(false)} className={PrimaryBtn}>Done</button>
      </Drawer>
    </div>
  );
};
