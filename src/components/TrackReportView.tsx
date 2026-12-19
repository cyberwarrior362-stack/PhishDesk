import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  RefreshCw,
  SearchCheck,
} from 'lucide-react';
import { lookupReportStatus } from '../lib/phishdeskService';
import { extractUserFacingError } from '../lib/firebase';
import { formatTimestamp } from '../lib/ruleEngine';
import type { ReportStatusDoc } from '../types/phishdesk';
import { RecordOriginText, SignalText, StatusText } from './StatusText';

interface TrackReportViewProps {
  initialReportId?: string;
  lastSubmittedId?: string;
}

const TEST_SAMPLE_IDS = [
  'PD-DEMO-1001',
  'PD-DEMO-1006',
  'PD-DEMO-1007',
  'PD-DEMO-1008',
];

export function TrackReportView({
  initialReportId = '',
  lastSubmittedId = '',
}: TrackReportViewProps) {
  const [queryId, setQueryId] = useState(initialReportId || lastSubmittedId);
  const [loading, setLoading] = useState(false);
  const [searchedId, setSearchedId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusDoc, setStatusDoc] = useState<ReportStatusDoc | null>(null);

  const performLookup = async (idToFind: string) => {
    const clean = idToFind.trim().toUpperCase();
    setErrorMsg('');
    setSearchedId(clean);

    if (!/^[A-Z0-9_-]{6,40}$/.test(clean)) {
      setStatusDoc(null);
      setErrorMsg('Enter a valid Report ID (for example, PD-2026-AB12CD).');
      return;
    }

    setLoading(true);
    try {
      const found = await lookupReportStatus(clean);
      setStatusDoc(found);
      if (!found) {
        setErrorMsg(
          `No report found with ID "${clean}". Double-check your Report ID and try again.`
        );
      }
    } catch (err) {
      setStatusDoc(null);
      setErrorMsg(extractUserFacingError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (initialReportId) {
      setQueryId(initialReportId);
      void performLookup(initialReportId);
    }
  }, [initialReportId]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void performLookup(queryId);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-panel-enter">
      <div className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-rose-400">
            <SearchCheck className="w-4 h-4" aria-hidden="true" />
            <span className="text-xs font-semibold">No Login Required · Live Status</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Track my report
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Enter your unique Report ID to check whether your report is Pending Review, Safe, Suspicious, or a Confirmed Scam.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-3">
          <label htmlFor="track-report-input" className="sr-only">
            Report ID
          </label>
          <input
            id="track-report-input"
            type="text"
            value={queryId}
            onChange={(e) => setQueryId(e.target.value.toUpperCase())}
            placeholder="PD-2026-XXXXXX"
            maxLength={40}
            className="flex-1 min-h-[48px] px-4 py-2.5 text-sm font-mono bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-rose-400"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            Check Status
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-amber-200/80 font-medium">Test sample IDs:</span>
          {TEST_SAMPLE_IDS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setQueryId(id);
                void performLookup(id);
              }}
              className="min-h-[34px] px-2.5 py-1 font-mono bg-slate-800/80 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-md cursor-pointer transition-colors"
            >
              {id}
            </button>
          ))}
        </div>

        {lastSubmittedId && lastSubmittedId !== queryId && (
          <p className="text-xs text-slate-300">
            Your last submitted report:{' '}
            <button
              type="button"
              onClick={() => {
                setQueryId(lastSubmittedId);
                void performLookup(lastSubmittedId);
              }}
              className="font-mono text-rose-400 hover:text-rose-300 underline cursor-pointer"
            >
              {lastSubmittedId}
            </button>
          </p>
        )}
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-red-950/50 border border-red-500/45 text-sm text-red-100"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusDoc && (
        <article className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-5 border-b border-slate-800/80">
            <div className="space-y-1">
              <p className="font-mono text-xl sm:text-2xl font-bold text-white tracking-wide">
                {statusDoc.reportId}
              </p>
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-slate-400">
                <span className="text-slate-200">{statusDoc.category}</span>
                <span aria-hidden="true">·</span>
                <RecordOriginText isDemo={statusDoc.isDemo} />
                <span aria-hidden="true">·</span>
                <span>Submitted {formatTimestamp(statusDoc.createdAt)}</span>
              </div>
            </div>
            <StatusText status={statusDoc.status} />
          </div>

          {/* 3-step lifecycle */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5 p-4 rounded-xl bg-[#080E1A] border border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                1. Reported
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                Saved privately without exposing student identity.
              </p>
            </div>
            <div className="space-y-1.5 p-4 rounded-xl bg-[#080E1A] border border-slate-800">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-400">
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                2. Warning Check
              </div>
              <div className="pt-0.5">
                <SignalText level={statusDoc.signalLevel} />
              </div>
            </div>
            <div className="space-y-1.5 p-4 rounded-xl bg-[#080E1A] border border-slate-800">
              <div
                className={`flex items-center gap-1.5 text-xs font-semibold ${
                  statusDoc.status === 'PENDING'
                    ? 'text-amber-300'
                    : statusDoc.status === 'SCAM'
                      ? 'text-red-400'
                      : statusDoc.status === 'SUSPICIOUS'
                        ? 'text-amber-400'
                        : 'text-emerald-400'
                }`}
              >
                {statusDoc.status === 'PENDING' ? (
                  <Clock className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                )}
                3. Reviewer Verdict
              </div>
              <p className="text-xs text-slate-400">
                {statusDoc.status === 'PENDING'
                  ? 'Awaiting human review'
                  : formatTimestamp(statusDoc.reviewedAt)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <h2 className="text-sm font-semibold text-white">
              Reviewer decision explanation
            </h2>
            <p className="text-sm text-slate-200 leading-relaxed">
              {statusDoc.reviewExplanation ||
                'This report is currently pending human review. Check back later using the same Report ID.'}
            </p>
          </div>

          {statusDoc.normalizedUrl && (
            <div className="pt-4 border-t border-slate-800/80 space-y-1 text-xs">
              <p className="text-slate-400">Associated normalized URL</p>
              <p className="font-mono text-slate-200 break-all">
                {statusDoc.normalizedUrl}
              </p>
            </div>
          )}

          {searchedId && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => void performLookup(searchedId)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                Refresh status
              </button>
            </div>
          )}
        </article>
      )}
    </div>
  );
}
