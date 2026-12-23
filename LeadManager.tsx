import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Download,
  ExternalLink,
  Filter,
  LayoutGrid,
  Loader2,
  MessageCircle,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import {
  createFirestoreLead,
  deleteFirestoreLead,
  quickUpdateFirestoreLeadStatus,
  subscribeFirestoreUserLeads,
  updateFirestoreLead,
  type LeadFirestoreError,
} from '../utils/firestoreLeads';
import {
  buildSafeWhatsAppUrl,
  classifyFollowUp,
  computeLeadStats,
  downloadLeadsCsv,
  EMPTY_LEAD_INPUT,
  filterLeads,
  formatShortDate,
  LEAD_SOURCE_LABELS,
  LEAD_SOURCES,
  LEAD_STATUS_LABELS,
  LEAD_STATUSES,
  validateLeadInput,
  type FollowUpBucket,
  type LeadInput,
  type LeadRecord,
  type LeadSource,
  type LeadStatus,
  type LeadValidationErrors,
} from '../utils/leadUtils';
import StatusAlert from './StatusAlert';

type LeadManagerProps = {
  userUid: string;
  onBackToDashboard: () => void;
};

type LeadViewTab = 'dashboard' | 'leads' | 'followups' | 'reports';

const STATUS_TEXT_CLASS: Record<LeadStatus, string> = {
  new: 'text-sky-400',
  contacted: 'text-indigo-300',
  interested: 'text-amber-400',
  'follow-up': 'text-orange-400',
  converted: 'text-emerald-400',
  lost: 'text-slate-400',
};

const STATUS_BAR_COLOR: Record<LeadStatus, string> = {
  new: '#38bdf8',
  contacted: '#818cf8',
  interested: '#fbbf24',
  'follow-up': '#fb923c',
  converted: '#34d399',
  lost: '#64748b',
};

function buildDefaultWhatsAppMessage(lead: LeadRecord, lang: 'hi' | 'en'): string {
  const safeName = lead.name.trim() || (lang === 'hi' ? 'जी' : 'there');
  if (lang === 'hi') {
    return `नमस्ते ${safeName} जी,\nआपकी रुचि के लिए धन्यवाद। मैं आपसे संक्षिप्त फ़ॉलो-अप करना चाहता था। क्या आज बात करने के लिए कोई सुविधाजनक समय है?\nसादर।`;
  }
  return `Hello ${safeName},\nThank you for your interest. I wanted to follow up briefly regarding your inquiry. Would today be a convenient time to connect?\nBest regards.`;
}

