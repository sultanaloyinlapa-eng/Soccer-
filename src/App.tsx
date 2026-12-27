import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import { Award, X } from 'lucide-react';
import {
  CareerState,
  ClubCrest,
  ClubKit,
  ClubTactics,
  Fixture,
  FormationName,
  Mentality,
  NationalTeamState,
  NavTab,
  PackInventory,
  SpecialCard,
  SponsorDeal,
  StadiumLighting,
  StadiumUpgrades,
  StructuredTransferOffer,
  TrainingFocus,
  TurfPattern,
} from './types/game';
import { SaveSlotSummary, TitleScreen } from './components/TitleScreen';
import { Sidebar } from './components/Sidebar';
import { DashboardView } from './components/DashboardView';
import { SquadView } from './components/SquadView';
import { TacticsView } from './components/TacticsView';
import { MatchDayView } from './components/MatchDayView';
import { TransfersView } from './components/TransfersView';
import { LeagueCompetitionsView } from './components/LeagueCompetitionsView';
import { NationalTeamView } from './components/NationalTeamView';
import { TrophyRoomView } from './components/TrophyRoomView';
import { StadiumView } from './components/StadiumView';
import { FinancesView } from './components/FinancesView';
import { YouthAcademyView } from './components/YouthAcademyView';
import { CardCollectionView } from './components/CardCollectionView';
import { AchievementsView, CalendarView } from './components/AchievementsCalendarView';
import { PlayerModal, TokenAction } from './components/PlayerModal';
import { AuthModal } from './components/AuthModal';
import { PvpLobbyModal } from './components/PvpLobbyModal';
import { auth, testConnection } from './firebase/client';
import {
  deleteCareerFromFirestore,
  ensureUserProfile,
  listUserCareers,
  loadCareerFromFirestore,
  saveCareerToFirestore,
  subscribeCareerSync,
} from './firebase/careerSync';
import {
  advanceMatchdayWeek,
  applyFixtureResultToState,
  SimMatchOutput,
  unlockAchievement,
  updateChallengeProgress,
} from './engine/matchSim';
import { calculateOvr, estimateMarketValue, formatCurrency } from './utils/grading';
import { createSpecialCardFromPlayer, generateSinglePlayer } from './utils/generators';
import { soundEngine } from './utils/audio';

const AUTOSAVE_KEY = 'pitchline_autosave_v1';
const CAREER_ID_KEY = 'pitchline_active_career_id_v1';
const SLOT_IDS: ('slot_1' | 'slot_2' | 'slot_3')[] = ['slot_1', 'slot_2', 'slot_3'];
const slotStorageKey = (slotId: 'slot_1' | 'slot_2' | 'slot_3') => `pitchline_${slotId}`;

function readSaveSlots(cloudSummaries: { careerId: string; clubName: string; managerName: string; season: number; matchday: number }[] = []): SaveSlotSummary[] {
  return SLOT_IDS.map((slotId, i) => {
    const label = `Slot ${i + 1}`;
    try {
      const raw = localStorage.getItem(slotStorageKey(slotId)) || (slotId === 'slot_1' ? localStorage.getItem(AUTOSAVE_KEY) : null);
      if (raw) {
        const parsed = JSON.parse(raw) as CareerState;
        const c = parsed.clubs[parsed.userClubId];
        return {
          slotId,
          label,
          exists: true,
          clubName: c?.name || 'Saved Club',
          managerName: parsed.manager.name,
          season: parsed.season,
          matchday: parsed.matchday,
          source: 'local',
        };
      }
    } catch {
      // Ignore corrupt slot
    }
    const cloud = cloudSummaries.find((cs) => cs.careerId === slotId);
    if (cloud) {
      return {
        slotId,
        label,
        exists: true,
        clubName: cloud.clubName,
        managerName: cloud.managerName,
        season: cloud.season,
        matchday: cloud.matchday,
        source: 'cloud',
      };
    }
    return { slotId, label, exists: false };
  });
}

