import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Database,
  Link2,
  Loader2,
  Lock,
  LogOut,
  Search,
  Shield,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  auth,
  extractUserFacingError,
  googleProvider,
} from '../lib/firebase';
import {
  addReviewer,
  checkDemoSeeded,
  fetchReviewers,
  fetchUrlGroups,
  removeReviewer,
  seedDemoCampusData,
  subscribeReviewerReports,
  submitReviewDecision,
} from '../lib/phishdeskService';
import {
  formatTimestamp,
  WARNING_CODE_LABELS,
} from '../lib/ruleEngine';
import {
  ADMIN_EMAIL,
  type ReportDoc,
  type ReportStatusValue,
  type ReviewerDoc,
  type UrlGroupDoc,
} from '../types/phishdesk';
import { RecordOriginText, SignalText, StatusText } from './StatusText';

interface ReviewerDashboardViewProps {
  user: User | null;
  authReady: boolean;
  isAuthorized: boolean;
  onDataChanged: () => void;
  onNavigateHome?: () => void;
  onNavigateReport?: () => void;
}

type ReviewerTab = 'queue' | 'groups' | 'access';

export function ReviewerDashboardView({
  user,
  authReady,
  isAuthorized,
  onDataChanged,
  onNavigateHome,
  onNavigateReport,
}: ReviewerDashboardViewProps) {
  const [tab, setTab] = useState<ReviewerTab>('queue');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const [reports, setReports] = useState<ReportDoc[]>([]);
  const [urlGroups, setUrlGroups] = useState<UrlGroupDoc[]>([]);
  const [reviewers, setReviewers] = useState<ReviewerDoc[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [dataError, setDataError] = useState('');
  const [demoSeeded, setDemoSeeded] = useState(false);
  const [seeding, setSeeding] = useState(false);

  const [statusFilter, setStatusFilter] = useState<'ALL' | ReportStatusValue>('PENDING');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedReportId, setSelectedReportId] = useState('');
  const [expandedGroupHash, setExpandedGroupHash] = useState('');

  // Decision form state
  const [decision, setDecision] = useState<Exclude<ReportStatusValue, 'PENDING'>>('SCAM');
  const [explanation, setExplanation] = useState('');
  const [alertTitle, setAlertTitle] = useState('');
  const [severity, setSeverity] = useState<'HIGH' | 'CRITICAL'>('HIGH');
  const [applyToGroup, setApplyToGroup] = useState(true);
  const [savingDecision, setSavingDecision] = useState(false);
  const [actionNotice, setActionNotice] = useState('');

  // Reviewer RBAC management (Admin only)
  const [newRevUid, setNewRevUid] = useState('');
  const [newRevEmail, setNewRevEmail] = useState('');
  const [newRevName, setNewRevName] = useState('');
  const [addingReviewer, setAddingReviewer] = useState(false);

  const [copiedUid, setCopiedUid] = useState(false);

  const isAdmin = Boolean(
    user &&
      user.emailVerified &&
      user.email &&
      user.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );

  // Live reviewer reports subscription
  useEffect(() => {
    if (!authReady || !user || !isAuthorized) {
      setReports([]);
      return;
    }

    setLoadingData(true);
    setDataError('');
    const unsub = subscribeReviewerReports(
      (docs) => {
        setReports(docs);
        setLoadingData(false);
      },
      (err) => {
        setDataError(extractUserFacingError(err));
        setLoadingData(false);
      }
    );

    void Promise.all([
      fetchUrlGroups().then(setUrlGroups).catch(() => {}),
      checkDemoSeeded().then(setDemoSeeded).catch(() => {}),
      isAdmin ? fetchReviewers().then(setReviewers).catch(() => {}) : Promise.resolve(),
    ]);

    return unsub;
  }, [authReady, user, isAuthorized, isAdmin]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.reportId === selectedReportId) || null,
    [reports, selectedReportId]
  );

  const duplicateSiblings = useMemo(() => {
    if (!selectedReport || !selectedReport.urlHash) return [];
    return reports.filter((r) => r.urlHash === selectedReport.urlHash);
  }, [reports, selectedReport]);

  const filteredReports = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.reportId.toLowerCase().includes(q) ||
        r.messageText.toLowerCase().includes(q) ||
        r.normalizedUrl.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [reports, statusFilter, searchTerm]);

  const countsByStatus = useMemo(() => {
    const map = { PENDING: 0, SCAM: 0, SUSPICIOUS: 0, SAFE: 0 };
    for (const r of reports) {
      if (r.status in map) map[r.status]++;
    }
    return map;
  }, [reports]);

  const selectReport = (report: ReportDoc) => {
    setSelectedReportId(report.reportId);
    setDecision(report.status === 'PENDING' ? 'SCAM' : report.status);
    setExplanation(report.reviewExplanation || '');
    setAlertTitle(
      `${report.category}${report.displayDomain ? ` · ${report.displayDomain}` : ''}`
    );
    setSeverity('HIGH');
    setApplyToGroup(Boolean(report.urlHash));
    setActionNotice('');
    setDataError('');
  };

  const handleSignIn = async () => {
    setAuthError('');
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(extractUserFacingError(err));
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedReportId('');
  };

  const handleSeedDemo = async () => {
    setSeeding(true);
    setDataError('');
    setActionNotice('');
    try {
      const res = await seedDemoCampusData();
      setDemoSeeded(true);
      const updatedGroups = await fetchUrlGroups();
      setUrlGroups(updatedGroups);
      setActionNotice(
        res.createdCount > 0
          ? `Loaded ${res.createdCount} clearly labeled sample records into Firestore.`
          : 'Sample records were already loaded.'
      );
      onDataChanged();
    } catch (err) {
      setDataError(extractUserFacingError(err));
    } finally {
      setSeeding(false);
    }
  };

  const handleDecisionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedReport) return;
    setDataError('');
    setActionNotice('');

    if (explanation.trim().length < 5) {
      setDataError('A review explanation (at least 5 characters) is required for every decision.');
      return;
    }

    setSavingDecision(true);
    try {
      await submitReviewDecision({
        report: selectedReport,
        decision,
        explanation,
        alertTitle,
        severity,
        applyToUrlGroup: applyToGroup && duplicateSiblings.length > 1,
        allReports: reports,
      });
      const updatedGroups = await fetchUrlGroups();
      setUrlGroups(updatedGroups);
      setActionNotice(
        `Saved ${decision} verdict for ${selectedReport.reportId}${
          applyToGroup && duplicateSiblings.length > 1
            ? ` and ${duplicateSiblings.length - 1} duplicate report(s)`
            : ''
        }. ${decision === 'SCAM' ? 'Published to Public Campus Alert Board.' : ''}`
      );
      onDataChanged();
    } catch (err) {
      setDataError(extractUserFacingError(err));
    } finally {
      setSavingDecision(false);
    }
  };

  const handleAddReviewer = async (e: FormEvent) => {
    e.preventDefault();
    setAddingReviewer(true);
    setDataError('');
    try {
      await addReviewer({
        uid: newRevUid,
        email: newRevEmail,
        displayName: newRevName,
      });
      setNewRevUid('');
      setNewRevEmail('');
      setNewRevName('');
      const updated = await fetchReviewers();
      setReviewers(updated);
      setActionNotice('Authorized campus reviewer added.');
    } catch (err) {
      setDataError(extractUserFacingError(err));
    } finally {
      setAddingReviewer(false);
    }
  };

  const handleRemoveReviewer = async (uid: string) => {
    setDataError('');
    try {
      await removeReviewer(uid);
      setReviewers((prev) => prev.filter((r) => r.uid !== uid));
      setActionNotice('Reviewer access revoked.');
    } catch (err) {
      setDataError(extractUserFacingError(err));
    }
  };

  if (!authReady) {
    return (
      <div className="py-16 flex items-center justify-center text-slate-400 gap-2 text-sm">
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
        Checking reviewer session...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-xl mx-auto py-8 sm:py-12 animate-panel-enter">
        <div className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-7 sm:p-10 space-y-6">
          <div className="flex items-center gap-3">
            <span className="w-12 h-12 rounded-xl bg-rose-600/15 border border-rose-500/35 flex items-center justify-center text-rose-400 shrink-0">
              <Lock className="w-5 h-5" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold text-rose-400">
                Authorized Staff Only
              </p>
              <h1 className="font-display text-2xl font-bold text-white">
                Reviewer Login
              </h1>
            </div>
          </div>

          <p className="text-sm text-slate-300 leading-relaxed">
            Sign in with your authorized campus Google account to review pending reports, inspect duplicate URL groups, and publish verified scam alerts.
          </p>

          <ul className="space-y-2 text-xs text-slate-300 border-y border-slate-800/80 py-4">
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              Requires a verified email authorized by the PhishDesk administrator.
            </li>
            <li className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
              Protected by Firestore security rules—ordinary accounts cannot modify verdicts.
            </li>
          </ul>

          {authError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-lg bg-red-950/50 border border-red-500/45 text-xs text-red-100"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
              <span>{authError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={authLoading}
            onClick={() => void handleSignIn()}
            className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer"
          >
            {authLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Shield className="w-4 h-4" aria-hidden="true" />
            )}
            Sign in with Google
          </button>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-400">
            <span>Students do not need an account to report a scam.</span>
            <div className="flex items-center gap-3 shrink-0">
              {onNavigateReport && (
                <button
                  type="button"
                  onClick={onNavigateReport}
                  className="text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                >
                  Report a Scam
                </button>
              )}
              {onNavigateHome && (
                <button
                  type="button"
                  onClick={onNavigateHome}
                  className="text-slate-300 hover:text-white font-medium cursor-pointer"
                >
                  Back to Home
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!isAuthorized) {
    return (
      <div className="max-w-lg mx-auto py-8 animate-panel-enter">
        <div className="bg-[#0D1526] border border-slate-800/90 rounded-xl p-8 space-y-5">
          <AlertTriangle className="w-7 h-7 text-amber-400" aria-hidden="true" />
          <div className="space-y-2">
            <h1 className="font-display text-xl font-bold text-white">
              Reviewer access required
            </h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              Signed in as <strong className="text-white">{user.email}</strong>, which is not yet authorized as a campus reviewer. Share your UID with the PhishDesk administrator to enable moderation access.
            </p>
          </div>
          <div className="p-3.5 rounded-lg bg-[#080E1A] border border-slate-800 text-xs space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-400">Email verified</span>
              <span
                className={
                  user.emailVerified
                    ? 'font-medium text-emerald-400'
                    : 'font-medium text-rose-400'
                }
              >
                {user.emailVerified ? 'Yes (Verified)' : 'No (Unverified)'}
              </span>
            </div>
            <div className="space-y-1 pt-2 border-t border-slate-800/80">
              <div className="flex items-center justify-between gap-2">
                <p className="text-slate-400">Your User UID</p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(user.uid);
                      setCopiedUid(true);
                      window.setTimeout(() => setCopiedUid(false), 1800);
                    } catch {
                      setCopiedUid(false);
                    }
                  }}
                  className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 cursor-pointer"
                >
                  <Copy className="w-3 h-3" aria-hidden="true" />
                  {copiedUid ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="font-mono text-slate-100 break-all">{user.uid}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-panel-enter">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-800/80">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-medium">
            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
            Campus Reviewer Console · {isAdmin ? 'Admin' : 'Reviewer'}
          </div>
          <h1 className="font-display text-2xl font-bold text-white">
            Report moderation &amp; URL triage
          </h1>
          <p className="text-xs text-slate-400">
            Signed in as {user.email} · {user.emailVerified ? 'Email verified' : 'Email unverified'} · UID:{' '}
            <span className="font-mono text-slate-300">{user.uid}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {!demoSeeded && (
            <button
              type="button"
              disabled={seeding}
              onClick={() => void handleSeedDemo()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              {seeding ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Database className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
              )}
              Load Sample Campus Data
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleSignOut()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-300 hover:text-white border border-slate-700 hover:border-slate-600 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            Sign out
          </button>
        </div>
      </div>

      {/* Reviewer Tabs */}
      <div className="flex items-center gap-1 p-1 bg-[#0D1526] border border-slate-800 rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('queue')}
          className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'queue' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Review Queue ({countsByStatus.PENDING} pending)
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('groups');
            void fetchUrlGroups().then(setUrlGroups).catch(() => {});
          }}
          className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
            tab === 'groups' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
          }`}
        >
          Duplicate URL Groups ({urlGroups.length})
        </button>
        {isAdmin && (
          <button
            type="button"
            onClick={() => setTab('access')}
            className={`px-4 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === 'access' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            Manage Reviewers
          </button>
        )}
      </div>

      {dataError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-rose-950/50 border border-rose-500/40 text-sm text-rose-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
          <span>{dataError}</span>
        </div>
      )}

      {actionNotice && (
        <div className="flex items-start gap-2.5 p-4 rounded-xl bg-emerald-950/40 border border-emerald-500/35 text-sm text-emerald-200">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-400" aria-hidden="true" />
          <span>{actionNotice}</span>
        </div>
      )}

      {tab === 'queue' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Reports list */}
          <div className="xl:col-span-5 bg-[#0D1526] border border-slate-800/90 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-slate-800/80 space-y-3">
              <div className="relative">
                <Search
                  className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Filter by ID, text, or URL..."
                  className="w-full pl-9 pr-3 py-2 text-xs bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex flex-wrap gap-1.5 text-xs">
                {(['PENDING', 'SCAM', 'SUSPICIOUS', 'SAFE', 'ALL'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 rounded-md cursor-pointer transition-colors ${
                        statusFilter === st
                          ? 'bg-rose-600/20 text-rose-200 border border-rose-500/40'
                          : 'bg-[#080E1A] text-slate-400 border border-slate-800 hover:text-white'
                      }`}
                    >
                      {st === 'ALL' ? `All (${reports.length})` : `${st[0]}${st.slice(1).toLowerCase()} (${countsByStatus[st]})`}
                    </button>
                  )
                )}
              </div>
            </div>

            {loadingData ? (
              <div className="p-8 text-center text-xs text-slate-400">
                Loading reports...
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="p-8 text-center space-y-2">
                <p className="text-sm font-medium text-slate-200">
                  No reports in this view
                </p>
                <p className="text-xs text-slate-400">
                  {reports.length === 0
                    ? 'Click “Load Sample Campus Data” above or wait for student submissions.'
                    : 'Switch filter tabs to inspect other verdicts.'}
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/80 max-h-[640px] overflow-y-auto">
                {filteredReports.map((report) => {
                  const active = report.reportId === selectedReportId;
                  const groupSize = report.urlHash
                    ? reports.filter((r) => r.urlHash === report.urlHash).length
                    : 0;
                  return (
                    <li key={report.reportId}>
                      <button
                        type="button"
                        onClick={() => selectReport(report)}
                        className={`w-full text-left p-4 transition-colors space-y-1.5 cursor-pointer ${
                          active ? 'bg-slate-800/80' : 'hover:bg-slate-800/35'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-semibold text-white">
                            {report.reportId}
                          </span>
                          <StatusText status={report.status} />
                        </div>
                        <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                          {report.messageText}
                        </p>
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-400">
                          <span>{report.category}</span>
                          <span aria-hidden="true">·</span>
                          <RecordOriginText isDemo={report.isDemo} />
                          {groupSize > 1 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-300 font-medium">
                                {groupSize} matching URL
                              </span>
                            </>
                          )}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>

          {/* Detail & Verdict Panel */}
          <div className="xl:col-span-7 bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 space-y-6">
            {!selectedReport ? (
              <div className="py-16 text-center space-y-2">
                <Shield className="w-7 h-7 text-slate-600 mx-auto" aria-hidden="true" />
                <p className="text-sm font-medium text-slate-200">
                  Select a report to review
                </p>
                <p className="text-xs text-slate-400">
                  Inspect full message content, URLs, rule warnings, and record a SAFE, SUSPICIOUS, or SCAM decision.
                </p>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-slate-800/80">
                  <div className="space-y-1">
                    <p className="font-mono text-lg font-bold text-white">
                      {selectedReport.reportId}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                      <span>{selectedReport.category}</span>
                      <span aria-hidden="true">·</span>
                      <RecordOriginText isDemo={selectedReport.isDemo} />
                      <span aria-hidden="true">·</span>
                      <span>{formatTimestamp(selectedReport.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex flex-col sm:items-end gap-1">
                    <StatusText status={selectedReport.status} />
                    <SignalText level={selectedReport.signalLevel} />
                  </div>
                </div>

                <div className="space-y-2">
                  <h2 className="text-xs font-semibold text-slate-300">
                    Full submitted message (private)
                  </h2>
                  <p className="p-4 rounded-lg bg-[#080E1A] border border-slate-800 text-sm text-slate-100 leading-relaxed whitespace-pre-wrap">
                    {selectedReport.messageText}
                  </p>
                </div>

                {selectedReport.normalizedUrl && (
                  <div className="space-y-1.5 text-xs">
                    <p className="font-semibold text-slate-300">
                      Normalized URL &amp; duplicate cluster
                    </p>
                    <p className="font-mono text-rose-300 break-all">
                      {selectedReport.normalizedUrl}
                    </p>
                    {duplicateSiblings.length > 1 && (
                      <p className="text-amber-300">
                        Grouped with {duplicateSiblings.length - 1} other{' '}
                        {duplicateSiblings.length - 1 === 1 ? 'report' : 'reports'}:{' '}
                        {duplicateSiblings
                          .filter((r) => r.reportId !== selectedReport.reportId)
                          .map((r) => r.reportId)
                          .join(', ')}
                      </p>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs pt-2 border-t border-slate-800/80">
                  <div className="space-y-1">
                    <p className="text-slate-400">Private reporter info</p>
                    <p className="text-slate-200">
                      {selectedReport.reporterName || 'Anonymous'}
                      {selectedReport.reporterEmail ? ` · ${selectedReport.reporterEmail}` : ''}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-slate-400">Screenshot reference</p>
                    <p className="text-slate-200 truncate">
                      {selectedReport.screenshotName || 'None attached'}
                    </p>
                  </div>
                </div>

                <div className="space-y-1.5 text-xs">
                  <p className="font-semibold text-slate-300">
                    Rule-based warnings detected ({selectedReport.warningCodes.length})
                  </p>
                  <p className="text-slate-300 leading-relaxed">
                    {selectedReport.warningCodes.length === 0
                      ? 'None triggered.'
                      : selectedReport.warningCodes
                          .map((c) => WARNING_CODE_LABELS[c] || c)
                          .join(' · ')}
                  </p>
                </div>

                {selectedReport.reviewedBy && (
                  <p className="text-xs text-slate-400">
                    Last reviewed by {selectedReport.reviewedBy} on{' '}
                    {formatTimestamp(selectedReport.reviewedAt)}
                  </p>
                )}

                {/* Decision Form */}
                <form
                  onSubmit={handleDecisionSubmit}
                  className="pt-5 border-t border-slate-800/80 space-y-4"
                >
                  <h3 className="font-display text-sm font-semibold text-white">
                    Record reviewer decision
                  </h3>

                  <div className="grid grid-cols-3 gap-2">
                    {(['SAFE', 'SUSPICIOUS', 'SCAM'] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setDecision(opt)}
                        className={`py-2.5 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                          decision === opt
                            ? opt === 'SCAM'
                              ? 'bg-rose-600/25 border-rose-500 text-rose-200'
                              : opt === 'SUSPICIOUS'
                                ? 'bg-amber-600/20 border-amber-500 text-amber-200'
                                : 'bg-emerald-600/20 border-emerald-500 text-emerald-200'
                            : 'bg-[#080E1A] border-slate-800 text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  {decision === 'SCAM' && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2 space-y-1">
                        <label
                          htmlFor="alert-title"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Public alert headline
                        </label>
                        <input
                          id="alert-title"
                          type="text"
                          maxLength={140}
                          value={alertTitle}
                          onChange={(e) => setAlertTitle(e.target.value)}
                          placeholder="Fake internship demanding UPI fee"
                          className="w-full px-3 py-2 text-xs bg-[#080E1A] border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        />
                      </div>
                      <div className="space-y-1">
                        <label
                          htmlFor="alert-severity"
                          className="block text-xs font-medium text-slate-300"
                        >
                          Alert severity
                        </label>
                        <select
                          id="alert-severity"
                          value={severity}
                          onChange={(e) => setSeverity(e.target.value as 'HIGH' | 'CRITICAL')}
                          className="w-full px-3 py-2 text-xs bg-[#080E1A] border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
                        >
                          <option value="HIGH">High</option>
                          <option value="CRITICAL">Critical</option>
                        </select>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <label
                      htmlFor="review-explanation"
                      className="block text-xs font-medium text-slate-300"
                    >
                      Required review explanation <span className="text-rose-400">*</span>
                    </label>
                    <textarea
                      id="review-explanation"
                      rows={3}
                      required
                      maxLength={1500}
                      value={explanation}
                      onChange={(e) => setExplanation(e.target.value)}
                      placeholder="Explain why this report is Safe, Suspicious, or a Confirmed Scam. Shown on status tracking and (if Scam) on the Public Campus Alert Board."
                      className="w-full px-3.5 py-2.5 text-sm bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    />
                  </div>

                  {duplicateSiblings.length > 1 && (
                    <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={applyToGroup}
                        onChange={(e) => setApplyToGroup(e.target.checked)}
                        className="rounded border-slate-600 bg-[#080E1A] text-rose-500 focus:ring-rose-500"
                      />
                      Apply this verdict to all {duplicateSiblings.length} reports sharing this normalized URL
                    </label>
                  )}

                  <button
                    type="submit"
                    disabled={savingDecision}
                    className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer"
                  >
                    {savingDecision && (
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    )}
                    Save {decision} Decision
                  </button>
                </form>
              </>
            )}
          </div>
        </div>
      )}

      {tab === 'groups' && (
        <div className="bg-[#0D1526] border border-slate-800/90 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800/80">
            <h2 className="font-display text-base font-semibold text-white">
              Grouped duplicate URLs
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Tracking parameters, trailing slashes, and www prefixes are normalized so matching links are counted together.
            </p>
          </div>

          {urlGroups.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">
              No normalized URLs recorded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-800/80">
              {urlGroups.map((group) => {
                const linkedReports = reports.filter((r) => r.urlHash === group.urlHash);
                const expanded = expandedGroupHash === group.urlHash;
                return (
                  <div key={group.urlHash} className="p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-x-2 text-xs">
                          <Link2 className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />
                          <span className="font-mono text-white break-all">
                            {group.normalizedUrl}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                          <StatusText status={group.status} />
                          <span aria-hidden="true">·</span>
                          <RecordOriginText isDemo={group.isDemo} />
                          <span aria-hidden="true">·</span>
                          <span>Last reported {formatTimestamp(group.lastReportedAt)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span className="font-mono text-sm font-semibold text-rose-300 tabular-nums">
                          {group.reportCount} {group.reportCount === 1 ? 'report' : 'reports'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroupHash(expanded ? '' : group.urlHash)
                          }
                          className="px-3 py-1.5 text-xs font-medium bg-slate-800 hover:bg-slate-700 text-white rounded-md cursor-pointer"
                        >
                          {expanded ? 'Hide reports' : `Inspect (${linkedReports.length})`}
                        </button>
                      </div>
                    </div>

                    {expanded && (
                      <div className="pt-3 border-t border-slate-800/70 space-y-2">
                        {linkedReports.length === 0 ? (
                          <p className="text-xs text-slate-400">
                            No reports currently loaded in queue for this hash.
                          </p>
                        ) : (
                          linkedReports.map((rep) => (
                            <div
                              key={rep.reportId}
                              className="p-3 rounded-lg bg-[#080E1A] border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono text-white font-semibold">
                                    {rep.reportId}
                                  </span>
                                  <StatusText status={rep.status} />
                                </div>
                                <p className="text-slate-300 truncate max-w-2xl">
                                  {rep.messageText}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  selectReport(rep);
                                  setTab('queue');
                                }}
                                className="text-rose-400 hover:text-rose-300 font-medium whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Open in queue
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'access' && isAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleAddReviewer}
            className="lg:col-span-5 bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-white">
              <UserPlus className="w-4 h-4 text-rose-400" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold">
                Authorize campus reviewer
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Add a Firebase Auth User UID so another campus staff member can inspect pending reports and publish scam alerts.
            </p>
            <input
              type="text"
              required
              value={newRevUid}
              onChange={(e) => setNewRevUid(e.target.value)}
              placeholder="Firebase Auth UID"
              className="w-full px-3.5 py-2 text-xs font-mono bg-[#080E1A] border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <input
              type="email"
              required
              value={newRevEmail}
              onChange={(e) => setNewRevEmail(e.target.value)}
              placeholder="Reviewer email"
              className="w-full px-3.5 py-2 text-xs bg-[#080E1A] border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <input
              type="text"
              value={newRevName}
              onChange={(e) => setNewRevName(e.target.value)}
              placeholder="Display name (optional)"
              className="w-full px-3.5 py-2 text-xs bg-[#080E1A] border border-slate-700 rounded-lg text-white focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
            <button
              type="submit"
              disabled={addingReviewer}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-lg cursor-pointer"
            >
              {addingReviewer && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
              Add Reviewer
            </button>
          </form>

          <div className="lg:col-span-7 bg-[#0D1526] border border-slate-800/90 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-800/80">
              <h2 className="font-display text-base font-semibold text-white">
                Authorized reviewers
              </h2>
            </div>
            <div className="divide-y divide-slate-800/80">
              <div className="px-6 py-4 flex items-center justify-between text-xs">
                <div>
                  <p className="font-semibold text-white">{ADMIN_EMAIL}</p>
                  <p className="text-slate-400">Primary Administrator (bootstrapped)</p>
                </div>
                <span className="text-emerald-400 font-medium">Admin</span>
              </div>
              {reviewers.map((rev) => (
                <div
                  key={rev.uid}
                  className="px-6 py-4 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-white truncate">
                      {rev.displayName || rev.email}
                    </p>
                    <p className="text-slate-400 font-mono truncate">
                      {rev.email} · {rev.uid}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleRemoveReviewer(rev.uid)}
                    className="inline-flex items-center gap-1 text-rose-400 hover:text-rose-300 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
