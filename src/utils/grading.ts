import {
  FormationName,
  Player,
  PlayerAttributes,
  PlayerLetterGrade,
  PlayerTrait,
  Position,
} from '../types/game';

export interface FormationSlot {
  index: number;
  role: Position;
  label: string;
  x: number; // 0-100 left to right (for vertical pitch: left-to-right width)
  y: number; // 0-100 top to bottom (for vertical pitch: 90 = GK, 15 = ST)
}

export const FORMATIONS: Record<FormationName, FormationSlot[]> = {
  '4-3-3': [
    { index: 0, role: 'GK', label: 'GK', x: 50, y: 90 },
    { index: 1, role: 'LB', label: 'LB', x: 16, y: 72 },
    { index: 2, role: 'CB', label: 'LCB', x: 38, y: 75 },
    { index: 3, role: 'CB', label: 'RCB', x: 62, y: 75 },
    { index: 4, role: 'RB', label: 'RB', x: 84, y: 72 },
    { index: 5, role: 'CDM', label: 'CDM', x: 50, y: 56 },
    { index: 6, role: 'CM', label: 'LCM', x: 30, y: 46 },
    { index: 7, role: 'CM', label: 'RCM', x: 70, y: 46 },
    { index: 8, role: 'LW', label: 'LW', x: 18, y: 24 },
    { index: 9, role: 'ST', label: 'ST', x: 50, y: 18 },
    { index: 10, role: 'RW', label: 'RW', x: 82, y: 24 },
  ],
  '4-4-2': [
    { index: 0, role: 'GK', label: 'GK', x: 50, y: 90 },
    { index: 1, role: 'LB', label: 'LB', x: 16, y: 72 },
    { index: 2, role: 'CB', label: 'LCB', x: 38, y: 75 },
    { index: 3, role: 'CB', label: 'RCB', x: 62, y: 75 },
    { index: 4, role: 'RB', label: 'RB', x: 84, y: 72 },
    { index: 5, role: 'LW', label: 'LM', x: 16, y: 46 },
    { index: 6, role: 'CM', label: 'LCM', x: 38, y: 49 },
    { index: 7, role: 'CM', label: 'RCM', x: 62, y: 49 },
    { index: 8, role: 'RW', label: 'RM', x: 84, y: 46 },
    { index: 9, role: 'ST', label: 'LST', x: 37, y: 20 },
    { index: 10, role: 'ST', label: 'RST', x: 63, y: 20 },
  ],
  '4-2-3-1': [
    { index: 0, role: 'GK', label: 'GK', x: 50, y: 90 },
    { index: 1, role: 'LB', label: 'LB', x: 16, y: 73 },
    { index: 2, role: 'CB', label: 'LCB', x: 38, y: 76 },
    { index: 3, role: 'CB', label: 'RCB', x: 62, y: 76 },
    { index: 4, role: 'RB', label: 'RB', x: 84, y: 73 },
    { index: 5, role: 'CDM', label: 'LCDM', x: 37, y: 56 },
    { index: 6, role: 'CDM', label: 'RCDM', x: 63, y: 56 },
    { index: 7, role: 'LW', label: 'LAM', x: 20, y: 36 },
    { index: 8, role: 'CAM', label: 'CAM', x: 50, y: 37 },
    { index: 9, role: 'RW', label: 'RAM', x: 80, y: 36 },
    { index: 10, role: 'ST', label: 'ST', x: 50, y: 17 },
  ],
  '3-5-2': [
    { index: 0, role: 'GK', label: 'GK', x: 50, y: 90 },
    { index: 1, role: 'CB', label: 'LCB', x: 26, y: 74 },
    { index: 2, role: 'CB', label: 'CCB', x: 50, y: 76 },
    { index: 3, role: 'CB', label: 'RCB', x: 74, y: 74 },
    { index: 4, role: 'LB', label: 'LWB', x: 14, y: 49 },
    { index: 5, role: 'CDM', label: 'CDM', x: 36, y: 54 },
    { index: 6, role: 'CM', label: 'CM', x: 64, y: 54 },
    { index: 7, role: 'CAM', label: 'CAM', x: 50, y: 38 },
    { index: 8, role: 'RB', label: 'RWB', x: 86, y: 49 },
    { index: 9, role: 'ST', label: 'LST', x: 37, y: 19 },
    { index: 10, role: 'ST', label: 'RST', x: 63, y: 19 },
  ],
  '5-3-2': [
    { index: 0, role: 'GK', label: 'GK', x: 50, y: 90 },
    { index: 1, role: 'LB', label: 'LWB', x: 13, y: 66 },
    { index: 2, role: 'CB', label: 'LCB', x: 32, y: 75 },
    { index: 3, role: 'CB', label: 'CCB', x: 50, y: 77 },
    { index: 4, role: 'CB', label: 'RCB', x: 68, y: 75 },
    { index: 5, role: 'RB', label: 'RWB', x: 87, y: 66 },
    { index: 6, role: 'CM', label: 'LCM', x: 30, y: 48 },
    { index: 7, role: 'CDM', label: 'CDM', x: 50, y: 52 },
    { index: 8, role: 'CM', label: 'RCM', x: 70, y: 48 },
    { index: 9, role: 'ST', label: 'LST', x: 37, y: 20 },
    { index: 10, role: 'ST', label: 'RST', x: 63, y: 20 },
  ],
};

