import { useCallback, useEffect, useState } from 'react';
import { FileWarning, Menu } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, extractUserFacingError } from './lib/firebase';
import {
  checkIsAuthorizedReviewer,
  fetchCampusStats,
  fetchPublicAlerts,
} from './lib/phishdeskService';
import type {
  CampusStatsDoc,
  NavSection,
  PublicAlertDoc,
  ReportCategory,
} from './types/phishdesk';
import { Sidebar } from './components/Sidebar';
import { HomeDashboard } from './components/HomeDashboard';
import { ReportScamView } from './components/ReportScamView';
import { PublicAlertsView } from './components/PublicAlertsView';
import { TrackReportView } from './components/TrackReportView';
import { ScamQuizView } from './components/ScamQuizView';
import { ReviewerDashboardView } from './components/ReviewerDashboardView';

const SECTION_TITLES: Record<NavSection, string> = {
  home: 'Home',
  report: 'Report a Scam',
  analyze: 'Report a Scam',
  alerts: 'Campus Alerts',
  track: 'Track Report',
  quiz: 'Safety Quiz',
  reviewer: 'Reviewer Login',
};

const LAST_REPORT_STORAGE_KEY = 'phishdesk_last_report_id';

export default function App() {
  const [section, setSection] = useState<NavSection>('home');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedReviewer, setIsAuthorizedReviewer] = useState(false);

  const [stats, setStats] = useState<CampusStatsDoc | null>(null);
  const [alerts, setAlerts] = useState<PublicAlertDoc[]>([]);
  const [publicLoading, setPublicLoading] = useState(true);
  const [alertsError, setAlertsError] = useState('');

  // Cross-view handoffs
  const [prefill, setPrefill] = useState<{
    message: string;
    url: string;
    category: ReportCategory;
  }>({
    message: '',
    url: '',
    category: 'Internship Offer',
  });
  const [trackTargetId, setTrackTargetId] = useState('');
  const [lastSubmittedId, setLastSubmittedId] = useState(() => {
    try {
      return window.localStorage.getItem(LAST_REPORT_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });

  // Subscribe to Firebase Auth readiness and verify reviewer role
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      if (nextUser) {
        const ok = await checkIsAuthorizedReviewer(
          nextUser.uid,
          nextUser.email,
          nextUser.emailVerified
        );
        setIsAuthorizedReviewer(ok);
      } else {
        setIsAuthorizedReviewer(false);
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const refreshPublicData = useCallback(async () => {
    setPublicLoading(true);
    setAlertsError('');
    try {
      const [statsData, alertsData] = await Promise.all([
        fetchCampusStats(),
        fetchPublicAlerts(40),
      ]);
      setStats(statsData);
      setAlerts(alertsData);
    } catch (err) {
      setAlertsError(extractUserFacingError(err));
    } finally {
      setPublicLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  const handleNavigate = (next: NavSection) => {
    setSection(next);
    if (next !== 'track') {
      setTrackTargetId('');
    }
    if (next === 'report') {
      setPrefill({
        message: '',
        url: '',
        category: 'Internship Offer',
      });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReportSubmitted = (reportId: string) => {
    setLastSubmittedId(reportId);
    setPrefill({
      message: '',
      url: '',
      category: 'Internship Offer',
    });
    try {
      window.localStorage.setItem(LAST_REPORT_STORAGE_KEY, reportId);
    } catch {
      // ignore storage errors
    }
    void refreshPublicData();
  };

  const handleTrackReport = (reportId: string) => {
    setTrackTargetId(reportId);
    setSection('track');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activeTitle =
    section === 'reviewer' && isAuthorizedReviewer
      ? 'Reviewer Portal'
      : SECTION_TITLES[section];

  return (
    <div className="min-h-screen bg-[#080E1A] text-slate-100 flex">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[60] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-rose-600 focus:text-white focus:text-sm focus:font-semibold"
      >
        Skip to main content
      </a>

      <Sidebar
        active={section === 'analyze' ? 'report' : section}
        onSelect={handleNavigate}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        reviewerSignedIn={isAuthorizedReviewer}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 h-16 bg-[#080E1A]/95 backdrop-blur-md border-b border-slate-800/80 px-4 sm:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center -ml-2 text-slate-200 hover:text-white hover:bg-slate-800/60 rounded-lg cursor-pointer transition-colors"
            >
              <Menu className="w-5 h-5" aria-hidden="true" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 whitespace-nowrap">
              <span className="text-slate-400 hidden sm:inline">PhishDesk</span>
              <span className="text-slate-600 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <span className="font-display font-semibold text-white truncate">
                {activeTitle}
              </span>
            </div>
          </div>

          {section !== 'report' && section !== 'analyze' && (
            <button
              type="button"
              onClick={() => handleNavigate('report')}
              className="inline-flex items-center gap-2 min-h-[40px] px-4 py-2 text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileWarning className="w-3.5 h-3.5" aria-hidden="true" />
              Report a Scam
            </button>
          )}
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-8 py-6 sm:py-10 outline-none"
        >
          {section === 'home' && (
            <HomeDashboard
              stats={stats}
              alerts={alerts}
              loading={publicLoading}
              onNavigate={handleNavigate}
            />
          )}

          {(section === 'report' || section === 'analyze') && (
            <ReportScamView
              prefillMessage={prefill.message}
              prefillUrl={prefill.url}
              prefillCategory={prefill.category}
              onReportSubmitted={handleReportSubmitted}
              onTrackReport={handleTrackReport}
            />
          )}

          {section === 'alerts' && (
            <PublicAlertsView
              alerts={alerts}
              loading={publicLoading}
              error={alertsError}
              onRefresh={() => void refreshPublicData()}
              onReportNew={() => handleNavigate('report')}
            />
          )}

          {section === 'track' && (
            <TrackReportView
              initialReportId={trackTargetId}
              lastSubmittedId={lastSubmittedId}
            />
          )}

          {section === 'quiz' && (
            <ScamQuizView
              onReportScam={() => handleNavigate('report')}
              onViewAlerts={() => handleNavigate('alerts')}
            />
          )}

          {section === 'reviewer' && (
            <ReviewerDashboardView
              user={user}
              authReady={authReady}
              isAuthorized={isAuthorizedReviewer}
              onDataChanged={() => void refreshPublicData()}
              onNavigateHome={() => handleNavigate('home')}
              onNavigateReport={() => handleNavigate('report')}
            />
          )}
        </main>

        <footer className="border-t border-slate-800/80 px-4 sm:px-8 py-5 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <p>PhishDesk · Campus Scam Reporting Platform</p>
          <p>Anonymous student reporting. Verified campus alerts only.</p>
        </footer>
      </div>
    </div>
  );
}
