import { useEffect } from 'react';
import {
  FileWarning,
  GraduationCap,
  Home,
  Lock,
  SearchCheck,
  Shield,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { NavSection } from '../types/phishdesk';

interface SidebarProps {
  active: NavSection;
  onSelect: (section: NavSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  reviewerSignedIn: boolean;
}

const STUDENT_NAV: Array<{
  id: NavSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'report', label: 'Report a Scam', icon: FileWarning },
  { id: 'track', label: 'Track Report', icon: SearchCheck },
  { id: 'alerts', label: 'Campus Alerts', icon: ShieldAlert },
  { id: 'quiz', label: 'Safety Quiz', icon: GraduationCap },
];

export function Sidebar({
  active,
  onSelect,
  mobileOpen,
  onCloseMobile,
  reviewerSignedIn,
}: SidebarProps) {
  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseMobile();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen, onCloseMobile]);

  const handlePick = (id: NavSection) => {
    onSelect(id);
    onCloseMobile();
  };

  const navContent = (
    <div className="flex flex-col h-full bg-[#0B1220] border-r border-slate-800/80">
      <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800/80 shrink-0">
        <button
          type="button"
          onClick={() => handlePick('home')}
          className="flex items-center gap-2.5 text-left cursor-pointer whitespace-nowrap shrink-0 rounded-md"
        >
          <span className="w-8 h-8 rounded-lg bg-rose-600/15 border border-rose-500/35 flex items-center justify-center text-rose-400">
            <Shield className="w-4 h-4" aria-hidden="true" />
          </span>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            PhishDesk
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center text-slate-300 hover:text-white rounded-lg cursor-pointer hover:bg-slate-800/60 transition-colors"
        >
          <X className="w-5 h-5" aria-hidden="true" />
        </button>
      </div>

      <nav aria-label="Primary navigation" className="flex-1 px-3 py-5 space-y-6 overflow-y-auto">
        <div>
          <ul className="space-y-1">
            {STUDENT_NAV.map((item) => {
              const Icon = item.icon;
              const isActive = active === item.id;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    onClick={() => handlePick(item.id)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full min-h-[44px] flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-slate-800 text-white'
                        : 'text-slate-300 hover:bg-slate-800/50 hover:text-white'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-rose-400' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate">{item.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <div className="pt-4 border-t border-slate-800/80">
          <p className="px-3.5 mb-2 text-xs font-medium text-slate-400">
            Authorized staff
          </p>
          <button
            type="button"
            onClick={() => handlePick('reviewer')}
            aria-current={active === 'reviewer' ? 'page' : undefined}
            className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-3.5 py-2.5 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              active === 'reviewer'
                ? 'bg-rose-600/15 text-rose-100 border border-rose-500/35'
                : 'text-slate-300 hover:bg-slate-800/50 hover:text-white border border-transparent'
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Lock
                className={`w-4 h-4 shrink-0 ${
                  active === 'reviewer' ? 'text-rose-400' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">
                {reviewerSignedIn ? 'Reviewer Portal' : 'Reviewer Login'}
              </span>
            </span>
            {reviewerSignedIn && (
              <span className="text-xs font-medium text-emerald-400 shrink-0">
                Signed in
              </span>
            )}
          </button>
        </div>
      </nav>

      <div className="p-4 border-t border-slate-800/80 text-xs text-slate-400 leading-relaxed">
        No account needed to report or track a message. Only reviewer-confirmed scams appear on Campus Alerts.
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 sticky top-0 h-screen">
        {navContent}
      </aside>

      {/* Mobile slide-over drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          className="fixed inset-0 z-50 lg:hidden flex"
        >
          <div
            className="fixed inset-0 bg-black/75 transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10 shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
