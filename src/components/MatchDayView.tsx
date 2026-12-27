import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  FastForward,
  Gamepad2,
  Pause,
  Play,
  RefreshCw,
  Shield,
  Sparkles,
  Swords,
  UserCheck,
  Zap,
} from 'lucide-react';
import {
  CareerState,
  Club,
  Fixture,
  FormationName,
  MatchEvent,
  MatchStats,
  Mentality,
  Player,
} from '../types/game';
import { FORMATIONS } from '../utils/grading';
import { ClubCrestSvg } from './ClubVisuals';
import { SimMatchOutput, simulateMatchQuick } from '../engine/matchSim';
import { Match3DEngine } from './Match3DEngine';
import { soundEngine } from '../utils/audio';

interface MatchDayViewProps {
  state: CareerState;
  onCompleteUserMatch: (
    fixture: Fixture,
    result: SimMatchOutput,
    wasHalftimeTrailing: boolean
  ) => void;
  onAdvanceWeek: () => void;
  onUseGoldenWhistle: () => void;
  onUpdateUserTactics: (formation: FormationName, mentality: Mentality) => void;
  onOpenPvp: () => void;
  onAnswerPressConference?: (optionIdx: number) => void;
}

interface SimBall {
  x: number; // 0..100
  y: number; // 0..100
  vx: number;
  vy: number;
  ownerTeam: 'home' | 'away';
  ownerIdx: number;
  trail: { x: number; y: number }[];
  shotArc?: { fromX: number; fromY: number; toX: number; toY: number; ttl: number; isGoal: boolean };
  passLine?: { fromX: number; fromY: number; toX: number; toY: number; ttl: number; color: string };
}

interface SimDot {
  id: string;
  name: string;
  num: number;
  team: 'home' | 'away';
  baseX: number;
  baseY: number;
  x: number;
  y: number;
  superSubActive: boolean;
}

