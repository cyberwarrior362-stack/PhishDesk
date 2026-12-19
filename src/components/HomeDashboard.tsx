import { useState } from 'react';
import {
  ArrowRight,
  FileWarning,
  Lock,
  SearchCheck,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import type {
  CampusStatsDoc,
  NavSection,
  PublicAlertDoc,
} from '../types/phishdesk';
import { formatTimestamp } from '../lib/ruleEngine';
import { RecordOriginText, StatusText } from './StatusText';

interface HomeDashboardProps {
  stats: CampusStatsDoc | null;
  alerts: PublicAlertDoc[];
  loading: boolean;
  onNavigate: (section: NavSection) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_campus_cyber_1797654606804.jpg';

const WORKFLOW_STEPS = [
  {
    number: '01',
    title: 'Report',
    description:
      'Submit a suspicious internship, scholarship, fee, or OTP message without creating an account. You get a unique Report ID immediately.',
    icon: FileWarning,
  },
  {
    number: '02',
    title: 'Human Review',
    description:
      'PhishDesk flags warning signs and groups duplicate links so authorized campus reviewers can verify each case fairly.',
    icon: UserCheck,
  },
  {
    number: '03',
    title: 'Campus Alert',
    description:
      'Only reviewer-confirmed scams are published to Campus Alerts—with personal student details strictly kept private.',
    icon: ShieldAlert,
  },
];

export function HomeDashboard({
  stats,
  alerts,
  loading,
  onNavigate,
}: HomeDashboardProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const totalReports = stats?.totalReports ?? 0;
  const pendingCount = stats?.pendingCount ?? 0;
  const scamCount = stats?.scamCount ?? 0;
  const safeCount = stats?.safeCount ?? 0;

  return (
    <div className="space-y-10 animate-panel-enter">
      {/* Clean Hero Landing Section */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800/90 bg-[#0B1220] min-h-[340px] flex items-center">
        {!heroImgFailed && (
          <img
            src={HERO_IMAGE}
            alt="Campus cybersecurity shield illustration"
            referrerPolicy="no-referrer"
            onError={() => setHeroImgFailed(true)}
            className="absolute inset-0 w-full h-full object-cover object-right opacity-75"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#080E1A] via-[#0B1220]/95 to-[#0B1220]/45"
          aria-hidden="true"
        />

        <div className="relative z-10 p-7 sm:p-12 max-w-2xl space-y-6">
          <div className="space-y-3">
            <p className="text-xs font-semibold text-rose-400 tracking-wide">
              PhishDesk · Campus Scam Reporting Platform
            </p>
            <h1 className="font-display text-3xl sm:text-5xl font-bold text-white tracking-tight leading-[1.12] [text-wrap:balance]">
              Stop fake campus messages before they catch another student.
            </h1>
            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              Report suspicious internship offers, scholarship links, or urgent fee requests in under a minute. No student login required—just paste the message, get your Report ID, and track verification.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('report')}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileWarning className="w-4 h-4" aria-hidden="true" />
              Report a Scam
            </button>
            <button
              type="button"
              onClick={() => onNavigate('track')}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 text-sm font-medium text-slate-100 bg-slate-800/90 hover:bg-slate-700/90 border border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SearchCheck className="w-4 h-4 text-slate-300" aria-hidden="true" />
              Track My Report
            </button>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 py-3 text-sm font-medium text-slate-100 bg-transparent hover:bg-slate-800/60 border border-slate-700/80 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShieldAlert className="w-4 h-4 text-red-400" aria-hidden="true" />
              Campus Alerts
            </button>
          </div>

          <p className="text-xs text-slate-400 flex items-center gap-2 pt-1">
            <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
            Private reporting. Your name and email are optional and never published.
          </p>
        </div>
      </section>

      {/* Simple 3-Step Explanation */}
      <section aria-labelledby="how-it-works-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2
              id="how-it-works-heading"
              className="font-display text-xl sm:text-2xl font-bold text-white"
            >
              How PhishDesk works
            </h2>
            <p className="text-sm text-slate-400 mt-1">
              Report → Human Review → Campus Alert
            </p>
          </div>
        </div>

        <ol className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {WORKFLOW_STEPS.map((step, index) => {
            const Icon = step.icon;
            return (
              <li
                key={step.number}
                className="relative bg-[#0D1526] border border-slate-800/90 rounded-xl p-6 space-y-3"
              >
                <div className="flex items-center justify-between gap-3">
                  <span className="w-10 h-10 rounded-lg bg-slate-800/90 border border-slate-700/80 flex items-center justify-center text-rose-400">
                    <Icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                    Step {step.number}
                  </span>
                </div>
                <div className="space-y-1.5">
                  <h3 className="font-display text-lg font-semibold text-white flex items-center gap-2">
                    {step.title}
                    {index < WORKFLOW_STEPS.length - 1 && (
                      <ArrowRight
                        className="w-4 h-4 text-slate-600 hidden md:inline"
                        aria-hidden="true"
                      />
                    )}
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Compact Campus Snapshot Strip */}
      <section
        aria-label="Live campus report counts"
        className="grid grid-cols-2 lg:grid-cols-4 border border-slate-800/90 rounded-xl bg-[#0D1526] divide-y lg:divide-y-0 lg:divide-x divide-slate-800/90"
      >
        <div className="p-5 sm:p-6 space-y-1">
          <p className="text-xs font-medium text-slate-400">Total Reports</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-white tabular-nums">
            {loading ? '—' : totalReports}
          </p>
        </div>
        <div className="p-5 sm:p-6 space-y-1">
          <p className="text-xs font-medium text-slate-400">Confirmed Scams</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-red-400 tabular-nums">
            {loading ? '—' : scamCount}
          </p>
        </div>
        <div className="p-5 sm:p-6 space-y-1">
          <p className="text-xs font-medium text-slate-400">Pending Review</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-amber-300 tabular-nums">
            {loading ? '—' : pendingCount}
          </p>
        </div>
        <div className="p-5 sm:p-6 space-y-1">
          <p className="text-xs font-medium text-slate-400">Verified Safe</p>
          <p className="font-mono text-2xl sm:text-3xl font-semibold text-emerald-400 tabular-nums">
            {loading ? '—' : safeCount}
          </p>
        </div>
      </section>

      {/* Latest Verified Campus Alerts */}
      <section className="bg-[#0D1526] border border-slate-800/90 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800/80 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-base font-semibold text-white">
              Latest Verified Campus Alerts
            </h2>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('alerts')}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            View all alerts
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        {loading ? (
          <div className="divide-y divide-slate-800/80">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="px-6 py-5 animate-pulse space-y-2">
                <div className="h-4 w-56 bg-slate-800 rounded" />
                <div className="h-3 w-full max-w-xl bg-slate-800/60 rounded" />
              </div>
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <div className="px-6 py-10 text-center space-y-2">
            <ShieldCheck className="w-7 h-7 text-emerald-400/70 mx-auto" aria-hidden="true" />
            <p className="text-sm font-medium text-slate-200">
              No confirmed scam alerts published yet
            </p>
            <p className="text-xs text-slate-400 max-w-md mx-auto">
              Alerts appear here only after an authorized campus reviewer confirms a report as a scam.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {alerts.slice(0, 3).map((alert) => (
              <article
                key={alert.reportId}
                className="px-6 py-5 hover:bg-slate-800/30 transition-colors flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-400">
                    <StatusText status="SCAM" />
                    <span aria-hidden="true">·</span>
                    <span className="text-slate-300">{alert.category}</span>
                    <span aria-hidden="true">·</span>
                    <RecordOriginText isDemo={alert.isDemo} />
                    <span aria-hidden="true">·</span>
                    <span>{formatTimestamp(alert.confirmedAt)}</span>
                  </div>
                  <h3 className="text-sm sm:text-base font-semibold text-white">
                    {alert.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-slate-300 leading-relaxed line-clamp-2 max-w-3xl">
                    {alert.reviewExplanation}
                  </p>
                </div>

                <div className="sm:text-right shrink-0 space-y-1">
                  <p className="font-mono text-xs font-semibold text-red-300 tabular-nums">
                    {alert.reportCount} {alert.reportCount === 1 ? 'report' : 'reports'}
                  </p>
                  {alert.displayDomain && (
                    <p className="font-mono text-xs text-slate-400 truncate max-w-[200px]">
                      {alert.displayDomain}
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
