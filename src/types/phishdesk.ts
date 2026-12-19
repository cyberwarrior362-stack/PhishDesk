import type { Timestamp } from 'firebase/firestore';

export type ReportStatusValue = 'PENDING' | 'SAFE' | 'SUSPICIOUS' | 'SCAM';

export type SignalLevel = 'LOW' | 'MODERATE' | 'HIGH';

export type ReportCategory =
  | 'Internship Offer'
  | 'Scholarship Offer'
  | 'Fee / Payment Request'
  | 'Account / OTP Request'
  | 'General Campus Message';

export const REPORT_CATEGORIES: ReportCategory[] = [
  'Internship Offer',
  'Scholarship Offer',
  'Fee / Payment Request',
  'Account / OTP Request',
  'General Campus Message',
];

export const FIELD_LIMITS = {
  reportIdMax: 40,
  messageMin: 10,
  messageMax: 4000,
  urlMax: 1000,
  domainMax: 200,
  reporterNameMax: 120,
  reporterEmailMax: 160,
  screenshotNameMax: 160,
  screenshotNoteMax: 500,
  reviewExplanationMax: 1500,
  warningSummaryMax: 1500,
  alertTitleMax: 140,
  alertSnippetMax: 600,
} as const;

export interface WarningSign {
  code: string;
  title: string;
  explanation: string;
  severity: 'LOW' | 'MODERATE' | 'HIGH';
  matchedExcerpt?: string;
}

export interface AnalysisResult {
  warnings: WarningSign[];
  signalLevel: SignalLevel;
  summary: string;
  normalizedUrl: string;
  displayDomain: string;
  urlHash: string;
  detectedUrls: string[];
}

export interface ReportDoc {
  reportId: string;
  messageText: string;
  originalUrl: string;
  normalizedUrl: string;
  urlHash: string;
  displayDomain: string;
  category: ReportCategory;
  warningCodes: string[];
  warningSummary: string;
  signalLevel: SignalLevel;
  reporterName: string;
  reporterEmail: string;
  screenshotName: string;
  screenshotNote: string;
  status: ReportStatusValue;
  reviewExplanation: string;
  reviewedBy: string;
  reviewedAt: Timestamp | null;
  isDemo: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}

export interface ReportStatusDoc {
  reportId: string;
  category: ReportCategory;
  status: ReportStatusValue;
  signalLevel: SignalLevel;
  warningCount: number;
  normalizedUrl: string;
  urlHash: string;
  displayDomain: string;
  reviewExplanation: string;
  isDemo: boolean;
  createdAt: Timestamp;
  updatedAt: Timestamp;
  reviewedAt: Timestamp | null;
}

export interface UrlGroupDoc {
  urlHash: string;
  normalizedUrl: string;
  displayDomain: string;
  reportCount: number;
  status: ReportStatusValue;
  isDemo: boolean;
  lastReportedAt: Timestamp;
}

export interface PublicAlertDoc {
  reportId: string;
  title: string;
  category: ReportCategory;
  status: 'SCAM';
  redactedSnippet: string;
  normalizedUrl: string;
  urlHash: string;
  displayDomain: string;
  warningTitles: string[];
  reviewExplanation: string;
  reportCount: number;
  severity: 'HIGH' | 'CRITICAL';
  isDemo: boolean;
  confirmedAt: Timestamp;
  updatedAt: Timestamp;
}

export interface CampusStatsDoc {
  totalReports: number;
  pendingCount: number;
  scamCount: number;
  suspiciousCount: number;
  safeCount: number;
  catInternship: number;
  catScholarship: number;
  catFeePayment: number;
  catCredentials: number;
  catGeneral: number;
  updatedAt: Timestamp;
}

export interface ReviewerDoc {
  uid: string;
  email: string;
  displayName: string;
  addedBy: string;
  createdAt: Timestamp;
}

export interface GeminiAnalysisResponse {
  summary: string;
  assessment: string;
  redFlags: string[];
  safeChecks: string[];
  recommendedActions: string[];
  suggestedCategory: ReportCategory;
}

export type NavSection =
  | 'home'
  | 'report'
  | 'analyze'
  | 'alerts'
  | 'track'
  | 'quiz'
  | 'reviewer';

export const ADMIN_EMAIL = 'cyberwarrior362@gmail.com';
