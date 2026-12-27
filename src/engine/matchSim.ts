import {
  CareerState,
  Club,
  Fixture,
  HallOfFameSeason,
  MatchEvent,
  MatchStats,
  Player,
  Position,
  SpecialCard,
  StructuredTransferOffer,
} from '../types/game';
import {
  calculateTeamChemistry,
  getPositionFit,
  FORMATIONS,
  calculateOvr,
  estimateMarketValue,
} from '../utils/grading';
import {
  createSpecialCardFromPlayer,
  generateSinglePlayer,
  generateLeagueSchedule,
  generateSponsors,
  pickBestLineup,
} from '../utils/generators';

export interface SimMatchOutput {
  homeGoals: number;
  awayGoals: number;
  events: MatchEvent[];
  stats: MatchStats;
  playerRatings: Record<string, number>;
  goalScorerIds: string[];
  assistPlayerIds: string[];
  yellowIds: string[];
  redIds: string[];
  injuredIds: string[];
  motmId?: string;
  winnerClubId?: string;
}

export function getClubMatchStrength(
  club: Club,
  players: Record<string, Player>,
  isHome: boolean,
  isBigMatch: boolean,
  specialCards: SpecialCard[]
): number {
  const slots = FORMATIONS[club.tactics.formation];
  const starters = club.tactics.starterIds.map((id) => players[id]).filter(Boolean);
  if (starters.length === 0) return club.prestige;

  let total = 0;
  starters.forEach((p, idx) => {
    const slot = slots[idx];
    const fit = slot ? getPositionFit(p, slot.role).multiplier : 0.9;
    const staminaFactor = 0.72 + (p.fitness / 100) * 0.28;
    const moraleFactor = 0.92 + (p.morale / 100) * 0.12;
    let aceBoost = 0;
    if (isBigMatch) {
      const hasAce = specialCards.some(
        (c) => c.playerId === p.id && c.edition === 'Ace of Spades'
      );
      if (hasAce) aceBoost = 3;
    }
    total += (p.ovr + aceBoost) * fit * staminaFactor * moraleFactor;
  });

  const avgOvr = total / Math.max(1, starters.length);
  const { teamChemistry } = calculateTeamChemistry(club.tactics.formation, starters);
  const chemBonus = (teamChemistry - 65) * 0.08;
  const homeBonus = isHome ? 1.5 + (club.stadium.atmosphere / 100) * 2.4 : 0;
  const pitchBonus = isHome ? (club.stadium.upgrades.pitchQuality - 2) * 0.35 : 0;

  return avgOvr + chemBonus + homeBonus + pitchBonus;
}

