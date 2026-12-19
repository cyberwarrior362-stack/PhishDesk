import { useMemo, useState } from 'react';
import {
  AlertOctagon,
  AlertTriangle,
  Copy,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react';
import {
  REPORT_CATEGORIES,
  type PublicAlertDoc,
  type ReportCategory,
} from '../types/phishdesk';
import { formatTimestamp } from '../lib/ruleEngine';
import { RecordOriginText } from './StatusText';

interface PublicAlertsViewProps {
  alerts: PublicAlertDoc[];
  loading: boolean;
  error: string;
  onRefresh: () => void;
  onReportNew: () => void;
}

const SEAL_IMAGE = '/src/assets/images/alert_shield_graphic_1797654607680.jpg';

export function PublicAlertsView({
  alerts,
  loading,
  error,
  onRefresh,
  onReportNew,
}: PublicAlertsViewProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<'ALL' | ReportCategory>('ALL');
  const [copiedId, setCopiedId] = useState('');
  const [sealFailed, setSealFailed] = useState(false);

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return alerts.filter((alert) => {
      if (selectedCategory !== 'ALL' && alert.category !== selectedCategory) {
        return false;
      }
      if (!q) return true;
      return (
        alert.title.toLowerCase().includes(q) ||
        alert.normalizedUrl.toLowerCase().includes(q) ||
        alert.reviewExplanation.toLowerCase().includes(q) ||
        alert.redactedSnippet.toLowerCase().includes(q) ||
        alert.category.toLowerCase().includes(q) ||
        alert.reportId.toLowerCase().includes(q)
      );
    });
  }, [alerts, searchTerm, selectedCategory]);

  const handleCopyUrl = async (id: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(''), 1800);
    } catch {
      setCopiedId('');
    }
  };

  return (
    <div className="space-y-6 animate-panel-enter">
      {/* Header Banner */}
      <section className="grid grid-cols-1 lg:grid-cols-12 rounded-2xl border border-slate-800/90 bg-[#0D1526] overflow-hidden items-stretch">
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-center space-y-3">
          <div className="flex items-center gap-2 text-red-400">
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            <span className="text-xs font-semibold">Public Campus Alerts</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
            Verified campus scam alerts
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
            Only scams confirmed by an authorized campus reviewer appear on this board. Pending reports and student contact details are never published.
          </p>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onReportNew}
              className="min-h-[42px] px-4 py-2 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Report a Scam
            </button>
            <button
              type="button"
              onClick={onRefresh}
              className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-sm font-medium bg-slate-800/80 hover:bg-slate-700/80 text-slate-100 border border-slate-700 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              Refresh alerts
            </button>
          </div>
        </div>
        <div className="hidden lg:block lg:col-span-4 relative bg-[#080E1A]">
          {!sealFailed ? (
            <img
              src={SEAL_IMAGE}
              alt="Campus security verification emblem"
              referrerPolicy="no-referrer"
              onError={() => setSealFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-900 to-[#080E1A]">
              <ShieldAlert className="w-12 h-12 text-red-500/40" aria-hidden="true" />
            </div>
          )}
          <div
            className="absolute inset-0 bg-gradient-to-r from-[#0D1526] via-transparent to-transparent"
            aria-hidden="true"
          />
        </div>
      </section>

      {/* Search & Category Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
            aria-hidden="true"
          />
          <input
            type="text"
            aria-label="Search campus scam alerts"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Search alerts, links, or categories..."
            className="w-full min-h-[44px] pl-10 pr-3.5 py-2 text-sm bg-[#0D1526] border border-slate-800 rounded-lg text-white placeholder:text-slate-500 focus:border-rose-400"
          />
        </div>

        <div
          role="group"
          aria-label="Filter alerts by category"
          className="flex items-center gap-1 p-1 bg-[#0D1526] border border-slate-800 rounded-lg overflow-x-auto"
        >
          <button
            type="button"
            onClick={() => setSelectedCategory('ALL')}
            className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === 'ALL'
                ? 'bg-slate-800 text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            All Categories
          </button>
          {REPORT_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-slate-800 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {cat.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-red-950/50 border border-red-500/45 text-sm text-red-100"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-1 gap-4">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="p-6 rounded-xl border border-slate-800 bg-[#0D1526] animate-pulse space-y-3"
            >
              <div className="h-4 w-48 bg-slate-800 rounded" />
              <div className="h-5 w-3/4 bg-slate-800/80 rounded" />
              <div className="h-4 w-full bg-slate-800/50 rounded" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="p-12 rounded-2xl border border-slate-800 bg-[#0D1526] text-center space-y-3">
          <ShieldCheck className="w-8 h-8 text-emerald-400/75 mx-auto" aria-hidden="true" />
          <h2 className="font-display text-lg font-semibold text-white">
            {alerts.length === 0
              ? 'No confirmed scam alerts published yet'
              : 'No alerts match your current filter'}
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            {alerts.length === 0
              ? 'Only reviewer-confirmed scams appear here. If you received a suspicious message, submit a report so reviewers can verify it.'
              : 'Try clearing your search term or selecting All Categories.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4">
          {filtered.map((alert) => (
            <article
              key={alert.reportId}
              className="rounded-2xl border border-slate-800/90 hover:border-slate-700/90 bg-[#0D1526] p-6 space-y-4 transition-colors"
            >
              {/* Clean unboxed metadata header */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-red-400">
                      <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
                      Verified Scam
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-200 font-medium">{alert.category}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <RecordOriginText isDemo={alert.isDemo} />
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-400">{formatTimestamp(alert.confirmedAt)}</span>
                  </div>
                  <h2 className="font-display text-lg sm:text-xl font-semibold text-white">
                    {alert.title}
                  </h2>
                </div>

                <div className="sm:text-right shrink-0 space-y-0.5">
                  <p className="font-mono text-sm font-semibold text-red-300 tabular-nums">
                    {alert.reportCount} {alert.reportCount === 1 ? 'report' : 'reports'}
                  </p>
                  <p className="font-mono text-xs text-slate-400">
                    {alert.reportId}
                  </p>
                </div>
              </div>

              {/* Warning Explanation */}
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-400">
                  Why this is flagged as a scam
                </p>
                <p className="text-sm text-slate-200 leading-relaxed">
                  {alert.reviewExplanation}
                </p>
              </div>

              {/* Redacted Example & URL */}
              <div className="rounded-xl bg-[#080E1A] border border-slate-800/90 p-4 space-y-3">
                <p className="text-xs text-slate-300 leading-relaxed">
                  <span className="text-slate-400 font-medium">Redacted message example: </span>
                  “{alert.redactedSnippet}”
                </p>

                {alert.normalizedUrl && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-800/80">
                    <p className="font-mono text-xs text-red-300 break-all">
                      {alert.normalizedUrl}
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleCopyUrl(alert.reportId, alert.normalizedUrl)}
                      className="inline-flex items-center gap-1.5 min-h-[36px] px-2.5 text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                    >
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      {copiedId === alert.reportId ? 'Copied' : 'Copy link'}
                    </button>
                  </div>
                )}
              </div>

              {alert.warningTitles.length > 0 && (
                <p className="text-xs text-slate-400">
                  <span className="text-slate-300 font-medium">Warning signs: </span>
                  {alert.warningTitles.join(' · ')}
                </p>
              )}
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
