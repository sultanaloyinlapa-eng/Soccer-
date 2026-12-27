import React, { useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Cloud,
  Gamepad2,
  Palette,
  Play,
  Shield,
  Sparkles,
  Swords,
  Trash2,
  Trophy,
  Upload,
} from 'lucide-react';
import { CareerState, Fixture, ManagerProfile } from '../types/game';
import { createInitialCareerState } from '../utils/generators';
import { ClubCrestSvg, ClubKitSvg } from './ClubVisuals';
import { SpecialCardView } from './SpecialCard';
import { Match3DEngine } from './Match3DEngine';
import { PWAInstallButton } from './PWAInstallButton';
import { formatCurrency } from '../utils/grading';
import { soundEngine } from '../utils/audio';

export interface SaveSlotSummary {
  slotId: 'slot_1' | 'slot_2' | 'slot_3';
  label: string;
  exists: boolean;
  clubName?: string;
  managerName?: string;
  season?: number;
  matchday?: number;
  source?: 'local' | 'cloud';
}

interface TitleScreenProps {
  hasAutoSave: boolean;
  autoSaveSummary?: string;
  saveSlots?: SaveSlotSummary[];
  activeSlotId?: 'slot_1' | 'slot_2' | 'slot_3';
  firebaseUser?: User | null;
  authModalOpen?: boolean;
  pvpModalOpen?: boolean;
  onOpenAuth: () => void;
  onOpenPvp: () => void;
  onContinueAutoSave: () => void;
  onLoadSaveSlot?: (slotId: 'slot_1' | 'slot_2' | 'slot_3') => void;
  onSelectNewSlot?: (slotId: 'slot_1' | 'slot_2' | 'slot_3') => void;
  onDeleteSaveSlot?: (slotId: 'slot_1' | 'slot_2' | 'slot_3') => void;
  onStartNewCareer: (state: CareerState) => void;
}

const PHILOSOPHIES: { id: ManagerProfile['philosophy']; desc: string }[] = [
  { id: 'Gegenpress', desc: 'Relentless high press and rapid vertical transitions.' },
  { id: 'Tiki-Taka', desc: 'Possession mastery with short triangles and patient control.' },
  { id: 'Counter-Attack', desc: 'Compact defensive block springing lethal fast breaks.' },
  { id: 'Total Football', desc: 'Fluid positional interchange and balanced adaptability.' },
];

