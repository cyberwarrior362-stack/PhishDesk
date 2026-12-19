import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Copy,
  FileWarning,
  Link2,
  Loader2,
  SearchCheck,
  ShieldAlert,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  analyzeMessage,
  isValidHttpUrl,
  normalizeUrl,
} from '../lib/ruleEngine';
import {
  analyzeWithGemini,
  lookupUrlDuplicate,
  submitReport,
  type SubmitReportResult,
} from '../lib/phishdeskService';
import { extractUserFacingError } from '../lib/firebase';
import {
  FIELD_LIMITS,
  REPORT_CATEGORIES,
  type AnalysisResult,
  type GeminiAnalysisResponse,
  type ReportCategory,
  type UrlGroupDoc,
} from '../types/phishdesk';
import { SignalText, StatusText } from './StatusText';

interface ReportScamViewProps {
  prefillMessage?: string;
  prefillUrl?: string;
  prefillCategory?: ReportCategory;
  onReportSubmitted: (reportId: string) => void;
  onTrackReport: (reportId: string) => void;
}

export function ReportScamView({
  prefillMessage = '',
  prefillUrl = '',
  prefillCategory = 'Internship Offer',
  onReportSubmitted,
  onTrackReport,
}: ReportScamViewProps) {
  const [category, setCategory] = useState<ReportCategory>(prefillCategory);
  const [messageText, setMessageText] = useState(prefillMessage);
  const [originalUrl, setOriginalUrl] = useState(prefillUrl);
  const [reporterName, setReporterName] = useState('');
  const [reporterEmail, setReporterEmail] = useState('');
  const [screenshotName, setScreenshotName] = useState('');
  const [screenshotNote, setScreenshotNote] = useState('');

  const [liveAnalysis, setLiveAnalysis] = useState<AnalysisResult | null>(null);
  const [duplicateInfo, setDuplicateInfo] = useState<UrlGroupDoc | null>(null);
  const [checkingDuplicate, setCheckingDuplicate] = useState(false);

  // Secondary optional AI message check integrated inside the reporting workflow
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<GeminiAnalysisResponse | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<SubmitReportResult | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (prefillMessage) setMessageText(prefillMessage);
    if (prefillUrl) setOriginalUrl(prefillUrl);
    if (prefillCategory) setCategory(prefillCategory);
  }, [prefillMessage, prefillUrl, prefillCategory]);

  // Debounced live rule-based preview & normalized URL duplicate lookup
  useEffect(() => {
    let active = true;
    const trimmedMsg = messageText.trim();
    const trimmedUrl = originalUrl.trim();

    if (trimmedMsg.length < 10 && !trimmedUrl) {
      setLiveAnalysis(null);
      setDuplicateInfo(null);
      return;
    }

    const timer = window.setTimeout(async () => {
      const parsed = await analyzeMessage(trimmedMsg, trimmedUrl);
      if (!active) return;
      setLiveAnalysis(parsed);

      if (parsed.normalizedUrl && isValidHttpUrl(parsed.normalizedUrl)) {
        setCheckingDuplicate(true);
        try {
          const existing = await lookupUrlDuplicate(parsed.normalizedUrl);
          if (active) setDuplicateInfo(existing);
        } catch {
          if (active) setDuplicateInfo(null);
        } finally {
          if (active) setCheckingDuplicate(false);
        }
      } else {
        setDuplicateInfo(null);
      }
    }, 450);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [messageText, originalUrl]);

  const handleFileChange = (file: File | null) => {
    if (!file) {
      setScreenshotName('');
      return;
    }
    setScreenshotName(file.name.slice(0, FIELD_LIMITS.screenshotNameMax));
    if (!screenshotNote.trim()) {
      const sizeKb = Math.max(1, Math.round(file.size / 1024));
      setScreenshotNote(`Attached evidence filename (${file.type || 'image'}, ${sizeKb} KB).`);
    }
  };

  const handleRunOptionalAi = async () => {
    const cleanMsg = messageText.trim();
    const cleanUrl = originalUrl.trim();
    setAiError('');
    if (cleanMsg.length < FIELD_LIMITS.messageMin) {
      setAiError(
        `Paste at least ${FIELD_LIMITS.messageMin} characters in the message field before running the optional AI check.`
      );
      return;
    }
    if (cleanUrl && !isValidHttpUrl(cleanUrl)) {
      setAiError('Enter a valid URL (or leave it blank) before running the AI check.');
      return;
    }
    setAiLoading(true);
    try {
      const response = await analyzeWithGemini(cleanMsg, cleanUrl);
      setAiResult(response);
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Optional AI check is unavailable right now. You can still submit your report normally.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanMsg = messageText.trim();
    const cleanUrl = originalUrl.trim();
    const cleanEmail = reporterEmail.trim();

    if (cleanMsg.length < FIELD_LIMITS.messageMin) {
      setErrorMsg(
        `Please paste the suspicious message (at least ${FIELD_LIMITS.messageMin} characters).`
      );
      return;
    }
    if (cleanMsg.length > FIELD_LIMITS.messageMax) {
      setErrorMsg(
        `Message text must stay under ${FIELD_LIMITS.messageMax.toLocaleString()} characters.`
      );
      return;
    }
    if (cleanUrl && !isValidHttpUrl(cleanUrl)) {
      setErrorMsg(
        'Please enter a valid web link (for example, https://example.com/offer) or leave the URL field blank.'
      );
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg(
        'Please enter a valid contact email or leave it blank to report anonymously.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const submitted = await submitReport({
        messageText: cleanMsg,
        originalUrl: cleanUrl,
        category,
        reporterName,
        reporterEmail: cleanEmail,
        screenshotName,
        screenshotNote,
      });
      setResult(submitted);
      onReportSubmitted(submitted.reportId);
    } catch (err) {
      setErrorMsg(extractUserFacingError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyId = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.reportId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  if (result) {
    return (
      <div className="max-w-2xl mx-auto animate-panel-enter">
        <div className="bg-[#0D1526] border border-emerald-500/35 rounded-2xl p-6 sm:p-8 space-y-6">
          <div className="flex items-start gap-3">
            <span className="w-10 h-10 rounded-lg bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
            </span>
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-bold text-white">
                Report submitted
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Thank you for helping keep campus safe. Save your unique Report ID below to check when a reviewer marks this report Safe, Suspicious, or Scam.
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#080E1A] border border-slate-700/80 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-400">
                Your unique Report ID
              </p>
              <p
                className="font-mono text-2xl sm:text-3xl font-bold text-white tracking-wider tabular-nums"
                data-testid="submitted-report-id"
              >
                {result.reportId}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void handleCopyId()}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 text-sm font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Copy className="w-4 h-4" aria-hidden="true" />
              {copied ? 'Copied ID' : 'Copy ID'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 border-y border-slate-800/80 py-4 text-xs">
            <div className="space-y-1">
              <p className="text-slate-400">Status</p>
              <StatusText status="PENDING" />
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">Warning Cues</p>
              <SignalText level={result.analysis.signalLevel} />
            </div>
            <div className="space-y-1">
              <p className="text-slate-400">Matching URL Reports</p>
              <p className="font-mono text-sm font-semibold text-slate-100 tabular-nums">
                {result.analysis.normalizedUrl
                  ? `${result.duplicateCount} ${result.duplicateCount === 1 ? 'report' : 'reports'}`
                  : 'No URL'}
              </p>
            </div>
          </div>

          {result.analysis.normalizedUrl && (
            <div className="space-y-1.5 text-xs">
              <p className="text-slate-400">Normalized URL grouped for review</p>
              <p className="font-mono text-slate-200 break-all">
                {result.analysis.normalizedUrl}
              </p>
              {result.duplicateCount > 1 && (
                <p className="text-amber-300 pt-1">
                  This link matches {result.duplicateCount - 1} earlier{' '}
                  {result.duplicateCount - 1 === 1 ? 'report' : 'reports'} and was grouped automatically.
                </p>
              )}
            </div>
          )}

          {result.analysis.warnings.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-200">
                Automated warning signs noted ({result.analysis.warnings.length})
              </p>
              <ul className="space-y-2">
                {result.analysis.warnings.map((w) => (
                  <li
                    key={w.code}
                    className="text-xs text-slate-300 border border-slate-800 bg-[#080E1A]/80 rounded-lg p-3.5"
                  >
                    <p className="font-semibold text-white">{w.title}</p>
                    <p className="text-slate-300 mt-1 leading-relaxed">
                      {w.explanation}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
            <button
              type="button"
              onClick={() => onTrackReport(result.reportId)}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors cursor-pointer"
            >
              <SearchCheck className="w-4 h-4" aria-hidden="true" />
              Track This Report
            </button>
            <button
              type="button"
              onClick={() => {
                setResult(null);
                setMessageText('');
                setOriginalUrl('');
                setReporterName('');
                setReporterEmail('');
                setScreenshotName('');
                setScreenshotNote('');
                setLiveAnalysis(null);
                setDuplicateInfo(null);
                setAiResult(null);
                setAiError('');
              }}
              className="min-h-[46px] px-4 py-2.5 text-sm font-medium text-slate-200 hover:text-white border border-slate-700 hover:border-slate-600 rounded-lg transition-colors cursor-pointer"
            >
              Submit Another Report
            </button>
          </div>
        </div>
      </div>
    );
  }

  const normalizedPreview = normalizeUrl(originalUrl);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 animate-panel-enter items-start">
      <form
        onSubmit={handleSubmit}
        noValidate
        className="xl:col-span-8 bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 sm:p-8 space-y-6"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-rose-400">
            <FileWarning className="w-4 h-4" aria-hidden="true" />
            <span className="text-xs font-semibold">No Login Required · Private Reporting</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
            Report a suspicious message
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Paste the message below and add any link included. Personal details are never published.
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-4 rounded-lg bg-red-950/50 border border-red-500/45 text-sm text-red-100"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-400" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* 1. Category */}
        <div className="space-y-2">
          <label
            htmlFor="report-category"
            className="block text-sm font-medium text-slate-100"
          >
            Category
          </label>
          <select
            id="report-category"
            value={category}
            onChange={(e) => setCategory(e.target.value as ReportCategory)}
            className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-[#080E1A] border border-slate-700 rounded-lg text-white focus:border-rose-400"
          >
            {REPORT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* 2. Message input */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="report-message"
              className="block text-sm font-medium text-slate-100"
            >
              Suspicious message <span className="text-rose-400">*</span>
            </label>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {messageText.length}/{FIELD_LIMITS.messageMax}
            </span>
          </div>
          <textarea
            id="report-message"
            rows={6}
            required
            maxLength={FIELD_LIMITS.messageMax}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Paste the exact WhatsApp, email, SMS, or Telegram message you received..."
            className="w-full px-3.5 py-3 text-sm bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-rose-400 leading-relaxed"
          />
        </div>

        {/* 3. Suspicious URL */}
        <div className="space-y-2">
          <label
            htmlFor="report-url"
            className="block text-sm font-medium text-slate-100"
          >
            Suspicious URL{' '}
            <span className="text-xs text-slate-400 font-normal">(optional)</span>
          </label>
          <div className="relative">
            <Link2
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              id="report-url"
              type="text"
              maxLength={FIELD_LIMITS.urlMax}
              value={originalUrl}
              onChange={(e) => setOriginalUrl(e.target.value)}
              placeholder="https://example.com/offer"
              className="w-full min-h-[46px] pl-10 pr-3.5 py-2.5 text-sm font-mono bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:border-rose-400"
            />
          </div>
          {normalizedPreview.normalizedUrl && (
            <p className="text-xs text-slate-400 font-mono break-all">
              Normalized link: {normalizedPreview.normalizedUrl}
            </p>
          )}
          {checkingDuplicate && (
            <p className="text-xs text-slate-400">Checking for matching reports...</p>
          )}
          {!checkingDuplicate && duplicateInfo && (
            <div className="p-3.5 rounded-lg bg-amber-950/35 border border-amber-500/40 text-xs text-amber-100 space-y-1">
              <p className="font-semibold flex items-center gap-1.5 text-amber-300">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                This URL has been reported {duplicateInfo.reportCount}{' '}
                {duplicateInfo.reportCount === 1 ? 'time' : 'times'} before
              </p>
              <p className="text-amber-100/90">
                Your submission will be grouped with existing reports. Current status:{' '}
                <strong className="text-white">{duplicateInfo.status}</strong>.
              </p>
            </div>
          )}
        </div>

        {/* Optional collapsed private details & screenshot reference */}
        <details className="group border-t border-slate-800/80 pt-4">
          <summary className="list-none flex items-center justify-between gap-2 cursor-pointer text-sm font-medium text-slate-300 hover:text-white py-1 select-none">
            <span>Optional: screenshot note or private contact</span>
            <ChevronDown
              className="w-4 h-4 text-slate-400 transition-transform group-open:rotate-180"
              aria-hidden="true"
            />
          </summary>
          <div className="pt-4 space-y-4">
            <div className="space-y-2">
              <label
                htmlFor="report-screenshot"
                className="block text-xs font-medium text-slate-300"
              >
                Screenshot reference (filename only, kept private)
              </label>
              <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                <label
                  htmlFor="report-screenshot"
                  className="inline-flex items-center justify-center gap-2 min-h-[40px] px-3.5 py-2 text-xs font-medium text-slate-100 bg-[#080E1A] hover:bg-slate-800 border border-slate-700 rounded-lg cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                  Select screenshot
                </label>
                <input
                  id="report-screenshot"
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleFileChange(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
                <span className="text-xs text-slate-400 truncate">
                  {screenshotName || 'No file selected'}
                </span>
              </div>
              {screenshotName && (
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.screenshotNoteMax}
                  value={screenshotNote}
                  onChange={(e) => setScreenshotNote(e.target.value)}
                  placeholder="Short note describing what the screenshot shows..."
                  className="w-full min-h-[42px] px-3.5 py-2 text-xs bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500"
                />
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="reporter-name"
                  className="block text-xs font-medium text-slate-300"
                >
                  Your name (optional, private)
                </label>
                <input
                  id="reporter-name"
                  type="text"
                  maxLength={FIELD_LIMITS.reporterNameMax}
                  value={reporterName}
                  onChange={(e) => setReporterName(e.target.value)}
                  placeholder="Anonymous"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500"
                />
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor="reporter-email"
                  className="block text-xs font-medium text-slate-300"
                >
                  Your email (optional, never published)
                </label>
                <input
                  id="reporter-email"
                  type="email"
                  maxLength={FIELD_LIMITS.reporterEmailMax}
                  value={reporterEmail}
                  onChange={(e) => setReporterEmail(e.target.value)}
                  placeholder="student@university.edu"
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>
        </details>

        {/* Submit row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-800/80">
          <p className="text-xs text-slate-400">
            Anonymous by default. You receive a unique Report ID after submitting.
          </p>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {submitting && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {submitting ? 'Submitting...' : 'Submit Report'}
          </button>
        </div>
      </form>

      {/* Secondary Sidebar: Instant Warning Check + Optional AI Check */}
      <aside className="xl:col-span-4 space-y-5">
        <div className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 space-y-4">
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-white">
              Warning indicators
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Instant rules flag suspicious signs while you type. A human reviewer makes the final verdict.
            </p>
          </div>

          {!liveAnalysis ? (
            <p className="text-xs text-slate-400 py-5 border-t border-slate-800/80">
              Paste a message on the left to see any detected warning cues before submitting.
            </p>
          ) : (
            <div className="space-y-4 pt-3 border-t border-slate-800/80">
              <div className="flex items-center justify-between gap-2">
                <SignalText level={liveAnalysis.signalLevel} />
                <span className="font-mono text-xs text-slate-400 tabular-nums">
                  {liveAnalysis.warnings.length} flagged
                </span>
              </div>

              {liveAnalysis.warnings.length === 0 ? (
                <p className="text-xs text-slate-300 leading-relaxed">
                  {liveAnalysis.summary}
                </p>
              ) : (
                <ul className="space-y-3">
                  {liveAnalysis.warnings.map((w) => (
                    <li
                      key={w.code}
                      className="space-y-1 border-b border-slate-800/70 pb-3 last:border-b-0 last:pb-0"
                    >
                      <p className="text-xs font-semibold text-white flex items-center gap-1.5">
                        {w.severity === 'HIGH' ? (
                          <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                        )}
                        {w.title}
                      </p>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        {w.explanation}
                      </p>
                      {w.matchedExcerpt && (
                        <p className="font-mono text-[11px] text-amber-200 truncate">
                          Matched: “{w.matchedExcerpt}”
                        </p>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </div>

        {/* Optional AI Message Check (Secondary Feature) */}
        <div className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 space-y-3.5">
          <div className="space-y-1">
            <h2 className="font-display text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
              Optional AI second opinion
            </h2>
            <p className="text-xs text-slate-400 leading-relaxed">
              Want a plain-language summary of the message before submitting? This is optional and advisory only.
            </p>
          </div>

          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleRunOptionalAi()}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {aiLoading ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-rose-400" aria-hidden="true" />
            )}
            {aiLoading ? 'Checking message...' : 'Analyse Message with AI'}
          </button>

          {aiError && (
            <div
              role="alert"
              className="flex items-start gap-2 p-3 rounded-lg bg-amber-950/35 border border-amber-500/40 text-xs text-amber-100 leading-relaxed"
            >
              <AlertTriangle
                className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{aiError}</span>
            </div>
          )}

          {aiResult && (
            <div className="pt-3 border-t border-slate-800/80 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-white">AI note</span>
                <span className="text-amber-300 font-medium">
                  {aiResult.assessment}
                </span>
              </div>
              <p className="text-slate-300 leading-relaxed">{aiResult.summary}</p>
              {aiResult.redFlags.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold text-slate-200">Observed cues</p>
                  <ul className="list-disc list-inside text-slate-300 space-y-1">
                    {aiResult.redFlags.slice(0, 4).map((flag, idx) => (
                      <li key={idx}>{flag}</li>
                    ))}
                  </ul>
                </div>
              )}
              {aiResult.safeChecks.length > 0 && (
                <div className="space-y-1">
                  <p className="font-semibold text-slate-200">Quick checks</p>
                  <ul className="list-disc list-inside text-slate-300 space-y-1">
                    {aiResult.safeChecks.slice(0, 3).map((chk, idx) => (
                      <li key={idx}>{chk}</li>
                    ))}
                  </ul>
                </div>
              )}
              {aiResult.suggestedCategory !== category && (
                <button
                  type="button"
                  onClick={() => setCategory(aiResult.suggestedCategory)}
                  className="text-rose-400 hover:text-rose-300 font-medium cursor-pointer"
                >
                  Switch category to “{aiResult.suggestedCategory}”
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
