import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Info,
  Link2,
  Loader2,
  ScanSearch,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { analyzeMessage, isValidHttpUrl } from '../lib/ruleEngine';
import {
  analyzeWithGemini,
  lookupUrlDuplicate,
} from '../lib/phishdeskService';
import type {
  AnalysisResult,
  GeminiAnalysisResponse,
  ReportCategory,
  UrlGroupDoc,
} from '../types/phishdesk';
import { SignalText, StatusText } from './StatusText';

interface AnalyzeMessageViewProps {
  onProceedToReport: (payload: {
    message: string;
    url: string;
    category: ReportCategory;
  }) => void;
}

const SAMPLE_MESSAGES: Array<{
  label: string;
  category: ReportCategory;
  message: string;
  url: string;
}> = [
  {
    label: 'Fake internship fee',
    category: 'Internship Offer',
    message:
      'Congratulations you have been selected for a Work From Home AI Internship! No interview required. Stipend Rs. 60,000 per month. Pay refundable registration fee Rs. 1499 via UPI within 2 hours to confirm your seat.',
    url: 'https://campus-intern-verify.xyz/confirm?utm_source=whatsapp',
  },
  {
    label: 'OTP deactivation alert',
    category: 'Account / OTP Request',
    message:
      'FINAL NOTICE: Your campus email mailbox will be deactivated today. Confirm your account immediately by submitting your password and OTP verification code here.',
    url: 'http://uni-mail-secure-login.top/reset',
  },
  {
    label: 'Legitimate portal notice',
    category: 'Scholarship Offer',
    message:
      'Reminder: Merit scholarship renewal closes next Friday. Please sign in directly through the official university student portal to upload your academic transcript. No application fee applies.',
    url: 'https://portal.university.edu/scholarships',
  },
];