export function simulateMatchQuick(
  fixture: Fixture,
  clubs: Record<string, Club>,
  players: Record<string, Player>,
  specialCards: SpecialCard[]
): SimMatchOutput {
  const home = clubs[fixture.homeClubId];
  const away = clubs[fixture.awayClubId];
  const isBigMatch =
    fixture.competition !== 'League1' && fixture.competition !== 'League2'
      ? true
      : Math.abs(home.prestige - away.prestige) <= 5 && home.prestige >= 82;

  const homeStr = getClubMatchStrength(home, players, true, isBigMatch, specialCards);
  const awayStr = getClubMatchStrength(away, players, false, isBigMatch, specialCards);

  const diff = homeStr - awayStr;
  const homeExpected = Math.max(0.45, Math.min(3.6, 1.35 + diff * 0.085));
  const awayExpected = Math.max(0.35, Math.min(3.4, 1.1 - diff * 0.075));

  const poisson = (lambda: number) => {
    const L = Math.exp(-lambda);
    let k = 0;
    let p = 1;
    do {
      k++;
      p *= Math.random();
    } while (p > L);
    return Math.min(7, k - 1);
  };

  let homeGoals = poisson(homeExpected);
  let awayGoals = poisson(awayExpected);

  if (fixture.isKnockout && homeGoals === awayGoals) {
    if (homeStr + (Math.random() - 0.5) * 8 >= awayStr) {
      homeGoals += 1;
    } else {
      awayGoals += 1;
    }
  }

  const homeStarters = home.tactics.starterIds.map((id) => players[id]).filter(Boolean);
  const awayStarters = away.tactics.starterIds.map((id) => players[id]).filter(Boolean);

  const pickScorer = (squad: Player[]) => {
    const weights = squad.map((p) => {
      if (p.position === 'ST') return 35;
      if (p.position === 'LW' || p.position === 'RW' || p.position === 'CAM') return 22;
      if (p.position === 'CM') return 10;
      if (p.position === 'CDM' || p.position === 'LB' || p.position === 'RB') return 4;
      if (p.position === 'CB') return 3;
      return 0.1;
    });
    const sum = weights.reduce((a, b) => a + b, 0);
    let r = Math.random() * sum;
    for (let i = 0; i < squad.length; i++) {
      r -= weights[i];
      if (r <= 0) return squad[i];
    }
    return squad[squad.length - 1];
  };

  const events: MatchEvent[] = [];
  const goalScorerIds: string[] = [];
  const assistPlayerIds: string[] = [];
  const yellowIds: string[] = [];
  const redIds: string[] = [];
  const injuredIds: string[] = [];

  for (let i = 0; i < homeGoals; i++) {
    const scorer = pickScorer(homeStarters);
    const assister = homeStarters.find((p) => p.id !== scorer?.id && p.position !== 'GK' && Math.random() > 0.35);
    const min = Math.floor(2 + Math.random() * 88);
    if (scorer) goalScorerIds.push(scorer.id);
    if (assister) assistPlayerIds.push(assister.id);
    events.push({
      minute: min,
      type: 'goal',
      teamId: home.id,
      playerId: scorer?.id,
      playerName: scorer?.name,
      secondaryPlayerName: assister?.name,
      text: `${min}' GOAL! ${scorer?.name || home.shortName} scores for ${home.name}${assister ? ` (assist: ${assister.name})` : ''}.`,
    });
  }

  for (let i = 0; i < awayGoals; i++) {
    const scorer = pickScorer(awayStarters);
    const assister = awayStarters.find((p) => p.id !== scorer?.id && p.position !== 'GK' && Math.random() > 0.35);
    const min = Math.floor(2 + Math.random() * 88);
    if (scorer) goalScorerIds.push(scorer.id);
    if (assister) assistPlayerIds.push(assister.id);
    events.push({
      minute: min,
      type: 'goal',
      teamId: away.id,
      playerId: scorer?.id,
      playerName: scorer?.name,
      secondaryPlayerName: assister?.name,
      text: `${min}' GOAL! ${scorer?.name || away.shortName} strikes for ${away.name}${assister ? ` (assist: ${assister.name})` : ''}.`,
    });
  }

  // Random cards
  [...homeStarters, ...awayStarters].forEach((p) => {
    if (Math.random() < 0.085) {
      yellowIds.push(p.id);
    }
    if (Math.random() < 0.006) {
      redIds.push(p.id);
    }
    if (Math.random() < 0.012) {
      injuredIds.push(p.id);
    }
  });

  events.sort((a, b) => a.minute - b.minute);

  const playerRatings: Record<string, number> = {};
  let bestId: string | undefined;
  let bestRating = 0;

  const assignRatings = (squad: Player[], gf: number, ga: number) => {
    squad.forEach((p) => {
      let r = 6.3 + (Math.random() - 0.35) * 1.1;
      const gCount = goalScorerIds.filter((id) => id === p.id).length;
      const aCount = assistPlayerIds.filter((id) => id === p.id).length;
      r += gCount * 1.15 + aCount * 0.65;
      if (ga === 0 && (p.position === 'GK' || p.position === 'CB')) r += 0.6;
      if (gf > ga) r += 0.35;
      if (yellowIds.includes(p.id)) r -= 0.3;
      if (redIds.includes(p.id)) r -= 1.4;
      const finalR = Math.max(4.0, Math.min(10.0, Number(r.toFixed(1))));
      playerRatings[p.id] = finalR;
      if (finalR > bestRating) {
        bestRating = finalR;
        bestId = p.id;
      }
    });
  };

  assignRatings(homeStarters, homeGoals, awayGoals);
  assignRatings(awayStarters, awayGoals, homeGoals);

  const homePoss = Math.max(30, Math.min(72, Math.round(50 + diff * 1.1)));
  const homeShots = Math.max(homeGoals + 2, Math.round(homeExpected * 5.2 + Math.random() * 4));
  const awayShots = Math.max(awayGoals + 2, Math.round(awayExpected * 5.2 + Math.random() * 4));

  return {
    homeGoals,
    awayGoals,
    events,
    stats: {
      homePossession: homePoss,
      homeShots,
      awayShots,
      homeShotsOnTarget: Math.max(homeGoals, Math.round(homeShots * 0.45)),
      awayShotsOnTarget: Math.max(awayGoals, Math.round(awayShots * 0.42)),
      homeXG: Number(homeExpected.toFixed(2)),
      awayXG: Number(awayExpected.toFixed(2)),
      homeFouls: Math.floor(6 + Math.random() * 9),
      awayFouls: Math.floor(6 + Math.random() * 9),
      homeCorners: Math.floor(2 + Math.random() * 7),
      awayCorners: Math.floor(2 + Math.random() * 7),
    },
    playerRatings,
    goalScorerIds,
    assistPlayerIds,
    yellowIds,
    redIds,
    injuredIds,
    motmId: bestId,
  };
}

export function sortLeagueTable(clubs: Club[]): Club[] {
  return [...clubs].sort((a, b) => {
    if (b.tableStats.points !== a.tableStats.points) {
      return b.tableStats.points - a.tableStats.points;
    }
    const gdA = a.tableStats.gf - a.tableStats.ga;
    const gdB = b.tableStats.gf - b.tableStats.ga;
    if (gdB !== gdA) return gdB - gdA;
    if (b.tableStats.gf !== a.tableStats.gf) return b.tableStats.gf - a.tableStats.gf;
    return a.name.localeCompare(b.name);
  });
}

