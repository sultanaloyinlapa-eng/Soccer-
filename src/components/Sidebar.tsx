import React from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  Building2,
  Calendar,
  Cloud,
  Coins,
  CreditCard,
  Crown,
  Globe,
  GraduationCap,
  LayoutDashboard,
  Play,
  Repeat,
  Shield,
  Sliders,
  Swords,
  Trophy,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CareerState, NavTab } from '../types/game';
import { ClubCrestSvg } from './ClubVisuals';
import { PWAInstallButton } from './PWAInstallButton';
import { formatCurrency } from '../utils/grading';

interface SidebarProps {
  state: CareerState;
  activeTab: NavTab;
  firebaseUser?: User | null;
  cloudSyncing?: boolean;
  onOpenAuth: () => void;
  onOpenPvp: () => void;
  onSelectTab: (tab: NavTab) => void;
  onToggleMute: () => void;
}

const NAV_ITEMS: { id: NavTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'squad', label: 'Squad', icon: Users },
  { id: 'tactics', label: 'Tactics', icon: Sliders },
  { id: 'matchday', label: 'Match Day', icon: Play },
  { id: 'transfers', label: 'Transfers', icon: Repeat },
  { id: 'competitions', label: 'League Table', icon: Trophy },
  { id: 'national', label: 'National Team', icon: Globe },
  { id: 'trophies', label: 'Trophy Room', icon: Crown },
  { id: 'stadium', label: 'Stadium', icon: Building2 },
  { id: 'finances', label: 'Finances', icon: CreditCard },
  { id: 'academy', label: 'Youth Academy', icon: GraduationCap },
  { id: 'cards', label: 'Card Collection', icon: Shield },
  { id: 'achievements', label: 'Achievements', icon: Award },
  { id: 'calendar', label: 'Calendar', icon: Calendar },
];

export const Sidebar: React.FC<SidebarProps> = ({
  state,
  activeTab,
  firebaseUser,
  cloudSyncing,
  onOpenAuth,
  onOpenPvp,
  onSelectTab,
  onToggleMute,
}) => {
  const club = state.clubs[state.userClubId];
  const unreadInbox = state.inbox.filter((m) => !m.read).length;

  return (
    <aside className="flex w-full shrink-0 flex-col border-b border-white/10 bg-[#0F1520] lg:min-h-screen lg:w-64 lg:border-b-0 lg:border-r">
      {/* Club Header */}
      <div className="flex items-center justify-between border-b border-white/10 p-4">
        <div className="flex items-center gap-3 min-w-0">
          <ClubCrestSvg crest={club.crest} size={40} />
          <div className="min-w-0">
            <div className="truncate font-display text-lg font-bold leading-tight text-white">
              {club.name}
            </div>
            <div className="text-[11px] text-slate-400">
              Div {club.division} · S{state.season} MD{state.matchday}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onToggleMute}
          className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
          title={state.soundMuted ? 'Unmute Audio (M)' : 'Mute Audio (M)'}
          aria-label="Toggle Sound"
        >
          {state.soundMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Dual Economy Readout */}
      <div className="grid grid-cols-2 gap-2 border-b border-white/10 px-4 py-3 text-xs">
        <div>
          <div className="text-[10px] text-slate-400">Transfer Budget</div>
          <div className="font-mono-num font-bold text-emerald-400">
            {formatCurrency(club.transferBudget)}
          </div>
        </div>
        <div className="text-right">
          <div className="text-[10px] text-slate-400">Manager Coins</div>
          <div className="inline-flex items-center gap-1 font-mono-num font-bold text-amber-300">
            <Coins className="h-3 w-3" />
            {state.manager.coins}
          </div>
        </div>
      </div>

      {/* Navigation Links */}
      <nav className="flex flex-1 gap-1 overflow-x-auto p-2 lg:flex-col lg:overflow-x-visible">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={`flex shrink-0 items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </span>
              {item.id === 'dashboard' && unreadInbox > 0 && (
                <span className="rounded bg-amber-500/20 px-1.5 py-0.5 font-mono-num text-[10px] font-bold text-amber-300">
                  {unreadInbox}
                </span>
              )}
              {item.id === 'transfers' && state.transferWindowOpen && (
                <span className="text-[10px] font-bold text-emerald-300">OPEN</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* 1v1 Friend Mode, Install & Cloud Sync Footer */}
      <div className="space-y-2 border-t border-white/10 p-3">
        <PWAInstallButton compact />
        <button
          type="button"
          onClick={onOpenPvp}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-3 py-2 text-left text-xs font-bold text-emerald-200 transition-transform hover:scale-[1.01] hover:bg-emerald-500/25"
        >
          <span className="flex items-center gap-2">
            <Swords className="h-4 w-4 text-emerald-400" />
            Play 1v1 Friend
          </span>
          <span className="text-[10px] font-extrabold text-emerald-300">LIVE</span>
        </button>

        <button
          type="button"
          onClick={onOpenAuth}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#0B0F17] px-3 py-2 text-left text-xs hover:border-sky-400/60"
        >
          <span className="flex items-center gap-2 min-w-0">
            <Cloud className={`h-4 w-4 shrink-0 ${firebaseUser?.emailVerified ? 'text-emerald-400' : 'text-amber-400'}`} />
            <span className="truncate font-semibold text-white">
              {firebaseUser
                ? firebaseUser.displayName || firebaseUser.email?.split('@')[0]
                : 'Sign In / Cloud Sync'}
            </span>
          </span>
          <span className="shrink-0 text-[10px] font-bold text-slate-400">
            {cloudSyncing ? 'SYNC' : firebaseUser?.emailVerified ? 'LIVE' : 'AUTH'}
          </span>
        </button>
      </div>
    </aside>
  );
};