export function AnalyzeMessageView({
  onProceedToReport,
}: AnalyzeMessageViewProps) {
  const [messageText, setMessageText] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [runningRules, setRunningRules] = useState(false);
  const [ruleResult, setRuleResult] = useState<AnalysisResult | null>(null);
  const [duplicateGroup, setDuplicateGroup] = useState<UrlGroupDoc | null>(null);

  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiResult, setAiResult] = useState<GeminiAnalysisResponse | null>(null);

  const handleRunRules = async (msgOverride?: string, urlOverride?: string) => {
    const targetMsg = (msgOverride ?? messageText).trim();
    const targetUrl = (urlOverride ?? urlInput).trim();
    setErrorMsg('');
    setAiResult(null);
    setAiError('');

    if (targetMsg.length < 10) {
      setErrorMsg('Please paste at least 10 characters of message text to analyze.');
      return;
    }
    if (targetUrl && !isValidHttpUrl(targetUrl)) {
      setErrorMsg('Please enter a valid web link (or leave the URL field blank).');
      return;
    }

    setRunningRules(true);
    try {
      const result = await analyzeMessage(targetMsg, targetUrl);
      setRuleResult(result);

      if (result.normalizedUrl && isValidHttpUrl(result.normalizedUrl)) {
        try {
          const dup = await lookupUrlDuplicate(result.normalizedUrl);
          setDuplicateGroup(dup);
        } catch {
          setDuplicateGroup(null);
        }
      } else {
        setDuplicateGroup(null);
      }
    } finally {
      setRunningRules(false);
    }
  };

  const handleRunAi = async () => {
    const targetMsg = messageText.trim();
    const targetUrl = urlInput.trim();
    setAiError('');
    if (targetMsg.length < 10) {
      setAiError('Paste at least 10 characters before running AI-assisted analysis.');
      return;
    }
    setAiLoading(true);
    try {
      const response = await analyzeWithGemini(targetMsg, targetUrl);
      setAiResult(response);
    } catch (err) {
      setAiError(
        err instanceof Error ? err.message : 'Unable to run AI analysis right now.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  return (
    <div className="space-y-6 animate-panel-enter">
      <div className="bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-rose-400">
              <ScanSearch className="w-4 h-4" aria-hidden="true" />
              <span className="text-xs font-medium">Rule-Based &amp; AI-Assisted Check</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-white">
              Analyse a suspicious message
            </h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Check messages for urgent payments, OTP requests, unrealistic promises, lookalike links, sensitive data asks, and pressure tactics. Automated checks never confirm scams — human reviewers make final decisions.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-slate-400">Try a sample:</span>
          {SAMPLE_MESSAGES.map((sample) => (
            <button
              key={sample.label}
              type="button"
              onClick={() => {
                setMessageText(sample.message);
                setUrlInput(sample.url);
                void handleRunRules(sample.message, sample.url);
              }}
              className="px-3 py-1.5 rounded-md bg-slate-800/70 hover:bg-slate-700/80 text-slate-200 border border-slate-700/80 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {sample.label}
            </button>
          ))}
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="flex items-start gap-2.5 p-3.5 rounded-lg bg-rose-950/50 border border-rose-500/40 text-sm text-rose-200"
          >
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-4">
          <textarea
            rows={5}
            maxLength={4000}
            value={messageText}
            onChange={(e) => setMessageText(e.target.value)}
            placeholder="Paste an internship offer, scholarship email, fee reminder, or SMS..."
            className="w-full px-3.5 py-3 text-sm bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500 leading-relaxed"
          />
          <div className="relative">
            <Link2
              className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              maxLength={1000}
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Optional URL included in the message"
              className="w-full pl-10 pr-3.5 py-2.5 text-sm font-mono bg-[#080E1A] border border-slate-700 rounded-lg text-white placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={runningRules}
            onClick={() => void handleRunRules()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 disabled:opacity-60 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {runningRules ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <ScanSearch className="w-4 h-4" aria-hidden="true" />
            )}
            Run Rule Check
          </button>

          <button
            type="button"
            disabled={aiLoading}
            onClick={() => void handleRunAi()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {aiLoading ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="w-4 h-4 text-rose-400" aria-hidden="true" />
            )}
            AI-Assisted Analysis
          </button>
        </div>
      </div>

      {aiError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 p-4 rounded-xl bg-amber-950/35 border border-amber-500/40 text-sm text-amber-200"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" aria-hidden="true" />
          <span>{aiError}</span>
        </div>
      )}

      {ruleResult && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800/80">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">
                  Rule-based warning signs
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Automated risk cues only — not a final scam verdict
                </p>
              </div>
              <SignalText level={ruleResult.signalLevel} />
            </div>

            <p className="text-sm text-slate-300 leading-relaxed">
              {ruleResult.summary}
            </p>

            {ruleResult.warnings.length === 0 ? (
              <div className="flex items-start gap-2.5 p-4 rounded-lg bg-[#080E1A] border border-slate-800 text-xs text-slate-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  No automated red flags matched. Continue checking sender domains and official university channels before taking action.
                </span>
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/80">
                {ruleResult.warnings.map((w) => (
                  <li key={w.code} className="py-4 first:pt-0 last:pb-0 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-white flex items-center gap-2">
                        {w.severity === 'HIGH' ? (
                          <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0" aria-hidden="true" />
                        ) : (
                          <Info className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
                        )}
                        {w.title}
                      </span>
                      <span
                        className={`text-xs font-medium shrink-0 ${
                          w.severity === 'HIGH' ? 'text-rose-400' : 'text-amber-300'
                        }`}
                      >
                        {w.severity === 'HIGH' ? 'High cue' : 'Moderate cue'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed pl-6">
                      {w.explanation}
                    </p>
                    {w.matchedExcerpt && (
                      <p className="font-mono text-xs text-rose-300 pl-6 break-all">
                        Matched: “{w.matchedExcerpt}”
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            )}

            <div className="pt-4 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                Need a human campus reviewer to verify this message?
              </span>
              <button
                type="button"
                onClick={() =>
                  onProceedToReport({
                    message: messageText.trim(),
                    url: urlInput.trim() || ruleResult.detectedUrls[0] || '',
                    category: aiResult?.suggestedCategory || 'Internship Offer',
                  })
                }
                className="inline-flex items-center gap-1.5 text-sm font-semibold text-rose-400 hover:text-rose-300 cursor-pointer"
              >
                Submit as report
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-6">
            {/* Normalized URL & Duplicate lookup */}
            <div className="bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 space-y-3">
              <h3 className="font-display text-sm font-semibold text-white">
                Normalized URL &amp; duplicate check
              </h3>
              {!ruleResult.normalizedUrl ? (
                <p className="text-xs text-slate-400">
                  No URL detected in the message or URL field.
                </p>
              ) : (
                <div className="space-y-3 text-xs">
                  <div className="space-y-1">
                    <p className="text-slate-400">Normalized link</p>
                    <p className="font-mono text-slate-200 break-all">
                      {ruleResult.normalizedUrl}
                    </p>
                  </div>
                  <div className="space-y-1">
                    <p className="text-slate-400">Host domain</p>
                    <p className="font-mono text-slate-200">
                      {ruleResult.displayDomain}
                    </p>
                  </div>
                  {duplicateGroup ? (
                    <div className="p-3 rounded-lg bg-[#080E1A] border border-slate-700/80 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-white">
                          Previously reported
                        </span>
                        <StatusText status={duplicateGroup.status} />
                      </div>
                      <p className="font-mono text-rose-300 tabular-nums">
                        {duplicateGroup.reportCount}{' '}
                        {duplicateGroup.reportCount === 1 ? 'report' : 'reports'} grouped
                      </p>
                    </div>
                  ) : (
                    <p className="text-slate-400">
                      This normalized URL has not been reported yet.
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* AI-Assisted Assessment */}
            {aiResult && (
              <div className="bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                  <h3 className="font-display text-sm font-semibold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-rose-400" aria-hidden="true" />
                    AI-Assisted Review Note
                  </h3>
                  <span className="text-xs font-medium text-amber-300">
                    {aiResult.assessment}
                  </span>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  {aiResult.summary}
                </p>
                {aiResult.redFlags.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-white">Observed cues</p>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {aiResult.redFlags.map((flag, idx) => (
                        <li key={idx}>{flag}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiResult.safeChecks.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-white">How to verify</p>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {aiResult.safeChecks.map((chk, idx) => (
                        <li key={idx}>{chk}</li>
                      ))}
                    </ul>
                  </div>
                )}
                {aiResult.recommendedActions.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-white">Recommended next steps</p>
                    <ul className="list-disc list-inside text-xs text-slate-300 space-y-1">
                      {aiResult.recommendedActions.map((act, idx) => (
                        <li key={idx}>{act}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <p className="text-[11px] text-slate-400 pt-2 border-t border-slate-800/80">
                  Suggested category: {aiResult.suggestedCategory}. Automated guidance only — final scam confirmation requires a human campus reviewer.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