// Adjacent pairs per formation for visible chemistry links
export const FORMATION_LINKS: Record<FormationName, [number, number][]> = {
  '4-3-3': [
    [1, 2], [2, 3], [3, 4], [2, 5], [3, 5], [5, 6], [5, 7],
    [1, 6], [4, 7], [6, 8], [6, 9], [7, 9], [7, 10], [8, 9], [9, 10],
  ],
  '4-4-2': [
    [1, 2], [2, 3], [3, 4], [1, 5], [2, 6], [3, 7], [4, 8],
    [5, 6], [6, 7], [7, 8], [5, 9], [6, 9], [7, 10], [8, 10], [9, 10],
  ],
  '4-2-3-1': [
    [1, 2], [2, 3], [3, 4], [2, 5], [3, 6], [5, 6],
    [1, 7], [4, 9], [5, 7], [5, 8], [6, 8], [6, 9], [7, 8], [8, 9], [8, 10], [7, 10], [9, 10],
  ],
  '3-5-2': [
    [1, 2], [2, 3], [1, 4], [1, 5], [2, 5], [2, 6], [3, 6], [3, 8],
    [4, 5], [5, 6], [5, 7], [6, 7], [6, 8], [7, 9], [7, 10], [9, 10],
  ],
  '5-3-2': [
    [1, 2], [2, 3], [3, 4], [4, 5], [1, 6], [2, 6], [3, 7], [4, 8], [5, 8],
    [6, 7], [7, 8], [6, 9], [7, 9], [7, 10], [8, 10], [9, 10],
  ],
};

const ADJACENT_POSITIONS: Record<Position, Position[]> = {
  GK: [],
  CB: ['CDM', 'LB', 'RB'],
  LB: ['CB', 'LW', 'CDM'],
  RB: ['CB', 'RW', 'CDM'],
  CDM: ['CB', 'CM', 'LB', 'RB'],
  CM: ['CDM', 'CAM', 'LW', 'RW'],
  CAM: ['CM', 'LW', 'RW', 'ST'],
  LW: ['CAM', 'RW', 'ST', 'LB'],
  RW: ['CAM', 'LW', 'ST', 'RB'],
  ST: ['CAM', 'LW', 'RW'],
};

export function getPositionFit(player: Player, targetRole: Position): {
  status: 'natural' | 'secondary' | 'out';
  label: string;
  multiplier: number;
} {
  if (player.position === targetRole || player.secondaryPosition === targetRole) {
    return { status: 'natural', label: 'Natural Fit', multiplier: 1.0 };
  }
  if (ADJACENT_POSITIONS[player.position]?.includes(targetRole)) {
    return { status: 'secondary', label: 'Partial Fit', multiplier: 0.91 };
  }
  return { status: 'out', label: 'Out of Position', multiplier: 0.72 };
}

export interface ChemistryLinkResult {
  fromSlot: number;
  toSlot: number;
  strength: 'duo' | 'strong' | 'good';
  reasons: string[];
  bonus: number;
}

const COMPLEMENTARY_PAIRS: [PlayerTrait, PlayerTrait, string][] = [
  ['Playmaker', 'Clinical Finisher', 'Playmaker + Finisher Duo'],
  ['Playmaker', 'Speedster', 'Through-Ball & Pace Duo'],
  ['Whipped Cross', 'Power Header', 'Aerial Supply Duo'],
  ['Ball-Winning Midfielder', 'Playmaker', 'Destroyer & Creator Link'],
  ['One-Club Leader', 'Clutchness', 'Leadership Spine'],
];

export function calculateTeamChemistry(
  formation: FormationName,
  starters: (Player | undefined)[]
): {
  links: ChemistryLinkResult[];
  teamChemistry: number; // 0-100
  avgFit: number;
} {
  const slots = FORMATIONS[formation];
  const pairs = FORMATION_LINKS[formation];
  const links: ChemistryLinkResult[] = [];
  let fitScore = 0;

  starters.forEach((p, idx) => {
    if (!p || !slots[idx]) return;
    const fit = getPositionFit(p, slots[idx].role);
    fitScore += fit.status === 'natural' ? 10 : fit.status === 'secondary' ? 6.5 : 2;
  });

  for (const [aIdx, bIdx] of pairs) {
    const pA = starters[aIdx];
    const pB = starters[bIdx];
    if (!pA || !pB) continue;
    const reasons: string[] = [];
    let score = 0;

    if (pA.nationality === pB.nationality) {
      reasons.push(`Same Nation (${pA.nationality})`);
      score += 2;
    }
    if (
      pA.previousClubId &&
      pB.previousClubId &&
      pA.previousClubId === pB.previousClubId
    ) {
      reasons.push('Former Teammates');
      score += 2;
    }
    for (const [t1, t2, label] of COMPLEMENTARY_PAIRS) {
      if (
        (pA.traits.includes(t1) && pB.traits.includes(t2)) ||
        (pA.traits.includes(t2) && pB.traits.includes(t1))
      ) {
        reasons.push(label);
        score += 3;
      }
    }

    if (reasons.length > 0) {
      const strength = score >= 4 ? 'duo' : score >= 2 ? 'strong' : 'good';
      links.push({
        fromSlot: aIdx,
        toSlot: bIdx,
        strength,
        reasons,
        bonus: score,
      });
    }
  }

  const linkBonus = Math.min(25, links.reduce((sum, l) => sum + l.bonus, 0) * 1.4);
  const baseFit = (fitScore / 110) * 75;
  const teamChemistry = Math.min(100, Math.round(baseFit + linkBonus));

  return {
    links,
    teamChemistry,
    avgFit: Math.round((fitScore / 110) * 100),
  };
}