export function applyFixtureResultToState(
  state: CareerState,
  fixture: Fixture,
  result: SimMatchOutput,
  wasHalftimeTrailing = false
): void {
  fixture.played = true;
  fixture.homeGoals = result.homeGoals;
  fixture.awayGoals = result.awayGoals;
  fixture.events = result.events;
  fixture.stats = result.stats;
  if (fixture.isKnockout) {
    fixture.winnerClubId =
      result.winnerClubId ||
      (result.homeGoals >= result.awayGoals ? fixture.homeClubId : fixture.awayClubId);
  }

  const home = state.clubs[fixture.homeClubId];
  const away = state.clubs[fixture.awayClubId];
  const isLeague = fixture.competition === 'League1' || fixture.competition === 'League2';

  if (isLeague && home && away) {
    home.tableStats.played += 1;
    away.tableStats.played += 1;
    home.tableStats.gf += result.homeGoals;
    home.tableStats.ga += result.awayGoals;
    away.tableStats.gf += result.awayGoals;
    away.tableStats.ga += result.homeGoals;

    if (result.homeGoals > result.awayGoals) {
      home.tableStats.won += 1;
      home.tableStats.points += 3;
      away.tableStats.lost += 1;
      home.tableStats.form = [...home.tableStats.form.slice(-4), 'W'];
      away.tableStats.form = [...away.tableStats.form.slice(-4), 'L'];
    } else if (result.homeGoals < result.awayGoals) {
      away.tableStats.won += 1;
      away.tableStats.points += 3;
      home.tableStats.lost += 1;
      home.tableStats.form = [...home.tableStats.form.slice(-4), 'L'];
      away.tableStats.form = [...away.tableStats.form.slice(-4), 'W'];
    } else {
      home.tableStats.drawn += 1;
      away.tableStats.drawn += 1;
      home.tableStats.points += 1;
      away.tableStats.points += 1;
      home.tableStats.form = [...home.tableStats.form.slice(-4), 'D'];
      away.tableStats.form = [...away.tableStats.form.slice(-4), 'D'];
    }
  }

  // Update player stats
  Object.entries(result.playerRatings).forEach(([pid, rating]) => {
    const p = state.players[pid];
    if (!p) return;
    p.stats.appearances += 1;
    p.stats.ratingsHistory.push(rating);
    const total = p.stats.ratingsHistory.reduce((a, b) => a + b, 0);
    p.stats.avgRating = Number((total / p.stats.ratingsHistory.length).toFixed(2));
    p.form = rating;

    const isHomeP = p.clubId === fixture.homeClubId;
    const ga = isHomeP ? result.awayGoals : result.homeGoals;
    if (ga === 0 && (p.position === 'GK' || p.position === 'CB')) {
      p.stats.cleanSheets += 1;
    }
    p.fitness = Math.max(45, p.fitness - Math.floor(8 + Math.random() * 10));
    p.xp += Math.round(rating * 5);
    if (p.xp >= p.xpToNext && p.ovr < (p.limitBroken ? p.potential + 5 : p.potential)) {
      p.xp -= p.xpToNext;
      p.xpToNext = Math.round(p.xpToNext * 1.15);
      // Level up primary stat
      if (p.position === 'GK') p.attributes.reflexes = Math.min(99, p.attributes.reflexes + 1);
      else if (p.position === 'ST') p.attributes.shooting = Math.min(99, p.attributes.shooting + 1);
      else if (p.position === 'CB') p.attributes.defending = Math.min(99, p.attributes.defending + 1);
      else p.attributes.passing = Math.min(99, p.attributes.passing + 1);
      p.ovr = calculateOvr(p.position, p.attributes);
      p.marketValue = estimateMarketValue(p.ovr, p.potential, p.age);
    }
  });

  result.goalScorerIds.forEach((pid) => {
    if (state.players[pid]) state.players[pid].stats.goals += 1;
  });
  result.assistPlayerIds.forEach((pid) => {
    if (state.players[pid]) state.players[pid].stats.assists += 1;
  });
  result.yellowIds.forEach((pid) => {
    if (state.players[pid]) state.players[pid].stats.yellowCards += 1;
  });
  result.redIds.forEach((pid) => {
    if (state.players[pid]) {
      state.players[pid].stats.redCards += 1;
      state.players[pid].suspendedMatches += 1;
    }
  });
  result.injuredIds.forEach((pid) => {
    const p = state.players[pid];
    if (p) {
      const medLevel = state.clubs[p.clubId]?.stadium.upgrades.medicalCenter || 2;
      p.injuredWeeks = Math.max(1, Math.floor(1 + Math.random() * (4 - medLevel * 0.4)));
      if (p.clubId === state.userClubId) {
        state.inbox.unshift({
          id: `inj_${pid}_${state.matchday}`,
          matchday: state.matchday,
          category: 'Medical',
          title: `Injury Report: ${p.name}`,
          body: `${p.name} suffered a knock in action and will be sidelined for ${p.injuredWeeks} week(s).`,
          read: false,
        });
      }
    }
  });

  if (result.motmId && state.players[result.motmId]) {
    state.players[result.motmId].stats.motmCount += 1;
  }

  // Check user match achievements, challenges, coins, and escrow triggers
  const isUserMatch =
    fixture.homeClubId === state.userClubId || fixture.awayClubId === state.userClubId;
  if (isUserMatch) {
    const userIsHome = fixture.homeClubId === state.userClubId;
    const userGoals = userIsHome ? result.homeGoals : result.awayGoals;
    const oppGoals = userIsHome ? result.awayGoals : result.homeGoals;
    const oppClub = userIsHome ? away : home;
    const userClub = state.clubs[state.userClubId];

    state.manager.careerGoalsFor += userGoals;

    if (userGoals > oppGoals) {
      state.manager.careerWins += 1;
      state.unbeatenStreak += 1;
      state.manager.boardConfidence = Math.min(100, state.manager.boardConfidence + 2);
      state.manager.fanSupport = Math.min(100, state.manager.fanSupport + 2);
      const coinBonus = fixture.competition === 'ContinentalCup' ? 120 : 60;
      state.manager.coins += coinBonus;
      state.manager.coinHistory.unshift({
        id: `coin_win_${state.season}_${state.matchday}_${fixture.id}`,
        dateLabel: `S${state.season} · MD${state.matchday}`,
        description: `Victory vs ${oppClub?.shortName || 'OPP'}`,
        amount: coinBonus,
      });

      unlockAchievement(state, 'ach_first_win', 1);
      if (oppClub && oppClub.prestige - userClub.prestige >= 8) {
        unlockAchievement(state, 'ach_giant_killer', 1);
      }
      if (wasHalftimeTrailing) {
        unlockAchievement(state, 'ach_comeback', 1);
      }
      updateChallengeProgress(state, 'ch_wins', 1);
    } else if (userGoals === oppGoals) {
      state.manager.careerDraws += 1;
      state.unbeatenStreak += 1;
      state.manager.coins += 20;
    } else {
      state.manager.careerLosses += 1;
      state.unbeatenStreak = 0;
      state.seasonLosses += 1;
      state.manager.boardConfidence = Math.max(15, state.manager.boardConfidence - 3);
      state.manager.fanSupport = Math.max(15, state.manager.fanSupport - 3);
    }

    if (oppGoals === 0) {
      const csAch = state.achievements.find((a) => a.id === 'ach_clean_sheet');
      if (csAch && !csAch.unlocked) {
        unlockAchievement(state, 'ach_clean_sheet', csAch.progress + 1);
      }
    }

    // Check hat-trick
    const userGoalCounts: Record<string, number> = {};
    result.goalScorerIds.forEach((pid) => {
      if (state.players[pid]?.clubId === state.userClubId) {
        userGoalCounts[pid] = (userGoalCounts[pid] || 0) + 1;
      }
    });
    if (Object.values(userGoalCounts).some((c) => c >= 3)) {
      unlockAchievement(state, 'ach_hat_trick', 1);
    }

    updateChallengeProgress(state, 'ch_goals', userGoals);

    // Matchday ticket income
    if (userIsHome) {
      const fillRate = 0.65 + (userClub.stadium.atmosphere / 100) * 0.35;
      const ticketRev = Math.round(
        userClub.stadium.capacity * fillRate * (34 + userClub.stadium.upgrades.vipHospitality * 8)
      );
      userClub.cash += ticketRev;
    }
  }
}