function StatusDonutChart({
  byStatus,
  total,
}: {
  byStatus: Array<{ status: LeadStatus; count: number; pct: number }>;
  total: number;
}) {
  const { t } = useLanguage();
  const radius = 58;
  const strokeWidth = 18;
  const circumference = 2 * Math.PI * radius;

  const segments = useMemo(() => {
    if (total === 0) return [];
    let offset = 0;
    return byStatus
      .filter((item) => item.count > 0)
      .map((item) => {
        const dash = (item.count / total) * circumference;
        const segment = {
          status: item.status,
          count: item.count,
          dash,
          offset,
          color: STATUS_BAR_COLOR[item.status],
        };
        offset += dash;
        return segment;
      });
  }, [byStatus, total, circumference]);

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-40 h-40 shrink-0">
        <svg viewBox="0 0 160 160" className="w-full h-full -rotate-90" role="img" aria-label="Lead status distribution chart">
          <circle
            cx="80"
            cy="80"
            r={radius}
            fill="none"
            stroke="rgba(148,163,184,0.14)"
            strokeWidth={strokeWidth}
          />
          {segments.map((seg) => (
            <circle
              key={seg.status}
              cx="80"
              cy="80"
              r={radius}
              fill="none"
              stroke={seg.color}
              strokeWidth={strokeWidth}
              strokeDasharray={`${seg.dash} ${circumference - seg.dash}`}
              strokeDashoffset={-seg.offset}
              strokeLinecap="butt"
            />
          ))}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-2xl font-bold text-slate-50 font-mono tabular-nums">{total}</span>
          <span className="text-[11px] text-slate-400">
            {t({ hi: 'कुल लीड्स', en: 'Total Leads' })}
          </span>
        </div>
      </div>

      <div className="w-full grid grid-cols-2 gap-x-5 gap-y-2.5">
        {byStatus.map((item) => (
          <div key={item.status} className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 min-w-0 text-slate-300">
              <span
                className="w-2.5 h-2.5 rounded-sm shrink-0"
                style={{ backgroundColor: STATUS_BAR_COLOR[item.status] }}
                aria-hidden="true"
              />
              <span className="truncate">{t(LEAD_STATUS_LABELS[item.status])}</span>
            </span>
            <span className="font-mono tabular-nums text-slate-100 shrink-0">
              {item.count}
              <span className="text-slate-500 ml-1">({item.pct}%)</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function LeadManager({ userUid, onBackToDashboard }: LeadManagerProps) {
  const { lang, t } = useLanguage();

  const [activeView, setActiveView] = useState<LeadViewTab>('dashboard');
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState<LeadFirestoreError | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | LeadSource>('all');

  // Add / Edit modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadRecord | null>(null);
  const [formData, setFormData] = useState<LeadInput>(EMPTY_LEAD_INPUT);
  const [formErrors, setFormErrors] = useState<LeadValidationErrors>({});
  const [submitting, setSubmitting] = useState(false);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<LeadRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Individual WhatsApp preview modal
  const [waTarget, setWaTarget] = useState<LeadRecord | null>(null);
  const [waMessage, setWaMessage] = useState('');

  // Quick status update tracker
  const [updatingStatusId, setUpdatingStatusId] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setSyncError(null);
    const unsub = subscribeFirestoreUserLeads(
      userUid,
      (records) => {
        setLeads(records);
        setSyncError(null);
        setLoading(false);
      },
      (err) => {
        setSyncError(err);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [userUid]);

  // Escape key closes open dialogs cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (waTarget) setWaTarget(null);
      else if (deleteTarget && !deleting) setDeleteTarget(null);
      else if (formOpen && !submitting) setFormOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [formOpen, submitting, deleteTarget, deleting, waTarget]);

  const stats = useMemo(() => computeLeadStats(leads), [leads]);

  const filteredLeads = useMemo(
    () =>
      filterLeads(leads, {
        query: searchQuery,
        status: statusFilter,
        source: sourceFilter,
      }),
    [leads, searchQuery, statusFilter, sourceFilter]
  );

  const followUpGroups = useMemo(() => {
    const groups: Record<Exclude<FollowUpBucket, 'none'>, LeadRecord[]> = {
      overdue: [],
      today: [],
      tomorrow: [],
      upcoming: [],
    };
    for (const lead of leads) {
      const bucket = classifyFollowUp(lead.followUpDate, lead.status);
      if (bucket !== 'none') groups[bucket].push(lead);
    }
    for (const key of Object.keys(groups) as Array<keyof typeof groups>) {
      groups[key].sort((a, b) => a.followUpDate.localeCompare(b.followUpDate));
    }
    return groups;
  }, [leads]);

  const openAddModal = () => {
    setEditingLead(null);
    setFormData(EMPTY_LEAD_INPUT);
    setFormErrors({});
    setNotice(null);
    setFormOpen(true);
  };

  const openEditModal = (lead: LeadRecord) => {
    setEditingLead(lead);
    setFormData({
      name: lead.name,
      mobile: lead.mobile,
      email: lead.email,
      city: lead.city,
      profession: lead.profession,
      source: lead.source,
      status: lead.status,
      followUpDate: lead.followUpDate,
      notes: lead.notes,
    });
    setFormErrors({});
    setNotice(null);
    setFormOpen(true);
  };

  const openWhatsAppModal = (lead: LeadRecord) => {
    setWaTarget(lead);
    setWaMessage(buildDefaultWhatsAppMessage(lead, lang));
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const validation = validateLeadInput(formData);
    setFormErrors(validation.errors);
    if (!validation.valid) return;

    setSubmitting(true);
    setNotice(null);
    try {
      if (editingLead) {
        await updateFirestoreLead(userUid, editingLead.id, validation.normalized);
        setNotice({
          type: 'success',
          text: t({
            hi: `"${validation.normalized.name}" की जानकारी अपडेट हो गई।`,
            en: `"${validation.normalized.name}" updated successfully.`,
          }),
        });
      } else {
        await createFirestoreLead(userUid, validation.normalized);
        setNotice({
          type: 'success',
          text: t({
            hi: `"${validation.normalized.name}" नई लीड Cloud Firestore में सेव हो गई।`,
            en: `"${validation.normalized.name}" saved to Cloud Firestore.`,
          }),
        });
      }
      setFormOpen(false);
      setEditingLead(null);
      setFormData(EMPTY_LEAD_INPUT);
    } catch (err) {
      const mapped = err as LeadFirestoreError;
      setNotice({
        type: 'error',
        text: lang === 'en' ? mapped.en : mapped.hi,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setNotice(null);
    try {
      await deleteFirestoreLead(userUid, deleteTarget.id);
      setNotice({
        type: 'success',
        text: t({
          hi: `"${deleteTarget.name}" लीड हटा दी गई।`,
          en: `"${deleteTarget.name}" deleted.`,
        }),
      });
      setDeleteTarget(null);
    } catch (err) {
      const mapped = err as LeadFirestoreError;
      setNotice({
        type: 'error',
        text: lang === 'en' ? mapped.en : mapped.hi,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleQuickStatusChange = async (leadId: string, nextStatus: LeadStatus) => {
    setUpdatingStatusId(leadId);
    setNotice(null);
    try {
      await quickUpdateFirestoreLeadStatus(userUid, leadId, nextStatus);
    } catch (err) {
      const mapped = err as LeadFirestoreError;
      setNotice({
        type: 'error',
        text: lang === 'en' ? mapped.en : mapped.hi,
      });
    } finally {
      setUpdatingStatusId(null);
    }
  };

  const handleExportCsv = () => {
    if (filteredLeads.length === 0) return;
    downloadLeadsCsv(filteredLeads);
    setNotice({
      type: 'success',
      text: t({
        hi: `${filteredLeads.length} लीड्स सुरक्षित CSV फ़ाइल में डाउनलोड हो गईं।`,
        en: `Exported ${filteredLeads.length} leads to Excel-safe CSV.`,
      }),
    });
  };

  const waUrl = waTarget ? buildSafeWhatsAppUrl(waTarget.mobile, waMessage) : null;

  const hasActiveFilters =
    searchQuery.trim().length > 0 || statusFilter !== 'all' || sourceFilter !== 'all';

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4">
          <div className="min-w-0">
            <button
              type="button"
              onClick={onBackToDashboard}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'Dashboard पर वापस जाएँ', en: 'Back to Dashboard' })}</span>
            </button>
            <h1 className="mt-2 text-2xl sm:text-3xl font-bold text-slate-50 leading-tight">
              RUDRA LEAD MANAGER
            </h1>
            <p className="mt-1.5 text-sm text-slate-400 max-w-2xl leading-relaxed">
              {t({
                hi: 'आपके निजी Cloud Firestore CRM में सुरक्षित लीड प्रबंधन — रीयल-टाइम सिंक, फ़ॉलो-अप शेड्यूल, सिंगल WhatsApp चैट और सुरक्षित CSV एक्सपोर्ट।',
                en: 'Private Cloud Firestore CRM — realtime sync, follow-up scheduling, one-to-one WhatsApp chat & formula-safe CSV export.',
              })}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLeads.length === 0}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 disabled:opacity-45 disabled:cursor-not-allowed text-slate-200 text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'CSV एक्सपोर्ट', en: 'Export CSV' })}</span>
            </button>
            <button
              type="button"
              onClick={openAddModal}
              disabled={syncError?.code === 'permission-denied'}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t({ hi: 'नई लीड जोड़ें', en: 'Add Lead' })}</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div
          role="tablist"
          aria-label="Lead Manager views"
          className="mt-5 pt-4 border-t border-slate-800 flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          {(
            [
              { id: 'dashboard', label: { hi: 'डैशबोर्ड', en: 'Dashboard' }, icon: LayoutGrid },
              {
                id: 'leads',
                label: { hi: `सभी लीड्स (${stats.total})`, en: `All Leads (${stats.total})` },
                icon: Users,
              },
              {
                id: 'followups',
                label: {
                  hi: `फ़ॉलो-अप (${stats.activeFollowUps})`,
                  en: `Follow-ups (${stats.activeFollowUps})`,
                },
                icon: CalendarClock,
              },
              { id: 'reports', label: { hi: 'रिपोर्ट व चार्ट', en: 'Reports & Charts' }, icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveView(tab.id)}
                className={`inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/70'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="tabular-nums">{t(tab.label)}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Honest Firestore Permission / Sync Notice */}
      {syncError && (
        <StatusAlert
          variant={syncError.code === 'permission-denied' ? 'warning' : 'error'}
          message={`${
            syncError.code === 'permission-denied'
              ? t({
                  hi: 'Cloud Firestore Rules सेटअप आवश्यक: ',
                  en: 'Cloud Firestore Rules Setup Required: ',
                })
              : t({
                  hi: 'सिंक त्रुटि: ',
                  en: 'Sync Error: ',
                })
          }${lang === 'en' ? syncError.en : syncError.hi}`}
        />
      )}

      {notice && (
        <StatusAlert
          variant={notice.type === 'success' ? 'success' : 'error'}
          message={notice.text}
          action={
            <button
              type="button"
              onClick={() => setNotice(null)}
              aria-label={t({ hi: 'सूचना बंद करें', en: 'Dismiss message' })}
              className="p-1 rounded-lg hover:bg-slate-800 text-slate-300 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          }
        />
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="rounded-2xl border border-slate-800 bg-[#0f1624] p-6 space-y-3">
          {[1, 2, 3, 4].map((row) => (
            <div key={row} className="h-11 rounded-lg bg-slate-800/50 animate-pulse" />
          ))}
        </div>
      )}

      {/* DASHBOARD VIEW */}
      {!loading && activeView === 'dashboard' && (
        <div className="space-y-6">
          {/* KPI Strip */}
          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-6">
              <div>
                <div className="text-xs text-slate-400">
                  {t({ hi: 'कुल लीड्स', en: 'Total Leads' })}
                </div>
                <div className="mt-1 text-3xl font-bold text-slate-50 font-mono tabular-nums">
                  {stats.total}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                  {t({
                    hi: `कन्वर्ज़न ${stats.conversionRate}%`,
                    en: `${stats.conversionRate}% conversion`,
                  })}
                </div>
              </div>

              <div>
                <div className="text-xs text-sky-400">
                  {t({ hi: 'नई लीड्स', en: 'New Leads' })}
                </div>
                <div className="mt-1 text-3xl font-bold text-sky-300 font-mono tabular-nums">
                  {stats.newCount}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                  {t({ hi: `संपर्कित ${stats.contactedCount}`, en: `${stats.contactedCount} contacted` })}
                </div>
              </div>

              <div>
                <div className="text-xs text-amber-400">
                  {t({ hi: 'इच्छुक लीड्स', en: 'Interested' })}
                </div>
                <div className="mt-1 text-3xl font-bold text-amber-300 font-mono tabular-nums">
                  {stats.interestedCount}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500">
                  {t({ hi: 'फ़ॉलो-अप प्राथमिकता', en: 'High priority' })}
                </div>
              </div>

              <div>
                <div className="text-xs text-emerald-400">
                  {t({ hi: 'कन्वर्टेड', en: 'Converted' })}
                </div>
                <div className="mt-1 text-3xl font-bold text-emerald-300 font-mono tabular-nums">
                  {stats.convertedCount}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                  {t({ hi: `लॉस्ट ${stats.lostCount}`, en: `${stats.lostCount} lost` })}
                </div>
              </div>

              <div>
                <div className="text-xs text-orange-400">
                  {t({ hi: 'फ़ॉलो-अप', en: 'Follow-ups' })}
                </div>
                <div className="mt-1 text-3xl font-bold text-orange-300 font-mono tabular-nums">
                  {stats.activeFollowUps}
                </div>
                <div className="mt-0.5 text-[11px] text-slate-400 font-mono tabular-nums">
                  {stats.todayFollowUps} {t({ hi: 'आज', en: 'today' })} · {stats.overdueFollowUps}{' '}
                  {t({ hi: 'बकाया', en: 'overdue' })}
                </div>
              </div>
            </div>
          </section>

          {/* Charts + Priority Follow-ups */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-100">
                {t({ hi: 'स्टेटस के अनुसार लीड्स', en: 'Leads by Status' })}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t({
                  hi: 'आपकी लाइव Firestore लीड पाइपलाइन का वर्तमान वितरण।',
                  en: 'Live breakdown across your Cloud Firestore pipeline.',
                })}
              </p>
              <div className="mt-5">
                <StatusDonutChart byStatus={stats.byStatus} total={stats.total} />
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 flex flex-col">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                <div>
                  <h2 className="text-base font-bold text-slate-100">
                    {t({ hi: 'आज और बकाया फ़ॉलो-अप', en: 'Today & Overdue Follow-ups' })}
                  </h2>
                  <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                    {followUpGroups.overdue.length + followUpGroups.today.length}{' '}
                    {t({ hi: 'लीड्स पर ध्यान दें', en: 'leads need attention' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveView('followups')}
                  className="text-xs font-semibold text-blue-400 hover:text-blue-300 whitespace-nowrap cursor-pointer"
                >
                  {t({ hi: 'सभी देखें', en: 'View All' })}
                </button>
              </div>

              {followUpGroups.overdue.length + followUpGroups.today.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-center py-8 gap-2">
                  <CheckCircle2 className="w-7 h-7 text-emerald-400/80" aria-hidden="true" />
                  <p className="text-sm text-slate-300 font-medium">
                    {t({
                      hi: 'आज के सभी फ़ॉलो-अप पूरे हैं।',
                      en: 'No overdue or today follow-ups pending.',
                    })}
                  </p>
                  {leads.length === 0 && (
                    <button
                      type="button"
                      onClick={openAddModal}
                      disabled={syncError?.code === 'permission-denied'}
                      className="mt-2 inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t({ hi: 'पहली लीड जोड़ें', en: 'Add First Lead' })}</span>
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-800/80 mt-2">
                  {[...followUpGroups.overdue, ...followUpGroups.today].slice(0, 5).map((lead) => {
                    const isOverdue = classifyFollowUp(lead.followUpDate, lead.status) === 'overdue';
                    return (
                      <div key={lead.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-100 truncate">
                            {lead.name}
                          </div>
                          <div className="text-xs text-slate-400 flex items-center gap-2 font-mono tabular-nums truncate">
                            <span>{lead.mobile}</span>
                            <span aria-hidden="true">·</span>
                            <span className={isOverdue ? 'text-red-400' : 'text-amber-400'}>
                              {formatShortDate(lead.followUpDate, lang)}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => openWhatsAppModal(lead)}
                          aria-label={t({ hi: 'WhatsApp खोलें', en: 'Open WhatsApp' })}
                          className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span className="hidden sm:inline">WhatsApp</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {/* ALL LEADS VIEW */}
      {!loading && activeView === 'leads' && (
        <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 space-y-4">
          {/* Search & Filters */}
          <div className="flex flex-col lg:flex-row gap-3">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t({
                  hi: 'नाम, मोबाइल, शहर या पेशे से खोजें...',
                  en: 'Search by name, mobile, city or profession...',
                })}
                className="w-full min-h-[44px] pl-10 pr-4 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 placeholder:text-slate-500 text-sm"
              />
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
              <div className="flex items-center gap-2 flex-1 sm:flex-none">
                <Filter className="w-4 h-4 text-slate-500 shrink-0 hidden sm:block" aria-hidden="true" />
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as 'all' | LeadStatus)}
                  aria-label={t({ hi: 'स्टेटस फ़िल्टर', en: 'Filter by status' })}
                  className="w-full sm:w-auto min-h-[44px] px-3 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-200 text-sm"
                >
                  <option value="all">{t({ hi: 'सभी स्टेटस', en: 'All Statuses' })}</option>
                  {LEAD_STATUSES.map((st) => (
                    <option key={st} value={st}>
                      {t(LEAD_STATUS_LABELS[st])}
                    </option>
                  ))}
                </select>
              </div>

              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'all' | LeadSource)}
                aria-label={t({ hi: 'स्रोत फ़िल्टर', en: 'Filter by source' })}
                className="w-full sm:w-auto min-h-[44px] px-3 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-200 text-sm"
              >
                <option value="all">{t({ hi: 'सभी स्रोत', en: 'All Sources' })}</option>
                {LEAD_SOURCES.map((src) => (
                  <option key={src} value={src}>
                    {t(LEAD_SOURCE_LABELS[src])}
                  </option>
                ))}
              </select>

              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setStatusFilter('all');
                    setSourceFilter('all');
                  }}
                  className="min-h-[44px] px-3 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-300 text-xs font-semibold whitespace-nowrap cursor-pointer"
                >
                  {t({ hi: 'रीसेट', en: 'Clear' })}
                </button>
              )}
            </div>
          </div>

          <div className="text-xs text-slate-400 font-mono tabular-nums">
            {t({
              hi: `${filteredLeads.length} / ${leads.length} लीड्स दिखाई जा रही हैं`,
              en: `Showing ${filteredLeads.length} of ${leads.length} leads`,
            })}
          </div>

          {/* Empty State */}
          {filteredLeads.length === 0 ? (
            <div className="py-12 px-4 text-center border border-dashed border-slate-700 rounded-xl space-y-3">
              <Users className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
              <div className="text-base font-semibold text-slate-200">
                {leads.length === 0
                  ? t({ hi: 'अभी कोई लीड सेव नहीं है', en: 'No leads added yet' })
                  : t({ hi: 'इस फ़िल्टर से कोई लीड नहीं मिली', en: 'No leads match your filters' })}
              </div>
              <p className="text-xs sm:text-sm text-slate-400 max-w-md mx-auto">
                {leads.length === 0
                  ? t({
                      hi: 'अपनी पहली ग्राहक लीड जोड़ें — यह सीधे आपके निजी Cloud Firestore अकाउंट में सेव होगी।',
                      en: 'Add your first customer lead — it saves privately in your Cloud Firestore account.',
                    })
                  : t({
                      hi: 'दूसरा खोज शब्द आज़माएँ या फ़िल्टर रीसेट करें।',
                      en: 'Try another search term or clear your active filters.',
                    })}
              </p>
              {leads.length === 0 && (
                <button
                  type="button"
                  onClick={openAddModal}
                  disabled={syncError?.code === 'permission-denied'}
                  className="inline-flex items-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 text-white text-sm font-semibold cursor-pointer"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>{t({ hi: 'पहली लीड जोड़ें', en: 'Add First Lead' })}</span>
                </button>
              )}
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-xs text-slate-400">
                      <th className="py-2.5 pr-4 font-semibold">{t({ hi: 'नाम / पेशा', en: 'Name / Profession' })}</th>
                      <th className="py-2.5 px-3 font-semibold">{t({ hi: 'संपर्क', en: 'Contact' })}</th>
                      <th className="py-2.5 px-3 font-semibold">{t({ hi: 'शहर', en: 'City' })}</th>
                      <th className="py-2.5 px-3 font-semibold">{t({ hi: 'स्रोत', en: 'Source' })}</th>
                      <th className="py-2.5 px-3 font-semibold">{t({ hi: 'स्टेटस', en: 'Status' })}</th>
                      <th className="py-2.5 px-3 font-semibold">{t({ hi: 'फ़ॉलो-अप', en: 'Follow-up' })}</th>
                      <th className="py-2.5 pl-3 font-semibold text-right">{t({ hi: 'एक्शन', en: 'Actions' })}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70 text-sm">
                    {filteredLeads.map((lead) => {
                      const bucket = classifyFollowUp(lead.followUpDate, lead.status);
                      return (
                        <tr key={lead.id} className="hover:bg-slate-800/35 transition-colors">
                          <td className="py-3 pr-4 max-w-[220px]">
                            <div className="font-semibold text-slate-100 truncate">{lead.name}</div>
                            {lead.profession && (
                              <div className="text-xs text-slate-400 truncate">{lead.profession}</div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono tabular-nums text-slate-200 whitespace-nowrap">
                              {lead.mobile}
                            </div>
                            {lead.email && (
                              <div className="text-xs text-slate-400 truncate max-w-[180px]">
                                {lead.email}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3 text-slate-300 whitespace-nowrap">
                            {lead.city || '—'}
                          </td>
                          <td className="py-3 px-3 text-xs text-slate-300 whitespace-nowrap">
                            {t(LEAD_SOURCE_LABELS[lead.source])}
                          </td>
                          <td className={`py-3 px-3 text-xs font-semibold whitespace-nowrap ${STATUS_TEXT_CLASS[lead.status]}`}>
                            {t(LEAD_STATUS_LABELS[lead.status])}
                          </td>
                          <td className="py-3 px-3 text-xs font-mono tabular-nums whitespace-nowrap">
                            <span
                              className={
                                bucket === 'overdue'
                                  ? 'text-red-400 font-semibold'
                                  : bucket === 'today'
                                    ? 'text-amber-400 font-semibold'
                                    : 'text-slate-400'
                              }
                            >
                              {formatShortDate(lead.followUpDate, lang)}
                            </span>
                          </td>
                          <td className="py-3 pl-3">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openWhatsAppModal(lead)}
                                title={t({ hi: 'सिंगल WhatsApp चैट खोलें', en: 'Open 1-to-1 WhatsApp chat' })}
                                aria-label={t({ hi: `${lead.name} को WhatsApp करें`, en: `WhatsApp ${lead.name}` })}
                                className="p-2 rounded-lg border border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 cursor-pointer"
                              >
                                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditModal(lead)}
                                title={t({ hi: 'एडिट करें', en: 'Edit lead' })}
                                aria-label={t({ hi: `${lead.name} एडिट करें`, en: `Edit ${lead.name}` })}
                                className="p-2 rounded-lg border border-slate-700 bg-[#151e30] hover:border-blue-500 text-slate-200 cursor-pointer"
                              >
                                <Pencil className="w-4 h-4" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(lead)}
                                title={t({ hi: 'हटाएँ', en: 'Delete lead' })}
                                aria-label={t({ hi: `${lead.name} हटाएँ`, en: `Delete ${lead.name}` })}
                                className="p-2 rounded-lg border border-slate-700 bg-[#151e30] hover:border-red-500/70 hover:text-red-300 text-slate-300 cursor-pointer"
                              >
                                <Trash2 className="w-4 h-4" aria-hidden="true" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Cards */}
              <div className="md:hidden space-y-3">
                {filteredLeads.map((lead) => {
                  const bucket = classifyFollowUp(lead.followUpDate, lead.status);
                  return (
                    <article
                      key={lead.id}
                      className="rounded-xl border border-slate-800 bg-[#0b111d] p-4 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="text-base font-semibold text-slate-100 truncate">
                            {lead.name}
                          </h3>
                          <div className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums flex items-center gap-1.5">
                            <Phone className="w-3 h-3 shrink-0" aria-hidden="true" />
                            <span>{lead.mobile}</span>
                          </div>
                        </div>
                        <span className={`text-xs font-semibold whitespace-nowrap ${STATUS_TEXT_CLASS[lead.status]}`}>
                          {t(LEAD_STATUS_LABELS[lead.status])}
                        </span>
                      </div>

                      <div className="text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
                        {lead.city && <span>{lead.city}</span>}
                        {lead.city && lead.profession && <span aria-hidden="true">·</span>}
                        {lead.profession && <span>{lead.profession}</span>}
                        {(lead.city || lead.profession) && <span aria-hidden="true">·</span>}
                        <span>{t(LEAD_SOURCE_LABELS[lead.source])}</span>
                        {lead.followUpDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              className={`font-mono tabular-nums ${
                                bucket === 'overdue'
                                  ? 'text-red-400 font-semibold'
                                  : bucket === 'today'
                                    ? 'text-amber-400 font-semibold'
                                    : 'text-slate-300'
                              }`}
                            >
                              {formatShortDate(lead.followUpDate, lang)}
                            </span>
                          </>
                        )}
                      </div>

                      {lead.notes && (
                        <p className="text-xs text-slate-400 line-clamp-2 leading-relaxed">
                          {lead.notes}
                        </p>
                      )}

                      <div className="pt-2 border-t border-slate-800/80 grid grid-cols-3 gap-2">
                        <button
                          type="button"
                          onClick={() => openWhatsAppModal(lead)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-semibold cursor-pointer"
                        >
                          <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>WhatsApp</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(lead)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#151e30] text-slate-200 text-xs font-semibold cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t({ hi: 'एडिट', en: 'Edit' })}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(lead)}
                          className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-[#151e30] text-red-300 text-xs font-semibold cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{t({ hi: 'हटाएँ', en: 'Delete' })}</span>
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      )}

      {/* FOLLOW-UPS VIEW */}
      {!loading && activeView === 'followups' && (
        <div className="space-y-4">
          {(
            [
              {
                key: 'overdue' as const,
                title: { hi: 'बकाया फ़ॉलो-अप (Overdue)', en: 'Overdue Follow-ups' },
                tone: 'text-red-400',
              },
              {
                key: 'today' as const,
                title: { hi: 'आज के फ़ॉलो-अप (Today)', en: "Today's Follow-ups" },
                tone: 'text-amber-400',
              },
              {
                key: 'tomorrow' as const,
                title: { hi: 'कल के फ़ॉलो-अप (Tomorrow)', en: "Tomorrow's Follow-ups" },
                tone: 'text-sky-400',
              },
              {
                key: 'upcoming' as const,
                title: { hi: 'आगामी फ़ॉलो-अप (Upcoming)', en: 'Upcoming Follow-ups' },
                tone: 'text-slate-300',
              },
            ]
          ).map((group) => {
            const items = followUpGroups[group.key];
            return (
              <section
                key={group.key}
                className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800">
                  <h2 className={`text-base font-bold ${group.tone}`}>{t(group.title)}</h2>
                  <span className="text-xs font-mono tabular-nums text-slate-400">
                    {items.length}
                  </span>
                </div>

                {items.length === 0 ? (
                  <p className="mt-4 text-xs sm:text-sm text-slate-500">
                    {t({
                      hi: 'इस श्रेणी में कोई लंबित फ़ॉलो-अप नहीं है।',
                      en: 'No pending follow-ups in this category.',
                    })}
                  </p>
                ) : (
                  <div className="mt-2 divide-y divide-slate-800/80">
                    {items.map((lead) => (
                      <div
                        key={lead.id}
                        className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-sm font-semibold text-slate-100 truncate">
                            {lead.name}
                          </div>
                          <div className="mt-0.5 text-xs text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono tabular-nums">
                            <span>{lead.mobile}</span>
                            {lead.city && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-sans">{lead.city}</span>
                              </>
                            )}
                            <span aria-hidden="true">·</span>
                            <span className={group.tone}>
                              {formatShortDate(lead.followUpDate, lang)}
                            </span>
                          </div>
                          {lead.notes && (
                            <p className="mt-1 text-xs text-slate-400 line-clamp-1">{lead.notes}</p>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <select
                            value={lead.status}
                            disabled={updatingStatusId === lead.id}
                            onChange={(e) =>
                              void handleQuickStatusChange(lead.id, e.target.value as LeadStatus)
                            }
                            aria-label={t({ hi: 'स्टेटस बदलें', en: 'Change status' })}
                            className="min-h-[38px] px-2.5 rounded-lg border border-slate-700 bg-[#0b111d] text-slate-200 text-xs"
                          >
                            {LEAD_STATUSES.map((st) => (
                              <option key={st} value={st}>
                                {t(LEAD_STATUS_LABELS[st])}
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => openWhatsAppModal(lead)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 text-xs font-semibold cursor-pointer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>WhatsApp</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(lead)}
                            className="min-h-[38px] inline-flex items-center gap-1.5 px-3 rounded-lg border border-slate-700 bg-[#151e30] hover:border-blue-500 text-slate-200 text-xs font-semibold cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t({ hi: 'एडिट', en: 'Edit' })}</span>
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {/* REPORTS & CHARTS VIEW */}
      {!loading && activeView === 'reports' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-100">
                {t({ hi: 'लीड स्टेटस वितरण', en: 'Lead Status Distribution' })}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t({
                  hi: 'कुल कन्वर्ज़न दर और प्रत्येक चरण की संख्या।',
                  en: 'Overall conversion rate and counts across every stage.',
                })}
              </p>
              <div className="mt-5">
                <StatusDonutChart byStatus={stats.byStatus} total={stats.total} />
              </div>
              <div className="mt-5 pt-4 border-t border-slate-800 flex items-center justify-between text-sm">
                <span className="text-slate-400">
                  {t({ hi: 'कन्वर्ज़न दर (Conversion Rate)', en: 'Conversion Rate' })}
                </span>
                <span className="font-bold font-mono tabular-nums text-emerald-400">
                  {stats.conversionRate}% ({stats.convertedCount}/{stats.total})
                </span>
              </div>
            </section>

            <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6">
              <h2 className="text-base font-bold text-slate-100">
                {t({ hi: 'स्रोत प्रदर्शन (Leads by Source)', en: 'Source Performance' })}
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {t({
                  hi: 'जानें किस स्रोत से सबसे अधिक लीड्स और कन्वर्ज़न आ रहे हैं।',
                  en: 'See which channels generate the most leads and conversions.',
                })}
              </p>

              <div className="mt-5 space-y-3.5">
                {stats.bySource.map((row) => (
                  <div key={row.source} className="space-y-1">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <span className="text-slate-200 font-medium">
                        {t(LEAD_SOURCE_LABELS[row.source])}
                      </span>
                      <span className="font-mono tabular-nums text-slate-400">
                        <span className="text-slate-100 font-semibold">{row.count}</span>{' '}
                        {t({ hi: 'लीड्स', en: 'leads' })} ·{' '}
                        <span className="text-emerald-400">{row.converted}</span>{' '}
                        {t({ hi: 'कन्वर्टेड', en: 'won' })}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-blue-500 transition-all"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <section className="rounded-2xl border border-slate-800 bg-[#0f1624] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-100">
                {t({ hi: 'सुरक्षित Excel / CSV रिपोर्ट', en: 'Excel-Safe CSV Export' })}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {t({
                  hi: 'UTF-8 हिंदी सपोर्ट और फ़ॉर्मूला इंजेक्शन सुरक्षा के साथ सभी फ़िल्टर की गई लीड्स डाउनलोड करें।',
                  en: 'Downloads all matching leads with UTF-8 Hindi support and spreadsheet formula-injection protection.',
                })}
              </p>
            </div>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={filteredLeads.length === 0}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Download className="w-4 h-4" aria-hidden="true" />
              <span>
                {t({
                  hi: `CSV डाउनलोड करें (${filteredLeads.length})`,
                  en: `Download CSV (${filteredLeads.length})`,
                })}
              </span>
            </button>
          </section>
        </div>
      )}

      {/* ADD / EDIT LEAD MODAL */}
      {formOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="lead-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !submitting) setFormOpen(false);
          }}
        >
          <div className="w-full max-w-2xl max-h-[90svh] overflow-y-auto rounded-2xl border border-slate-700 bg-[#0f1624] p-5 sm:p-6 shadow-2xl">
            <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <h2 id="lead-form-title" className="text-lg font-bold text-slate-50">
                {editingLead
                  ? t({ hi: 'लीड अपडेट करें', en: 'Edit Lead' })
                  : t({ hi: 'नई लीड जोड़ें', en: 'Add New Lead' })}
              </h2>
              <button
                type="button"
                onClick={() => !submitting && setFormOpen(false)}
                aria-label={t({ hi: 'बंद करें', en: 'Close' })}
                className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <form onSubmit={(e) => void handleFormSubmit(e)} className="mt-5 space-y-4" noValidate>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="lead-name" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'पूरा नाम *', en: 'Full Name *' })}
                  </label>
                  <input
                    id="lead-name"
                    type="text"
                    required
                    maxLength={120}
                    value={formData.name}
                    onChange={(e) => setFormData((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder={t({ hi: 'उदा. अमित शर्मा', en: 'e.g. Amit Sharma' })}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm"
                  />
                  {formErrors.name && (
                    <p className="mt-1 text-xs text-red-400">{t(formErrors.name)}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="lead-mobile" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'मोबाइल नंबर *', en: 'Mobile Number *' })}
                  </label>
                  <input
                    id="lead-mobile"
                    type="tel"
                    required
                    maxLength={20}
                    value={formData.mobile}
                    onChange={(e) => setFormData((prev) => ({ ...prev, mobile: e.target.value }))}
                    placeholder="9876543210 / +91 9876543210"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm font-mono"
                  />
                  {formErrors.mobile && (
                    <p className="mt-1 text-xs text-red-400">{t(formErrors.mobile)}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="lead-email" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'ईमेल (वैकल्पिक)', en: 'Email (optional)' })}
                  </label>
                  <input
                    id="lead-email"
                    type="email"
                    maxLength={160}
                    value={formData.email}
                    onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
                    placeholder="name@example.com"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm"
                  />
                  {formErrors.email && (
                    <p className="mt-1 text-xs text-red-400">{t(formErrors.email)}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="lead-city" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'शहर', en: 'City' })}
                  </label>
                  <input
                    id="lead-city"
                    type="text"
                    maxLength={100}
                    value={formData.city}
                    onChange={(e) => setFormData((prev) => ({ ...prev, city: e.target.value }))}
                    placeholder={t({ hi: 'उदा. लखनऊ, जयपुर', en: 'e.g. Lucknow, Jaipur' })}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="lead-profession" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'पेशा / व्यवसाय', en: 'Profession / Occupation' })}
                  </label>
                  <input
                    id="lead-profession"
                    type="text"
                    maxLength={120}
                    value={formData.profession}
                    onChange={(e) => setFormData((prev) => ({ ...prev, profession: e.target.value }))}
                    placeholder={t({ hi: 'उदा. दुकानदार, शिक्षक', en: 'e.g. Business Owner, Teacher' })}
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="lead-source" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'लीड स्रोत', en: 'Lead Source' })}
                  </label>
                  <select
                    id="lead-source"
                    value={formData.source}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, source: e.target.value as LeadSource }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm"
                  >
                    {LEAD_SOURCES.map((src) => (
                      <option key={src} value={src}>
                        {t(LEAD_SOURCE_LABELS[src])}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="lead-status" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'स्टेटस', en: 'Status' })}
                  </label>
                  <select
                    id="lead-status"
                    value={formData.status}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, status: e.target.value as LeadStatus }))
                    }
                    className="w-full min-h-[44px] px-3 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm"
                  >
                    {LEAD_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {t(LEAD_STATUS_LABELS[st])}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="lead-followup" className="block text-xs font-medium text-slate-300 mb-1.5">
                    {t({ hi: 'फ़ॉलो-अप तारीख', en: 'Follow-up Date' })}
                  </label>
                  <input
                    id="lead-followup"
                    type="date"
                    value={formData.followUpDate}
                    onChange={(e) =>
                      setFormData((prev) => ({ ...prev, followUpDate: e.target.value }))
                    }
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm font-mono"
                  />
                  {formErrors.followUpDate && (
                    <p className="mt-1 text-xs text-red-400">{t(formErrors.followUpDate)}</p>
                  )}
                </div>
              </div>

              <div>
                <label htmlFor="lead-notes" className="block text-xs font-medium text-slate-300 mb-1.5">
                  {t({ hi: 'नोट्स', en: 'Notes' })}
                </label>
                <textarea
                  id="lead-notes"
                  rows={3}
                  maxLength={2000}
                  value={formData.notes}
                  onChange={(e) => setFormData((prev) => ({ ...prev, notes: e.target.value }))}
                  placeholder={t({
                    hi: 'ग्राहक की ज़रूरत, बजट या बातचीत का संक्षिप्त विवरण...',
                    en: 'Customer requirement, budget, or brief conversation note...',
                  })}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm resize-y"
                />
              </div>

              <div className="pt-3 border-t border-slate-800 flex flex-wrap justify-end gap-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => setFormOpen(false)}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-sm font-semibold cursor-pointer"
                >
                  {t({ hi: 'रद्द करें', en: 'Cancel' })}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  <span>
                    {editingLead
                      ? t({ hi: 'बदलाव सेव करें', en: 'Save Changes' })
                      : t({ hi: 'लीड सेव करें', en: 'Save Lead' })}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* DELETE CONFIRMATION MODAL */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-lead-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0f1624] p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-500/15 border border-red-500/35 flex items-center justify-center text-red-400 shrink-0">
                <AlertTriangle className="w-5 h-5" aria-hidden="true" />
              </div>
              <div>
                <h2 id="delete-lead-title" className="text-base font-bold text-slate-50">
                  {t({ hi: 'लीड हटाने की पुष्टि करें', en: 'Confirm Lead Deletion' })}
                </h2>
                <p className="mt-1.5 text-sm text-slate-400 leading-relaxed">
                  {t({
                    hi: `क्या आप "${deleteTarget.name}" (${deleteTarget.mobile}) को स्थायी रूप से हटाना चाहते हैं? यह क्रिया वापस नहीं ली जा सकती।`,
                    en: `Permanently delete "${deleteTarget.name}" (${deleteTarget.mobile})? This action cannot be undone.`,
                  })}
                </p>
              </div>
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-sm font-semibold cursor-pointer"
              >
                {t({ hi: 'रद्द करें', en: 'Cancel' })}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
                className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-500 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                {deleting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                <span>{t({ hi: 'हाँ, हटाएँ', en: 'Yes, Delete' })}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL 1-TO-1 WHATSAPP CHAT MODAL */}
      {waTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="wa-lead-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setWaTarget(null);
          }}
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-[#0f1624] p-6 shadow-2xl space-y-4">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-800">
              <div>
                <h2 id="wa-lead-title" className="text-base font-bold text-slate-50">
                  {t({ hi: 'व्यक्तिगत WhatsApp संदेश', en: 'One-to-One WhatsApp Chat' })}
                </h2>
                <p className="mt-0.5 text-xs text-slate-400 font-mono tabular-nums">
                  {waTarget.name} · {waTarget.mobile}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWaTarget(null)}
                aria-label={t({ hi: 'बंद करें', en: 'Close' })}
                className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-slate-100 cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2">
              <label htmlFor="wa-message" className="block text-xs font-medium text-slate-300">
                {t({ hi: 'संदेश संपादित करें', en: 'Edit message' })}
              </label>
              <textarea
                id="wa-message"
                rows={4}
                maxLength={1500}
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-700 bg-[#0b111d] text-slate-100 text-sm resize-y"
              />
              <p className="text-[11px] text-slate-500">
                {t({
                  hi: 'केवल इस चुने हुए ग्राहक के साथ सुरक्षित व्यक्तिगत चैट खुलेगी। कोई बल्क ऑटोमेशन या स्पैम नहीं भेजा जाता।',
                  en: 'Opens a private one-to-one WhatsApp chat with this selected lead only. No bulk automation or spam is sent.',
                })}
              </p>
            </div>

            <div className="pt-2 flex justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setWaTarget(null)}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-700 bg-[#151e30] hover:border-slate-500 text-slate-200 text-sm font-semibold cursor-pointer"
              >
                {t({ hi: 'बंद करें', en: 'Close' })}
              </button>
              {waUrl ? (
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setWaTarget(null)}
                  className="inline-flex items-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold"
                >
                  <MessageCircle className="w-4 h-4" aria-hidden="true" />
                  <span>{t({ hi: 'WhatsApp चैट खोलें', en: 'Open WhatsApp Chat' })}</span>
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex items-center text-xs text-red-400 px-2">
                  {t({ hi: 'अमान्य मोबाइल नंबर', en: 'Invalid mobile number' })}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