export const MatchDayView: React.FC<MatchDayViewProps> = ({
  state,
  onCompleteUserMatch,
  onAdvanceWeek,
  onUseGoldenWhistle,
  onUpdateUserTactics,
  onOpenPvp,
  onAnswerPressConference,
}) => {
  const userClub = state.clubs[state.userClubId];

  // Find user's fixture for current matchday (check Continental, Domestic Cup, or League)
  const userFixture = useMemo(() => {
    const all = [...state.continentalFixtures, ...state.cupFixtures, ...state.fixtures];
    return all.find(
      (f) =>
        f.matchday === state.matchday &&
        (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    );
  }, [state.continentalFixtures, state.cupFixtures, state.fixtures, state.matchday, userClub.id]);

  const homeClub: Club | undefined = userFixture ? state.clubs[userFixture.homeClubId] : undefined;
  const awayClub: Club | undefined = userFixture ? state.clubs[userFixture.awayClubId] : undefined;
  const userIsHome = userFixture?.homeClubId === userClub.id;

  const [matchPhase, setMatchPhase] = useState<'pre' | 'live' | 'finished'>(
    userFixture?.played ? 'finished' : 'pre'
  );
  const [play3D, setPlay3D] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState<1 | 2 | 4>(1);
  const [minute, setMinute] = useState(userFixture?.played ? 90 : 0);
  const [homeScore, setHomeScore] = useState(userFixture?.homeGoals ?? 0);
  const [awayScore, setAwayScore] = useState(userFixture?.awayGoals ?? 0);
  const [events, setEvents] = useState<MatchEvent[]>(userFixture?.events ?? []);
  const [subsUsed, setSubsUsed] = useState(0);
  const [subOutSlot, setSubOutSlot] = useState<number | null>(null);
  const [liveStarterIds, setLiveStarterIds] = useState<string[]>(userClub.tactics.starterIds);
  const [liveBenchIds, setLiveBenchIds] = useState<string[]>(userClub.tactics.benchIds);
  const [superSubIds, setSuperSubIds] = useState<string[]>([]);
  const [clutchActive, setClutchActive] = useState(false);
  const [htPromptOpen, setHtPromptOpen] = useState(false);
  const [htTalkDone, setHtTalkDone] = useState(false);
  const [htBonusMode, setHtBonusMode] = useState<'none' | 'fire' | 'calm' | 'discipline'>('none');
  const [liveStats, setLiveStats] = useState<MatchStats>(
    userFixture?.stats ?? {
      homePossession: 50,
      homeShots: 0,
      awayShots: 0,
      homeShotsOnTarget: 0,
      awayShotsOnTarget: 0,
      homeXG: 0,
      awayXG: 0,
      homeFouls: 0,
      awayFouls: 0,
      homeCorners: 0,
      awayCorners: 0,
    }
  );
  const [ratings, setRatings] = useState<Record<string, number>>({});

  // Reset matchday UI when fixture changes (or Golden Whistle restores unplayed fixture)
  useEffect(() => {
    setPlay3D(false);
    setMatchPhase(userFixture?.played ? 'finished' : 'pre');
    setMinute(userFixture?.played ? 90 : 0);
    setHomeScore(userFixture?.homeGoals ?? 0);
    setAwayScore(userFixture?.awayGoals ?? 0);
    setEvents(userFixture?.events ?? []);
    if (userFixture?.stats) {
      setLiveStats(userFixture.stats);
    } else {
      setLiveStats({
        homePossession: 50,
        homeShots: 0,
        awayShots: 0,
        homeShotsOnTarget: 0,
        awayShotsOnTarget: 0,
        homeXG: 0,
        awayXG: 0,
        homeFouls: 0,
        awayFouls: 0,
        homeCorners: 0,
        awayCorners: 0,
      });
    }
    setSubsUsed(0);
    setSubOutSlot(null);
    setLiveStarterIds(userClub.tactics.starterIds);
    setLiveBenchIds(userClub.tactics.benchIds);
    setSuperSubIds([]);
    setClutchActive(false);
    setHtPromptOpen(false);
    setHtTalkDone(false);
    setHtBonusMode('none');
  }, [userFixture?.id, userFixture?.played]);

  // Keep pre-match lineup aligned with Tactics changes before kick-off
  useEffect(() => {
    if (matchPhase === 'pre') {
      setLiveStarterIds(userClub.tactics.starterIds);
      setLiveBenchIds(userClub.tactics.benchIds);
    }
  }, [matchPhase, userClub.tactics.starterIds, userClub.tactics.benchIds]);

  // Isolated 60fps Canvas & Simulation Refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const simRef = useRef<{
    minuteFloat: number;
    homeGoals: number;
    awayGoals: number;
    halftimeTrailing: boolean;
    homePossTicks: number;
    awayPossTicks: number;
    stats: MatchStats;
    events: MatchEvent[];
    goalScorers: string[];
    assists: string[];
    yellows: string[];
    reds: string[];
    injuries: string[];
    ratings: Record<string, number>;
    homeDots: SimDot[];
    awayDots: SimDot[];
    ball: SimBall;
    netRippleHome: number;
    netRippleAway: number;
    goalBannerTtl: number;
    goalBannerText: string;
    rainDrops: { x: number; y: number; len: number }[];
    lastEventSecond: number;
  } | null>(null);

  const initSimState = () => {
    if (!homeClub || !awayClub) return;
    const buildDots = (club: Club, team: 'home' | 'away', starterIds: string[]): SimDot[] => {
      const slots = FORMATIONS[club.tactics.formation];
      return slots.map((slot, idx) => {
        const p = state.players[starterIds[idx]];
        // Horizontal pitch: Home attacks Left->Right (x: 6..48), Away attacks Right->Left (x: 94..52)
        const pitchX = team === 'home' ? (100 - slot.y) * 0.52 : slot.y * 0.52 + 44;
        const pitchY = team === 'home' ? slot.x : 100 - slot.x;
        return {
          id: p?.id || `${team}_${idx}`,
          name: p?.name || `Player ${idx + 1}`,
          num: p?.jerseyNumber || idx + 1,
          team,
          baseX: Math.max(5, Math.min(95, pitchX)),
          baseY: Math.max(8, Math.min(92, pitchY)),
          x: pitchX,
          y: pitchY,
          superSubActive: false,
        };
      });
    };

    const hDots = buildDots(
      homeClub,
      'home',
      userIsHome ? liveStarterIds : homeClub.tactics.starterIds
    );
    const aDots = buildDots(
      awayClub,
      'away',
      !userIsHome ? liveStarterIds : awayClub.tactics.starterIds
    );

    const initialRatings: Record<string, number> = {};
    [...hDots, ...aDots].forEach((d) => {
      initialRatings[d.id] = 6.5;
    });

    const rainDrops = Array.from({ length: 65 }).map(() => ({
      x: Math.random() * 900,
      y: Math.random() * 540,
      len: 8 + Math.random() * 10,
    }));

    simRef.current = {
      minuteFloat: 0,
      homeGoals: 0,
      awayGoals: 0,
      halftimeTrailing: false,
      homePossTicks: 1,
      awayPossTicks: 1,
      stats: {
        homePossession: 50,
        homeShots: 0,
        awayShots: 0,
        homeShotsOnTarget: 0,
        awayShotsOnTarget: 0,
        homeXG: 0,
        awayXG: 0,
        homeFouls: 0,
        awayFouls: 0,
        homeCorners: 0,
        awayCorners: 0,
      },
      events: [],
      goalScorers: [],
      assists: [],
      yellows: [],
      reds: [],
      injuries: [],
      ratings: initialRatings,
      homeDots: hDots,
      awayDots: aDots,
      ball: {
        x: 50,
        y: 50,
        vx: 0,
        vy: 0,
        ownerTeam: 'home',
        ownerIdx: 6,
        trail: [],
      },
      netRippleHome: 0,
      netRippleAway: 0,
      goalBannerTtl: 0,
      goalBannerText: '',
      rainDrops,
      lastEventSecond: 0,
    };
    setRatings(initialRatings);
  };

  const handleStartLiveMatch = () => {
    initSimState();
    soundEngine.whistle(true);
    setMatchPhase('live');
    setPaused(false);
    setMinute(0);
    setHomeScore(0);
    setAwayScore(0);
    setEvents([]);
  };

  const handleInstantSim = () => {
    if (!userFixture) return;
    soundEngine.whistle(true);
    const result = simulateMatchQuick(
      userFixture,
      state.clubs,
      state.players,
      state.specialCards
    );
    setHomeScore(result.homeGoals);
    setAwayScore(result.awayGoals);
    setEvents(result.events);
    setLiveStats(result.stats);
    setRatings(result.playerRatings);
    setMinute(90);
    setMatchPhase('finished');
    onCompleteUserMatch(userFixture, result, false);
  };

  // Sync live substitution into simRef
  const handleMakeSub = (benchId: string) => {
    if (subOutSlot === null || subsUsed >= 5) return;
    const outId = liveStarterIds[subOutSlot];
    const inPlayer = state.players[benchId];
    if (!outId || !inPlayer) return;

    const nextStarters = [...liveStarterIds];
    nextStarters[subOutSlot] = benchId;
    const nextBench = liveBenchIds.filter((id) => id !== benchId);
    nextBench.push(outId);

    const isSuperSub =
      minute >= 60 &&
      (inPlayer.traits.includes('Super-Sub') ||
        inPlayer.traits.includes('Clutchness') ||
        state.specialCards.some((c) => c.playerId === inPlayer.id));

    if (isSuperSub) {
      setSuperSubIds((prev) => [...prev, inPlayer.id]);
    }

    if (simRef.current) {
      const dots = userIsHome ? simRef.current.homeDots : simRef.current.awayDots;
      const targetDot = dots[subOutSlot];
      if (targetDot) {
        targetDot.id = inPlayer.id;
        targetDot.name = inPlayer.name;
        targetDot.num = inPlayer.jerseyNumber;
        targetDot.superSubActive = isSuperSub;
        simRef.current.ratings[inPlayer.id] = isSuperSub ? 7.1 : 6.5;
      }
      simRef.current.events.unshift({
        minute: Math.max(1, Math.floor(minute)),
        type: 'sub',
        teamId: userClub.id,
        playerName: inPlayer.name,
        text: `${Math.floor(minute)}' SUB: ${inPlayer.name} replaces ${state.players[outId]?.name}${isSuperSub ? ' (⚡ Super-Sub Surge Active!)' : ''}.`,
      });
      setEvents([...simRef.current.events]);
    }

    soundEngine.click();
    setLiveStarterIds(nextStarters);
    setLiveBenchIds(nextBench);
    setSubsUsed((s) => s + 1);
    setSubOutSlot(null);
  };

  // 60FPS HTML5 Canvas Match Loop
  useEffect(() => {
    if (matchPhase !== 'live' || !homeClub || !awayClub || !userFixture) return;

    let rafId = 0;
    let lastTs = performance.now();

    const stepSimulation = (dt: number) => {
      const sim = simRef.current;
      if (!sim) return;

      if (!paused) {
        const minsPerSec = speed === 1 ? 1.5 : speed === 2 ? 3.2 : 6.8;
        const prevMin = Math.floor(sim.minuteFloat);
        sim.minuteFloat = Math.min(90, sim.minuteFloat + dt * minsPerSec);
        const curMin = Math.floor(sim.minuteFloat);

        // Halftime check & interactive dressing-room team talk
        if (prevMin < 45 && curMin >= 45) {
          const userGoals = userIsHome ? sim.homeGoals : sim.awayGoals;
          const oppGoals = userIsHome ? sim.awayGoals : sim.homeGoals;
          sim.halftimeTrailing = userGoals < oppGoals;
          if (!htTalkDone) {
            setHtTalkDone(true);
            setPaused(true);
            setHtPromptOpen(true);
          }
        }

        // Clutch minute 80+ check
        if (curMin >= 80) {
          const userGoals = userIsHome ? sim.homeGoals : sim.awayGoals;
          const oppGoals = userIsHome ? sim.awayGoals : sim.homeGoals;
          if (userGoals <= oppGoals && !clutchActive) {
            setClutchActive(true);
          }
        }

        // Move ball & players dynamically
        const ball = sim.ball;
        const attackingHome = ball.ownerTeam === 'home';
        const allHome = sim.homeDots;
        const allAway = sim.awayDots;

        if (ball.ownerTeam === 'home') sim.homePossTicks++;
        else sim.awayPossTicks++;

        // Update dot positions around dynamic tactical shape shifted by ball position
        const ballBiasX = (ball.x - 50) * 0.32;
        const updateTeamDots = (dots: SimDot[], isHomeTeam: boolean) => {
          dots.forEach((d, idx) => {
            if (idx === 0) {
              // GK tracks ball Y slightly
              const targetY = 50 + (ball.y - 50) * 0.25;
              d.x += (d.baseX - d.x) * dt * 3;
              d.y += (targetY - d.y) * dt * 3;
              return;
            }
            const attackPush =
              (isHomeTeam && attackingHome) || (!isHomeTeam && !attackingHome)
                ? isHomeTeam
                  ? 8
                  : -8
                : isHomeTeam
                ? -4
                : 4;
            const jitterX = Math.sin(sim.minuteFloat * 0.8 + idx * 1.7) * 3.5;
            const jitterY = Math.cos(sim.minuteFloat * 0.9 + idx * 2.1) * 4.0;
            const tx = Math.max(8, Math.min(92, d.baseX + ballBiasX + attackPush + jitterX));
            const ty = Math.max(8, Math.min(92, d.baseY + jitterY));
            d.x += (tx - d.x) * dt * 2.8;
            d.y += (ty - d.y) * dt * 2.8;
          });
        };
        updateTeamDots(allHome, true);
        updateTeamDots(allAway, false);

        // Move ball toward owner or animate pass/shot
        const ownerDots = ball.ownerTeam === 'home' ? allHome : allAway;
        const owner = ownerDots[ball.ownerIdx] || ownerDots[6];
        if (owner) {
          ball.x += (owner.x + (ball.ownerTeam === 'home' ? 1.4 : -1.4) - ball.x) * dt * 8;
          ball.y += (owner.y - ball.y) * dt * 8;
        }
        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 14) ball.trail.shift();

        if (ball.passLine) {
          ball.passLine.ttl -= dt;
          if (ball.passLine.ttl <= 0) ball.passLine = undefined;
        }
        if (ball.shotArc) {
          ball.shotArc.ttl -= dt;
          if (ball.shotArc.ttl <= 0) ball.shotArc = undefined;
        }
        if (sim.netRippleHome > 0) sim.netRippleHome = Math.max(0, sim.netRippleHome - dt);
        if (sim.netRippleAway > 0) sim.netRippleAway = Math.max(0, sim.netRippleAway - dt);
        if (sim.goalBannerTtl > 0) sim.goalBannerTtl = Math.max(0, sim.goalBannerTtl - dt);

        // Trigger football events every ~1.25 match minutes
        if (curMin > sim.lastEventSecond && curMin < 90) {
          sim.lastEventSecond = curMin;
          setMinute(curMin);

          const htUserBoost = htBonusMode === 'fire' ? 4 : htBonusMode === 'calm' ? 3 : htBonusMode === 'discipline' ? 3 : 0;
          const homeAdv =
            homeClub.prestige +
            (homeClub.stadium.atmosphere - 70) * 0.1 +
            (userIsHome && clutchActive ? 4 : 0) +
            (userIsHome ? htUserBoost : 0);
          const awayAdv =
            awayClub.prestige +
            (!userIsHome && clutchActive ? 4 : 0) +
            (!userIsHome ? htUserBoost : 0);
          const homeWeight = Math.max(0.32, Math.min(0.68, 0.5 + (homeAdv - awayAdv) * 0.012));

          const roll = Math.random();
          if (roll < 0.42) {
            // Crisp pass between teammates
            const nextTeam = Math.random() < homeWeight ? 'home' : 'away';
            const dots = nextTeam === 'home' ? allHome : allAway;
            const nextIdx = Math.floor(1 + Math.random() * 10);
            const targetDot = dots[nextIdx];
            if (targetDot) {
              ball.passLine = {
                fromX: ball.x,
                fromY: ball.y,
                toX: targetDot.x,
                toY: targetDot.y,
                ttl: 0.65,
                color: nextTeam === 'home' ? homeClub.kits.home.primary : awayClub.kits.away.primary,
              };
              ball.ownerTeam = nextTeam;
              ball.ownerIdx = nextIdx;
              if (Math.random() < 0.25) soundEngine.kick();
            }
          } else if (roll < 0.56) {
            // Shot attempt!
            const shooterTeam = Math.random() < homeWeight ? 'home' : 'away';
            const shooterClub = shooterTeam === 'home' ? homeClub : awayClub;
            const dots = shooterTeam === 'home' ? allHome : allAway;
            const shooterDot = dots[Math.floor(6 + Math.random() * 5)] || dots[9];
            const shooterPlayer = state.players[shooterDot.id];
            const goalX = shooterTeam === 'home' ? 97 : 3;
            const goalY = 44 + Math.random() * 12;

            const superBonus = shooterDot.superSubActive ? 0.08 : 0;
            const aceBonus = state.specialCards.some(
              (c) => c.playerId === shooterDot.id && c.edition === 'Ace of Spades'
            )
              ? 0.04
              : 0;
            const shotQuality = 0.14 + ((shooterPlayer?.attributes.shooting || 72) - 70) * 0.004 + superBonus + aceBonus;
            const isGoal = Math.random() < Math.max(0.08, Math.min(0.38, shotQuality));

            if (shooterTeam === 'home') {
              sim.stats.homeShots += 1;
              sim.stats.homeXG = Number((sim.stats.homeXG + shotQuality).toFixed(2));
            } else {
              sim.stats.awayShots += 1;
              sim.stats.awayXG = Number((sim.stats.awayXG + shotQuality).toFixed(2));
            }

            ball.shotArc = {
              fromX: shooterDot.x,
              fromY: shooterDot.y,
              toX: goalX,
              toY: isGoal ? goalY : goalY + (Math.random() > 0.5 ? 9 : -9),
              ttl: 0.9,
              isGoal,
            };
            soundEngine.kick();

            if (isGoal) {
              if (shooterTeam === 'home') {
                sim.homeGoals += 1;
                sim.stats.homeShotsOnTarget += 1;
                sim.netRippleAway = 1.6;
                setHomeScore(sim.homeGoals);
              } else {
                sim.awayGoals += 1;
                sim.stats.awayShotsOnTarget += 1;
                sim.netRippleHome = 1.6;
                setAwayScore(sim.awayGoals);
              }
              sim.goalScorers.push(shooterDot.id);
              sim.ratings[shooterDot.id] = Math.min(10, Number(((sim.ratings[shooterDot.id] || 6.5) + 1.1).toFixed(1)));
              const assisterDot = dots[Math.floor(4 + Math.random() * 5)];
              if (assisterDot && assisterDot.id !== shooterDot.id) {
                sim.assists.push(assisterDot.id);
                sim.ratings[assisterDot.id] = Math.min(10, Number(((sim.ratings[assisterDot.id] || 6.5) + 0.6).toFixed(1)));
              }
              sim.goalBannerTtl = 2.4;
              sim.goalBannerText = `GOAL! ${shooterDot.name} (${shooterClub.shortName})`;
              soundEngine.goalCheer();
              sim.events.unshift({
                minute: curMin,
                type: 'goal',
                teamId: shooterClub.id,
                playerId: shooterDot.id,
                playerName: shooterDot.name,
                text: `${curMin}' GOAL! ${shooterDot.name} fires into the corner for ${shooterClub.name}!`,
              });
              setEvents([...sim.events]);
              ball.x = 50;
              ball.y = 50;
            } else if (Math.random() < 0.55) {
              // Saved by Keeper
              if (shooterTeam === 'home') sim.stats.homeShotsOnTarget += 1;
              else sim.stats.awayShotsOnTarget += 1;
              const oppGK = (shooterTeam === 'home' ? allAway : allHome)[0];
              if (oppGK) {
                sim.ratings[oppGK.id] = Math.min(10, Number(((sim.ratings[oppGK.id] || 6.5) + 0.3).toFixed(1)));
              }
              sim.events.unshift({
                minute: curMin,
                type: 'save',
                teamId: shooterTeam === 'home' ? awayClub.id : homeClub.id,
                text: `${curMin}' Big save! ${oppGK?.name || 'Keeper'} denies ${shooterDot.name} from close range.`,
              });
              setEvents([...sim.events]);
            }
          } else if (roll < 0.62) {
            // Corner or Foul/Card
            const homeFoul = Math.random() > homeWeight;
            if (Math.random() < 0.5) {
              if (homeFoul) sim.stats.homeCorners += 1;
              else sim.stats.awayCorners += 1;
              sim.events.unshift({
                minute: curMin,
                type: 'corner',
                teamId: homeFoul ? homeClub.id : awayClub.id,
                text: `${curMin}' Corner kick won by ${homeFoul ? homeClub.shortName : awayClub.shortName}.`,
              });
            } else {
              if (homeFoul) sim.stats.homeFouls += 1;
              else sim.stats.awayFouls += 1;
              if (Math.random() < 0.28) {
                const foulDot = (homeFoul ? allHome : allAway)[Math.floor(1 + Math.random() * 6)];
                if (foulDot && !sim.yellows.includes(foulDot.id)) {
                  sim.yellows.push(foulDot.id);
                  sim.events.unshift({
                    minute: curMin,
                    type: 'yellow',
                    teamId: homeFoul ? homeClub.id : awayClub.id,
                    text: `${curMin}' Yellow Card shown to ${foulDot.name} for a tactical foul.`,
                  });
                }
              }
            }
            setEvents([...sim.events]);
          }

          const totalPoss = sim.homePossTicks + sim.awayPossTicks;
          sim.stats.homePossession = Math.round((sim.homePossTicks / totalPoss) * 100);
          setLiveStats({ ...sim.stats });
          setRatings({ ...sim.ratings });
        }

        // Full Time!
        if (sim.minuteFloat >= 90) {
          setMinute(90);
          setMatchPhase('finished');
          soundEngine.whistle(true);
          let motmId: string | undefined;
          let bestR = 0;
          Object.entries(sim.ratings).forEach(([pid, r]) => {
            if (r > bestR) {
              bestR = r;
              motmId = pid;
            }
          });
          onCompleteUserMatch(
            userFixture,
            {
              homeGoals: sim.homeGoals,
              awayGoals: sim.awayGoals,
              events: [...sim.events].reverse(),
              stats: sim.stats,
              playerRatings: sim.ratings,
              goalScorerIds: sim.goalScorers,
              assistPlayerIds: sim.assists,
              yellowIds: sim.yellows,
              redIds: sim.reds,
              injuredIds: sim.injuries,
              motmId,
            },
            sim.halftimeTrailing
          );
        }
      }
    };

    const drawCanvas = () => {
      const canvas = canvasRef.current;
      const sim = simRef.current;
      if (!canvas || !sim) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const W = canvas.width;
      const H = canvas.height;
      const stadium = homeClub.stadium;

      // 1. Turf Background & Upgraded Pattern
      const baseTurf = stadium.lighting === 'Sunset' ? '#164A29' : '#0E3B23';
      const altTurf = stadium.lighting === 'Sunset' ? '#1B5832' : '#12462A';
      ctx.fillStyle = baseTurf;
      ctx.fillRect(0, 0, W, H);

      if (stadium.turfPattern === 'Stripes') {
        ctx.fillStyle = altTurf;
        const stripeW = W / 12;
        for (let i = 0; i < 12; i += 2) {
          ctx.fillRect(i * stripeW, 0, stripeW, H);
        }
      } else if (stadium.turfPattern === 'Checkered') {
        ctx.fillStyle = altTurf;
        const cw = W / 12;
        const ch = H / 8;
        for (let x = 0; x < 12; x++) {
          for (let y = 0; y < 8; y++) {
            if ((x + y) % 2 === 0) ctx.fillRect(x * cw, y * ch, cw, ch);
          }
        }
      } else if (stadium.turfPattern === 'Circles') {
        ctx.strokeStyle = altTurf;
        ctx.lineWidth = 18;
        for (let r = 60; r < W; r += 65) {
          ctx.beginPath();
          ctx.arc(W / 2, H / 2, r, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // 2. Pitch Lines
      const pad = 28;
      const pw = W - pad * 2;
      const ph = H - pad * 2;
      ctx.strokeStyle = 'rgba(255,255,255,0.68)';
      ctx.lineWidth = 2;
      ctx.strokeRect(pad, pad, pw, ph);
      ctx.beginPath();
      ctx.moveTo(W / 2, pad);
      ctx.lineTo(W / 2, H - pad);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 58, 0, Math.PI * 2);
      ctx.stroke();

      // Penalty Boxes
      ctx.strokeRect(pad, H / 2 - 110, 95, 220);
      ctx.strokeRect(W - pad - 95, H / 2 - 110, 95, 220);
      ctx.strokeRect(pad, H / 2 - 52, 34, 104);
      ctx.strokeRect(W - pad - 34, H / 2 - 52, 34, 104);

      // 3. Goal Nets (with ripple animation on goal!)
      const drawNet = (isLeft: boolean, ripple: number) => {
        const netColor = stadium.netColor || '#FFFFFF';
        const gx = isLeft ? pad - 14 : W - pad;
        const gy = H / 2 - 38;
        const shake = ripple > 0 ? Math.sin(ripple * 28) * 4 : 0;
        ctx.fillStyle = 'rgba(255,255,255,0.1)';
        ctx.strokeStyle = netColor;
        ctx.lineWidth = 2.5;
        ctx.fillRect(gx + shake, gy, 14, 76);
        ctx.strokeRect(gx + shake, gy, 14, 76);
      };
      drawNet(true, sim.netRippleHome);
      drawNet(false, sim.netRippleAway);

      // 4. Passing Lane / Shot Trajectory Overlays
      const toPx = (nx: number, ny: number) => ({
        px: pad + (nx / 100) * pw,
        py: pad + (ny / 100) * ph,
      });

      if (sim.ball.passLine) {
        const p1 = toPx(sim.ball.passLine.fromX, sim.ball.passLine.fromY);
        const p2 = toPx(sim.ball.passLine.toX, sim.ball.passLine.toY);
        ctx.strokeStyle = sim.ball.passLine.color;
        ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.lineTo(p2.px, p2.py);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      if (sim.ball.shotArc) {
        const p1 = toPx(sim.ball.shotArc.fromX, sim.ball.shotArc.fromY);
        const p2 = toPx(sim.ball.shotArc.toX, sim.ball.shotArc.toY);
        ctx.strokeStyle = sim.ball.shotArc.isGoal ? '#F59E0B' : '#38BDF8';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(p1.px, p1.py);
        ctx.quadraticCurveTo((p1.px + p2.px) / 2, (p1.py + p2.py) / 2 - 28, p2.px, p2.py);
        ctx.stroke();
      }

      // Ball trail
      if (sim.ball.trail.length > 2) {
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        sim.ball.trail.forEach((pt, idx) => {
          const { px, py } = toPx(pt.x, pt.y);
          if (idx === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        });
        ctx.stroke();
      }

      // 5. Draw 22 Players
      const drawDots = (dots: SimDot[], fill: string, stroke: string) => {
        dots.forEach((d) => {
          const { px, py } = toPx(d.x, d.y);
          // Shadow
          ctx.fillStyle = 'rgba(0,0,0,0.4)';
          ctx.beginPath();
          ctx.ellipse(px, py + 9, 10, 4, 0, 0, Math.PI * 2);
          ctx.fill();

          // Super-sub glow ring
          if (d.superSubActive) {
            ctx.strokeStyle = '#F59E0B';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(px, py, 15, 0, Math.PI * 2);
            ctx.stroke();
          }

          // Circle
          ctx.fillStyle = fill;
          ctx.strokeStyle = stroke;
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(px, py, 11.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Jersey Number
          ctx.fillStyle = '#FFFFFF';
          ctx.font = 'bold 10px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(d.num), px, py + 0.5);
        });
      };

      drawDots(sim.homeDots, homeClub.kits.home.primary, homeClub.kits.home.secondary);
      drawDots(sim.awayDots, awayClub.kits.away.primary, awayClub.kits.away.secondary);

      // 6. Ball
      const bPos = toPx(sim.ball.x, sim.ball.y);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.arc(bPos.px + 2, bPos.py + 3, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(bPos.px, bPos.py, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // 7. Weather / Lighting Overlays
      if (stadium.lighting === 'Rain') {
        ctx.strokeStyle = 'rgba(148, 197, 255, 0.35)';
        ctx.lineWidth = 1.2;
        sim.rainDrops.forEach((r) => {
          r.y = (r.y + 8) % H;
          r.x = (r.x - 2 + W) % W;
          ctx.beginPath();
          ctx.moveTo(r.x, r.y);
          ctx.lineTo(r.x - 4, r.y + r.len);
          ctx.stroke();
        });
      } else if (stadium.lighting === 'Sunset') {
        const grad = ctx.createLinearGradient(0, 0, W, H);
        grad.addColorStop(0, 'rgba(245, 158, 11, 0.14)');
        grad.addColorStop(1, 'rgba(15, 23, 42, 0.12)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
      }

      // 8. Goal Banner inside Canvas
      if (sim.goalBannerTtl > 0) {
        ctx.fillStyle = 'rgba(11, 15, 23, 0.88)';
        ctx.fillRect(W / 2 - 220, 18, 440, 44);
        ctx.strokeStyle = '#F59E0B';
        ctx.lineWidth = 2;
        ctx.strokeRect(W / 2 - 220, 18, 440, 44);
        ctx.fillStyle = '#FBBF24';
        ctx.font = 'bold 20px Barlow Condensed, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(sim.goalBannerText, W / 2, 42);
      }
    };

    const tick = (now: number) => {
      const rawDt = (now - lastTs) / 1000;
      lastTs = now;
      const dt = Math.min(rawDt, 0.05);
      stepSimulation(dt);
      drawCanvas();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [matchPhase, paused, speed, homeClub, awayClub, userFixture, userIsHome, clutchActive, htTalkDone, htBonusMode]);

  if (!userFixture || !homeClub || !awayClub) {
    return (
      <div className="rounded-2xl border border-white/10 bg-[#121824] p-8 text-center">
        <h2 className="font-display text-2xl font-bold text-white">No Fixture Scheduled Today</h2>
        <p className="mt-2 text-sm text-slate-400">
          Advance to the next matchday to continue your campaign.
        </p>
        <button
          type="button"
          onClick={onAdvanceWeek}
          className="mt-4 rounded-lg bg-emerald-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
        >
          Advance Week
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Scoreboard Header */}
      <div className="flex flex-col justify-between gap-4 rounded-2xl border border-white/10 bg-[#121824] p-5 lg:flex-row lg:items-center">
        <div className="flex flex-1 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <ClubCrestSvg crest={homeClub.crest} size={52} />
            <div>
              <div className="font-display text-2xl font-bold text-white">{homeClub.name}</div>
              <div className="text-xs text-slate-400">
                Home · {homeClub.stadium.name} · {homeClub.stadium.lighting}
              </div>
            </div>
          </div>

          <div className="text-center">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              {userFixture.roundLabel}
            </div>
            <div className="font-display text-5xl font-extrabold tracking-tight text-white tabular-nums">
              {homeScore} <span className="text-slate-500">-</span> {awayScore}
            </div>
            <div className="font-mono-num text-xs font-bold text-amber-300">
              {matchPhase === 'pre'
                ? 'PRE-MATCH'
                : matchPhase === 'finished'
                ? 'FULL TIME'
                : paused
                ? `${minute}' · PAUSED`
                : `${minute}' · LIVE`}
            </div>
          </div>

          <div className="flex items-center gap-3 text-right">
            <div>
              <div className="font-display text-2xl font-bold text-white">{awayClub.name}</div>
              <div className="text-xs text-slate-400">Away · {awayClub.tactics.formation}</div>
            </div>
            <ClubCrestSvg crest={awayClub.crest} size={52} />
          </div>
        </div>

        {/* Match Controls */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-white/10 pt-3 lg:border-l lg:border-t-0 lg:pl-5 lg:pt-0">
          {matchPhase === 'pre' && (
            <>
              <button
                type="button"
                onClick={() => {
                  soundEngine.click();
                  setPlay3D(true);
                }}
                className="flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white shadow-lg shadow-emerald-900/40 hover:bg-emerald-500"
              >
                <Gamepad2 className="h-4 w-4" />
                Play 3D Match (Full Screen)
              </button>
              <button
                type="button"
                onClick={handleStartLiveMatch}
                className="flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-4 py-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
              >
                <Play className="h-4 w-4" />
                Watch 2D Pitch
              </button>
              <button
                type="button"
                onClick={handleInstantSim}
                className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0B0F17] px-3.5 py-2.5 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                <FastForward className="h-4 w-4" />
                Instant Sim
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.click();
                  onOpenPvp();
                }}
                className="flex items-center gap-2 rounded-lg border border-sky-400/45 bg-sky-500/15 px-3.5 py-2.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
              >
                <Swords className="h-4 w-4" />
                1v1 Friend
              </button>
            </>
          )}

          {matchPhase === 'live' && (
            <>
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700"
              >
                {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
                {paused ? 'Resume' : 'Pause'}
              </button>
              {([1, 2, 4] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => setSpeed(spd)}
                  className={`rounded-lg px-2.5 py-2 font-mono-num text-xs font-bold ${
                    speed === spd ? 'bg-emerald-600 text-white' : 'bg-[#0B0F17] text-slate-400'
                  }`}
                >
                  {spd}x
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  if (simRef.current) {
                    simRef.current.minuteFloat = 89.5;
                    setPaused(false);
                  }
                }}
                className="rounded-lg border border-white/15 bg-[#0B0F17] px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
              >
                Skip to FT
              </button>
            </>
          )}

          {matchPhase === 'finished' && (
            <>
              {state.manager.goldenWhistles > 0 && state.lastMatchGoldenWhistleBackup && (
                <button
                  type="button"
                  onClick={onUseGoldenWhistle}
                  className="flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/15 px-3.5 py-2.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Golden Whistle Replay ({state.manager.goldenWhistles})
                </button>
              )}
              <button
                type="button"
                onClick={onAdvanceWeek}
                className="rounded-lg bg-emerald-600 px-5 py-2.5 text-xs font-semibold text-white hover:bg-emerald-500"
              >
                Continue to Next Matchday →
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pre-Match Press Conference Briefing */}
      {matchPhase === 'pre' && state.pendingPressConference && !state.pendingPressConference.answered && onAnswerPressConference && (
        <div className="rounded-2xl border border-sky-500/35 bg-[#121824] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-sky-400">
              Pre-Match Press Conference · {state.pendingPressConference.context}
            </span>
          </div>
          <p className="mt-1.5 text-sm font-medium text-white">"{state.pendingPressConference.question}"</p>
          <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
            {state.pendingPressConference.options.map((opt, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => onAnswerPressConference(idx)}
                className="rounded-xl border border-white/10 bg-[#0B0F17] p-2.5 text-left text-xs transition-colors hover:border-emerald-400"
              >
                <div className="font-bold text-emerald-300">{opt.tone}</div>
                <div className="mt-0.5 text-slate-300">{opt.label}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Halftime Dressing Room Team Talk Modal */}
      {htPromptOpen && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-lg rounded-2xl border border-amber-400/40 bg-[#121824] p-6 shadow-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-amber-300">
              Half-Time · 45' Dressing Room
            </div>
            <h3 className="mt-1 font-display text-3xl font-extrabold text-white">
              Deliver Your Team Talk
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Score: {homeClub.shortName} {homeScore} - {awayScore} {awayClub.shortName}. Choose how to rally your players for the second half.
            </p>
            <div className="mt-4 space-y-2.5">
              {[
                { id: 'fire' as const, title: 'Fire Up the Squad', desc: 'Demand relentless aggression and second-half intensity (+Attacking Surge).' },
                { id: 'calm' as const, title: 'Calm & Composed', desc: 'Instruct players to trust the passing triangles and keep cool heads.' },
                { id: 'discipline' as const, title: 'Tighten Defensive Shape', desc: 'Lock down passing lanes and sharpen second-half pressing.' },
              ].map((talk) => (
                <button
                  key={talk.id}
                  type="button"
                  onClick={() => {
                    soundEngine.whistle(false);
                    setHtBonusMode(talk.id);
                    setHtPromptOpen(false);
                    setPaused(false);
                    if (simRef.current) {
                      simRef.current.events.unshift({
                        minute: 45,
                        type: 'chance',
                        teamId: userClub.id,
                        text: `45' Team Talk: ${talk.title} fired up ${userClub.shortName} for the second half!`,
                      });
                      setEvents([...simRef.current.events]);
                    }
                  }}
                  className="w-full rounded-xl border border-white/15 bg-[#0B0F17] p-3.5 text-left transition-colors hover:border-emerald-400 hover:bg-emerald-500/10"
                >
                  <div className="text-sm font-bold text-white">{talk.title}</div>
                  <div className="mt-0.5 text-xs text-slate-400">{talk.desc}</div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Super-Sub / Clutch Status */}
      {(superSubIds.length > 0 || clutchActive) && (
        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          {clutchActive && (
            <span className="flex items-center gap-1.5 font-semibold">
              <Zap className="h-4 w-4 text-amber-400" />
              Final 10 Minutes Clutch Surge Active (+10% Intensity)
            </span>
          )}
          {superSubIds.length > 0 && (
            <span className="flex items-center gap-1.5 font-semibold">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Super-Sub Surge Active ({superSubIds.length} player{superSubIds.length > 1 ? 's' : ''})
            </span>
          )}
        </div>
      )}

      {/* Main Match Canvas + Commentary / Stats */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 2D Canvas Pitch */}
        <div className="xl:col-span-8">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#0B0F17] shadow-2xl">
            <canvas
              ref={canvasRef}
              width={860}
              height={520}
              className="block h-auto w-full"
            />
          </div>

          {/* Live Tactical Adjustments & Substitutions */}
          <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                <Shield className="h-3.5 w-3.5 text-emerald-400" />
                Live Mentality & Formation
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <select
                  value={userClub.tactics.formation}
                  onChange={(e) =>
                    onUpdateUserTactics(e.target.value as FormationName, userClub.tactics.mentality)
                  }
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
                >
                  {(['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2'] as FormationName[]).map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
                <select
                  value={userClub.tactics.mentality}
                  onChange={(e) =>
                    onUpdateUserTactics(userClub.tactics.formation, e.target.value as Mentality)
                  }
                  className="rounded-lg border border-white/10 bg-[#0B0F17] px-2.5 py-2 text-xs text-white"
                >
                  <option value="Defensive">Defensive</option>
                  <option value="Balanced">Balanced</option>
                  <option value="Attacking">Attacking</option>
                  <option value="All-Out Attack">All-Out Attack</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
              <div className="flex items-center justify-between text-xs font-semibold uppercase tracking-wider text-slate-400">
                <span className="flex items-center gap-1.5">
                  <UserCheck className="h-3.5 w-3.5 text-sky-400" />
                  Live Substitutions ({subsUsed}/5)
                </span>
                {subOutSlot !== null && (
                  <span className="text-[11px] text-amber-300">Select bench player</span>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {subOutSlot === null
                  ? liveStarterIds.map((pid, idx) => {
                      const p = state.players[pid];
                      if (!p) return null;
                      return (
                        <button
                          key={pid}
                          type="button"
                          disabled={subsUsed >= 5 || matchPhase !== 'live'}
                          onClick={() => setSubOutSlot(idx)}
                          className="rounded border border-white/10 bg-[#0B0F17] px-2 py-1 text-[11px] text-slate-200 hover:border-emerald-400 disabled:opacity-45"
                        >
                          {p.name.split(' ').slice(-1)[0]} ({ratings[pid]?.toFixed(1) || '6.5'})
                        </button>
                      );
                    })
                  : liveBenchIds.map((pid) => {
                      const p: Player | undefined = state.players[pid];
                      if (!p) return null;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => handleMakeSub(pid)}
                          className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/25"
                        >
                          IN: {p.name.split(' ').slice(-1)[0]} ({p.position} · {p.ovr})
                        </button>
                      );
                    })}
                {subOutSlot !== null && (
                  <button
                    type="button"
                    onClick={() => setSubOutSlot(null)}
                    className="rounded bg-slate-800 px-2 py-1 text-[11px] text-slate-300"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Live Match Stats & Commentary Feed */}
        <div className="space-y-4 xl:col-span-4">
          {/* Stats Card */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-4 space-y-2.5">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Match Telemetry
            </div>
            {[
              { label: 'Possession %', h: `${liveStats.homePossession}%`, a: `${100 - liveStats.homePossession}%` },
              { label: 'Expected Goals (xG)', h: liveStats.homeXG.toFixed(2), a: liveStats.awayXG.toFixed(2) },
              { label: 'Shots (On Target)', h: `${liveStats.homeShots} (${liveStats.homeShotsOnTarget})`, a: `${liveStats.awayShots} (${liveStats.awayShotsOnTarget})` },
              { label: 'Corners', h: liveStats.homeCorners, a: liveStats.awayCorners },
              { label: 'Fouls', h: liveStats.homeFouls, a: liveStats.awayFouls },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between border-b border-white/5 pb-2 text-xs last:border-0 last:pb-0">
                <span className="font-mono-num font-bold text-white">{row.h}</span>
                <span className="text-slate-400">{row.label}</span>
                <span className="font-mono-num font-bold text-white">{row.a}</span>
              </div>
            ))}
          </div>

          {/* Commentary Ticker */}
          <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Live Match Commentary
            </div>
            <div className="mt-3 h-72 space-y-2 overflow-y-auto pr-1">
              {events.length === 0 ? (
                <div className="text-xs text-slate-500">
                  Teams are lined up in the tunnel. Press Kick Off to begin the 2D live simulation.
                </div>
              ) : (
                events.map((ev, i) => (
                  <div
                    key={i}
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      ev.type === 'goal'
                        ? 'border-amber-400/50 bg-amber-500/15 font-semibold text-amber-100'
                        : ev.type === 'yellow' || ev.type === 'red'
                        ? 'border-rose-500/30 bg-rose-500/10 text-rose-200'
                        : ev.type === 'sub'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                        : 'border-white/5 bg-[#0B0F17] text-slate-300'
                    }`}
                  >
                    {ev.text}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Playable 3D Match Overlay */}
      {play3D && userFixture && (
        <Match3DEngine
          state={state}
          fixture={userFixture}
          onFinishMatch={(result, wasHalftimeTrailing) => {
            setHomeScore(result.homeGoals);
            setAwayScore(result.awayGoals);
            setEvents(result.events);
            setLiveStats(result.stats);
            setRatings(result.playerRatings);
            setMinute(90);
            setMatchPhase('finished');
            onCompleteUserMatch(userFixture, result, wasHalftimeTrailing);
          }}
          onExit={() => setPlay3D(false)}
        />
      )}
    </div>
  );
};