export function unlockAchievement(state: CareerState, achId: string, newProgress: number): boolean {
  const ach = state.achievements.find((a) => a.id === achId);
  if (!ach || ach.unlocked) return false;
  ach.progress = Math.min(ach.target, newProgress);
  if (ach.progress >= ach.target) {
    ach.unlocked = true;
    ach.unlockedDate = `S${state.season} · MD${state.matchday}`;
    state.manager.coins += ach.coinReward;
    state.manager.coinHistory.unshift({
      id: `coin_ach_${ach.id}`,
      dateLabel: ach.unlockedDate,
      description: `Achievement: ${ach.title}`,
      amount: ach.coinReward,
    });
    state.inbox.unshift({
      id: `msg_ach_${ach.id}_${state.matchday}`,
      matchday: state.matchday,
      category: 'Award',
      title: `Achievement Unlocked: ${ach.title}`,
      body: `${ach.description} (+${ach.coinReward} Manager Coins awarded)`,
      read: false,
    });
    return true;
  }
  return false;
}

export function updateChallengeProgress(state: CareerState, chId: string, delta: number): void {
  const ch = state.challenges.find((c) => c.id === chId);
  if (!ch || ch.claimed) return;
  ch.progress = Math.min(ch.target, ch.progress + delta);
}

export function advanceMatchdayWeek(state: CareerState): void {
  const userClub = state.clubs[state.userClubId];

  // 1. Simulate all remaining unplayed fixtures for current matchday (Div 1, Div 2, Cups)
  const currentFixtures = [
    ...state.fixtures.filter((f) => f.matchday === state.matchday && !f.played),
    ...state.cupFixtures.filter((f) => f.matchday === state.matchday && !f.played),
    ...state.continentalFixtures.filter((f) => f.matchday === state.matchday && !f.played),
  ];

  currentFixtures.forEach((fix) => {
    const res = simulateMatchQuick(fix, state.clubs, state.players, state.specialCards);
    applyFixtureResultToState(state, fix, res);
  });

  // 2. Advance Knockout Cup Rounds if round finished
  advanceKnockoutRounds(state);

  // 3. Weekly Finances: Wages, Sponsor Income, Escrow Installments & Goal/App Triggers
  const userPlayers = Object.values(state.players).filter((p) => p.clubId === userClub.id && !p.isYouthAcademy);
  const weeklyWages = userPlayers.reduce((sum, p) => sum + p.weeklyWage, 0);
  const sponsorIncome = state.activeSponsor?.weeklyBase || 0;
  const tvRights = userClub.division === 1 ? 850_000 : 280_000;

  userClub.cash += sponsorIncome + tvRights - weeklyWages;
  userClub.transferBudget = Math.max(0, userClub.transferBudget + Math.round((sponsorIncome + tvRights - weeklyWages) * 0.2));

  state.escrowLedger.forEach((item) => {
    if (item.type === 'Installment' && item.weeksRemaining > 0) {
      const pay = Math.min(item.remainingAmount, item.weeklyPayment);
      item.remainingAmount -= pay;
      item.weeksRemaining -= 1;
      if (item.direction === 'outgoing') userClub.cash -= pay;
      else userClub.cash += pay;
      if (item.weeksRemaining === 0) item.triggered = true;
    } else if (!item.triggered && (item.type === 'Goal Bonus' || item.type === 'Appearance Bonus')) {
      const p = state.players[item.playerId];
      if (p) {
        if (item.type === 'Goal Bonus' && p.stats.goals >= 10) {
          item.triggered = true;
          if (item.direction === 'outgoing') userClub.cash -= item.totalAmount;
          else userClub.cash += item.totalAmount;
        }
        if (item.type === 'Appearance Bonus' && p.stats.appearances >= 20) {
          item.triggered = true;
          if (item.direction === 'outgoing') userClub.cash -= item.totalAmount;
          else userClub.cash += item.totalAmount;
        }
      }
    }
  });

  // 4. Weekly Training Focus & Recovery
  const trainingLvl = userClub.stadium.upgrades.trainingGrounds;
  const medLvl = userClub.stadium.upgrades.medicalCenter;
  userPlayers.forEach((p) => {
    const recovery =
      state.trainingFocus === 'Fitness' ? 24 + medLvl * 2 : 14 + medLvl * 2;
    p.fitness = Math.min(100, p.fitness + recovery);
    if (p.injuredWeeks > 0) p.injuredWeeks -= 1;
    if (p.suspendedMatches > 0) p.suspendedMatches = Math.max(0, p.suspendedMatches - 1);

    // Young player attribute growth
    if (p.age <= 23 && Math.random() < 0.24 + trainingLvl * 0.05 && p.ovr < p.potential) {
      if (state.trainingFocus === 'Attacking') p.attributes.shooting = Math.min(99, p.attributes.shooting + 1);
      else if (state.trainingFocus === 'Defending') p.attributes.defending = Math.min(99, p.attributes.defending + 1);
      else if (state.trainingFocus === 'Fitness') p.attributes.pace = Math.min(99, p.attributes.pace + 1);
      else p.attributes.passing = Math.min(99, p.attributes.passing + 1);
      p.ovr = calculateOvr(p.position, p.attributes);
      p.marketValue = estimateMarketValue(p.ovr, p.potential, p.age);
    }
  });

  // Recover AI clubs too
  Object.values(state.players).forEach((p) => {
    if (p.clubId !== userClub.id) {
      p.fitness = Math.min(100, p.fitness + 18);
      if (p.injuredWeeks > 0) p.injuredWeeks -= 1;
      if (p.suspendedMatches > 0) p.suspendedMatches = Math.max(0, p.suspendedMatches - 1);
    }
  });

  // Ensure AI clubs always have valid healthy starters
  Object.values(state.clubs).forEach((c) => {
    if (c.id !== state.userClubId) {
      const cPlayers = Object.values(state.players).filter((p) => p.clubId === c.id);
      const best = pickBestLineup(cPlayers, c.tactics.formation);
      c.tactics.starterIds = best.starterIds;
      c.tactics.benchIds = best.benchIds;
    }
  });

  // 5. Team of the Week Card Award every 4 matchdays
  if (state.matchday % 4 === 0) {
    const topPerf = Object.values(state.players)
      .filter((p) => p.clubId === state.userClubId && !p.isYouthAcademy && p.stats.ratingsHistory.length > 0)
      .sort((a, b) => b.form - a.form)[0];
    if (topPerf) {
      const totw = createSpecialCardFromPlayer(
        topPerf,
        userClub,
        'TOTW',
        'Elite',
        2,
        `Matchday ${state.matchday} In-Form Selection`,
        state.matchday,
        state.season
      );
      state.specialCards.unshift(totw);
      state.inbox.unshift({
        id: `totw_${state.matchday}`,
        matchday: state.matchday,
        category: 'Award',
        title: `TOTW Card Unlocked: ${topPerf.name}`,
        body: `${topPerf.name} earned a Team of the Week special card (${totw.displayOvr} OVR) for outstanding recent form.`,
        read: false,
      });
    }
  }

  // 6. Transfer Window & AI Bid Generator
  const nextMD = state.matchday + 1;
  state.transferWindowOpen = (nextMD >= 1 && nextMD <= 5) || (nextMD >= 19 && nextMD <= 22);
  state.isDeadlineDay = nextMD === 5 || nextMD === 22;
  state.deadlineHoursLeft = state.isDeadlineDay ? 12 : 24;

  if (state.transferWindowOpen && Math.random() < 0.45 && userPlayers.length > 18) {
    const targetPlayer = userPlayers[Math.floor(Math.random() * Math.min(8, userPlayers.length))];
    const buyerClubs = Object.values(state.clubs).filter(
      (c) => c.id !== userClub.id && c.division === 1 && c.transferBudget > targetPlayer.marketValue
    );
    if (buyerClubs.length > 0 && targetPlayer) {
      const buyer = buyerClubs[Math.floor(Math.random() * buyerClubs.length)];
      const bidFee = Math.round((targetPlayer.marketValue * (0.95 + Math.random() * 0.25)) / 100000) * 100000;
      const offer: StructuredTransferOffer = {
        id: `offer_${state.matchday}_${targetPlayer.id}`,
        playerId: targetPlayer.id,
        fromClubId: buyer.id,
        toClubId: userClub.id,
        upfrontFee: Math.round(bidFee * 0.7),
        installmentTotal: Math.round(bidFee * 0.3),
        installmentMonths: 12,
        addOnGoalsAmount: 0,
        addOnGoalsTarget: 0,
        addOnAppsAmount: 0,
        addOnAppsTarget: 0,
        addOnTrophyAmount: 0,
        sellOnPercent: 10,
        status: 'pending',
        createdMatchday: nextMD,
        isDeadlineDay: state.isDeadlineDay,
      };
      state.incomingOffers.unshift(offer);
      state.inbox.unshift({
        id: `msg_bid_${offer.id}`,
        matchday: nextMD,
        category: 'Transfer',
        title: `Transfer Bid: ${buyer.name} want ${targetPlayer.name}`,
        body: `${buyer.name} submitted a structured bid worth ${(bidFee / 1_000_000).toFixed(1)}M (${Math.round(offer.upfrontFee / 1_000_000)}M upfront + 12m installments + 10% sell-on). Review in Transfers.`,
        read: false,
        actionOfferId: offer.id,
        isUrgent: state.isDeadlineDay,
      });
    }
  }

  // 7. Press Conference before big matches or after heavy defeat
  if (nextMD % 5 === 0) {
    const nextFix = state.fixtures.find(
      (f) => f.matchday === nextMD && (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
    );
    const rivalId = nextFix ? (nextFix.homeClubId === userClub.id ? nextFix.awayClubId : nextFix.homeClubId) : undefined;
    const rival = rivalId ? state.clubs[rivalId] : undefined;
    if (rival) {
      state.pendingPressConference = {
        id: `pc_md_${nextMD}`,
        context: `Pre-Match Press Conference · vs ${rival.name}`,
        question: `How will ${userClub.name} approach this crucial clash against ${rival.name} on Matchday ${nextMD}?`,
        options: [
          {
            label: 'We respect them, but we are playing to dominate and take all 3 points.',
            tone: 'Confident',
            moraleDelta: 4,
            boardDelta: 3,
            fanDelta: 4,
            responseHeadline: `${state.manager.name} backs squad to dominate ${rival.shortName}.`,
          },
          {
            label: 'Tactical discipline and patience will decide this contest.',
            tone: 'Calm',
            moraleDelta: 2,
            boardDelta: 4,
            fanDelta: 2,
            responseHeadline: `${state.manager.name} calls for tactical focus.`,
          },
          {
            label: 'We owe our fans a statement performance—expect relentless pressing.',
            tone: 'Fiery',
            moraleDelta: 5,
            boardDelta: 1,
            fanDelta: 6,
            responseHeadline: `${state.manager.name} promises high-intensity display.`,
          },
        ],
        answered: false,
      };
    }
  }

  // 8. Check Season End vs Next Matchday
  if (state.matchday >= 38) {
    concludeSeasonAndStartNext(state);
  } else {
    state.matchday = nextMD;
  }

  // Update card collector achievement
  unlockAchievement(state, 'ach_card_collector', state.specialCards.length);
  unlockAchievement(state, 'ach_stadium_mogul', userClub.stadium.atmosphere);
}

function advanceKnockoutRounds(state: CareerState) {
  const cupSchedule: Record<number, { nextMD: number; label: string; prefix: string }> = {
    4: { nextMD: 10, label: 'Cup Round of 16', prefix: 'cup_r16' },
    10: { nextMD: 16, label: 'Cup Quarter-Final', prefix: 'cup_qf' },
    16: { nextMD: 24, label: 'Cup Semi-Final', prefix: 'cup_sf' },
    24: { nextMD: 32, label: 'Domestic Cup Final', prefix: 'cup_fin' },
  };
  const cupCfg = cupSchedule[state.matchday];
  if (cupCfg) {
    const roundMatches = state.cupFixtures.filter((f) => f.matchday === state.matchday && f.played);
    const winners = roundMatches.map((f) => f.winnerClubId).filter(Boolean) as string[];
    for (let i = 0; i + 1 < winners.length; i += 2) {
      state.cupFixtures.push({
        id: `${cupCfg.prefix}_${i}`,
        competition: 'DomesticCup',
        roundLabel: cupCfg.label,
        matchday: cupCfg.nextMD,
        homeClubId: winners[i],
        awayClubId: winners[i + 1],
        played: false,
        isKnockout: true,
      });
    }
  }

  const contSchedule: Record<number, { nextMD: number; label: string; prefix: string }> = {
    6: { nextMD: 14, label: 'Champions Cup Quarter-Final', prefix: 'cont_qf' },
    14: { nextMD: 22, label: 'Champions Cup Semi-Final', prefix: 'cont_sf' },
    22: { nextMD: 34, label: 'Champions Cup Final', prefix: 'cont_fin' },
  };
  const contCfg = contSchedule[state.matchday];
  if (contCfg) {
    const roundMatches = state.continentalFixtures.filter((f) => f.matchday === state.matchday && f.played);
    const winners = roundMatches.map((f) => f.winnerClubId).filter(Boolean) as string[];
    for (let i = 0; i + 1 < winners.length; i += 2) {
      state.continentalFixtures.push({
        id: `${contCfg.prefix}_${i}`,
        competition: 'ContinentalCup',
        roundLabel: contCfg.label,
        matchday: contCfg.nextMD,
        homeClubId: winners[i],
        awayClubId: winners[i + 1],
        played: false,
        isKnockout: true,
      });
    }
  }
}

function concludeSeasonAndStartNext(state: CareerState) {
  const userClub = state.clubs[state.userClubId];
  const div1Table = sortLeagueTable(Object.values(state.clubs).filter((c) => c.division === 1));
  const div2Table = sortLeagueTable(Object.values(state.clubs).filter((c) => c.division === 2));

  const div1Champ = div1Table[0];
  const div2Champ = div2Table[0];
  const cupFinal = state.cupFixtures.find((f) => f.matchday === 32 && f.played);
  const contFinal = state.continentalFixtures.find((f) => f.matchday === 34 && f.played);
  const cupWinner = cupFinal?.winnerClubId ? state.clubs[cupFinal.winnerClubId] : div1Table[1];
  const contWinner = contFinal?.winnerClubId ? state.clubs[contFinal.winnerClubId] : div1Champ;

  const allSeniorPlayers = Object.values(state.players).filter((p) => !p.isYouthAcademy);
  const goldenBoot = [...allSeniorPlayers].sort((a, b) => b.stats.goals - a.stats.goals)[0];
  const goldenGlove = [...allSeniorPlayers]
    .filter((p) => p.position === 'GK')
    .sort((a, b) => b.stats.cleanSheets - a.stats.cleanSheets)[0];
  const ballonDor = [...allSeniorPlayers].sort(
    (a, b) => b.ovr + b.stats.avgRating * 3 + b.stats.goals * 0.4 - (a.ovr + a.stats.avgRating * 3 + a.stats.goals * 0.4)
  )[0];

  const userTable = userClub.division === 1 ? div1Table : div2Table;
  const userPos = userTable.findIndex((c) => c.id === userClub.id) + 1;

  state.hallOfFame.unshift({
    season: state.season,
    div1ChampionName: div1Champ?.name || 'Champion',
    div1ChampionId: div1Champ?.id || '',
    div2ChampionName: div2Champ?.name || 'Division 2 Champion',
    domesticCupWinnerName: cupWinner?.name || 'Cup Winner',
    continentalWinnerName: contWinner?.name || 'Continental Winner',
    goldenBootPlayer: goldenBoot?.name || 'N/A',
    goldenBootGoals: goldenBoot?.stats.goals || 0,
    goldenGlovePlayer: goldenGlove?.name || 'N/A',
    goldenGloveCS: goldenGlove?.stats.cleanSheets || 0,
    ballonDorPlayer: ballonDor?.name || 'N/A',
    userPosition: userPos,
    userDivision: userClub.division === 2 ? 2 : 1,
  });

  // Trophies & Treble Check
  let userSeasonTrophies = 0;
  if (div1Champ?.id === userClub.id) {
    state.manager.trophies.push({ name: 'Premier Division Title', season: state.season, clubName: userClub.name });
    userSeasonTrophies++;
  }
  if (div2Champ?.id === userClub.id) {
    state.manager.trophies.push({ name: 'Division 2 Championship', season: state.season, clubName: userClub.name });
  }
  if (cupWinner?.id === userClub.id) {
    state.manager.trophies.push({ name: 'Domestic Cup', season: state.season, clubName: userClub.name });
    userSeasonTrophies++;
  }
  if (contWinner?.id === userClub.id) {
    state.manager.trophies.push({ name: 'Continental Champions Cup', season: state.season, clubName: userClub.name });
    userSeasonTrophies++;
  }

  if (userSeasonTrophies >= 3) {
    unlockAchievement(state, 'ach_treble', 3);
  }
  if (state.seasonLosses === 0) {
    unlockAchievement(state, 'ach_invincibles', 1);
  }

  // Golden Boot & Golden Glove Special Cards
  if (goldenBoot) {
    const c = state.clubs[goldenBoot.clubId] || userClub;
    state.specialCards.unshift(
      createSpecialCardFromPlayer(goldenBoot, c, 'Golden Boot', 'Legendary', 4, `Season ${state.season} Top Scorer (${goldenBoot.stats.goals}G)`, 38, state.season)
    );
  }
  if (goldenGlove) {
    const c = state.clubs[goldenGlove.clubId] || userClub;
    state.specialCards.unshift(
      createSpecialCardFromPlayer(goldenGlove, c, 'Golden Glove', 'Legendary', 4, `Season ${state.season} Golden Glove (${goldenGlove.stats.cleanSheets}CS)`, 38, state.season)
    );
  }

  // Sponsor Bonus Payout
  if (state.activeSponsor) {
    const sp = state.activeSponsor;
    const totalUserGoals = userClub.tableStats.gf;
    const met =
      (sp.bonusCondition === 'title' && userPos === 1) ||
      (sp.bonusCondition === 'top4' && userClub.division === 1 && userPos <= 4) ||
      (sp.bonusCondition === 'promotion' && userClub.division === 2 && userPos <= 3) ||
      (sp.bonusCondition === 'goals60' && totalUserGoals >= 60);
    if (met) {
      userClub.cash += sp.bonusAmount;
      userClub.transferBudget += Math.round(sp.bonusAmount * 0.6);
    }
  }

  // Promotion & Relegation (Bottom 3 of Div 1 <-> Top 3 of Div 2)
  const relegated = div1Table.slice(-3);
  const promoted = div2Table.slice(0, 3);
  relegated.forEach((c) => (c.division = 2));
  promoted.forEach((c) => (c.division = 1));

  // Season reward coins & Ace Pack
  state.manager.coins += 400;
  state.manager.packs.gold += 1;
  state.manager.coinHistory.unshift({
    id: `coin_s_end_${state.season}`,
    dateLabel: `S${state.season} End`,
    description: `Season Completion Bonus (Pos #${userPos})`,
    amount: 400,
  });

  // Reset tables & age players for new season
  state.season += 1;
  state.matchday = 1;
  state.seasonLosses = 0;
  state.unbeatenStreak = 0;
  state.transferWindowOpen = true;

  Object.values(state.clubs).forEach((c) => {
    c.tableStats = { played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, points: 0, form: [] };
  });
  Object.values(state.players).forEach((p) => {
    p.age += 1;
    p.contractYears = Math.max(1, p.contractYears - 1);
    p.fitness = 100;
    p.stats = {
      appearances: 0,
      goals: 0,
      assists: 0,
      cleanSheets: 0,
      yellowCards: 0,
      redCards: 0,
      avgRating: 0,
      ratingsHistory: [],
      motmCount: 0,
    };
  });

  // Generate 2 new Youth Academy wonderkids for user club
  const youthLvl = userClub.stadium.upgrades.youthAcademy;
  for (let i = 0; i < 2; i++) {
    const positions: Position[] = ['CB', 'CM', 'CAM', 'LW', 'RW', 'ST'];
    const pos = positions[Math.floor(Math.random() * positions.length)];
    const yId = `y_${userClub.id}_s${state.season}_${i}`;
    const yPlayer = generateSinglePlayer(
      yId,
      userClub.id,
      pos,
      58 + youthLvl * 3,
      45 + state.season + i,
      Math.random,
      { isYouth: true }
    );
    yPlayer.scoutedFull = true;
    state.players[yId] = yPlayer;
  }

  // Rebuild new season schedules
  const div1Ids = Object.values(state.clubs).filter((c) => c.division === 1).map((c) => c.id);
  const div2Ids = Object.values(state.clubs).filter((c) => c.division === 2).map((c) => c.id);
  const contIds = Object.values(state.clubs).filter((c) => c.division === 0).map((c) => c.id);

  state.fixtures = [
    ...generateLeagueSchedule(div1Ids, 'League1', `s${state.season}_l1`),
    ...generateLeagueSchedule(div2Ids, 'League2', `s${state.season}_l2`),
  ];

  const cupPool = [...div1Ids, ...div2Ids.slice(0, 12)].sort(() => Math.random() - 0.5);
  state.cupFixtures = [];
  for (let i = 0; i < 16; i++) {
    state.cupFixtures.push({
      id: `s${state.season}_cup_r32_${i}`,
      competition: 'DomesticCup',
      roundLabel: 'Cup Round of 32',
      matchday: 4,
      homeClubId: cupPool[i * 2],
      awayClubId: cupPool[i * 2 + 1],
      played: false,
      isKnockout: true,
    });
  }

  const contPool = [...div1Ids.slice(0, 8), ...contIds].sort(() => Math.random() - 0.5);
  state.continentalFixtures = [];
  for (let i = 0; i < 8; i++) {
    state.continentalFixtures.push({
      id: `s${state.season}_cont_r16_${i}`,
      competition: 'ContinentalCup',
      roundLabel: 'Champions Cup R16',
      matchday: 6,
      homeClubId: contPool[i * 2],
      awayClubId: contPool[i * 2 + 1],
      played: false,
      isKnockout: true,
    });
  }

  state.availableSponsors = generateSponsors(userClub.prestige, userClub.division === 2 ? 2 : 1);

  state.inbox.unshift({
    id: `msg_new_season_${state.season}`,
    matchday: 1,
    category: 'Board',
    title: `Season ${state.season} Begins!`,
    body: `Last season summary: ${div1Champ.name} won Division 1, ${cupWinner.name} lifted the Domestic Cup. You received +400 Manager Coins & 1 Gold Pack. Summer Transfer Window is OPEN!`,
    read: false,
  });
}