export const TitleScreen: React.FC<TitleScreenProps> = ({
  hasAutoSave,
  autoSaveSummary,
  saveSlots = [],
  activeSlotId = 'slot_1',
  firebaseUser,
  authModalOpen,
  pvpModalOpen,
  onOpenAuth,
  onOpenPvp,
  onContinueAutoSave,
  onLoadSaveSlot,
  onSelectNewSlot,
  onDeleteSaveSlot,
  onStartNewCareer,
}) => {
  const [step, setStep] = useState<'title' | 'setup'>('title');
  const [quickPlay3D, setQuickPlay3D] = useState(false);
  const [managerName, setManagerName] = useState('Alex Mercer');
  const [nationality, setNationality] = useState('England');
  const [philosophy, setPhilosophy] = useState<ManagerProfile['philosophy']>('Gegenpress');
  const [divFilter, setDivFilter] = useState<1 | 2>(1);

  const previewWorld = useMemo(
    () =>
      createInitialCareerState({
        managerName: 'Preview',
        nationality: 'England',
        philosophy: 'Gegenpress',
        clubId: 'c_nlfc',
      }),
    []
  );

  const selectableClubs = useMemo(
    () =>
      Object.values(previewWorld.clubs)
        .filter((c) => c.division === divFilter)
        .sort((a, b) => b.prestige - a.prestige),
    [previewWorld.clubs, divFilter]
  );

  const [selectedClubId, setSelectedClubId] = useState<string>('c_nlfc');
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [customCrestShape, setCustomCrestShape] = useState<'shield' | 'circle' | 'laurel' | 'diamond' | null>(null);
  const [customPrimary, setCustomPrimary] = useState<string | null>(null);
  const [customSecondary, setCustomSecondary] = useState<string | null>(null);
  const [customPattern, setCustomPattern] = useState<'solid' | 'stripes' | 'hoops' | 'sash' | 'half' | 'chevron' | null>(null);
  const [customStadiumName, setCustomStadiumName] = useState('');

  // Showcase clubs & card cycling cleanly in Lobby
  const showcaseClubIds = ['c_nlfc', 'c_mcfc', 'c_arfc', 'c_lfc'];
  const [showcaseIdx, setShowcaseIdx] = useState(0);
  const showcaseClub = previewWorld.clubs[showcaseClubIds[showcaseIdx]] || selectableClubs[0];
  const showcaseRival = previewWorld.clubs[showcaseClubIds[(showcaseIdx + 1) % showcaseClubIds.length]] || selectableClubs[1];
  const showcaseCard = previewWorld.specialCards[0];

  React.useEffect(() => {
    if (step !== 'title' || authModalOpen || pvpModalOpen || quickPlay3D) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLButtonElement
      ) {
        return;
      }
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        soundEngine.click();
        setStep('setup');
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [step, authModalOpen, pvpModalOpen, quickPlay3D]);

  const handleLaunchCareer = () => {
    soundEngine.whistle(false);
    const fresh = createInitialCareerState({
      managerName: managerName.trim() || 'Alex Mercer',
      nationality,
      philosophy,
      clubId: selectedClubId,
    });
    const uc = fresh.clubs[fresh.userClubId];
    if (uc) {
      if (customCrestShape) uc.crest.shape = customCrestShape;
      if (customPrimary) {
        uc.crest.primary = customPrimary;
        uc.kits.home.primary = customPrimary;
      }
      if (customSecondary) {
        uc.crest.secondary = customSecondary;
        uc.kits.home.secondary = customSecondary;
      }
      if (customPattern) uc.kits.home.pattern = customPattern;
      if (customStadiumName.trim()) uc.stadium.name = customStadiumName.trim().slice(0, 48);
    }
    onStartNewCareer(fresh);
  };

  const baseChosenClub = previewWorld.clubs[selectedClubId] || selectableClubs[0];
  const chosenClub = baseChosenClub
    ? {
        ...baseChosenClub,
        crest: {
          ...baseChosenClub.crest,
          shape: customCrestShape || baseChosenClub.crest.shape,
          primary: customPrimary || baseChosenClub.crest.primary,
          secondary: customSecondary || baseChosenClub.crest.secondary,
        },
        kits: {
          ...baseChosenClub.kits,
          home: {
            ...baseChosenClub.kits.home,
            primary: customPrimary || baseChosenClub.kits.home.primary,
            secondary: customSecondary || baseChosenClub.kits.home.secondary,
            pattern: customPattern || baseChosenClub.kits.home.pattern,
          },
        },
        stadium: {
          ...baseChosenClub.stadium,
          name: customStadiumName.trim() || baseChosenClub.stadium.name,
        },
      }
    : undefined;

  if (quickPlay3D) {
    const quickFixture: Fixture = {
      id: 'lobby_quick_3d',
      competition: 'League1',
      roundLabel: 'Exhibition 3D Kick-Off',
      matchday: 1,
      homeClubId: showcaseClub.id,
      awayClubId: showcaseClub.id === 'c_mcfc' ? 'c_nlfc' : 'c_mcfc',
      played: false,
    };
    const quickState: CareerState = {
      ...previewWorld,
      userClubId: showcaseClub.id,
    };
    return (
      <Match3DEngine
        state={quickState}
        fixture={quickFixture}
        onFinishMatch={() => {}}
        onExit={() => setQuickPlay3D(false)}
      />
    );
  }

  return (
    <div className="relative min-h-screen w-full overflow-x-hidden bg-[#0B0F17]">
      {/* Animated Ken Burns Stadium Backdrop */}
      <img
        src="/src/assets/images/stadium_hero_backdrop_1798399572317.jpg"
        alt="Floodlit European Stadium"
        referrerPolicy="no-referrer"
        className="animate-ken-burns fixed inset-0 h-full w-full object-cover opacity-50"
      />
      <div className="fixed inset-0 bg-gradient-to-r from-[#0B0F17] via-[#0B0F17]/82 to-[#0B0F17]/55" />
      <div className="fixed inset-0 bg-gradient-to-t from-[#0B0F17] via-transparent to-[#0B0F17]/50" />

      {step === 'title' ? (
        <div className="relative z-10 mx-auto flex min-h-screen max-w-7xl flex-col justify-between px-6 py-8 lg:py-10">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.22em] text-emerald-400">
              <Trophy className="h-4 w-4 text-amber-400" />
              Playable 3D Football & Online 1v1
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <PWAInstallButton />
              <button
                type="button"
                onClick={() => {
                  soundEngine.click();
                  onOpenPvp();
                }}
                className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 transition-transform hover:scale-[1.02] hover:bg-emerald-500/25"
              >
                <Swords className="h-4 w-4 text-emerald-400" />
                Play Friend 1v1
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.click();
                  onOpenAuth();
                }}
                className="flex items-center gap-2 rounded-xl border border-white/15 bg-[#121824]/90 px-4 py-2 text-xs font-semibold text-white hover:border-sky-400"
              >
                <Cloud className="h-4 w-4 text-sky-400" />
                {firebaseUser
                  ? `${firebaseUser.displayName || firebaseUser.email?.split('@')[0]} · Cloud`
                  : 'Sign In / Sign Up'}
              </button>
            </div>
          </div>

          {/* Hero Split: Left Copy + Actions | Right Animated Matchday Showcase */}
          <div className="my-8 grid grid-cols-1 items-center gap-10 lg:grid-cols-12">
            <div className="animate-hero-enter lg:col-span-7">
              <svg viewBox="0 0 640 160" className="w-full max-w-xl" aria-label="Pitchline Director">
                <defs>
                  <linearGradient id="titleGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#FFFFFF" />
                    <stop offset="70%" stopColor="#E2E8F0" />
                    <stop offset="100%" stopColor="#10B981" />
                  </linearGradient>
                </defs>
                <rect x="0" y="18" width="6" height="114" fill="#10B981" rx="3" />
                <text
                  x="24"
                  y="78"
                  fill="url(#titleGrad)"
                  fontSize="66"
                  fontWeight="800"
                  fontFamily="Barlow Condensed, sans-serif"
                  letterSpacing="3"
                >
                  PITCHLINE
                </text>
                <text
                  x="26"
                  y="128"
                  fill="#F59E0B"
                  fontSize="44"
                  fontWeight="700"
                  fontFamily="Barlow Condensed, sans-serif"
                  letterSpacing="8"
                >
                  DIRECTOR
                </text>
              </svg>

              <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300">
                Play rotated full-screen 3D football solo or challenge friends live 1v1, build a European dynasty across two divisions, sign wonderkids, and unlock holographic Ace cards.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.click();
                    setStep('setup');
                  }}
                  className="flex items-center gap-2.5 rounded-xl bg-emerald-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/50 transition-transform hover:scale-[1.03] hover:bg-emerald-500"
                >
                  <Play className="h-4 w-4 fill-current" />
                  New Manager Career
                </button>

                {hasAutoSave && (
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.click();
                      onContinueAutoSave();
                    }}
                    className="flex items-center gap-2 rounded-xl border border-amber-400/50 bg-amber-500/15 px-5 py-3.5 text-sm font-bold text-amber-200 transition-transform hover:scale-[1.02] hover:bg-amber-500/25"
                  >
                    <Upload className="h-4 w-4" />
                    Continue ({autoSaveSummary})
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.click();
                    onOpenPvp();
                  }}
                  className="flex items-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/15 px-5 py-3.5 text-sm font-bold text-sky-200 transition-transform hover:scale-[1.02] hover:bg-sky-500/25"
                >
                  <Swords className="h-4 w-4" />
                  Play vs Friend (1v1)
                </button>

                <button
                  type="button"
                  onClick={() => {
                    soundEngine.whistle(true);
                    setQuickPlay3D(true);
                  }}
                  className="flex items-center gap-2 rounded-xl border border-white/20 bg-[#121824]/90 px-5 py-3.5 text-sm font-bold text-white transition-transform hover:scale-[1.02] hover:border-emerald-400"
                >
                  <Gamepad2 className="h-4 w-4 text-emerald-400" />
                  Quick 3D Kick-Off
                </button>
              </div>

              {/* 3 Multi-Career Save Slots (Local + Cloud Synced) */}
              {saveSlots.length > 0 && (
                <div className="mt-6">
                  <div className="mb-2 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                    Career Save Slots ({activeSlotId.replace('_', ' ').toUpperCase()} selected)
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                    {saveSlots.map((slot) => (
                      <div
                        key={slot.slotId}
                        className={`rounded-xl border p-3 transition ${
                          slot.slotId === activeSlotId
                            ? 'border-emerald-400/60 bg-[#121824]/95'
                            : 'border-white/10 bg-[#0B0F17]/88'
                        }`}
                      >
                        <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400">
                          <span>{slot.label}</span>
                          {slot.exists && (
                            <span className={slot.source === 'cloud' ? 'text-sky-300' : 'text-emerald-300'}>
                              {slot.source === 'cloud' ? 'CLOUD' : 'SAVED'}
                            </span>
                          )}
                        </div>
                        {slot.exists ? (
                          <>
                            <div className="mt-1 truncate text-xs font-bold text-white">
                              {slot.clubName}
                            </div>
                            <div className="text-[10px] text-slate-400">
                              {slot.managerName} · S{slot.season} MD{slot.matchday}
                            </div>
                            <div className="mt-2 flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.click();
                                  onLoadSaveSlot?.(slot.slotId);
                                }}
                                className="flex-1 rounded-lg bg-emerald-600 py-1 text-[10px] font-bold text-white hover:bg-emerald-500"
                              >
                                Load
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundEngine.click();
                                  onDeleteSaveSlot?.(slot.slotId);
                                }}
                                className="rounded-lg bg-slate-800 px-2 py-1 text-slate-400 hover:bg-rose-950 hover:text-rose-300"
                                title="Delete Slot"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </>
                        ) : (
                          <>
                            <div className="mt-1 text-xs font-semibold text-slate-500">Empty Slot</div>
                            <button
                              type="button"
                              onClick={() => {
                                soundEngine.click();
                                onSelectNewSlot?.(slot.slotId);
                                setStep('setup');
                              }}
                              className="mt-2.5 w-full rounded-lg border border-white/15 bg-slate-900 py-1 text-[10px] font-bold text-slate-200 hover:border-emerald-400 hover:text-emerald-300"
                            >
                              Start New Here
                            </button>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Right Interactive Showcase Card + Matchday Derby Preview */}
            <div className="animate-hero-enter flex flex-col items-center gap-4 lg:col-span-5">
              <div className="animate-card-float w-full max-w-xs">
                {showcaseCard && <SpecialCardView card={showcaseCard} />}
              </div>

              {showcaseClub && showcaseRival && (
                <div className="w-full max-w-xs rounded-2xl border border-white/15 bg-[#121824]/92 p-3.5 shadow-xl">
                  <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                    <span>Featured 3D Matchday</span>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.click();
                        setShowcaseIdx((i) => (i + 1) % showcaseClubIds.length);
                      }}
                      className="rounded border border-white/10 bg-[#0B0F17] px-2 py-0.5 text-[10px] text-slate-300 hover:border-emerald-400 hover:text-white"
                    >
                      Swap Fixture
                    </button>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex flex-col items-center text-center">
                      <ClubCrestSvg crest={showcaseClub.crest} size={38} />
                      <span className="mt-1 font-display text-sm font-bold text-white">{showcaseClub.shortName}</span>
                      <span className="text-[10px] text-slate-400">{showcaseClub.tactics.formation}</span>
                    </div>
                    <div className="flex flex-col items-center gap-1">
                      <div className="flex items-center gap-2">
                        <ClubKitSvg kit={showcaseClub.kits.home} size={40} sponsorText={showcaseClub.shortName} />
                        <span className="font-display text-xs font-extrabold text-amber-400">VS</span>
                        <ClubKitSvg kit={showcaseRival.kits.away} size={40} sponsorText={showcaseRival.shortName} />
                      </div>
                      <span className="text-[10px] text-slate-400">{showcaseClub.stadium.name}</span>
                    </div>
                    <div className="flex flex-col items-center text-center">
                      <ClubCrestSvg crest={showcaseRival.crest} size={38} />
                      <span className="mt-1 font-display text-sm font-bold text-white">{showcaseRival.shortName}</span>
                      <span className="text-[10px] text-slate-400">{showcaseRival.tactics.formation}</span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>Enter Career Setup · Full-Screen Landscape 3D (Joystick / WASD + Pass/Shoot/Tackle) · R Rotate 90°</span>
            <span>Real-Time 1v1 Multiplayer & Cloud Sync</span>
          </div>
        </div>
      ) : (
        <div className="animate-tab-enter relative z-10 mx-auto max-w-6xl px-6 py-8">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h1 className="font-display text-4xl font-extrabold text-white">
                Create Manager Profile & Select Club
              </h1>
              <p className="text-sm text-slate-400">
                Choose your tactical identity and take charge in Division 1 or Division 2.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setStep('title')}
              className="rounded-lg border border-white/15 bg-[#121824] px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white"
            >
              Back
            </button>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Manager Details */}
            <div className="space-y-4 rounded-2xl border border-white/10 bg-[#121824]/95 p-5 lg:col-span-4">
              <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                <Sparkles className="h-5 w-5 text-emerald-400" />
                Manager Identity
              </div>

              <div>
                <label className="text-xs text-slate-400">Manager Name</label>
                <input
                  type="text"
                  value={managerName}
                  onChange={(e) => setManagerName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="text-xs text-slate-400">Nationality</label>
                <select
                  value={nationality}
                  onChange={(e) => setNationality(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-white/10 bg-[#0B0F17] px-3 py-2 text-sm text-white"
                >
                  {['England', 'Spain', 'Germany', 'France', 'Italy', 'Brazil', 'Argentina', 'Portugal', 'Netherlands', 'Nigeria', 'Japan', 'Norway'].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs text-slate-400">Tactical Philosophy</label>
                <div className="mt-1.5 space-y-2">
                  {PHILOSOPHIES.map((ph) => (
                    <button
                      key={ph.id}
                      type="button"
                      onClick={() => setPhilosophy(ph.id)}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        philosophy === ph.id
                          ? 'border-emerald-400 bg-emerald-500/15'
                          : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                      }`}
                    >
                      <div className="text-xs font-bold text-white">{ph.id}</div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{ph.desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Club Selection */}
            <div className="space-y-4 rounded-2xl border border-white/10 bg-[#121824]/95 p-5 lg:col-span-8">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 font-display text-xl font-bold text-white">
                  <Shield className="h-5 w-5 text-amber-400" />
                  Select Club ({divFilter === 1 ? 'Premier Division' : 'Championship Division 2'})
                </div>
                <div className="flex gap-1 rounded-lg bg-[#0B0F17] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setDivFilter(1);
                      setSelectedClubId('c_nlfc');
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      divFilter === 1 ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Division 1 (20)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDivFilter(2);
                      setSelectedClubId('c_lee');
                    }}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      divFilter === 2 ? 'bg-emerald-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    Division 2 (20)
                  </button>
                </div>
              </div>

              <div className="grid max-h-72 grid-cols-1 gap-2.5 overflow-y-auto pr-1 sm:grid-cols-2">
                {selectableClubs.map((c) => {
                  const selected = c.id === selectedClubId;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        soundEngine.click();
                        setSelectedClubId(c.id);
                      }}
                      className={`flex items-center justify-between rounded-xl border p-3 text-left transition-all ${
                        selected
                          ? 'border-emerald-400 bg-emerald-500/15'
                          : 'border-white/10 bg-[#0B0F17] hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <ClubCrestSvg crest={c.crest} size={36} />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-white">{c.name}</div>
                          <div className="text-[11px] text-slate-400">
                            Prestige {c.prestige} · {formatCurrency(c.transferBudget)}
                          </div>
                        </div>
                      </div>
                      <ClubKitSvg kit={c.kits.home} size={32} sponsorText={c.shortName} />
                    </button>
                  );
                })}
              </div>

              {/* Chosen Club Summary + Optional Crest/Kit/Stadium Customizer */}
              {chosenClub && (
                <div className="space-y-3 rounded-xl border border-emerald-500/30 bg-[#0B0F17] p-4">
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-center gap-4">
                      <ClubCrestSvg crest={chosenClub.crest} size={56} />
                      <ClubKitSvg kit={chosenClub.kits.home} size={56} sponsorText={chosenClub.shortName} />
                      <ClubKitSvg kit={chosenClub.kits.away} size={48} sponsorText={chosenClub.shortName} />
                      <div>
                        <div className="font-display text-2xl font-bold text-white">{chosenClub.name}</div>
                        <div className="text-xs text-slate-300">
                          {chosenClub.stadium.name} ({chosenClub.stadium.capacity.toLocaleString()} seats) ·{' '}
                          <span className="font-mono-num text-emerald-400">{formatCurrency(chosenClub.transferBudget)}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.click();
                          setCustomizeOpen((o) => !o);
                        }}
                        className="flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#121824] px-3.5 py-2.5 text-xs font-semibold text-sky-300 hover:border-sky-400"
                      >
                        <Palette className="h-3.5 w-3.5" />
                        {customizeOpen ? 'Hide Customizer' : 'Customize Crest & Kit'}
                      </button>
                      <button
                        type="button"
                        onClick={handleLaunchCareer}
                        className="rounded-xl bg-emerald-600 px-6 py-3 text-sm font-bold text-white transition-transform hover:scale-[1.02] hover:bg-emerald-500 whitespace-nowrap"
                      >
                        Sign Contract & Start →
                      </button>
                    </div>
                  </div>

                  {customizeOpen && (
                    <div className="grid grid-cols-1 gap-3 border-t border-white/10 pt-3 text-xs sm:grid-cols-3">
                      <div>
                        <label className="text-slate-400">Badge Shape</label>
                        <div className="mt-1 grid grid-cols-2 gap-1">
                          {(['shield', 'circle', 'laurel', 'diamond'] as const).map((sh) => (
                            <button
                              key={sh}
                              type="button"
                              onClick={() => setCustomCrestShape(sh)}
                              className={`rounded py-1 capitalize ${
                                chosenClub.crest.shape === sh ? 'bg-emerald-600 text-white' : 'bg-[#121824] text-slate-300'
                              }`}
                            >
                              {sh}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="text-slate-400">Home Kit Pattern</label>
                        <div className="mt-1 grid grid-cols-3 gap-1">
                          {(['solid', 'stripes', 'hoops', 'sash', 'half', 'chevron'] as const).map((pat) => (
                            <button
                              key={pat}
                              type="button"
                              onClick={() => setCustomPattern(pat)}
                              className={`rounded py-1 capitalize ${
                                chosenClub.kits.home.pattern === pat ? 'bg-sky-600 text-white' : 'bg-[#121824] text-slate-300'
                              }`}
                            >
                              {pat}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-slate-400">Primary</label>
                            <input
                              type="color"
                              value={chosenClub.kits.home.primary}
                              onChange={(e) => setCustomPrimary(e.target.value)}
                              className="mt-1 h-7 w-full cursor-pointer rounded bg-[#121824]"
                            />
                          </div>
                          <div>
                            <label className="text-slate-400">Secondary</label>
                            <input
                              type="color"
                              value={chosenClub.kits.home.secondary}
                              onChange={(e) => setCustomSecondary(e.target.value)}
                              className="mt-1 h-7 w-full cursor-pointer rounded bg-[#121824]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="text-slate-400">Arena Name</label>
                          <input
                            type="text"
                            maxLength={48}
                            placeholder={baseChosenClub?.stadium.name}
                            value={customStadiumName}
                            onChange={(e) => setCustomStadiumName(e.target.value)}
                            className="mt-1 w-full rounded border border-white/10 bg-[#121824] px-2 py-1 text-xs text-white"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
