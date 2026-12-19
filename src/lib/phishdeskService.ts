import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  analyzeMessage,
  categoryToStatKey,
  generateReportId,
  hashNormalizedUrl,
  normalizeUrl,
  redactPrivateDetails,
} from './ruleEngine';
import type {
  CampusStatsDoc,
  GeminiAnalysisResponse,
  PublicAlertDoc,
  ReportCategory,
  ReportDoc,
  ReportStatusDoc,
  ReportStatusValue,
  ReviewerDoc,
  UrlGroupDoc,
} from '../types/phishdesk';
import { ADMIN_EMAIL, FIELD_LIMITS } from '../types/phishdesk';

export interface SubmitReportInput {
  messageText: string;
  originalUrl: string;
  category: ReportCategory;
  reporterName?: string;
  reporterEmail?: string;
  screenshotName?: string;
  screenshotNote?: string;
}

export interface SubmitReportResult {
  reportId: string;
  analysis: Awaited<ReturnType<typeof analyzeMessage>>;
  duplicateCount: number;
  existingStatus: ReportStatusValue | null;
}

export async function submitReport(
  input: SubmitReportInput
): Promise<SubmitReportResult> {
  const reportId = generateReportId();
  const cleanMessage = input.messageText.trim().slice(0, FIELD_LIMITS.messageMax);
  const cleanUrl = input.originalUrl.trim().slice(0, FIELD_LIMITS.urlMax);
  const analysis = await analyzeMessage(cleanMessage, cleanUrl);
  const warningCodes = analysis.warnings.map((w) => w.code).slice(0, 10);
  const warningSummary = analysis.summary.slice(0, FIELD_LIMITS.warningSummaryMax);

  const cleanReporterName = (input.reporterName || '')
    .trim()
    .slice(0, FIELD_LIMITS.reporterNameMax);
  const cleanReporterEmail = (input.reporterEmail || '')
    .trim()
    .slice(0, FIELD_LIMITS.reporterEmailMax);
  const cleanScreenshotName = (input.screenshotName || '')
    .trim()
    .slice(0, FIELD_LIMITS.screenshotNameMax);
  const cleanScreenshotNote = (input.screenshotNote || '')
    .trim()
    .slice(0, FIELD_LIMITS.screenshotNoteMax);

  const reportRef = doc(db, 'reports', reportId);
  const statusRef = doc(db, 'report_status', reportId);
  const statsRef = doc(db, 'stats', 'campus');
  const urlGroupRef = analysis.urlHash
    ? doc(db, 'url_groups', analysis.urlHash)
    : null;

  const statKey = categoryToStatKey(input.category);

  let duplicateCount = 0;
  let existingStatus: ReportStatusValue | null = null;

  try {
    await runTransaction(db, async (tx) => {
      // All reads must happen before writes in a Firestore transaction
      const statsSnap = await tx.get(statsRef);
      const urlSnap = urlGroupRef ? await tx.get(urlGroupRef) : null;

      // 1. Private full report
      tx.set(reportRef, {
        reportId,
        messageText: cleanMessage,
        originalUrl: cleanUrl.slice(0, FIELD_LIMITS.urlMax),
        normalizedUrl: analysis.normalizedUrl.slice(0, FIELD_LIMITS.urlMax),
        urlHash: analysis.urlHash.slice(0, 64),
        displayDomain: analysis.displayDomain.slice(0, FIELD_LIMITS.domainMax),
        category: input.category,
        warningCodes,
        warningSummary,
        signalLevel: analysis.signalLevel,
        reporterName: cleanReporterName,
        reporterEmail: cleanReporterEmail,
        screenshotName: cleanScreenshotName,
        screenshotNote: cleanScreenshotNote,
        status: 'PENDING',
        reviewExplanation: '',
        reviewedBy: '',
        reviewedAt: null,
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // 2. Public zero-PII status tracker
      tx.set(statusRef, {
        reportId,
        category: input.category,
        status: 'PENDING',
        signalLevel: analysis.signalLevel,
        warningCount: analysis.warnings.length,
        normalizedUrl: analysis.normalizedUrl.slice(0, FIELD_LIMITS.urlMax),
        urlHash: analysis.urlHash.slice(0, 64),
        displayDomain: analysis.displayDomain.slice(0, FIELD_LIMITS.domainMax),
        reviewExplanation: '',
        isDemo: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        reviewedAt: null,
      });

      // 3. URL duplicate cluster
      if (urlGroupRef && analysis.urlHash && analysis.normalizedUrl) {
        if (urlSnap && urlSnap.exists()) {
          const existing = urlSnap.data() as UrlGroupDoc;
          const nextCount = (existing.reportCount || 0) + 1;
          duplicateCount = nextCount;
          existingStatus = existing.status;
          tx.update(urlGroupRef, {
            reportCount: nextCount,
            lastReportedAt: serverTimestamp(),
          });
        } else {
          duplicateCount = 1;
          existingStatus = 'PENDING';
          tx.set(urlGroupRef, {
            urlHash: analysis.urlHash,
            normalizedUrl: analysis.normalizedUrl,
            displayDomain: analysis.displayDomain,
            reportCount: 1,
            status: 'PENDING',
            isDemo: false,
            lastReportedAt: serverTimestamp(),
          });
        }
      }

      // 4. Aggregate public stats counter
      if (statsSnap.exists()) {
        const current = statsSnap.data() as CampusStatsDoc;
        tx.update(statsRef, {
          totalReports: (current.totalReports || 0) + 1,
          pendingCount: (current.pendingCount || 0) + 1,
          [statKey]: (current[statKey] || 0) + 1,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(statsRef, {
          totalReports: 1,
          pendingCount: 1,
          scamCount: 0,
          suspiciousCount: 0,
          safeCount: 0,
          catInternship: statKey === 'catInternship' ? 1 : 0,
          catScholarship: statKey === 'catScholarship' ? 1 : 0,
          catFeePayment: statKey === 'catFeePayment' ? 1 : 0,
          catCredentials: statKey === 'catCredentials' ? 1 : 0,
          catGeneral: statKey === 'catGeneral' ? 1 : 0,
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `reports/${reportId}`);
  }

  return {
    reportId,
    analysis,
    duplicateCount,
    existingStatus,
  };
}

export async function lookupReportStatus(
  reportIdInput: string
): Promise<ReportStatusDoc | null> {
  const cleaned = reportIdInput.trim().toUpperCase();
  if (!cleaned || !/^[A-Z0-9_-]{6,40}$/.test(cleaned)) {
    return null;
  }
  const path = `report_status/${cleaned}`;
  try {
    const snap = await getDoc(doc(db, 'report_status', cleaned));
    if (!snap.exists()) return null;
    return snap.data() as ReportStatusDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function lookupUrlDuplicate(rawUrl: string): Promise<UrlGroupDoc | null> {
  const { normalizedUrl } = normalizeUrl(rawUrl);
  if (!normalizedUrl) return null;
  const hash = await hashNormalizedUrl(normalizedUrl);
  if (!hash) return null;
  const path = `url_groups/${hash}`;
  try {
    const snap = await getDoc(doc(db, 'url_groups', hash));
    if (!snap.exists()) return null;
    return snap.data() as UrlGroupDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function fetchPublicAlerts(maxItems = 40): Promise<PublicAlertDoc[]> {
  const path = 'public_alerts';
  try {
    const q = query(
      collection(db, path),
      where('status', '==', 'SCAM'),
      limit(maxItems)
    );
    const snap = await getDocs(q);
    const items = snap.docs.map((d) => d.data() as PublicAlertDoc);
    // Sort newest confirmed first in memory to avoid composite index requirements
    items.sort((a, b) => {
      const ta = a.confirmedAt?.toMillis?.() ?? 0;
      const tb = b.confirmedAt?.toMillis?.() ?? 0;
      return tb - ta;
    });
    return items;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchCampusStats(): Promise<CampusStatsDoc | null> {
  const path = 'stats/campus';
  try {
    const snap = await getDoc(doc(db, 'stats', 'campus'));
    if (!snap.exists()) return null;
    return snap.data() as CampusStatsDoc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export function subscribeReviewerReports(
  onData: (reports: ReportDoc[]) => void,
  onError: (err: unknown) => void
): Unsubscribe {
  const q = query(
    collection(db, 'reports'),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      const docs = snap.docs.map((d) => d.data() as ReportDoc);
      onData(docs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'reports');
      } catch (wrapped) {
        onError(wrapped);
      }
    }
  );
}

export async function fetchUrlGroups(maxItems = 100): Promise<UrlGroupDoc[]> {
  const path = 'url_groups';
  try {
    const q = query(collection(db, path), limit(maxItems));
    const snap = await getDocs(q);
    const list = snap.docs.map((d) => d.data() as UrlGroupDoc);
    list.sort((a, b) => b.reportCount - a.reportCount);
    return list;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function checkIsAuthorizedReviewer(
  uid: string,
  email: string | null | undefined,
  emailVerified: boolean
): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email && email.toLowerCase() === ADMIN_EMAIL.toLowerCase()) return true;
  try {
    const snap = await getDoc(doc(db, 'reviewers', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function submitReviewDecision(params: {
  report: ReportDoc;
  decision: Exclude<ReportStatusValue, 'PENDING'>;
  explanation: string;
  alertTitle?: string;
  severity?: 'HIGH' | 'CRITICAL';
  applyToUrlGroup?: boolean;
  allReports?: ReportDoc[];
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Sign in with a verified reviewer account before recording decisions.');
  }

  const cleanExplanation = params.explanation
    .trim()
    .slice(0, FIELD_LIMITS.reviewExplanationMax);
  if (cleanExplanation.length < 5) {
    throw new Error('Please provide a clear review explanation (at least 5 characters).');
  }

  const reviewerEmail = (user.email || user.uid).slice(0, FIELD_LIMITS.reporterEmailMax);
  const targetReports =
    params.applyToUrlGroup && params.report.urlHash && params.allReports
      ? params.allReports.filter((r) => r.urlHash === params.report.urlHash)
      : [params.report];

  try {
    await runTransaction(db, async (tx) => {
      const statsRef = doc(db, 'stats', 'campus');
      const statsSnap = await tx.get(statsRef);
      const urlRef = params.report.urlHash
        ? doc(db, 'url_groups', params.report.urlHash)
        : null;
      const urlSnap = urlRef ? await tx.get(urlRef) : null;

      // Read all potential public_alerts docs for targetReports before writing
      const alertSnaps = await Promise.all(
        targetReports.map((item) =>
          tx.get(doc(db, 'public_alerts', item.reportId))
        )
      );

      // Authoritative count comes from url_groups read inside the transaction
      const authoritativeCount =
        urlSnap && urlSnap.exists()
          ? Math.max(
              targetReports.length,
              (urlSnap.data() as UrlGroupDoc).reportCount || 1
            )
          : Math.max(1, targetReports.length);

      let deltaPending = 0;
      let deltaSafe = 0;
      let deltaSuspicious = 0;
      let deltaScam = 0;

      const adjustStatusCounter = (status: ReportStatusValue, sign: 1 | -1) => {
        if (status === 'PENDING') deltaPending += sign;
        if (status === 'SAFE') deltaSafe += sign;
        if (status === 'SUSPICIOUS') deltaSuspicious += sign;
        if (status === 'SCAM') deltaScam += sign;
      };

      for (const item of targetReports) {
        if (item.status !== params.decision) {
          adjustStatusCounter(item.status, -1);
          adjustStatusCounter(params.decision, 1);
        }

        const rRef = doc(db, 'reports', item.reportId);
        const sRef = doc(db, 'report_status', item.reportId);

        tx.update(rRef, {
          status: params.decision,
          reviewExplanation: cleanExplanation,
          reviewedBy: reviewerEmail,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        tx.update(sRef, {
          status: params.decision,
          reviewExplanation: cleanExplanation,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      if (urlRef && urlSnap && urlSnap.exists()) {
        tx.update(urlRef, {
          status: params.decision,
          lastReportedAt: serverTimestamp(),
        });
      }

      // Sync public_alerts strictly to SCAM status, avoiding duplicate cards for the same URL group
      if (params.decision === 'SCAM') {
        const rawTitle =
          params.alertTitle?.trim() ||
          `${params.report.category}${params.report.displayDomain ? ` · ${params.report.displayDomain}` : ''}`;
        const title = (
          rawTitle.length >= 4
            ? rawTitle
            : `${params.report.category} Scam Alert`
        ).slice(0, FIELD_LIMITS.alertTitleMax);

        const warningTitles = params.report.warningCodes
          .slice(0, 8)
          .map((c) => {
            switch (c) {
              case 'URGENT_PAYMENT':
                return 'Urgent payment request';
              case 'CREDENTIAL_REQUEST':
                return 'OTP / password request';
              case 'UNREALISTIC_OFFER':
                return 'Unrealistic offer promise';
              case 'SUSPICIOUS_URL':
                return 'Suspicious URL pattern';
              case 'SENSITIVE_INFO':
                return 'Sensitive data request';
              case 'PRESSURE_URGENCY':
                return 'Pressure to act immediately';
              case 'OFF_PLATFORM_CHANNEL':
                return 'Unofficial contact channel';
              default:
                return c;
            }
          });

        const existingAlertIndex = alertSnaps.findIndex((s) => s.exists());
        const primaryAlertRef =
          existingAlertIndex >= 0
            ? doc(db, 'public_alerts', targetReports[existingAlertIndex].reportId)
            : doc(db, 'public_alerts', params.report.reportId);

        if (existingAlertIndex >= 0) {
          tx.update(primaryAlertRef, {
            title,
            redactedSnippet: redactPrivateDetails(params.report.messageText),
            warningTitles,
            reviewExplanation: cleanExplanation,
            reportCount: authoritativeCount,
            severity: params.severity || (authoritativeCount >= 3 ? 'CRITICAL' : 'HIGH'),
            updatedAt: serverTimestamp(),
          });
          // Remove any extra duplicate alert docs inside the same URL group
          alertSnaps.forEach((snap, idx) => {
            if (idx !== existingAlertIndex && snap.exists()) {
              tx.delete(doc(db, 'public_alerts', targetReports[idx].reportId));
            }
          });
        } else {
          tx.set(primaryAlertRef, {
            reportId: params.report.reportId,
            title,
            category: params.report.category,
            status: 'SCAM',
            redactedSnippet: redactPrivateDetails(params.report.messageText),
            normalizedUrl: params.report.normalizedUrl,
            urlHash: params.report.urlHash,
            displayDomain: params.report.displayDomain,
            warningTitles,
            reviewExplanation: cleanExplanation,
            reportCount: authoritativeCount,
            severity: params.severity || (authoritativeCount >= 3 ? 'CRITICAL' : 'HIGH'),
            isDemo: params.report.isDemo,
            confirmedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } else {
        // Delete ALL published scam alerts for reports downgraded to SAFE or SUSPICIOUS
        alertSnaps.forEach((snap, idx) => {
          if (snap.exists()) {
            tx.delete(doc(db, 'public_alerts', targetReports[idx].reportId));
          }
        });
      }

      if (statsSnap.exists()) {
        const cur = statsSnap.data() as CampusStatsDoc;
        tx.update(statsRef, {
          pendingCount: Math.max(0, (cur.pendingCount || 0) + deltaPending),
          safeCount: Math.max(0, (cur.safeCount || 0) + deltaSafe),
          suspiciousCount: Math.max(0, (cur.suspiciousCount || 0) + deltaSuspicious),
          scamCount: Math.max(0, (cur.scamCount || 0) + deltaScam),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `reports/${params.report.reportId}`);
  }
}

export async function fetchReviewers(): Promise<ReviewerDoc[]> {
  try {
    const snap = await getDocs(query(collection(db, 'reviewers'), limit(50)));
    return snap.docs.map((d) => d.data() as ReviewerDoc);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'reviewers');
  }
}

export async function addReviewer(params: {
  uid: string;
  email: string;
  displayName: string;
}): Promise<void> {
  const admin = auth.currentUser;
  if (!admin) throw new Error('Admin sign-in required.');
  const uid = params.uid.trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(uid)) {
    throw new Error('Enter a valid Firebase Auth User UID.');
  }
  try {
    await setDoc(doc(db, 'reviewers', uid), {
      uid,
      email: params.email.trim().slice(0, 160),
      displayName: params.displayName.trim().slice(0, 120),
      addedBy: (admin.email || admin.uid).slice(0, 160),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `reviewers/${uid}`);
  }
}

export async function removeReviewer(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'reviewers', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `reviewers/${uid}`);
  }
}

export async function checkDemoSeeded(): Promise<boolean> {
  try {
    const snap = await getDoc(doc(db, 'meta', 'demo_seed'));
    return snap.exists() && Boolean((snap.data() as { seeded?: boolean }).seeded);
  } catch {
    return false;
  }
}

export async function seedDemoCampusData(): Promise<{ createdCount: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Reviewer sign-in required to load sample campus records.');
  }

  const already = await checkDemoSeeded();
  if (already) {
    return { createdCount: 0 };
  }

  const reviewerEmail = (user.email || user.uid).slice(0, 160);
  const sampleRecords: Array<{
    reportId: string;
    category: ReportCategory;
    messageText: string;
    originalUrl: string;
    status: ReportStatusValue;
    reviewExplanation: string;
    alertTitle?: string;
    severity?: 'HIGH' | 'CRITICAL';
  }> = [
    {
      reportId: 'PD-DEMO-1001',
      category: 'Internship Offer',
      messageText:
        'Congratulations you have been selected for a Work From Home AI Internship with stipend Rs. 65000 per month. No interview required! Pay refundable registration fee Rs. 1499 via UPI within 2 hours to confirm your seat: https://campus-intern-verify.xyz/confirm?utm_source=whatsapp',
      originalUrl: 'https://campus-intern-verify.xyz/confirm?utm_source=whatsapp',
      status: 'SCAM',
      reviewExplanation:
        'Confirmed impersonation lure requesting an upfront UPI registration fee with no interview and a high-risk .xyz lookalike link. Official placement drives never charge students.',
      alertTitle: 'Fake WFH AI Internship Requesting ₹1,499 UPI Fee',
      severity: 'CRITICAL',
    },
    {
      reportId: 'PD-DEMO-1002',
      category: 'Internship Offer',
      messageText:
        'Urgent final notice: Your summer remote internship offer expires today. Submit your Aadhaar card and Rs. 1499 kit fee immediately at https://campus-intern-verify.xyz/confirm?utm_source=telegram',
      originalUrl: 'https://campus-intern-verify.xyz/confirm?utm_source=telegram',
      status: 'SCAM',
      reviewExplanation:
        'Duplicate campaign targeting the same normalized URL as PD-DEMO-1001. Requests both sensitive government ID and upfront payment.',
      severity: 'CRITICAL',
    },
    {
      reportId: 'PD-DEMO-1003',
      category: 'Internship Offer',
      messageText:
        'Direct selection batch closed in 30 mins. Free laptop and instant offer letter after kit deposit. Register now: https://campus-intern-verify.xyz/confirm/',
      originalUrl: 'https://campus-intern-verify.xyz/confirm/',
      status: 'SCAM',
      reviewExplanation:
        'Third report linked to the same fake internship portal domain using pressure tactics and unrealistic perks.',
    },
    {
      reportId: 'PD-DEMO-1004',
      category: 'Account / OTP Request',
      messageText:
        'IT HELPDESK: Your university mailbox will be deactivated within 2 hours. Confirm your account by entering your current password and OTP immediately at http://uni-mail-secure-login.top/reset',
      originalUrl: 'http://uni-mail-secure-login.top/reset',
      status: 'SCAM',
      reviewExplanation:
        'Credential phishing page over unencrypted HTTP using a lookalike .top domain. Campus IT never collects passwords or OTP codes through external links.',
      alertTitle: 'Campus Email Deactivation OTP Phishing Link',
      severity: 'CRITICAL',
    },
    {
      reportId: 'PD-DEMO-1005',
      category: 'Scholarship Offer',
      messageText:
        'National Merit Student Grant 2026: You are shortlisted for a 100% guaranteed scholarship of Rs. 80,000. Share your bank account number, IFSC, and processing fee Rs. 500 via bit.ly/grant-claim-26 before midnight.',
      originalUrl: 'https://bit.ly/grant-claim-26',
      status: 'SCAM',
      reviewExplanation:
        'Uses a shortened link to obscure destination and demands banking details plus a processing fee for a guaranteed grant. Verified with Financial Aid Office as fraudulent.',
      alertTitle: 'Fake Student Grant Asking Bank Details & Processing Fee',
      severity: 'HIGH',
    },
    {
      reportId: 'PD-DEMO-1006',
      category: 'Fee / Payment Request',
      messageText:
        'Dear student, your semester exam late penalty fine of Rs. 2,500 is overdue. Pay now on PhonePe or contact admin on WhatsApp only so your hall ticket is not blocked tonight.',
      originalUrl: '',
      status: 'SUSPICIOUS',
      reviewExplanation:
        'Strong urgency and off-platform WhatsApp payment request. Awaiting confirmation from the Accounts Office before escalating to a public scam alert.',
    },
    {
      reportId: 'PD-DEMO-1007',
      category: 'Scholarship Offer',
      messageText:
        'Reminder: Annual alumni scholarship applications close next Friday. Please log in directly through the official university student portal and upload your transcript PDF. No application fee applies.',
      originalUrl: 'https://portal.university.edu/scholarships',
      status: 'SAFE',
      reviewExplanation:
        'Verified legitimate notice matching the official .edu portal domain with zero fee requests or credential harvesting links.',
    },
    {
      reportId: 'PD-DEMO-1008',
      category: 'General Campus Message',
      messageText:
        'Congrats! DM on Telegram t.me/campus_parttime_desk to earn Rs. 15,000 per week rating hostel reviews from your phone. Limited seats left, act now.',
      originalUrl: 'https://t.me/campus_parttime_desk',
      status: 'PENDING',
      reviewExplanation: '',
    },
  ];

  const batch = writeBatch(db);
  const urlMap = new Map<
    string,
    {
      normalizedUrl: string;
      displayDomain: string;
      count: number;
      status: ReportStatusValue;
    }
  >();

  let pendingCount = 0;
  let scamCount = 0;
  let suspiciousCount = 0;
  let safeCount = 0;
  let catInternship = 0;
  let catScholarship = 0;
  let catFeePayment = 0;
  let catCredentials = 0;
  let catGeneral = 0;

  for (const sample of sampleRecords) {
    const analysis = await analyzeMessage(sample.messageText, sample.originalUrl);
    const warningCodes = analysis.warnings.map((w) => w.code).slice(0, 10);
    const isReviewed = sample.status !== 'PENDING';

    if (sample.status === 'PENDING') pendingCount++;
    if (sample.status === 'SCAM') scamCount++;
    if (sample.status === 'SUSPICIOUS') suspiciousCount++;
    if (sample.status === 'SAFE') safeCount++;

    const statKey = categoryToStatKey(sample.category);
    if (statKey === 'catInternship') catInternship++;
    if (statKey === 'catScholarship') catScholarship++;
    if (statKey === 'catFeePayment') catFeePayment++;
    if (statKey === 'catCredentials') catCredentials++;
    if (statKey === 'catGeneral') catGeneral++;

    batch.set(doc(db, 'reports', sample.reportId), {
      reportId: sample.reportId,
      messageText: sample.messageText,
      originalUrl: sample.originalUrl,
      normalizedUrl: analysis.normalizedUrl,
      urlHash: analysis.urlHash,
      displayDomain: analysis.displayDomain,
      category: sample.category,
      warningCodes,
      warningSummary: analysis.summary,
      signalLevel: analysis.signalLevel,
      reporterName: 'Sample Student Submission',
      reporterEmail: '',
      screenshotName: '',
      screenshotNote: '',
      status: sample.status,
      reviewExplanation: sample.reviewExplanation,
      reviewedBy: isReviewed ? reviewerEmail : '',
      reviewedAt: isReviewed ? Timestamp.now() : null,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'report_status', sample.reportId), {
      reportId: sample.reportId,
      category: sample.category,
      status: sample.status,
      signalLevel: analysis.signalLevel,
      warningCount: analysis.warnings.length,
      normalizedUrl: analysis.normalizedUrl,
      urlHash: analysis.urlHash,
      displayDomain: analysis.displayDomain,
      reviewExplanation: sample.reviewExplanation,
      isDemo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      reviewedAt: isReviewed ? Timestamp.now() : null,
    });

    if (analysis.urlHash && analysis.normalizedUrl) {
      const existing = urlMap.get(analysis.urlHash);
      if (existing) {
        existing.count += 1;
        if (sample.status === 'SCAM') existing.status = 'SCAM';
      } else {
        urlMap.set(analysis.urlHash, {
          normalizedUrl: analysis.normalizedUrl,
          displayDomain: analysis.displayDomain,
          count: 1,
          status: sample.status,
        });
      }
    }

    if (sample.status === 'SCAM' && sample.alertTitle) {
      const groupCount =
        sample.reportId === 'PD-DEMO-1001' ? 3 : 1;
      batch.set(doc(db, 'public_alerts', sample.reportId), {
        reportId: sample.reportId,
        title: sample.alertTitle,
        category: sample.category,
        status: 'SCAM',
        redactedSnippet: redactPrivateDetails(sample.messageText),
        normalizedUrl: analysis.normalizedUrl,
        urlHash: analysis.urlHash,
        displayDomain: analysis.displayDomain,
        warningTitles: analysis.warnings.map((w) => w.title).slice(0, 8),
        reviewExplanation: sample.reviewExplanation,
        reportCount: groupCount,
        severity: sample.severity || 'HIGH',
        isDemo: true,
        confirmedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  }

  const existingStatsSnap = await getDoc(doc(db, 'stats', 'campus')).catch(() => null);
  const prevStats =
    existingStatsSnap && existingStatsSnap.exists()
      ? (existingStatsSnap.data() as CampusStatsDoc)
      : null;

  for (const [hash, grp] of urlMap.entries()) {
    const existingGrpSnap = await getDoc(doc(db, 'url_groups', hash)).catch(() => null);
    const existingGrp =
      existingGrpSnap && existingGrpSnap.exists()
        ? (existingGrpSnap.data() as UrlGroupDoc)
        : null;

    batch.set(doc(db, 'url_groups', hash), {
      urlHash: hash,
      normalizedUrl: grp.normalizedUrl,
      displayDomain: grp.displayDomain,
      reportCount: (existingGrp?.reportCount || 0) + grp.count,
      status: grp.status === 'SCAM' ? 'SCAM' : existingGrp?.status || grp.status,
      isDemo: existingGrp ? existingGrp.isDemo : true,
      lastReportedAt: serverTimestamp(),
    });
  }

  batch.set(doc(db, 'stats', 'campus'), {
    totalReports: (prevStats?.totalReports || 0) + sampleRecords.length,
    pendingCount: (prevStats?.pendingCount || 0) + pendingCount,
    scamCount: (prevStats?.scamCount || 0) + scamCount,
    suspiciousCount: (prevStats?.suspiciousCount || 0) + suspiciousCount,
    safeCount: (prevStats?.safeCount || 0) + safeCount,
    catInternship: (prevStats?.catInternship || 0) + catInternship,
    catScholarship: (prevStats?.catScholarship || 0) + catScholarship,
    catFeePayment: (prevStats?.catFeePayment || 0) + catFeePayment,
    catCredentials: (prevStats?.catCredentials || 0) + catCredentials,
    catGeneral: (prevStats?.catGeneral || 0) + catGeneral,
    updatedAt: serverTimestamp(),
  });

  batch.set(doc(db, 'meta', 'demo_seed'), {
    seeded: true,
    seededBy: reviewerEmail,
    seededAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch:demo_seed');
  }

  return { createdCount: sampleRecords.length };
}

const AI_REQUEST_TIMEOUT_MS = 20_000;

export async function analyzeWithGemini(
  message: string,
  url: string
): Promise<GeminiAnalysisResponse> {
  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), AI_REQUEST_TIMEOUT_MS);

  try {
    const response = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, url }),
      signal: controller.signal,
    });

    const rawText = await response.text();
    let data: (Partial<GeminiAnalysisResponse> & { error?: string }) | null = null;
    try {
      data = rawText
        ? (JSON.parse(rawText) as Partial<GeminiAnalysisResponse> & { error?: string })
        : null;
    } catch {
      data = null;
    }

    if (!response.ok) {
      throw new Error(
        data?.error ||
          'Optional AI analysis is temporarily unavailable. You can continue using rule-based warning detection and submit your report.'
      );
    }

    if (!data || typeof data.summary !== 'string' || !data.summary.trim()) {
      throw new Error(
        'The AI service returned an incomplete response. Please continue using rule-based warning detection.'
      );
    }

    return {
      summary: data.summary,
      assessment:
        typeof data.assessment === 'string' && data.assessment.trim()
          ? data.assessment
          : 'Manual verification advised',
      redFlags: Array.isArray(data.redFlags) ? data.redFlags : [],
      safeChecks: Array.isArray(data.safeChecks) ? data.safeChecks : [],
      recommendedActions: Array.isArray(data.recommendedActions)
        ? data.recommendedActions
        : [],
      suggestedCategory: data.suggestedCategory || 'General Campus Message',
    };
  } catch (err: unknown) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw new Error(
        'Optional AI analysis timed out after 20 seconds. Rule-based warning detection is still available, and you can submit your report normally.'
      );
    }
    if (err instanceof TypeError) {
      throw new Error(
        'Unable to reach the AI analysis service right now. You can continue using rule-based warning detection.'
      );
    }
    throw err instanceof Error
      ? err
      : new Error(
          'Optional AI analysis is unavailable right now. Please continue using rule-based warning detection.'
        );
  } finally {
    window.clearTimeout(timeoutId);
  }
}
