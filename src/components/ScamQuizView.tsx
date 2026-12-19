import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  FileWarning,
  HelpCircle,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';

interface QuizQuestion {
  id: string;
  topic: string;
  scenario: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

interface ScamQuizViewProps {
  onReportScam?: () => void;
  onViewAlerts?: () => void;
}

const QUIZ_QUESTIONS: QuizQuestion[] = [
  {
    id: 'internship',
    topic: 'Fake Internship',
    scenario:
      '“Congratulations! You are selected for a Work-From-Home AI Internship paying ₹60,000/month with no interview. Pay a refundable ₹1,499 registration fee within 2 hours to lock your seat.”',
    question: 'What is the biggest warning sign in this internship offer?',
    options: [
      'It allows students to work remotely from home.',
      'It guarantees selection with no interview and demands an upfront registration fee.',
      'It mentions the monthly stipend in Indian Rupees.',
      'It uses the word “congratulations” in the opening line.',
    ],
    correctIndex: 1,
    explanation:
      'Legitimate companies and campus placement drives never demand upfront registration or kit fees via UPI and do not offer high stipends with zero interview process.',
  },
  {
    id: 'payment',
    topic: 'Suspicious Payment Request',
    scenario:
      'An unknown WhatsApp number claims your semester exam late fine of ₹2,500 is overdue and tells you to pay immediately on PhonePe or your hall ticket will be blocked tonight.',
    question: 'What is the safest next step before paying anything?',
    options: [
      'Pay half right away to show good faith and keep the ticket active.',
      'Reply on WhatsApp asking for their personal UPI QR code.',
      'Verify the notice independently through the official student portal or Accounts Office.',
      'Forward the message to classmates so they can pay the same number too.',
    ],
    correctIndex: 2,
    explanation:
      'Scammers use urgent threats and unofficial WhatsApp payment demands to stop you from checking. Official campus fees are always listed and collected through official university channels.',
  },
  {
    id: 'phishing',
    topic: 'Phishing Link',
    scenario:
      'You receive a text telling you to log in to your student portal at “http://uni-portal-verify-login.top/reset” to avoid losing access to your courses.',
    question: 'Why should you avoid clicking and entering your password on this link?',
    options: [
      'University links are never allowed to contain the word “portal”.',
      'It uses unencrypted HTTP and an unofficial lookalike “.top” domain instead of the campus domain.',
      'Links containing a forward slash (“/”) always install malware automatically.',
      'Course login pages only work between 9 AM and 5 PM.',
    ],
    correctIndex: 1,
    explanation:
      'Phishing links often imitate trusted words like “uni”, “portal”, or “verify” on cheap, unofficial domains (.top, .xyz) or unencrypted HTTP. Always type your university’s official address directly.',
  },
  {
    id: 'otp',
    topic: 'OTP Request',
    scenario:
      'Someone calling themselves “Campus IT Helpdesk” messages you asking for the 6-digit OTP just sent to your phone so they can complete your email security upgrade.',
    question: 'How should you respond to this OTP request?',
    options: [
      'Share the OTP only if they promise to delete it afterward.',
      'Send the OTP if the message sounds polite and uses your department name.',
      'Refuse to share the OTP, ignore the request, and report it as suspicious.',
      'Send them your email password instead so you can keep the OTP private.',
    ],
    correctIndex: 2,
    explanation:
      'Real IT helpdesks, banks, and scholarship portals never ask for your OTP, passcode, or password. Sharing an OTP lets attackers immediately take over your account or approve payments.',
  },
  {
    id: 'scholarship',
    topic: 'Scholarship Fraud',
    scenario:
      'A message says you won a “100% guaranteed ₹80,000 National Merit Grant.” To claim it, you must submit your bank account number, IFSC, Aadhaar photo, and a ₹500 processing fee via a shortened bit.ly link.',
    question: 'Why does this message strongly indicate scholarship fraud?',
    options: [
      'Real scholarships are never worth more than ₹5,000.',
      'It combines an unverified guaranteed award, a shortened link, sensitive banking/ID requests, and a processing fee.',
      'Merit grants only send paper letters and never use websites.',
      'All scholarships require applying through WhatsApp first.',
    ],
    correctIndex: 1,
    explanation:
      'Genuine scholarships never charge a processing fee to release funds and do not collect sensitive bank or government ID details through shortened or unofficial links. Always confirm with Financial Aid.',
  },
];

const PREVENTION_TIPS = [
  'Never pay an upfront fee, deposit, or “kit charge” for an internship or scholarship.',
  'Never share OTPs, passwords, CVVs, or verification codes with anyone—even “IT Helpdesk”.',
  'Pause when a message threatens an immediate deadline (e.g., “within 2 hours” or “tonight”).',
  'Check the real domain before clicking—watch out for lookalike names, HTTP links, and shorteners.',
  'Verify notices independently through your university’s official portal or department office.',
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

export function ScamQuizView({ onReportScam, onViewAlerts }: ScamQuizViewProps) {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState<boolean[]>([]);
  const [finished, setFinished] = useState(false);

  const totalQuestions = QUIZ_QUESTIONS.length;
  const currentQuestion = QUIZ_QUESTIONS[currentIndex];
  const hasAnswered = selectedIndex !== null;
  const isCorrect = selectedIndex === currentQuestion.correctIndex;

  const progressPct = finished
    ? 100
    : Math.round(((currentIndex + (hasAnswered ? 1 : 0)) / totalQuestions) * 100);

  const handleSelectOption = (optionIndex: number) => {
    if (hasAnswered) return;
    setSelectedIndex(optionIndex);
    const correct = optionIndex === currentQuestion.correctIndex;
    if (correct) {
      setScore((prev) => prev + 1);
    }
    setAnswers((prev) => [...prev, correct]);
  };

  const handleNext = () => {
    if (currentIndex + 1 < totalQuestions) {
      setCurrentIndex((prev) => prev + 1);
      setSelectedIndex(null);
    } else {
      setFinished(true);
    }
  };

  const handleTryAgain = () => {
    setCurrentIndex(0);
    setSelectedIndex(null);
    setScore(0);
    setAnswers([]);
    setFinished(false);
  };

  if (finished) {
    const passedStrong = score >= 4;
    const passedModerate = score === 3;
    const headline = passedStrong
      ? score === 5
        ? 'Excellent campus scam instincts!'
        : 'Great job spotting the red flags!'
      : passedModerate
        ? 'Good start—review the tips below.'
        : 'Stay alert—every scammer relies on haste.';

    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-quiz-complete">
        <section className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 sm:p-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-5 pb-6 border-b border-slate-800/80">
            <div
              className={`w-16 h-16 rounded-2xl flex items-center justify-center border shrink-0 animate-quiz-badge ${
                passedStrong
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-400'
                  : passedModerate
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-rose-600/15 border-rose-500/40 text-rose-400'
              }`}
            >
              {passedStrong ? (
                <Award className="w-8 h-8" aria-hidden="true" />
              ) : (
                <ShieldCheck className="w-8 h-8" aria-hidden="true" />
              )}
            </div>

            <div className="space-y-1">
              <p className="text-xs font-semibold text-rose-400">
                Quiz Complete · No data saved
              </p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
                {headline}
              </h1>
              <p className="text-sm text-slate-300">
                You scored{' '}
                <span className="font-mono font-bold text-white tabular-nums">
                  {score} / {totalQuestions}
                </span>{' '}
                on the Scam Awareness Quiz.
              </p>
            </div>
          </div>

          {/* Per-topic summary */}
          <div className="space-y-3">
            <h2 className="text-sm font-semibold text-white">
              Your question breakdown
            </h2>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              {QUIZ_QUESTIONS.map((q, idx) => {
                const gotRight = answers[idx];
                return (
                  <li
                    key={q.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-lg bg-[#080E1A] border border-slate-800"
                  >
                    <span className="text-slate-200 font-medium truncate">
                      {idx + 1}. {q.topic}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 font-semibold shrink-0 ${
                        gotRight ? 'text-emerald-400' : 'text-red-400'
                      }`}
                    >
                      {gotRight ? (
                        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      {gotRight ? 'Correct' : 'Missed'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {/* Scam Prevention Tips */}
          <div className="space-y-3 pt-4 border-t border-slate-800/80">
            <h2 className="font-display text-base font-semibold text-white flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
              Quick scam-prevention tips for students
            </h2>
            <ul className="space-y-2 text-sm text-slate-300 leading-relaxed">
              {PREVENTION_TIPS.map((tip) => (
                <li key={tip} className="flex items-start gap-2.5">
                  <CheckCircle2
                    className="w-4 h-4 text-emerald-400 shrink-0 mt-1"
                    aria-hidden="true"
                  />
                  <span>{tip}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-4 border-t border-slate-800/80">
            <button
              type="button"
              onClick={handleTryAgain}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Try Again
            </button>
            {onReportScam && (
              <button
                type="button"
                onClick={onReportScam}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-medium bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <FileWarning className="w-4 h-4 text-rose-400" aria-hidden="true" />
                Report a Scam
              </button>
            )}
            {onViewAlerts && (
              <button
                type="button"
                onClick={onViewAlerts}
                className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-medium text-slate-200 hover:text-white border border-slate-700/80 hover:bg-slate-800/50 rounded-lg transition-colors cursor-pointer"
              >
                <ShieldAlert className="w-4 h-4 text-red-400" aria-hidden="true" />
                View Campus Alerts
              </button>
            )}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-6 animate-panel-enter">
      {/* Intro & Progress */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div className="space-y-1">
            <p className="text-xs font-semibold text-rose-400 flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              Scam Awareness Quiz
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-white">
              Can you spot common campus scams?
            </h1>
          </div>
          <p className="font-mono text-xs font-semibold text-slate-300 tabular-nums shrink-0">
            Question {currentIndex + 1} of {totalQuestions}
          </p>
        </div>

        {/* Progress Bar */}
        <div
          role="progressbar"
          aria-valuenow={progressPct}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Quiz progress: question ${currentIndex + 1} of ${totalQuestions}`}
          className="h-2 rounded-full bg-slate-800/90 overflow-hidden"
        >
          <div
            className="h-full bg-rose-500 rounded-full transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      {/* Active Question Card */}
      <section
        key={currentQuestion.id}
        className="bg-[#0D1526] border border-slate-800/90 rounded-2xl p-6 sm:p-8 space-y-6 animate-panel-enter"
      >
        <div className="space-y-3">
          <p className="text-xs font-medium text-amber-300">
            Topic: {currentQuestion.topic}
          </p>
          <blockquote className="rounded-xl bg-[#080E1A] border border-slate-800/90 p-4 text-sm text-slate-200 leading-relaxed">
            {currentQuestion.scenario}
          </blockquote>
          <h2 className="font-display text-lg sm:text-xl font-semibold text-white leading-snug">
            {currentQuestion.question}
          </h2>
        </div>

        {/* 4 Answer Choices */}
        <div className="space-y-3" role="group" aria-label="Answer choices">
          {currentQuestion.options.map((option, idx) => {
            const isPicked = selectedIndex === idx;
            const isRightChoice = idx === currentQuestion.correctIndex;

            let optionClasses =
              'bg-[#080E1A] border-slate-700/90 text-slate-100 hover:border-rose-400/70 hover:bg-slate-800/60 cursor-pointer';
            if (hasAnswered) {
              if (isRightChoice) {
                optionClasses =
                  'bg-emerald-950/45 border-emerald-500/60 text-emerald-100 cursor-default';
              } else if (isPicked && !isRightChoice) {
                optionClasses =
                  'bg-red-950/45 border-red-500/60 text-red-100 cursor-default';
              } else {
                optionClasses =
                  'bg-[#080E1A]/60 border-slate-800/80 text-slate-400 cursor-default';
              }
            }

            return (
              <button
                key={option}
                type="button"
                disabled={hasAnswered}
                onClick={() => handleSelectOption(idx)}
                className={`w-full min-h-[52px] flex items-start gap-3.5 text-left px-4 py-3.5 rounded-xl border transition-colors ${optionClasses}`}
              >
                <span
                  className={`w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 border ${
                    hasAnswered && isRightChoice
                      ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                      : hasAnswered && isPicked && !isRightChoice
                        ? 'bg-red-500/20 border-red-400 text-red-300'
                        : 'bg-slate-800 border-slate-700 text-slate-300'
                  }`}
                >
                  {OPTION_LETTERS[idx]}
                </span>
                <span className="flex-1 text-sm leading-relaxed">{option}</span>
                {hasAnswered && isRightChoice && (
                  <CheckCircle2
                    className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5"
                    aria-label="Correct answer"
                  />
                )}
                {hasAnswered && isPicked && !isRightChoice && (
                  <XCircle
                    className="w-5 h-5 text-red-400 shrink-0 mt-0.5"
                    aria-label="Incorrect answer"
                  />
                )}
              </button>
            );
          })}
        </div>

        {/* Immediate Answer Explanation */}
        {hasAnswered && (
          <div
            role="status"
            aria-live="polite"
            className={`rounded-xl p-4 sm:p-5 border space-y-1.5 animate-panel-enter ${
              isCorrect
                ? 'bg-emerald-950/35 border-emerald-500/40'
                : 'bg-red-950/35 border-red-500/40'
            }`}
          >
            <p
              className={`text-sm font-semibold flex items-center gap-2 ${
                isCorrect ? 'text-emerald-300' : 'text-red-300'
              }`}
            >
              {isCorrect ? (
                <>
                  <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Correct!
                </>
              ) : (
                <>
                  <XCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  Not quite — here is why
                </>
              )}
            </p>
            <p className="text-sm text-slate-200 leading-relaxed">
              {currentQuestion.explanation}
            </p>
          </div>
        )}

        {/* Footer row */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-800/80">
          <p className="text-xs text-slate-400">
            Practice only — no login or personal details required.
          </p>
          {hasAnswered && (
            <button
              type="button"
              onClick={handleNext}
              className="inline-flex items-center justify-center gap-2 min-h-[46px] px-5 py-2.5 text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {currentIndex + 1 < totalQuestions ? 'Next Question' : 'See My Score'}
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