export default function App() {
  const [career, setCareer] = useState<CareerState | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [inspectPlayerId, setInspectPlayerId] = useState<string | null>(null);
  const [transferTargetId, setTransferTargetId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ title: string; subtitle: string } | null>(null);

  // Firebase Auth & Real-Time Firestore Sync State
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [inviteRoomCode, setInviteRoomCode] = useState<string | null>(() => {
    try {
      const code = new URLSearchParams(window.location.search).get('room');
      return code ? code.trim().toUpperCase() : null;
    } catch {
      return null;
    }
  });
  const [showPvpModal, setShowPvpModal] = useState<boolean>(() => Boolean(inviteRoomCode));
  const [cloudSyncing, setCloudSyncing] = useState(false);
  const [activeCareerId, setActiveCareerId] = useState<string>(() => {
    try {
      const saved = localStorage.getItem(CAREER_ID_KEY);
      if (saved === 'slot_1' || saved === 'slot_2' || saved === 'slot_3') return saved;
      return 'slot_1';
    } catch {
      return 'slot_1';
    }
  });
  const syncTimerRef = useRef<number | null>(null);
  const latestCareerRef = useRef<CareerState | null>(null);
  latestCareerRef.current = career;

  // Check 3 save slots + legacy autosave on boot
  const [autoSavePreview, setAutoSavePreview] = useState<{ exists: boolean; summary: string }>({
    exists: false,
    summary: '',
  });
  const [saveSlots, setSaveSlots] = useState<SaveSlotSummary[]>(() => readSaveSlots());

  useEffect(() => {
    testConnection();
    try {
      localStorage.setItem(CAREER_ID_KEY, activeCareerId);
    } catch {
      // Ignore storage error
    }
  }, [activeCareerId]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setFirebaseUser(u);
      if (u && u.emailVerified) {
        try {
          await ensureUserProfile(u, activeCareerId);
          const saves = await listUserCareers(u);
          setSaveSlots(readSaveSlots(saves));
          if (!latestCareerRef.current && saves.length > 0 && !localStorage.getItem(AUTOSAVE_KEY) && !localStorage.getItem(slotStorageKey('slot_1'))) {
            const loaded = await loadCareerFromFirestore(u, saves[0].careerId);
            if (loaded) {
              setActiveCareerId(saves[0].careerId);
              setCareer(loaded);
            }
          }
        } catch {
          // Handled inside careerSync / UI
        }
      }
    });
    return () => unsub();
  }, []);

  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !career) return;
    const unsub = subscribeCareerSync(firebaseUser, activeCareerId, () => {
      // Real-time listener keeps cloud document live across sessions
    });
    return () => unsub();
  }, [firebaseUser, firebaseUser?.emailVerified, activeCareerId, Boolean(career)]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY) || localStorage.getItem(slotStorageKey('slot_1'));
      if (raw) {
        const parsed = JSON.parse(raw) as CareerState;
        const c = parsed.clubs[parsed.userClubId];
        setAutoSavePreview({
          exists: true,
          summary: `${c?.name || 'Saved Club'} · S${parsed.season} MD${parsed.matchday}`,
        });
      }
      setSaveSlots(readSaveSlots());
    } catch {
      // Ignore corrupt storage
    }
  }, [career]);

  const syncNowToCloud = useCallback(
    async (stateToSave?: CareerState | null) => {
      const target = stateToSave ?? latestCareerRef.current;
      if (!firebaseUser || !firebaseUser.emailVerified || !target) return;
      setCloudSyncing(true);
      try {
        await saveCareerToFirestore(firebaseUser, activeCareerId, target);
      } catch {
        // Logged inside careerSync
      } finally {
        setCloudSyncing(false);
      }
    },
    [firebaseUser, activeCareerId]
  );

  // Auto-save locally into active slot + legacy mirror whenever career updates
  useEffect(() => {
    if (!career) return;
    soundEngine.muted = career.soundMuted;
    try {
      const json = JSON.stringify(career);
      localStorage.setItem(AUTOSAVE_KEY, json);
      if (activeCareerId === 'slot_1' || activeCareerId === 'slot_2' || activeCareerId === 'slot_3') {
        localStorage.setItem(slotStorageKey(activeCareerId), json);
      }
    } catch {
      // Ignore quota errors
    }

    if (firebaseUser && firebaseUser.emailVerified) {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = window.setTimeout(() => {
        syncNowToCloud(career);
      }, 2800);
    }

    return () => {
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [
    career?.season,
    career?.matchday,
    career?.userClubId,
    career?.manager.careerWins,
    career?.manager.careerDraws,
    career?.manager.careerLosses,
    career?.manager.coins,
    career?.specialCards.length,
    career?.transferRecords.length,
    firebaseUser?.uid,
    firebaseUser?.emailVerified,
  ]);

  // Global keyboard shortcut (M for Mute)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      if (e.key.toLowerCase() === 'm' && career) {
        setCareer((prev) => (prev ? { ...prev, soundMuted: !prev.soundMuted } : prev));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [career]);

  const showToast = (title: string, subtitle: string) => {
    setToast({ title, subtitle });
    setTimeout(() => {
      setToast((curr) => (curr?.title === title ? null : curr));
    }, 4500);
  };

  const handleLoadCloudCareer = async (cid: string) => {
    if (!firebaseUser) return;
    const loaded = await loadCareerFromFirestore(firebaseUser, cid);
    if (loaded) {
      setActiveCareerId(cid);
      setCareer(loaded);
      setActiveTab('dashboard');
      showToast('Cloud Career Loaded', `Resumed ${loaded.clubs[loaded.userClubId]?.name || 'Career'} (S${loaded.season} MD${loaded.matchday}).`);
    }
  };

  const mutateCareer = (fn: (draft: CareerState, prevSnapshot: CareerState) => void) => {
    setCareer((prev) => {
      if (!prev) return prev;
      const beforeUnlocked = new Set(prev.achievements.filter((a) => a.unlocked).map((a) => a.id));
      const draft: CareerState = JSON.parse(JSON.stringify(prev));
      fn(draft, prev);
      const newlyUnlocked = draft.achievements.find((a) => a.unlocked && !beforeUnlocked.has(a.id));
      if (newlyUnlocked) {
        soundEngine.coinChime();
        showToast(
          `Achievement Unlocked: ${newlyUnlocked.title}`,
          `${newlyUnlocked.description} (+${newlyUnlocked.coinReward} Coins)`
        );
      }
      return draft;
    });
  };

  if (!career) {
    const activeSlot: 'slot_1' | 'slot_2' | 'slot_3' =
      activeCareerId === 'slot_2' || activeCareerId === 'slot_3' ? activeCareerId : 'slot_1';
    return (
      <>
        <TitleScreen
          hasAutoSave={autoSavePreview.exists}
          autoSaveSummary={autoSavePreview.summary}
          saveSlots={saveSlots}
          activeSlotId={activeSlot}
          firebaseUser={firebaseUser}
          authModalOpen={showAuthModal}
          pvpModalOpen={showPvpModal}
          onOpenAuth={() => setShowAuthModal(true)}
          onOpenPvp={() => setShowPvpModal(true)}
          onContinueAutoSave={() => {
            try {
              const raw = localStorage.getItem(slotStorageKey(activeSlot)) || localStorage.getItem(AUTOSAVE_KEY);
              if (raw) setCareer(JSON.parse(raw) as CareerState);
            } catch {
              // Fallback ignored
            }
          }}
          onSelectNewSlot={(slotId) => {
            setActiveCareerId(slotId);
          }}
          onLoadSaveSlot={async (slotId) => {
            try {
              const raw = localStorage.getItem(slotStorageKey(slotId)) || (slotId === 'slot_1' ? localStorage.getItem(AUTOSAVE_KEY) : null);
              if (raw) {
                setActiveCareerId(slotId);
                setCareer(JSON.parse(raw) as CareerState);
                setActiveTab('dashboard');
                return;
              }
              if (firebaseUser && firebaseUser.emailVerified) {
                const loaded = await loadCareerFromFirestore(firebaseUser, slotId);
                if (loaded) {
                  setActiveCareerId(slotId);
                  setCareer(loaded);
                  setActiveTab('dashboard');
                }
              }
            } catch {
              // Ignore load errors
            }
          }}
          onDeleteSaveSlot={async (slotId) => {
            try {
              localStorage.removeItem(slotStorageKey(slotId));
              if (slotId === 'slot_1') localStorage.removeItem(AUTOSAVE_KEY);
              if (firebaseUser && firebaseUser.emailVerified) {
                await deleteCareerFromFirestore(firebaseUser, slotId).catch(() => {});
              }
              setSaveSlots(readSaveSlots());
              showToast('Save Slot Cleared', `${slotId.replace('_', ' ').toUpperCase()} is now empty.`);
            } catch {
              // Ignore delete error
            }
          }}
          onStartNewCareer={(fresh) => {
            const targetSlot = activeCareerId === 'slot_2' || activeCareerId === 'slot_3' ? activeCareerId : 'slot_1';
            setActiveCareerId(targetSlot);
            try {
              const json = JSON.stringify(fresh);
              localStorage.setItem(slotStorageKey(targetSlot), json);
              localStorage.setItem(AUTOSAVE_KEY, json);
            } catch {
              // Ignore storage quota
            }
            setCareer(fresh);
            setActiveTab('dashboard');
          }}
        />
        {showPvpModal && (
          <PvpLobbyModal
            user={firebaseUser}
            initialRoomCode={inviteRoomCode}
            onOpenAuth={() => setShowAuthModal(true)}
            onClose={() => {
              setShowPvpModal(false);
              setInviteRoomCode(null);
            }}
          />
        )}
        {showAuthModal && (
          <AuthModal
            user={firebaseUser}
            activeCareerId={activeCareerId}
            onClose={() => setShowAuthModal(false)}
            onLoadCloudCareer={handleLoadCloudCareer}
            onSaveCurrentToCloud={() => syncNowToCloud()}
          />
        )}
      </>
    );
  }

  const userClub = career.clubs[career.userClubId];

  // Handlers
  const handleUpdateTactics = (tactics: ClubTactics) => {
    mutateCareer((d) => {
      d.clubs[d.userClubId].tactics = tactics;
    });
  };

  const handleCompleteUserMatch = (
    fixture: Fixture,
    result: SimMatchOutput,
    wasHalftimeTrailing: boolean
  ) => {
    mutateCareer((d, prevSnap) => {
      // Save Golden Whistle backup BEFORE applying result using fresh prevSnap
      d.lastMatchGoldenWhistleBackup = JSON.stringify(prevSnap);
      const allLists = [d.fixtures, d.cupFixtures, d.continentalFixtures];
      for (const list of allLists) {
        const target = list.find((f) => f.id === fixture.id);
        if (target) {
          applyFixtureResultToState(d, target, result, wasHalftimeTrailing);
          break;
        }
      }
    });
  };

  const handleAdvanceWeek = () => {
    soundEngine.click();
    mutateCareer((d) => {
      advanceMatchdayWeek(d);
    });
  };

  const handleUseGoldenWhistle = () => {
    if (!career.lastMatchGoldenWhistleBackup || career.manager.goldenWhistles <= 0) return;
    soundEngine.whistle(true);
    const restored = JSON.parse(career.lastMatchGoldenWhistleBackup) as CareerState;
    restored.manager.goldenWhistles -= 1;
    restored.lastMatchGoldenWhistleBackup = undefined;
    setCareer(restored);
    showToast('Golden Whistle Activated', 'Match replayed! Adjust your tactics and kick off again.');
  };

  const handleCompleteTransfer = (
    offer: StructuredTransferOffer,
    contractYears: number,
    weeklyWage: number,
    signingBonus: number
  ): { success: boolean; message: string } => {
    const targetPlayer = career.players[offer.playerId];
    const seller = career.clubs[offer.toClubId];
    if (!targetPlayer || !seller) return { success: false, message: 'Player not found.' };

    const totalCostNow = offer.upfrontFee + signingBonus;
    if (totalCostNow > userClub.transferBudget) {
      return { success: false, message: 'Insufficient transfer budget for upfront fee + signing bonus.' };
    }

    const swapVal = offer.swapPlayerId ? career.players[offer.swapPlayerId]?.marketValue || 0 : 0;
    const totalPackage =
      offer.upfrontFee +
      offer.installmentTotal +
      offer.addOnGoalsAmount * 0.5 +
      offer.addOnAppsAmount * 0.6 +
      swapVal +
      (offer.sellOnPercent >= 15 ? targetPlayer.marketValue * 0.08 : 0);

    const requiredVal = offer.isLoan ? targetPlayer.marketValue * 0.06 : targetPlayer.marketValue * 0.92;
    if (totalPackage < requiredVal) {
      return {
        success: false,
        message: `${seller.name} rejected the bid. Increase upfront fee, installments, or add-ons closer to ${formatCurrency(requiredVal)}.`,
      };
    }

    mutateCareer((d) => {
      const uClub = d.clubs[d.userClubId];
      const sClub = d.clubs[offer.toClubId];
      const p = d.players[offer.playerId];

      uClub.transferBudget -= totalCostNow;
      uClub.cash -= totalCostNow;
      sClub.transferBudget += offer.upfrontFee;
      sClub.cash += offer.upfrontFee;

      if (offer.swapPlayerId && d.players[offer.swapPlayerId]) {
        const sp = d.players[offer.swapPlayerId];
        sp.clubId = sClub.id;
        uClub.tactics.starterIds = uClub.tactics.starterIds.filter((id) => id !== sp.id);
        uClub.tactics.benchIds = uClub.tactics.benchIds.filter((id) => id !== sp.id);
      }

      p.previousClubId = p.clubId;
      p.clubId = uClub.id;
      p.contractYears = contractYears;
      p.weeklyWage = weeklyWage;
      p.scoutedFull = true;
      p.boughtFor = offer.upfrontFee + offer.installmentTotal;
      p.isLoanedIn = offer.isLoan;

      // Refill starter slot if swap removed a starter, otherwise add to bench if room
      if (uClub.tactics.starterIds.length < 11) {
        uClub.tactics.starterIds.push(p.id);
      } else if (uClub.tactics.benchIds.length < 7) {
        uClub.tactics.benchIds.push(p.id);
      }

      // Escrow entries
      if (offer.installmentTotal > 0 && offer.installmentMonths > 0) {
        const weeks = Math.round((offer.installmentMonths / 12) * 38);
        d.escrowLedger.unshift({
          id: `esc_inst_${offer.id}`,
          description: `${offer.installmentMonths}-month structured installments`,
          playerId: p.id,
          playerName: p.name,
          counterpartyClubName: sClub.name,
          direction: 'outgoing',
          type: 'Installment',
          totalAmount: offer.installmentTotal,
          remainingAmount: offer.installmentTotal,
          weeklyPayment: Math.round(offer.installmentTotal / weeks),
          weeksRemaining: weeks,
          triggered: false,
        });
      }
      if (offer.addOnGoalsAmount > 0) {
        d.escrowLedger.unshift({
          id: `esc_goals_${offer.id}`,
          description: 'Performance clause (10 Goals)',
          playerId: p.id,
          playerName: p.name,
          counterpartyClubName: sClub.name,
          direction: 'outgoing',
          type: 'Goal Bonus',
          totalAmount: offer.addOnGoalsAmount,
          remainingAmount: offer.addOnGoalsAmount,
          weeklyPayment: 0,
          weeksRemaining: 0,
          conditionText: 'Triggers at 10 goals',
          triggered: false,
        });
      }
      if (offer.addOnAppsAmount > 0) {
        d.escrowLedger.unshift({
          id: `esc_apps_${offer.id}`,
          description: 'Appearance clause (20 Apps)',
          playerId: p.id,
          playerName: p.name,
          counterpartyClubName: sClub.name,
          direction: 'outgoing',
          type: 'Appearance Bonus',
          totalAmount: offer.addOnAppsAmount,
          remainingAmount: offer.addOnAppsAmount,
          weeklyPayment: 0,
          weeksRemaining: 0,
          conditionText: 'Triggers at 20 apps',
          triggered: false,
        });
      }

      const feeTotal = offer.upfrontFee + offer.installmentTotal;
      if (feeTotal >= 20_000_000) {
        d.transferRecords.unshift({
          id: `rec_${offer.id}`,
          season: d.season,
          playerName: p.name,
          fromClub: sClub.name,
          toClub: uClub.name,
          fee: feeTotal,
        });
        if (d.isDeadlineDay) {
          d.specialCards.unshift(
            createSpecialCardFromPlayer(
              p,
              uClub,
              'Marquee',
              'Elite',
              3,
              `Deadline Day Marquee Signing (${formatCurrency(feeTotal)})`,
              d.matchday,
              d.season
            )
          );
        }
      }

      if (d.isDeadlineDay) {
        unlockAchievement(d, 'ach_deadline_day', 1);
      }

      d.inbox.unshift({
        id: `tx_done_${offer.id}`,
        matchday: d.matchday,
        category: 'Transfer',
        title: `Signing Confirmed: ${p.name}`,
        body: `${p.name} joined ${uClub.name} from ${sClub.name} (${
          offer.isLoanToBuy && offer.buyOptionFee
            ? `Loan-to-Buy, €${Math.round(offer.buyOptionFee / 1_000_000)}M option`
            : offer.isLoan
            ? 'Season Loan'
            : formatCurrency(feeTotal)
        }).`,
        read: false,
      });
    });

    return { success: true, message: `${targetPlayer.name} signed successfully!` };
  };

  const handleRespondIncomingOffer = (offerId: string, accept: boolean) => {
    soundEngine.click();
    mutateCareer((d) => {
      const offer = d.incomingOffers.find((o) => o.id === offerId);
      if (!offer) return;
      offer.status = accept ? 'accepted' : 'rejected';
      if (!accept) return;

      const uClub = d.clubs[d.userClubId];
      const buyer = d.clubs[offer.fromClubId];
      const p = d.players[offer.playerId];
      if (!p || !buyer) return;

      uClub.transferBudget += offer.upfrontFee;
      uClub.cash += offer.upfrontFee;
      buyer.transferBudget = Math.max(0, buyer.transferBudget - offer.upfrontFee);

      if (offer.installmentTotal > 0) {
        const weeks = Math.round((offer.installmentMonths / 12) * 38) || 38;
        d.escrowLedger.unshift({
          id: `esc_in_${offer.id}`,
          description: `Incoming ${offer.installmentMonths}m installments`,
          playerId: p.id,
          playerName: p.name,
          counterpartyClubName: buyer.name,
          direction: 'incoming',
          type: 'Installment',
          totalAmount: offer.installmentTotal,
          remainingAmount: offer.installmentTotal,
          weeklyPayment: Math.round(offer.installmentTotal / weeks),
          weeksRemaining: weeks,
          triggered: false,
        });
      }

      const saleTotal = offer.upfrontFee + offer.installmentTotal;
      if (p.boughtFor && saleTotal >= p.boughtFor * 3) {
        unlockAchievement(d, 'ach_moneyball', 1);
      }

      p.previousClubId = uClub.id;
      p.clubId = buyer.id;
      uClub.tactics.starterIds = uClub.tactics.starterIds.filter((id) => id !== p.id);
      uClub.tactics.benchIds = uClub.tactics.benchIds.filter((id) => id !== p.id);

      // Refill starter slot if removed
      const replacement = Object.values(d.players).find(
        (cand) => cand.clubId === uClub.id && !cand.isYouthAcademy && !uClub.tactics.starterIds.includes(cand.id)
      );
      if (uClub.tactics.starterIds.length < 11 && replacement) {
        uClub.tactics.starterIds.push(replacement.id);
      }
    });
  };

  const handleApplyToken = (playerId: string, action: TokenAction) => {
    soundEngine.coinChime();
    mutateCareer((d) => {
      const p = d.players[playerId];
      const tokens = d.manager.tokens;
      if (!p) return;

      if (action.type === 'training') {
        const xpGain = action.tier === 'gold' ? 120 : action.tier === 'silver' ? 75 : 40;
        if (action.tier === 'bronze' && tokens.trainingBronze > 0) tokens.trainingBronze -= 1;
        else if (action.tier === 'silver' && tokens.trainingSilver > 0) tokens.trainingSilver -= 1;
        else if (action.tier === 'gold' && tokens.trainingGold > 0) tokens.trainingGold -= 1;
        else return;

        p.xp += xpGain;
        const cap = p.limitBroken ? p.potential + 5 : p.potential;
        while (p.xp >= p.xpToNext && p.ovr < cap) {
          p.xp -= p.xpToNext;
          p.xpToNext = Math.round(p.xpToNext * 1.15);
          p.attributes.passing = Math.min(99, p.attributes.passing + 1);
          p.attributes.dribbling = Math.min(99, p.attributes.dribbling + 1);
          p.ovr = calculateOvr(p.position, p.attributes);
        }
      } else if (action.type === 'attr') {
        if (tokens[action.key] <= 0) return;
        tokens[action.key] -= 1;
        if (action.stat === 'gk') {
          p.attributes.diving = Math.min(99, p.attributes.diving + 2);
          p.attributes.handling = Math.min(99, p.attributes.handling + 2);
          p.attributes.reflexes = Math.min(99, p.attributes.reflexes + 2);
        } else {
          p.attributes[action.stat] = Math.min(99, p.attributes[action.stat] + 2);
        }
        p.ovr = calculateOvr(p.position, p.attributes);
      } else if (action.type === 'position') {
        if (tokens.positionModifier <= 0) return;
        tokens.positionModifier -= 1;
        p.secondaryPosition = action.newPos;
      } else if (action.type === 'trait') {
        if (tokens.traitToken <= 0 || p.traits.includes(action.trait)) return;
        tokens.traitToken -= 1;
        p.traits.push(action.trait);
      } else if (action.type === 'limitBreak') {
        if (tokens.limitBreaker <= 0 || p.limitBroken) return;
        tokens.limitBreaker -= 1;
        p.limitBroken = true;
        p.potential = Math.min(99, p.potential + 5);
        p.attributes.pace = Math.min(99, p.attributes.pace + 2);
        p.attributes.shooting = Math.min(99, p.attributes.shooting + 2);
        p.attributes.passing = Math.min(99, p.attributes.passing + 2);
        p.ovr = calculateOvr(p.position, p.attributes);
      }

      p.marketValue = estimateMarketValue(p.ovr, p.potential, p.age);
      if (p.isYouthAcademy === false && p.boughtFor === undefined && p.ovr >= 85 && p.age <= 22) {
        unlockAchievement(d, 'ach_wonderkid', 1);
      }
      updateChallengeProgress(d, 'ch_train', 1);
    });
  };

  const handleOpenPack = (packType: keyof PackInventory, coinCost?: number): SpecialCard[] => {
    const created: SpecialCard[] = [];
    mutateCareer((d) => {
      if (coinCost !== undefined) {
        if (d.manager.coins < coinCost) return;
        d.manager.coins -= coinCost;
        d.manager.coinHistory.unshift({
          id: `coin_pack_${Date.now()}`,
          dateLabel: `S${d.season} · MD${d.matchday}`,
          description: `Opened ${packType} Pack`,
          amount: -coinCost,
        });
      } else {
        if (d.manager.packs[packType] <= 0) return;
        d.manager.packs[packType] -= 1;
      }

      const pool = Object.values(d.players).filter((p) => !p.isYouthAcademy);
      const count = packType === 'gold' ? 3 : packType === 'silver' ? 2 : 1;

      for (let i = 0; i < count; i++) {
        const sorted = [...pool].sort((a, b) => b.ovr - a.ovr);
        const sliceMax = packType === 'aceGuarantee' ? 25 : packType === 'gold' ? 80 : 250;
        const p = sorted[Math.floor(Math.random() * Math.min(sliceMax, sorted.length))];
        const club = d.clubs[p.clubId] || d.clubs[d.userClubId];

        const edition: SpecialCard['edition'] =
          packType === 'aceGuarantee'
            ? Math.random() > 0.4
              ? 'Ace of Spades'
              : 'Club Legend'
            : packType === 'gold'
            ? Math.random() > 0.5
              ? 'TOTW'
              : 'Derby Hero'
            : p.age <= 21
            ? 'Future Stars'
            : 'Flashback';

        const rarity: SpecialCard['rarity'] =
          edition === 'Ace of Spades' || edition === 'Club Legend'
            ? 'Legendary'
            : packType === 'gold'
            ? 'Elite'
            : packType === 'silver'
            ? 'Gold'
            : 'Silver';

        const card = createSpecialCardFromPlayer(
          p,
          club,
          edition,
          rarity,
          rarity === 'Legendary' ? 4 : rarity === 'Elite' ? 3 : 2,
          `Pack Pull · Season ${d.season}`,
          d.matchday,
          d.season
        );
        d.specialCards.unshift(card);
        created.push(card);
      }

      d.manager.tokens.trainingBronze += 1;
      unlockAchievement(d, 'ach_card_collector', d.specialCards.length);
    });
    return created;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0B0F17] text-slate-100 lg:flex-row">
      <Sidebar
        state={career}
        activeTab={activeTab}
        firebaseUser={firebaseUser}
        cloudSyncing={cloudSyncing}
        onOpenAuth={() => {
          soundEngine.click();
          setShowAuthModal(true);
        }}
        onOpenPvp={() => {
          soundEngine.click();
          setShowPvpModal(true);
        }}
        onSelectTab={(tab) => {
          soundEngine.click();
          setActiveTab(tab);
        }}
        onToggleMute={() => {
          mutateCareer((d) => {
            d.soundMuted = !d.soundMuted;
          });
        }}
      />

      <main className="min-w-0 flex-1 p-4 sm:p-6 lg:p-8">
        <div key={activeTab} className="mx-auto max-w-7xl animate-tab-enter">
          {activeTab === 'dashboard' && (
            <DashboardView
              state={career}
              onNavigate={(tab) => setActiveTab(tab)}
              onOpenPvp={() => setShowPvpModal(true)}
              onAnswerPressConference={(idx) => {
                soundEngine.click();
                mutateCareer((d) => {
                  const pc = d.pendingPressConference;
                  if (!pc || pc.answered) return;
                  const opt = pc.options[idx];
                  pc.answered = true;
                  d.manager.boardConfidence = Math.max(0, Math.min(100, d.manager.boardConfidence + opt.boardDelta));
                  d.manager.fanSupport = Math.max(0, Math.min(100, d.manager.fanSupport + opt.fanDelta));
                  Object.values(d.players)
                    .filter((p) => p.clubId === d.userClubId)
                    .forEach((p) => {
                      p.morale = Math.max(20, Math.min(100, p.morale + opt.moraleDelta));
                    });
                  d.inbox.unshift({
                    id: `pc_res_${Date.now()}`,
                    matchday: d.matchday,
                    category: 'Press',
                    title: opt.responseHeadline,
                    body: `Press reaction boosted Squad Morale (+${opt.moraleDelta}), Board Confidence (+${opt.boardDelta}), and Fan Support (+${opt.fanDelta}).`,
                    read: false,
                  });
                });
              }}
              onMarkInboxRead={(msgId) => {
                mutateCareer((d) => {
                  const m = d.inbox.find((x) => x.id === msgId);
                  if (m) m.read = true;
                });
              }}
              onTogglePinCard={(cardId) => {
                mutateCareer((d) => {
                  const pins = d.manager.pinnedCardIds;
                  if (pins.includes(cardId)) {
                    d.manager.pinnedCardIds = pins.filter((id) => id !== cardId);
                  } else if (pins.length < 3) {
                    d.manager.pinnedCardIds = [...pins, cardId];
                  }
                });
              }}
            />
          )}

          {activeTab === 'squad' && (
            <SquadView
              state={career}
              onInspectPlayer={(id) => setInspectPlayerId(id)}
              onDressingRoomTalk={(cliqueId, mode) => {
                mutateCareer((d) => {
                  const uClub = d.clubs[d.userClubId];
                  const members = Object.values(d.players).filter((p) => {
                    if (p.clubId !== uClub.id || p.isYouthAcademy) return false;
                    if (cliqueId === 'veterans') return p.age >= 29;
                    if (cliqueId === 'youth') return p.age <= 22;
                    if (cliqueId === 'domestic') return p.nationality.toLowerCase() === uClub.country.toLowerCase();
                    return p.nationality.toLowerCase() !== uClub.country.toLowerCase();
                  });
                  const moraleBoost = mode === 'dinner' ? 12 : mode === 'praise' ? 8 : 5;
                  members.forEach((p) => {
                    p.morale = Math.min(100, p.morale + moraleBoost);
                    if (mode === 'focus') p.fitness = Math.min(100, p.fitness + 4);
                  });
                  d.cliques = {
                    lastTalkMatchday: d.matchday,
                    boosts: { ...(d.cliques?.boosts || {}), [cliqueId]: moraleBoost },
                  };
                  if (mode === 'dinner') {
                    uClub.cash = Math.max(0, uClub.cash - 50_000);
                  }
                  showToast(
                    'Dressing Room Talk',
                    `${cliqueId.toUpperCase()} group responded well (+${moraleBoost} Morale${mode === 'focus' ? ', +4 Fitness' : ''}).`
                  );
                });
              }}
            />
          )}

          {activeTab === 'tactics' && (
            <TacticsView
              state={career}
              onUpdateTactics={handleUpdateTactics}
              onInspectPlayer={(id) => setInspectPlayerId(id)}
            />
          )}

          {activeTab === 'matchday' && (
            <MatchDayView
              state={career}
              onCompleteUserMatch={handleCompleteUserMatch}
              onAdvanceWeek={handleAdvanceWeek}
              onUseGoldenWhistle={handleUseGoldenWhistle}
              onUpdateUserTactics={(formation: FormationName, mentality: Mentality) => {
                mutateCareer((d) => {
                  d.clubs[d.userClubId].tactics.formation = formation;
                  d.clubs[d.userClubId].tactics.mentality = mentality;
                });
              }}
              onOpenPvp={() => setShowPvpModal(true)}
              onAnswerPressConference={(idx) => {
                soundEngine.click();
                mutateCareer((d) => {
                  const pc = d.pendingPressConference;
                  if (!pc || pc.answered) return;
                  const opt = pc.options[idx];
                  pc.answered = true;
                  d.manager.boardConfidence = Math.max(0, Math.min(100, d.manager.boardConfidence + opt.boardDelta));
                  d.manager.fanSupport = Math.max(0, Math.min(100, d.manager.fanSupport + opt.fanDelta));
                  Object.values(d.players)
                    .filter((p) => p.clubId === d.userClubId)
                    .forEach((p) => {
                      p.morale = Math.max(20, Math.min(100, p.morale + opt.moraleDelta));
                    });
                  d.inbox.unshift({
                    id: `pc_res_${Date.now()}`,
                    matchday: d.matchday,
                    category: 'Press',
                    title: opt.responseHeadline,
                    body: `Press briefing shaped dressing-room morale (+${opt.moraleDelta}), Board Confidence (+${opt.boardDelta}), and Fan Support (+${opt.fanDelta}).`,
                    read: false,
                  });
                });
                showToast('Press Briefing Complete', 'Squad morale and board confidence updated before kick-off.');
              }}
            />
          )}

          {activeTab === 'transfers' && (
            <TransfersView
              state={career}
              initialTargetPlayerId={transferTargetId}
              onClearInitialTarget={() => setTransferTargetId(null)}
              onInspectPlayer={(id) => setInspectPlayerId(id)}
              onCompleteTransfer={handleCompleteTransfer}
              onRespondIncomingOffer={handleRespondIncomingOffer}
              onAdvanceDeadlineHour={() => {
                soundEngine.click();
                mutateCareer((d) => {
                  d.deadlineHoursLeft = Math.max(1, d.deadlineHoursLeft - 3);
                  d.deadlineDayLog = [
                    `${d.deadlineHoursLeft}h left: Agents scrambling across Europe as clubs submit final paperwork.`,
                    ...(d.deadlineDayLog || []),
                  ].slice(0, 12);
                });
              }}
              onTriggerDeadlineOffer={() => {
                soundEngine.coinChime();
                mutateCareer((d) => {
                  const uClub = d.clubs[d.userClubId];
                  const squad = Object.values(d.players).filter((p) => p.clubId === uClub.id && !p.isYouthAcademy);
                  const target = squad.sort((a, b) => b.ovr - a.ovr)[Math.floor(Math.random() * Math.min(5, squad.length))];
                  const buyers = Object.values(d.clubs).filter((c) => c.id !== uClub.id && c.division === 1);
                  const buyer = buyers[Math.floor(Math.random() * buyers.length)];
                  if (!target || !buyer) return;
                  const premiumFee = Math.round(target.marketValue * (1.12 + Math.random() * 0.25));
                  d.incomingOffers.unshift({
                    id: `dl_bid_${Date.now()}`,
                    playerId: target.id,
                    fromClubId: buyer.id,
                    toClubId: uClub.id,
                    upfrontFee: Math.round(premiumFee * 0.8),
                    installmentTotal: Math.round(premiumFee * 0.2),
                    installmentMonths: 12,
                    addOnGoalsAmount: 0,
                    addOnGoalsTarget: 0,
                    addOnAppsAmount: 0,
                    addOnAppsTarget: 0,
                    addOnTrophyAmount: 0,
                    sellOnPercent: 10,
                    status: 'pending',
                    createdMatchday: d.matchday,
                    isDeadlineDay: true,
                  });
                  d.deadlineDayLog = [
                    `BREAKING: ${buyer.name} launched a panic ${formatCurrency(premiumFee)} bid for ${target.name}!`,
                    ...(d.deadlineDayLog || []),
                  ].slice(0, 12);
                });
                showToast('Deadline Day Drama!', 'A rival club just submitted a breaking panic bid!');
              }}
              onToggleShortlist={(pid) => {
                mutateCareer((d) => {
                  const list = d.shortlistIds || [];
                  d.shortlistIds = list.includes(pid)
                    ? list.filter((id) => id !== pid)
                    : [...list, pid];
                });
              }}
            />
          )}

          {activeTab === 'competitions' && (
            <LeagueCompetitionsView state={career} onInspectPlayer={(id) => setInspectPlayerId(id)} />
          )}

          {activeTab === 'national' && (
            <NationalTeamView
              state={career}
              onUpdateNationalTeam={(next: NationalTeamState, reward) => {
                mutateCareer((d) => {
                  d.nationalTeam = next.country ? next : undefined;
                  if (reward) {
                    d.manager.coins += reward.coins;
                    d.manager.coinHistory.unshift({
                      id: `wc_${Date.now()}`,
                      dateLabel: `S${d.season} · WC`,
                      description: reward.headline,
                      amount: reward.coins,
                    });
                    if (reward.trophyName) {
                      d.manager.trophies.push({
                        name: reward.trophyName,
                        season: d.season,
                        clubName: next.country,
                      });
                    }
                    d.inbox.unshift({
                      id: `wc_msg_${Date.now()}`,
                      matchday: d.matchday,
                      category: 'Tournament',
                      title: reward.trophyName ? 'WORLD CUP CHAMPIONS!' : 'International Victory',
                      body: reward.headline,
                      read: false,
                    });
                  }
                });
              }}
            />
          )}

          {activeTab === 'trophies' && (
            <TrophyRoomView
              state={career}
              onHostTestimonial={(playerId) => {
                mutateCareer((d) => {
                  const p = d.players[playerId];
                  const uClub = d.clubs[d.userClubId];
                  if (!p || !uClub) return;
                  if ((d.testimonialsRun || []).includes(playerId)) return;
                  d.testimonialsRun = [...(d.testimonialsRun || []), playerId];
                  d.manager.coins += 250;
                  d.manager.fanSupport = Math.min(100, d.manager.fanSupport + 10);
                  d.manager.coinHistory.unshift({
                    id: `test_${Date.now()}`,
                    dateLabel: `S${d.season} · MD${d.matchday}`,
                    description: `Testimonial Match: ${p.name}`,
                    amount: 250,
                  });
                  d.specialCards.unshift(
                    createSpecialCardFromPlayer(
                      p,
                      uClub,
                      'Club Legend',
                      'Legendary',
                      4,
                      `Club Legend Testimonial · Season ${d.season}`,
                      d.matchday,
                      d.season
                    )
                  );
                  showToast('Testimonial Complete!', `${p.name} honored with a Club Legend card & +250 Coins!`);
                });
              }}
            />
          )}

          {activeTab === 'stadium' && (
            <StadiumView
              state={career}
              onUpgradeStadium={(key: keyof StadiumUpgrades, cost: number) => {
                soundEngine.coinChime();
                mutateCareer((d) => {
                  const c = d.clubs[d.userClubId];
                  if (c.cash < cost) return;
                  c.cash -= cost;
                  c.stadium.upgrades[key] += 1;
                  if (key.includes('Stand')) c.stadium.capacity += 4000;
                  c.stadium.atmosphere = Math.min(100, c.stadium.atmosphere + 3);
                  unlockAchievement(d, 'ach_stadium_mogul', c.stadium.atmosphere);
                });
              }}
              onUpdateStadiumVisuals={(turf: TurfPattern, lighting: StadiumLighting, netColor: string) => {
                soundEngine.click();
                mutateCareer((d) => {
                  const s = d.clubs[d.userClubId].stadium;
                  s.turfPattern = turf;
                  s.lighting = lighting;
                  s.netColor = netColor;
                });
              }}
              onUpdateCrestAndKits={(crest: ClubCrest, kits: { home: ClubKit; away: ClubKit; third: ClubKit }) => {
                mutateCareer((d) => {
                  d.clubs[d.userClubId].crest = crest;
                  d.clubs[d.userClubId].kits = kits;
                });
              }}
              onUpdateStadiumName={(name: string) => {
                mutateCareer((d) => {
                  d.clubs[d.userClubId].stadium.name = name.slice(0, 48);
                });
              }}
            />
          )}

          {activeTab === 'finances' && (
            <FinancesView
              state={career}
              onSelectSponsor={(sponsor: SponsorDeal) => {
                soundEngine.click();
                mutateCareer((d) => {
                  d.activeSponsor = sponsor;
                });
              }}
              onBuyCoinReward={(itemId: string, cost: number) => {
                soundEngine.coinChime();
                mutateCareer((d) => {
                  if (d.manager.coins < cost) return;
                  d.manager.coins -= cost;
                  d.manager.coinHistory.unshift({
                    id: `coin_shop_${Date.now()}`,
                    dateLabel: `S${d.season} · MD${d.matchday}`,
                    description: `Shop Purchase: ${itemId}`,
                    amount: -cost,
                  });

                  if (itemId === 'scout_pass') d.manager.scoutingPasses += 2;
                  else if (itemId === 'golden_whistle') d.manager.goldenWhistles += 1;
                  else if (itemId === 'morale_camp') {
                    Object.values(d.players)
                      .filter((p) => p.clubId === d.userClubId)
                      .forEach((p) => {
                        p.morale = Math.min(100, p.morale + 12);
                        p.fitness = Math.min(100, p.fitness + 10);
                      });
                  } else if (itemId === 'extra_youth') {
                    for (let i = 0; i < 2; i++) {
                      const yId = `y_shop_${Date.now()}_${i}`;
                      const yp = generateSinglePlayer(
                        yId,
                        d.userClubId,
                        i === 0 ? 'CAM' : 'ST',
                        65,
                        50 + i,
                        Math.random,
                        { isYouth: true }
                      );
                      yp.growthTier = 'Wonderkid';
                      yp.potential = Math.max(86, yp.potential);
                      yp.scoutedFull = true;
                      d.players[yId] = yp;
                    }
                  } else if (itemId === 'turf_checkered') d.manager.unlockedCosmetics.push('Checkered');
                  else if (itemId === 'turf_circles') d.manager.unlockedCosmetics.push('Circles');
                  else if (itemId === 'weather_sunset') d.manager.unlockedCosmetics.push('Sunset');
                  else if (itemId === 'weather_rain') d.manager.unlockedCosmetics.push('Rain');
                  else if (itemId === 'kit_retro') d.manager.unlockedCosmetics.push('RetroKit');
                });
              }}
            />
          )}

          {activeTab === 'academy' && (
            <YouthAcademyView
              state={career}
              onSetTrainingFocus={(focus: TrainingFocus) => {
                soundEngine.click();
                mutateCareer((d) => {
                  d.trainingFocus = focus;
                });
              }}
              onPromoteYouth={(pid) => {
                soundEngine.coinChime();
                mutateCareer((d) => {
                  const p = d.players[pid];
                  if (p) {
                    p.isYouthAcademy = false;
                    if (d.clubs[d.userClubId].tactics.benchIds.length < 7) {
                      d.clubs[d.userClubId].tactics.benchIds.push(p.id);
                    }
                  }
                });
              }}
              onInspectPlayer={(id) => setInspectPlayerId(id)}
              onClaimChallenge={(chId) => {
                soundEngine.coinChime();
                mutateCareer((d) => {
                  const ch = d.challenges.find((c) => c.id === chId);
                  if (!ch || ch.claimed || ch.progress < ch.target) return;
                  ch.claimed = true;
                  d.manager.coins += ch.rewardCoins;
                  if (ch.rewardPack) d.manager.packs[ch.rewardPack] += 1;
                  d.manager.coinHistory.unshift({
                    id: `coin_ch_${ch.id}`,
                    dateLabel: `S${d.season} · MD${d.matchday}`,
                    description: `Challenge Reward: ${ch.title}`,
                    amount: ch.rewardCoins,
                  });
                });
              }}
              onRunScoutingMission={(regionId, cost) => {
                soundEngine.coinChime();
                const regionMeta: Record<
                  string,
                  { flag: string; nation: string; positions: ['LW' | 'CAM' | 'ST' | 'CM' | 'CB' | 'GK', 'LW' | 'CAM' | 'ST' | 'CM' | 'CB' | 'GK'] }
                > = {
                  south_america: { flag: '🇧🇷', nation: 'Brazil', positions: ['LW', 'CAM'] },
                  west_africa: { flag: '🇳🇬', nation: 'Nigeria', positions: ['ST', 'LW'] },
                  iberia: { flag: '🇪🇸', nation: 'Spain', positions: ['CM', 'CAM'] },
                  central_europe: { flag: '🇩🇪', nation: 'Germany', positions: ['CB', 'GK'] },
                  east_asia: { flag: '🇯🇵', nation: 'Japan', positions: ['CM', 'LW'] },
                };
                const cfg = regionMeta[regionId] || regionMeta.south_america;
                mutateCareer((d) => {
                  const c = d.clubs[d.userClubId];
                  if (c.cash < cost) return;
                  c.cash -= cost;
                  const baseOvr = 60 + c.stadium.upgrades.youthAcademy * 2;
                  for (let i = 0; i < 2; i++) {
                    const yId = `y_scout_${regionId}_${Date.now()}_${i}`;
                    const yp = generateSinglePlayer(
                      yId,
                      d.userClubId,
                      cfg.positions[i],
                      baseOvr,
                      70 + Math.floor(Math.random() * 25),
                      Math.random,
                      { isYouth: true }
                    );
                    yp.nationality = cfg.nation;
                    yp.flag = cfg.flag;
                    yp.growthTier = i === 0 ? 'Wonderkid' : 'Talented';
                    yp.potential = Math.max(82 + c.stadium.upgrades.youthAcademy, yp.potential);
                    yp.scoutedFull = true;
                    d.players[yId] = yp;
                  }
                });
                showToast('Scouting Report Ready', `2 new youth prospects from ${cfg.nation} joined your Academy!`);
              }}
            />
          )}

          {activeTab === 'cards' && (
            <CardCollectionView
              state={career}
              onTogglePinCard={(cardId) => {
                mutateCareer((d) => {
                  const pins = d.manager.pinnedCardIds;
                  if (pins.includes(cardId)) {
                    d.manager.pinnedCardIds = pins.filter((id) => id !== cardId);
                  } else if (pins.length < 3) {
                    d.manager.pinnedCardIds = [...pins, cardId];
                  }
                });
              }}
              onOpenPack={handleOpenPack}
            />
          )}

          {activeTab === 'achievements' && <AchievementsView state={career} />}

          {activeTab === 'calendar' && (
            <CalendarView
              state={career}
              onManualSaveSlot={(slot) => {
                soundEngine.click();
                localStorage.setItem(slot, JSON.stringify(career));
              }}
              onLoadSlot={(slot) => {
                soundEngine.click();
                const raw = localStorage.getItem(slot);
                if (raw) setCareer(JSON.parse(raw) as CareerState);
              }}
              onResetCareer={() => {
                soundEngine.click();
                setCareer(null);
              }}
            />
          )}
        </div>
      </main>

      {/* Player Inspection Modal */}
      {inspectPlayerId && career.players[inspectPlayerId] && (
        <PlayerModal
          player={career.players[inspectPlayerId]}
          state={career}
          onClose={() => setInspectPlayerId(null)}
          onApplyToken={handleApplyToken}
          onScoutPlayer={(pid) => {
            soundEngine.click();
            mutateCareer((d) => {
              if (d.manager.scoutingPasses <= 0) return;
              d.manager.scoutingPasses -= 1;
              if (d.players[pid]) d.players[pid].scoutedFull = true;
            });
          }}
          onStartNegotiation={(pid) => {
            setTransferTargetId(pid);
            setActiveTab('transfers');
          }}
          onPromoteYouth={(pid) => {
            soundEngine.coinChime();
            mutateCareer((d) => {
              const p = d.players[pid];
              if (p) {
                p.isYouthAcademy = false;
                if (d.clubs[d.userClubId].tactics.benchIds.length < 7) {
                  d.clubs[d.userClubId].tactics.benchIds.push(p.id);
                }
              }
            });
          }}
          onToggleShortlist={(pid) => {
            mutateCareer((d) => {
              const list = d.shortlistIds || [];
              d.shortlistIds = list.includes(pid)
                ? list.filter((id) => id !== pid)
                : [...list, pid];
            });
          }}
          onRenewContract={(pid, years, weeklyWage) => {
            const target = career.players[pid];
            if (!target) return { success: false, message: 'Player not found.' };
            const minDemand = Math.round(target.weeklyWage * (target.ovr >= 82 ? 1.08 : 0.96));
            if (weeklyWage < minDemand) {
              soundEngine.click();
              return {
                success: false,
                message: `${target.name}'s agent rejected €${Math.round(weeklyWage / 1000)}K/wk. Expects at least ${formatCurrency(minDemand)}/wk.`,
              };
            }
            soundEngine.coinChime();
            mutateCareer((d) => {
              const p = d.players[pid];
              if (!p) return;
              p.contractYears = years;
              p.weeklyWage = weeklyWage;
              p.morale = Math.min(100, p.morale + 10);
              d.inbox.unshift({
                id: `renew_${pid}_${Date.now()}`,
                matchday: d.matchday,
                category: 'Squad',
                title: `Contract Extended: ${p.name}`,
                body: `${p.name} signed a new ${years}-year contract worth ${formatCurrency(weeklyWage)}/wk.`,
                read: false,
              });
            });
            return {
              success: true,
              message: `Agreed! ${target.name} signed a ${years}-year renewal at ${formatCurrency(weeklyWage)}/wk.`,
            };
          }}
        />
      )}

      {/* Online 1v1 Friend Match Hub */}
      {showPvpModal && (
        <PvpLobbyModal
          user={firebaseUser}
          careerState={career}
          initialRoomCode={inviteRoomCode}
          onOpenAuth={() => setShowAuthModal(true)}
          onClose={() => {
            setShowPvpModal(false);
            setInviteRoomCode(null);
          }}
        />
      )}

      {/* Firebase Auth & Real-Time Cloud Sync Modal */}
      {showAuthModal && (
        <AuthModal
          user={firebaseUser}
          activeCareerId={activeCareerId}
          onClose={() => setShowAuthModal(false)}
          onLoadCloudCareer={handleLoadCloudCareer}
          onSaveCurrentToCloud={() => syncNowToCloud()}
        />
      )}

      {/* Achievement Unlock Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-3 rounded-2xl border border-amber-400/50 bg-[#121824] p-4 shadow-2xl">
          <Award className="h-6 w-6 shrink-0 text-amber-400" />
          <div className="min-w-0 flex-1">
            <div className="text-xs font-bold text-amber-300">{toast.title}</div>
            <div className="mt-0.5 text-xs text-slate-300">{toast.subtitle}</div>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-white"
            aria-label="Dismiss notification"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
}