export function calculateOvr(position: Position, a: PlayerAttributes): number {
  if (position === 'GK') {
    return Math.round(
      a.diving * 0.28 +
      a.handling * 0.24 +
      a.reflexes * 0.28 +
      a.positioning * 0.16 +
      a.passing * 0.04
    );
  }
  if (position === 'CB') {
    return Math.round(
      a.defending * 0.42 +
      a.physicality * 0.28 +
      a.passing * 0.14 +
      a.pace * 0.1 +
      a.dribbling * 0.06
    );
  }
  if (position === 'LB' || position === 'RB') {
    return Math.round(
      a.pace * 0.24 +
      a.defending * 0.28 +
      a.passing * 0.2 +
      a.dribbling * 0.16 +
      a.physicality * 0.12
    );
  }
  if (position === 'CDM') {
    return Math.round(
      a.defending * 0.32 +
      a.passing * 0.26 +
      a.physicality * 0.22 +
      a.dribbling * 0.12 +
      a.pace * 0.08
    );
  }
  if (position === 'CM') {
    return Math.round(
      a.passing * 0.32 +
      a.dribbling * 0.24 +
      a.defending * 0.16 +
      a.shooting * 0.14 +
      a.physicality * 0.14
    );
  }
  if (position === 'CAM') {
    return Math.round(
      a.passing * 0.32 +
      a.dribbling * 0.3 +
      a.shooting * 0.22 +
      a.pace * 0.12 +
      a.physicality * 0.04
    );
  }
  if (position === 'LW' || position === 'RW') {
    return Math.round(
      a.pace * 0.28 +
      a.dribbling * 0.28 +
      a.shooting * 0.22 +
      a.passing * 0.18 +
      a.physicality * 0.04
    );
  }
  // ST
  return Math.round(
    a.shooting * 0.38 +
    a.pace * 0.22 +
    a.dribbling * 0.18 +
    a.physicality * 0.14 +
    a.passing * 0.08
  );
}

export function getPlayerLetterGrade(player: Player): PlayerLetterGrade {
  const composite =
    player.ovr * 0.72 +
    player.potential * 0.14 +
    player.form * 1.4 +
    (player.limitBroken ? 3 : 0);

  if (composite >= 91) return 'SSS';
  if (composite >= 87) return 'SS';
  if (composite >= 83) return 'S';
  if (composite >= 79) return 'A+';
  if (composite >= 75) return 'A';
  if (composite >= 70) return 'B';
  if (composite >= 65) return 'C';
  if (composite >= 58) return 'D';
  return 'F';
}

export function getGradeStyle(grade: PlayerLetterGrade): string {
  switch (grade) {
    case 'SSS':
      return 'text-amber-300 border-amber-400/60 bg-amber-500/15';
    case 'SS':
      return 'text-amber-400 border-amber-500/40 bg-amber-500/10';
    case 'S':
      return 'text-sky-300 border-sky-400/40 bg-sky-500/10';
    case 'A+':
    case 'A':
      return 'text-emerald-300 border-emerald-400/40 bg-emerald-500/10';
    case 'B':
      return 'text-slate-200 border-slate-600 bg-slate-800/70';
    case 'C':
      return 'text-slate-300 border-slate-700 bg-slate-800/40';
    default:
      return 'text-rose-300 border-rose-500/30 bg-rose-500/10';
  }
}

export function estimateMarketValue(ovr: number, potential: number, age: number): number {
  const base = Math.pow(Math.max(50, ovr) - 45, 2.35) * 14000;
  const ageFactor = age <= 21 ? 1.45 : age <= 25 ? 1.25 : age <= 29 ? 1.0 : age <= 32 ? 0.65 : 0.35;
  const potBonus = Math.max(0, potential - ovr) * 750000;
  return Math.max(250000, Math.round((base * ageFactor + potBonus) / 50000) * 50000);
}

export function formatCurrency(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}€${(abs / 1_000_000).toFixed(abs >= 10_000_000 ? 1 : 2)}M`;
  }
  if (abs >= 1_000) {
    return `${sign}€${Math.round(abs / 1_000)}K`;
  }
  return `${sign}€${Math.round(abs)}`;
}
