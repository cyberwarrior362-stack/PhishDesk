import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  ShieldAlert,
} from 'lucide-react';
import type { ReportStatusValue, SignalLevel } from '../types/phishdesk';

export function StatusText({ status }: { status: ReportStatusValue }) {
  switch (status) {
    case 'SCAM':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-400 whitespace-nowrap shrink-0">
          <AlertOctagon className="w-3.5 h-3.5" aria-hidden="true" />
          Confirmed Scam
        </span>
      );
    case 'SUSPICIOUS':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-400 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          Suspicious
        </span>
      );
    case 'SAFE':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-400 whitespace-nowrap shrink-0">
          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
          Safe
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300 whitespace-nowrap shrink-0">
          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
          Pending Review
        </span>
      );
  }
}

export function SignalText({ level }: { level: SignalLevel }) {
  switch (level) {
    case 'HIGH':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-red-300 whitespace-nowrap shrink-0">
          <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
          High risk cues
        </span>
      );
    case 'MODERATE':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-300 whitespace-nowrap shrink-0">
          <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
          Warning cues
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-300 whitespace-nowrap shrink-0">
          <Info className="w-3.5 h-3.5" aria-hidden="true" />
          Low risk cues
        </span>
      );
  }
}

export function RecordOriginText({ isDemo }: { isDemo: boolean }) {
  return (
    <span
      className={`text-xs whitespace-nowrap shrink-0 ${
        isDemo ? 'text-amber-200/80 font-medium' : 'text-slate-300'
      }`}
    >
      {isDemo ? 'Test data' : 'Student report'}
    </span>
  );
}
