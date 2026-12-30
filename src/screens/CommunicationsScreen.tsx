import React, { useState, useMemo } from 'react';
import {
  Bell,
  CheckCheck,
  Search,
  Megaphone,
  MessageSquare,
  Plus,
  Send,
  Pin,
  FileText,
  AlertTriangle,
  Lock,
  CheckCircle2,
  Reply,
  RotateCcw,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import type { Announcement, MessageThread } from '../types';
import { downloadTextFile, formatIsoDateNow, formatTimestampNow, generateId } from '../lib/utils';
import {
  Card,
  PrimaryBtn,
  SecondaryBtn,
  StatusLabel,
  Avatar,
  SubNavBar,
  Drawer,
  Modal,
  InputClass,
  SelectClass,
  EmptyStateCard,
} from '../components/ui';

type NotifCategory = 'All' | 'Unread' | 'Approval' | 'Security' | 'Workflow' | 'System';

export const CommunicationsScreen: React.FC = () => {
  const { state, screen, navigate, updateState, toast } = useApp();
  const { displayName, displayInitials } = useAuth();

  const comm = state.modules.communications;
  const announcements = comm.announcements;
  const comments = comm.commComments;
  const threads = comm.messageThreads;
  const prefs = comm.notifPrefs;
  const digestCadence = comm.digestCadence;
  const quietHours = comm.quietHours;

  const updateComm = (patch: Partial<typeof comm>) => {
    updateState(prev => ({
      ...prev,
      modules: {
        ...prev.modules,
        communications: { ...prev.modules.communications, ...patch },
      },
    }));
  };

  // COMM-01 Inbox state
  const [notifCategory, setNotifCategory] = useState<NotifCategory>('All');
  const [notifSearch, setNotifSearch] = useState('');

  // COMM-03/04/06 Announcements & Comments
  const [selectedAnnId, setSelectedAnnId] = useState<string>(announcements[0]?.id || 'ann-1');
  const [annCategoryFilter, setAnnCategoryFilter] = useState('All');
  const [createAnnOpen, setCreateAnnOpen] = useState(false);
  const [newAnnTitle, setNewAnnTitle] = useState('');
  const [newAnnCategory, setNewAnnCategory] = useState<Announcement['category']>('Operations');
  const [newAnnBody, setNewAnnBody] = useState('');
  const [commentInput, setCommentInput] = useState('');

  // COMM-05 Activity filters
  const [activityModule, setActivityModule] = useState('All');
  const [activityRange, setActivityRange] = useState('Last 7 days');

  // COMM-07 Message Center
  const [selectedThreadId, setSelectedThreadId] = useState<string>(threads[0]?.id || 'msg-1');
  const [msgSearch, setMsgSearch] = useState('');
  const [msgDraft, setMsgDraft] = useState('');
  const [newMsgOpen, setNewMsgOpen] = useState(false);
  const [newMsgSubject, setNewMsgSubject] = useState('');
  const [newMsgRecord, setNewMsgRecord] = useState('APR-2041');

  const navItems = [
    { id: 'COMM-01', label: `Inbox (${state.notifications.filter(n => n.unread).length})`, active: screen === 'COMM-01', onClick: () => navigate('COMM-01') },
    { id: 'COMM-02', label: 'Preferences', active: screen === 'COMM-02', onClick: () => navigate('COMM-02') },
    { id: 'COMM-03', label: 'Announcements', active: screen === 'COMM-03' || screen === 'COMM-04' || screen === 'COMM-06', onClick: () => navigate('COMM-03') },
    { id: 'COMM-05', label: 'Workspace Activity', active: screen === 'COMM-05', onClick: () => navigate('COMM-05') },
    { id: 'COMM-07', label: 'Messages', active: screen === 'COMM-07', onClick: () => navigate('COMM-07') },
  ];

  // Category tag helper for notifications
  const inferCategory = (title: string): Exclude<NotifCategory, 'All' | 'Unread'> => {
    const t = title.toLowerCase();
    if (t.includes('approval')) return 'Approval';
    if (t.includes('sso') || t.includes('security') || t.includes('cert')) return 'Security';
    if (t.includes('team') || t.includes('workflow')) return 'Workflow';
    return 'System';
  };

  const filteredNotifs = useMemo(() => {
    const q = notifSearch.trim().toLowerCase();
    return state.notifications.filter(n => {
      const cat = inferCategory(n.title);
      const matchCat =
        notifCategory === 'All' ||
        (notifCategory === 'Unread' ? n.unread : cat === notifCategory);
      const matchQ = !q || n.title.toLowerCase().includes(q) || n.detail.toLowerCase().includes(q);
      return matchCat && matchQ;
    });
  }, [state.notifications, notifCategory, notifSearch]);

  // COMM-02 Preferences
  if (screen === 'COMM-02') {
    const emptyRows = Object.entries(prefs).filter(([, ch]) => !ch.inApp && !ch.email && !ch.slack);
    return (
      <div className="flex flex-col gap-6">
        <SubNavBar items={navItems} hint="Choose how you receive alerts and digests" />

        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Notification Preferences</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Control delivery channels, daily digest cadence, and quiet hours. Mandatory security alerts remain locked.</p>
        </div>

        {emptyRows.length > 0 && (
          <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center gap-3 text-[13px] text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-5 h-5 shrink-0" />
            <span>
              <strong>Warning:</strong> You have disabled all delivery channels for <strong>{emptyRows.map(r => r[0]).join(', ')}</strong>. You may miss critical workspace updates.
            </span>
          </div>
        )}

        <Card className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-[13px]">
            <thead className="bg-[var(--ph-surface-secondary)] border-b border-[var(--ph-border)] text-[12px] text-[var(--ph-text-muted)] uppercase">
              <tr>
                <th className="px-5 py-3 font-medium">Alert Category</th>
                <th className="px-5 py-3 font-medium text-center">Desktop / In-App</th>
                <th className="px-5 py-3 font-medium text-center">Email</th>
                <th className="px-5 py-3 font-medium text-center">Mobile / Slack</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--ph-border)]">
              {Object.entries(prefs).map(([cat, vals]) => {
                const locked = cat === 'Security';
                return (
                  <tr key={cat}>
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-2 font-medium">
                        {cat}
                        {locked && (
                          <span className="inline-flex items-center gap-1 text-[11px] font-mono text-[var(--ph-text-muted)] bg-[var(--ph-surface-secondary)] px-2 py-0.5 rounded-full">
                            <Lock className="w-3 h-3" /> Mandatory
                          </span>
                        )}
                      </div>
                    </td>
                    {(['inApp', 'email', 'slack'] as const).map(ch => {
                      const isDisabled = locked && (ch === 'inApp' || ch === 'email');
                      return (
                        <td key={ch} className="px-5 py-4 text-center">
                          <input
                            type="checkbox"
                            checked={vals[ch]}
                            disabled={isDisabled}
                            aria-label={`${cat} ${ch}`}
                            onChange={() =>
                              updateComm({
                                notifPrefs: {
                                  ...prefs,
                                  [cat]: { ...prefs[cat], [ch]: !prefs[cat][ch] },
                                },
                              })
                            }
                            className="w-4 h-4 rounded border-[var(--ph-border-strong)] text-blue-600 disabled:opacity-50"
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>

        <Card className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div>
            <label htmlFor="comm-digest-cadence" className="block text-[13px] font-medium mb-1">Digest Cadence</label>
            <select id="comm-digest-cadence" value={digestCadence} onChange={e => updateComm({ digestCadence: e.target.value })} className={`${SelectClass} w-full`}>
              <option>Real-time (Immediate)</option>
              <option>Daily at 08:00 local</option>
              <option>Weekly Monday 08:00 UTC</option>
            </select>
          </div>
          <div className="flex items-center justify-between p-4 rounded-lg bg-[var(--ph-surface-secondary)] border border-[var(--ph-border)]">
            <div>
              <div className="text-[13px] font-medium">Quiet Hours (20:00 – 07:00)</div>
              <div className="text-[12px] text-[var(--ph-text-muted)]">Pause non-security Slack &amp; email alerts.</div>
            </div>
            <button
              type="button"
              onClick={() => updateComm({ quietHours: !quietHours })}
              className={`w-11 h-6 rounded-full transition-colors relative ${quietHours ? 'bg-blue-600' : 'bg-slate-300 dark:bg-slate-700'}`}
              aria-pressed={quietHours}
              aria-label="Toggle quiet hours"
            >
              <span className={`block w-4 h-4 rounded-full bg-white absolute top-1 transition-all ${quietHours ? 'left-6' : 'left-1'}`} />
            </button>
          </div>
          <div className="md:col-span-2 flex justify-end">
            <button type="button" onClick={() => toast('Notification preferences saved', 'success')} className={PrimaryBtn}>
              Save Preferences
            </button>
          </div>
        </Card>
      </div>
    );
  }

  // COMM-03 / COMM-04 / COMM-06 Announcements & Comments
  if (screen === 'COMM-03' || screen === 'COMM-04' || screen === 'COMM-06') {
    const activeAnn = announcements.find(a => a.id === selectedAnnId) || announcements[0];
    const filteredAnns = announcements.filter(a => annCategoryFilter === 'All' || a.category === annCategoryFilter);

    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Company announcements and discussion threads" />

        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Announcements Center</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Company-wide policy broadcasts, security bulletins, and threaded discussions.</p>
          </div>
          <div className="flex items-center gap-2">
            <select value={annCategoryFilter} onChange={e => setAnnCategoryFilter(e.target.value)} className={SelectClass}>
              <option>All</option><option>Policy</option><option>Security</option><option>Operations</option><option>HR</option>
            </select>
            <button type="button" onClick={() => setCreateAnnOpen(true)} className={PrimaryBtn}>
              <Plus className="w-4 h-4" /> Create Announcement
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr_320px] gap-4 items-start">
          {/* List */}
          <Card className="divide-y divide-[var(--ph-border)]">
            {filteredAnns.map(a => (
              <button
                key={a.id}
                type="button"
                onClick={() => setSelectedAnnId(a.id)}
                className={`w-full text-left p-4 transition-colors ${activeAnn.id === a.id ? 'bg-blue-50/70 dark:bg-blue-950/40' : 'hover:bg-[var(--ph-surface-secondary)]'}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <StatusLabel status={a.category} tone={a.category === 'Security' ? 'danger' : a.category === 'Policy' ? 'primary' : 'info'} />
                  {a.pinned && <Pin className="w-3.5 h-3.5 text-amber-600" />}
                </div>
                <div className="text-[14px] font-semibold leading-snug">{a.title}</div>
                <div className="text-[11.5px] text-[var(--ph-text-muted)] mt-1">{a.author} · {a.date}</div>
              </button>
            ))}
          </Card>

          {/* Detail (COMM-04) */}
          <Card className="p-6 flex flex-col gap-5">
            <div>
              <div className="flex items-center gap-2 mb-2">
                <StatusLabel status={activeAnn.category} tone="primary" />
                {activeAnn.pinned && <StatusLabel status="Pinned" tone="warning" />}
              </div>
              <h2 className="text-[20px] font-semibold leading-snug">{activeAnn.title}</h2>
              <p className="text-[12.5px] text-[var(--ph-text-muted)] mt-1">Published by {activeAnn.author} on {activeAnn.date}</p>
            </div>
            <p className="text-[14px] leading-relaxed text-[var(--ph-text-secondary)]">{activeAnn.body}</p>
            <button
              type="button"
              onClick={() => {
                downloadTextFile(
                  `${activeAnn.pdfName.replace(/\.pdf$/i, '')}.txt`,
                  `${activeAnn.title}\nCategory: ${activeAnn.category}\nAuthor: ${activeAnn.author}\nDate: ${activeAnn.date}\n\n${activeAnn.body}\n`
                );
                toast(`Downloaded summary for ${activeAnn.pdfName}`, 'success');
              }}
              className="w-fit inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-[var(--ph-border)] text-[13px] font-medium hover:bg-[var(--ph-surface-secondary)]"
            >
              <FileText className="w-4 h-4 text-blue-600" /> {activeAnn.pdfName}
            </button>
            <div className="pt-4 border-t border-[var(--ph-border)] flex flex-wrap items-center justify-between gap-3">
              <div className="text-[13px] text-[var(--ph-text-muted)] tabular-nums">
                Acknowledged by <strong>{activeAnn.ackCount.toLocaleString()}</strong> / {activeAnn.totalAudience.toLocaleString()} members
              </div>
              <button
                type="button"
                disabled={activeAnn.acknowledged}
                onClick={() => {
                  updateComm({
                    announcements: announcements.map(a =>
                      a.id === activeAnn.id ? { ...a, acknowledged: true, ackCount: a.ackCount + 1 } : a
                    ),
                  });
                  toast('Announcement read receipt recorded', 'success');
                }}
                className={activeAnn.acknowledged ? SecondaryBtn : PrimaryBtn}
              >
                <CheckCircle2 className="w-4 h-4" /> {activeAnn.acknowledged ? 'Acknowledged' : 'Acknowledge Read'}
              </button>
            </div>
          </Card>

          {/* Threaded Comments (COMM-06) */}
          <Card className="p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-[var(--ph-border)] pb-2.5">
              <h3 className="text-[14px] font-semibold flex items-center gap-2"><MessageSquare className="w-4 h-4 text-blue-600" /> Comments ({comments.length})</h3>
            </div>
            <div className="flex flex-col gap-3 max-h-[360px] overflow-y-auto">
              {comments.map(c => (
                <div key={c.id} className={`p-3 rounded-lg border ${c.resolved ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-900/50 dark:bg-emerald-950/20' : 'border-[var(--ph-border)]'}`}>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold"><Avatar initials={c.initials} size="sm" /> {c.author}</span>
                    <span className="text-[11px] text-[var(--ph-text-muted)] font-mono">{c.time}</span>
                  </div>
                  <p className="text-[12.5px] text-[var(--ph-text-secondary)] mt-1">{c.text}</p>
                  <div className="flex items-center gap-3 mt-2 text-[11px] font-medium">
                    <button type="button" onClick={() => setCommentInput(`@${c.author.split(' ')[0]} `)} className="text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1">
                      <Reply className="w-3 h-3" /> Reply
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateComm({
                          commComments: comments.map(x => (x.id === c.id ? { ...x, resolved: !x.resolved } : x)),
                        })
                      }
                      className="text-[var(--ph-text-muted)] hover:text-[var(--ph-text-primary)] inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3 h-3" /> {c.resolved ? 'Reopen' : 'Resolve'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
            <form
              onSubmit={e => {
                e.preventDefault();
                if (!commentInput.trim()) return;
                updateComm({
                  commComments: [
                    ...comments,
                    {
                      id: generateId('cm'),
                      author: displayName,
                      initials: displayInitials,
                      time: formatTimestampNow(),
                      text: commentInput.trim(),
                    },
                  ],
                });
                setCommentInput('');
                toast('Reply posted to thread', 'success');
              }}
              className="flex gap-2"
            >
              <input value={commentInput} onChange={e => setCommentInput(e.target.value)} placeholder="Add comment or @mention..." className={`${InputClass} py-1.5 text-[13px]`} />
              <button type="submit" className={`${PrimaryBtn} px-3`} aria-label="Post comment"><Send className="w-4 h-4" /></button>
            </form>
          </Card>
        </div>

        <Drawer open={createAnnOpen} onClose={() => setCreateAnnOpen(false)} title="Create Announcement" subtitle="COMM-03">
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!newAnnTitle.trim()) return;
              const created: Announcement = {
                id: generateId('ann'),
                title: newAnnTitle.trim(),
                category: newAnnCategory,
                author: displayName,
                date: formatIsoDateNow(),
                body: newAnnBody.trim() || 'Broadcast sent to all active workspace members.',
                pdfName: 'Attachment_Summary.pdf',
                ackCount: 1,
                totalAudience: Math.max(state.users.length, 1),
                acknowledged: true,
              };
              updateComm({ announcements: [created, ...announcements] });
              setSelectedAnnId(created.id);
              setNewAnnTitle('');
              setNewAnnBody('');
              setCreateAnnOpen(false);
              toast('Announcement published', 'success');
            }}
            className="flex flex-col gap-4"
          >
            <div><label htmlFor="ann-title" className="block text-[13px] font-medium mb-1">Headline *</label><input id="ann-title" required value={newAnnTitle} onChange={e => setNewAnnTitle(e.target.value)} className={InputClass} /></div>
            <div><label htmlFor="ann-category" className="block text-[13px] font-medium mb-1">Category</label><select id="ann-category" value={newAnnCategory} onChange={e => setNewAnnCategory(e.target.value as Announcement['category'])} className={`${SelectClass} w-full`}><option>Policy</option><option>Security</option><option>Operations</option><option>HR</option></select></div>
            <div><label htmlFor="ann-body" className="block text-[13px] font-medium mb-1">Body Content</label><textarea id="ann-body" rows={5} value={newAnnBody} onChange={e => setNewAnnBody(e.target.value)} className={InputClass} /></div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreateAnnOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}><Megaphone className="w-4 h-4" /> Publish</button>
            </div>
          </form>
        </Drawer>
      </div>
    );
  }

  // COMM-05 Workspace Activity Timeline
  if (screen === 'COMM-05') {
    const matchesRange = (ts: string) => {
      if (activityRange === 'Last 30 days') return true;
      const lower = ts.toLowerCase();
      if (activityRange === 'Last 24 hours') {
        return lower.includes('just now') || lower.includes('min') || lower.includes('hr') || lower.includes('h ago') || lower.includes('m ago') || lower.includes('today') || /\d{1,2}:\d{2}/.test(lower);
      }
      // Last 7 days
      return !lower.includes('month') && !lower.includes('30d');
    };
    const filtered = state.activities.filter(
      ev => (activityModule === 'All' || ev.category === activityModule.toLowerCase()) && matchesRange(ev.timestamp)
    );
    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Recent workspace events and updates" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Workspace Activity</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Chronological stream of governance updates, policy changes, and workflow events.</p>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="comm-act-mod" className="sr-only">Filter category</label>
            <select id="comm-act-mod" value={activityModule} onChange={e => setActivityModule(e.target.value)} className={SelectClass}>
              <option>All</option><option>Success</option><option>Workflow</option><option>Info</option><option>Warning</option><option>Security</option>
            </select>
            <label htmlFor="comm-act-range" className="sr-only">Filter time range</label>
            <select id="comm-act-range" value={activityRange} onChange={e => setActivityRange(e.target.value)} className={SelectClass}>
              <option>Last 24 hours</option><option>Last 7 days</option><option>Last 30 days</option>
            </select>
          </div>
        </div>
        {filtered.length === 0 ? (
          <EmptyStateCard
            icon={<Bell className="w-5 h-5" />}
            title="No matching activity events"
            description="Adjust the category or time range filter to inspect earlier workspace activity."
            actionLabel="Reset filters"
            onAction={() => { setActivityModule('All'); setActivityRange('Last 30 days'); }}
          />
        ) : (
          <Card className="divide-y divide-[var(--ph-border)]">
            {filtered.map(ev => (
              <div key={ev.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[14px] font-semibold">{ev.title}</div>
                  <div className="text-[12.5px] text-[var(--ph-text-muted)] mt-0.5">{ev.meta}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[12px] text-[var(--ph-text-muted)]">{ev.timestamp}</span>
                  <StatusLabel
                    status={ev.category}
                    tone={
                      ev.category === 'success'
                        ? 'success'
                        : ev.category === 'warning'
                        ? 'warning'
                        : ev.category === 'security'
                        ? 'danger'
                        : ev.category === 'workflow'
                        ? 'primary'
                        : 'info'
                    }
                  />
                </div>
              </div>
            ))}
          </Card>
        )}
      </div>
    );
  }

  // COMM-07 Message Center
  if (screen === 'COMM-07') {
    const filteredThreads = threads.filter(t => !msgSearch.trim() || t.subject.toLowerCase().includes(msgSearch.toLowerCase()) || t.linkedRecord.toLowerCase().includes(msgSearch.toLowerCase()));
    const activeThread = threads.find(t => t.id === selectedThreadId) || threads[0];

    return (
      <div className="flex flex-col gap-5">
        <SubNavBar items={navItems} hint="Messages linked to records and approvals" />
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[24px] font-semibold tracking-tight">Message Center</h1>
            <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Direct operational conversations linked directly to approvals and documents.</p>
          </div>
          <button type="button" onClick={() => setNewMsgOpen(true)} className={PrimaryBtn}>
            <Plus className="w-4 h-4" /> New Message
          </button>
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-[320px_1fr] gap-4 items-stretch min-h-[480px]">
          <Card className="p-3 flex flex-col gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input value={msgSearch} onChange={e => setMsgSearch(e.target.value)} placeholder="Search threads..." className={`${InputClass} pl-8 py-1.5 text-[13px]`} />
            </div>
            <div className="flex flex-col gap-1 overflow-y-auto">
              {filteredThreads.map(t => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSelectedThreadId(t.id);
                    updateComm({
                      messageThreads: threads.map(x => (x.id === t.id ? { ...x, unread: false } : x)),
                    });
                  }}
                  className={`text-left p-3 rounded-lg transition-colors ${selectedThreadId === t.id ? 'bg-blue-50/70 dark:bg-blue-950/40' : 'hover:bg-[var(--ph-surface-secondary)]'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-[11px] font-medium text-blue-600 dark:text-blue-400">{t.linkedRecord}</span>
                    {t.unread && <span className="w-2 h-2 rounded-full bg-blue-600" />}
                  </div>
                  <div className="text-[13.5px] font-semibold mt-0.5 truncate">{t.subject}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)] mt-0.5">{t.participant}</div>
                </button>
              ))}
            </div>
          </Card>

          <Card className="flex flex-col justify-between overflow-hidden">
            <div className="p-4 border-b border-[var(--ph-border)] flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Avatar initials={activeThread.initials} />
                <div>
                  <div className="text-[14px] font-semibold">{activeThread.subject}</div>
                  <div className="text-[12px] text-[var(--ph-text-muted)]">With {activeThread.participant}</div>
                </div>
              </div>
              <button type="button" onClick={() => navigate(activeThread.linkedRecord.startsWith('APR') ? 'WORK-04' : 'DOC-01')} className="font-mono text-[12px] px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200 dark:border-blue-800 hover:underline">
                Linked: {activeThread.linkedRecord}
              </button>
            </div>

            <div className="p-5 flex-1 flex flex-col gap-3 overflow-y-auto">
              {activeThread.messages.map(m => (
                <div key={m.id} className={`flex flex-col max-w-[78%] ${m.mine ? 'ml-auto items-end' : 'items-start'}`}>
                  <div className={`px-3.5 py-2.5 rounded-xl text-[13px] ${m.mine ? 'bg-blue-600 text-white' : 'bg-[var(--ph-surface-secondary)] text-[var(--ph-text-primary)]'}`}>
                    {m.text}
                  </div>
                  <span className="text-[11px] text-[var(--ph-text-muted)] font-mono mt-1">{m.sender} · {m.time}</span>
                </div>
              ))}
            </div>

            <form
              onSubmit={e => {
                e.preventDefault();
                if (!msgDraft.trim()) return;
                updateComm({
                  messageThreads: threads.map(t =>
                    t.id === activeThread.id
                      ? {
                          ...t,
                          messages: [
                            ...t.messages,
                            { id: generateId('m'), sender: displayName, time: formatTimestampNow(), text: msgDraft.trim(), mine: true },
                          ],
                        }
                      : t
                  ),
                });
                setMsgDraft('');
              }}
              className="p-4 border-t border-[var(--ph-border)] flex gap-2"
            >
              <input value={msgDraft} onChange={e => setMsgDraft(e.target.value)} placeholder="Send a message..." className={InputClass} />
              <button type="submit" className={PrimaryBtn}><Send className="w-4 h-4" /> Send</button>
            </form>
          </Card>
        </div>

        <Modal open={newMsgOpen} onClose={() => setNewMsgOpen(false)} title="New Linked Message" subtitle="COMM-07">
          <form
            onSubmit={e => {
              e.preventDefault();
              if (!newMsgSubject.trim()) return;
              const created: MessageThread = {
                id: generateId('msg'),
                subject: newMsgSubject.trim(),
                linkedRecord: newMsgRecord,
                participant: 'Marcus Chen',
                initials: 'MC',
                unread: false,
                messages: [{ id: generateId('m'), sender: displayName, time: formatTimestampNow(), text: `Started discussion linked to ${newMsgRecord}.`, mine: true }],
              };
              updateComm({ messageThreads: [created, ...threads] });
              setSelectedThreadId(created.id);
              setNewMsgSubject('');
              setNewMsgOpen(false);
              toast('Conversation created', 'success');
            }}
            className="flex flex-col gap-4"
          >
            <div><label htmlFor="msg-subject" className="block text-[13px] font-medium mb-1">Subject *</label><input id="msg-subject" required value={newMsgSubject} onChange={e => setNewMsgSubject(e.target.value)} className={InputClass} /></div>
            <div><label htmlFor="msg-record" className="block text-[13px] font-medium mb-1">Linked Record</label><select id="msg-record" value={newMsgRecord} onChange={e => setNewMsgRecord(e.target.value)} className={`${SelectClass} w-full`}><option>APR-2041</option><option>REQ-4092</option><option>DOC-88412</option></select></div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNewMsgOpen(false)} className={SecondaryBtn}>Cancel</button>
              <button type="submit" className={PrimaryBtn}>Create Thread</button>
            </div>
          </form>
        </Modal>
      </div>
    );
  }

  // COMM-01 Notification Inbox (Default)
  return (
    <div className="flex flex-col gap-5">
      <SubNavBar items={navItems} hint="Review unread alerts and reminders" />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[24px] font-semibold tracking-tight">Notification Inbox</h1>
          <p className="text-[14px] text-[var(--ph-text-muted)] mt-1">Centralized alerts across approvals, security renewals, workflows, and deliveries.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            updateState(prev => ({ ...prev, notifications: prev.notifications.map(n => ({ ...n, unread: false })) }));
            toast('All notifications marked read', 'success');
          }}
          className={SecondaryBtn}
        >
          <CheckCheck className="w-4 h-4" /> Mark all read
        </button>
      </div>

      <Card className="p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {(['All', 'Unread', 'Approval', 'Security', 'Workflow', 'System'] as NotifCategory[]).map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setNotifCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium transition-colors whitespace-nowrap ${
                notifCategory === cat ? 'bg-blue-600 text-white' : 'bg-[var(--ph-surface-secondary)] text-[var(--ph-text-secondary)] hover:text-[var(--ph-text-primary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="relative min-w-[220px]">
          <Search className="w-4 h-4 text-[var(--ph-text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input value={notifSearch} onChange={e => setNotifSearch(e.target.value)} placeholder="Filter alerts..." className={`${InputClass} pl-9 py-1.5 text-[13px]`} />
        </div>
      </Card>

      {filteredNotifs.length === 0 ? (
        <EmptyStateCard
          icon={<Bell className="w-5 h-5" />}
          title={notifCategory === 'Unread' ? "You're all caught up" : 'No notifications match your filter'}
          description={notifCategory === 'Unread' ? 'Every alert in your queue has been reviewed and acknowledged.' : 'Try clearing the search query or switching categories.'}
          actionLabel="View All Notifications"
          onAction={() => { setNotifCategory('All'); setNotifSearch(''); }}
        />
      ) : (
        <Card className="divide-y divide-[var(--ph-border)]">
          {filteredNotifs.map(n => {
            const cat = inferCategory(n.title);
            return (
              <div key={n.id} className={`p-5 flex flex-wrap items-center justify-between gap-4 ${n.unread ? 'bg-blue-50/40 dark:bg-blue-950/20' : ''}`}>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[14px]">{n.title}</span>
                    <StatusLabel status={cat} tone={cat === 'Security' ? 'danger' : cat === 'Approval' ? 'warning' : 'info'} />
                    {n.unread && <StatusLabel status="Unread" tone="primary" />}
                  </div>
                  <p className="text-[13px] text-[var(--ph-text-muted)] mt-0.5">{n.detail} · {n.time}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateState(prev => ({
                        ...prev,
                        notifications: prev.notifications.map(x => (x.id === n.id ? { ...x, unread: !x.unread } : x)),
                      }))
                    }
                    className={SecondaryBtn}
                  >
                    {n.unread ? 'Mark read' : 'Mark unread'}
                  </button>
                  <button type="button" onClick={() => navigate(n.screenTarget)} className={PrimaryBtn}>
                    Open {n.screenTarget}
                  </button>
                </div>
              </div>
            );
          })}
        </Card>
      )}
    </div>
  );
};
