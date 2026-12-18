import { FORMATIONS, getRoleById } from '../data/tacticsData';
import { REAL_SQUAD_SEEDS, USER_CLUB_ID } from '../data/initialDatabase';
import {
  Club,
  FormationType,
  InMatchInjuryRecord,
  LiveMatchState,
  MatchEvent,
  MatchPhase,
  MatchShotRecord,
  MatchShotZone,
  NaturalPosition,
  PitchTokenState,
  Player,
  PlayerAttributes,
  PlayerMatchPerformance,
  RoundFixture,
  StandingsRow,
  TacticalRoleDefinition,
  TeamInstructions,
} from '../types/football';

function clampMatchRating(val: number): number {
  return Math.min(10, Math.max(4.5, Number(val.toFixed(1))));
}

function createInitialPlayerPerformance(
  token: PitchTokenState,
  started: boolean = true,
  subbedInMinute?: number
): PlayerMatchPerformance {
  return {
    playerId: token.id,
    team: token.team,
    number: token.number,
    name: token.name,
    shortName: token.shortName,
    sector: token.sector,
    ovr: token.ovr,
    roleCode: token.roleCode,
    started,
    subbedInMinute,
    minutesPlayed: 0,
    goals: 0,
    assists: 0,
    shots: 0,
    shotsOnTarget: 0,
    xg: 0,
    keyPasses: 0,
    tackles: 0,
    saves: 0,
    yellowCards: 0,
    rating: token.rating,
    condition: token.condition,
    injuredInMatch: token.injuredInMatch,
  };
}

import {
  calculatePlayerOverall,
  rawScoreToOvr,
} from './playerOverall';
import {
  calculateFatiguePerformanceFactor,
  calculateMatchMinuteDrain,
  formatInjuryDurationShort,
  rollMinuteInjuryCheck,
} from './injuryEngine';
import { getClubFacilityBonuses } from './clubCareerEngine';

export { calculatePlayerOverall, rawScoreToOvr };

/**
 * Calculates how well a player fits a specific Tactical Role (0 to 100%).
 */
export function calculateRoleSuitability(
  player: Player,
  role: TacticalRoleDefinition
): { score: number; avgAttribute: number } {
  let sum = 0;
  let weightSum = 0;

  for (const key of role.keyAttributes) {
    sum += player.attributes[key] * 2.2;
    weightSum += 2.2;
  }

  for (const key of role.secondaryAttributes) {
    sum += player.attributes[key] * 1.0;
    weightSum += 1.0;
  }

  const avgAttr = weightSum > 0 ? sum / weightSum : 12;
  // Penalty if player's natural sector differs from role sector
  const sectorPenalty = player.sector === role.sector ? 0 : 12;
  const rawPct = Math.min(100, Math.max(35, Math.round((avgAttr / 17.5) * 100) - sectorPenalty));

  return {
    score: rawPct,
    avgAttribute: Number(avgAttr.toFixed(1)),
  };
}

/**
 * Selects the best starting XI ("Melhor Escalação") for the given formation,
 * prioritizing overall quality (OVR) and natural position/sector suitability,
 * keeping injured players out unless fewer than 11 healthy players exist.
 */
export function pickBestLineupForFormation(
  squad: Player[],
  formation: FormationType
): Player[] {
  if (squad.length === 0) return squad;

  const slotsDef = FORMATIONS[formation] || FORMATIONS['4-3-3'];
  const healthyPool = squad.filter((p) => !p.injured);
  const emergencyInjured = squad
    .filter((p) => p.injured)
    .sort(
      (a, b) =>
        calculatePlayerOverall(b.attributes, b.position) -
        calculatePlayerOverall(a.attributes, a.position)
    );
  const candidatePool =
    healthyPool.length >= 11
      ? healthyPool
      : [...healthyPool, ...emergencyInjured];

  const ovrCache = new Map<string, number>();
  const getOvr = (p: Player) => {
    let v = ovrCache.get(p.id);
    if (v === undefined) {
      v = calculatePlayerOverall(p.attributes, p.position);
      ovrCache.set(p.id, v);
    }
    return v;
  };

  const getFitBonus = (p: Player, slot: (typeof slotsDef)[number]): number => {
    if (slot.sector === 'GOL') {
      return p.position === 'GOL' ? 40 : -40;
    }
    if (p.position === 'GOL') {
      return -40;
    }
    if (p.position === slot.label) return 6;
    if (p.sector === slot.sector) return 2.5;
    return 0;
  };

  const getWorkloadModifier = (p: Player): number => {
    const condDelta =
      p.condition < 64
        ? -10 - (64 - p.condition) * 0.45
        : p.condition < 72
        ? -(72 - p.condition) * 0.65
        : 0;
    const streakPenalty = (p.consecutiveMatches ?? 0) >= 4 ? -3.0 : 0;
    return condDelta + streakPenalty + p.condition * 0.005;
  };

  // Step 1: Pick the best goalkeeper for slot 0
  const chosenIds = new Set<string>();
  const slotToPlayer = new Map<number, Player>();

  const gkSlot = slotsDef[0];
  const gkCandidates = [...candidatePool].sort((a, b) => {
    const aScore = getOvr(a) + getFitBonus(a, gkSlot) + getWorkloadModifier(a) * 0.5;
    const bScore = getOvr(b) + getFitBonus(b, gkSlot) + getWorkloadModifier(b) * 0.5;
    return bScore - aScore;
  });
  if (gkCandidates[0]) {
    chosenIds.add(gkCandidates[0].id);
    slotToPlayer.set(gkSlot.slotIndex, gkCandidates[0]);
  }

  // Step 2: Pick the best 10 outfield starters considering OVR + slot compatibility + physical freshness
  const outfieldSlots = slotsDef.slice(1);
  const remainingOutfieldSlots = [...outfieldSlots];

  while (remainingOutfieldSlots.length > 0) {
    let bestPlayer: Player | null = null;
    let bestSlotIdxInRemaining = 0;
    let bestScore = -Infinity;

    for (const p of candidatePool) {
      if (chosenIds.has(p.id)) continue;
      const baseOvr = getOvr(p);
      const workloadMod = getWorkloadModifier(p);
      // Evaluate how well this player fits the best available remaining slot
      for (let i = 0; i < remainingOutfieldSlots.length; i++) {
        const slot = remainingOutfieldSlots[i];
        const score = baseOvr + getFitBonus(p, slot) + workloadMod;
        if (score > bestScore) {
          bestScore = score;
          bestPlayer = p;
          bestSlotIdxInRemaining = i;
        }
      }
    }

    if (!bestPlayer) break;
    const chosenSlot = remainingOutfieldSlots.splice(bestSlotIdxInRemaining, 1)[0];
    chosenIds.add(bestPlayer.id);
    slotToPlayer.set(chosenSlot.slotIndex, bestPlayer);
  }

  // Step 3: Optimize positional fit among the 10 chosen outfield starters via pairwise swaps
  const outfieldIndices = outfieldSlots.map((s) => s.slotIndex);
  const slotPosScore = (p: Player, slotIdx: number): number => {
    const slot = slotsDef[slotIdx];
    const roleSuit = calculateRoleSuitability(p, getRoleById(slot.defaultRole)).score;
    return getFitBonus(p, slot) * 10 + roleSuit * 0.05;
  };

  let improved = true;
  let guard = 0;
  while (improved && guard < 20) {
    improved = false;
    guard++;
    for (let i = 0; i < outfieldIndices.length; i++) {
      for (let j = i + 1; j < outfieldIndices.length; j++) {
        const sA = outfieldIndices[i];
        const sB = outfieldIndices[j];
        const pA = slotToPlayer.get(sA);
        const pB = slotToPlayer.get(sB);
        if (!pA || !pB) continue;
        const currentScore = slotPosScore(pA, sA) + slotPosScore(pB, sB);
        const swappedScore = slotPosScore(pA, sB) + slotPosScore(pB, sA);
        if (swappedScore > currentScore + 0.01) {
          slotToPlayer.set(sA, pB);
          slotToPlayer.set(sB, pA);
          improved = true;
        }
      }
    }
  }

  const playerSlotMap = new Map<string, number>();
  for (const [sIdx, p] of slotToPlayer.entries()) {
    playerSlotMap.set(p.id, sIdx);
  }

  return squad.map((p) => {
    const sIdx = playerSlotMap.get(p.id);
    if (sIdx !== undefined) {
      const slotDef = slotsDef[sIdx] || slotsDef[0];
      const currentRole = getRoleById(p.assignedRole);
      const keepExistingRole = currentRole.sector === slotDef.sector;
      return {
        ...p,
        isStarter: true,
        slotIndex: sIdx,
        assignedRole: keepExistingRole ? p.assignedRole : slotDef.defaultRole,
        assignedDuty: keepExistingRole ? p.assignedDuty : slotDef.defaultDuty,
      };
    }
    return {
      ...p,
      isStarter: false,
      slotIndex: null,
    };
  });
}

/**
 * Computes collective Attack, Midfield, Defense, and Synergy ratings for the user's squad.
 */
export function calculateTeamTacticalRatings(
  squad: Player[],
  formation: FormationType,
  instructions: TeamInstructions,
  liveTokenState?: Map<string, { condition: number; injured?: boolean }>
): {
  attack: number;
  midfield: number;
  defense: number;
  synergy: number;
} {
  const starters = squad.filter((p) => p.isStarter);
  if (starters.length === 0) {
    return { attack: 70, midfield: 70, defense: 70, synergy: 75 };
  }

  const defPlayers = starters.filter((p) => p.sector === 'DEF' || p.sector === 'GOL');
  const midPlayers = starters.filter((p) => p.sector === 'MEI');
  const attPlayers = starters.filter((p) => p.sector === 'ATA');

  const avgSectorRating = (players: Player[]) => {
    if (players.length === 0) return 70;
    const total = players.reduce((acc, p) => {
      const base = calculatePlayerOverall(p.attributes, p.position);
      const liveOverride = liveTokenState?.get(p.id);
      const effCondition = liveOverride ? liveOverride.condition : p.condition;
      const effInjured = Boolean(liveOverride?.injured || p.injured);
      const condFactor = calculateFatiguePerformanceFactor(
        effCondition,
        effInjured
      );
      const dutyBonus =
        p.assignedDuty === 'Atacar' && p.sector === 'ATA'
          ? 1.2
          : p.assignedDuty === 'Defender' && p.sector === 'DEF'
          ? 1.2
          : 0.5;
      return acc + base * condFactor + dutyBonus;
    }, 0);
    return total / players.length;
  };

  let attack = avgSectorRating(attPlayers);
  let midfield = avgSectorRating(midPlayers);
  let defense = avgSectorRating(defPlayers);

  // Apply Collective Instructions modifiers (60..99 scale)
  if (instructions.mentality === 'Ofensiva') {
    attack += 2.5;
    midfield += 0.8;
    defense -= 1.8;
  } else if (instructions.mentality === 'Cautelosa') {
    defense += 2.5;
    midfield += 0.4;
    attack -= 1.8;
  }

  if (instructions.defensiveLine === 'Alta') {
    midfield += 1.2;
    defense -= 0.7;
  } else if (instructions.defensiveLine === 'Baixa') {
    defense += 1.2;
    attack -= 0.8;
  }

  if (instructions.pressingIntensity === 'Extrema') {
    midfield += 1.4;
    attack += 0.8;
  }

  const suitabilityTotal = starters.reduce((acc, p) => {
    const role = getRoleById(p.assignedRole);
    return acc + calculateRoleSuitability(p, role).score;
  }, 0);

  const synergy = Math.min(
    99,
    Math.max(50, Math.round(suitabilityTotal / starters.length))
  );

  return {
    attack: Math.min(95, Math.max(60, Math.round(attack))),
    midfield: Math.min(95, Math.max(60, Math.round(midfield))),
    defense: Math.min(95, Math.max(60, Math.round(defense))),
    synergy,
  };
}

const OPPONENT_DEFAULT_NAMES: Record<number, { name: string; pos: NaturalPosition; sector: 'GOL' | 'DEF' | 'MEI' | 'ATA' }> = {
  0: { name: 'Rossi', pos: 'GOL', sector: 'GOL' },
  1: { name: 'Wesley', pos: 'LD', sector: 'DEF' },
  2: { name: 'Léo Ortiz', pos: 'ZAG', sector: 'DEF' },
  3: { name: 'Léo Pereira', pos: 'ZAG', sector: 'DEF' },
  4: { name: 'Ayrton Lucas', pos: 'LE', sector: 'DEF' },
  5: { name: 'Pulgar', pos: 'VOL', sector: 'MEI' },
  6: { name: 'Gerson', pos: 'MC', sector: 'MEI' },
  7: { name: 'De La Cruz', pos: 'MEI', sector: 'MEI' },
  8: { name: 'Luiz Araújo', pos: 'PD', sector: 'ATA' },
  9: { name: 'Bruno Henrique', pos: 'PE', sector: 'ATA' },
  10: { name: 'Pedro Silva', pos: 'ATA', sector: 'ATA' },
};

export function buildPitchTokens(
  homeClub: Club,
  awayClub: Club,
  userSquad: Player[],
  isUserHome: boolean,
  excludedPlayerIds: string[] = [],
  aiSquads?: Record<string, Player[]>
): { homeTokens: PitchTokenState[]; awayTokens: PitchTokenState[] } {
  const homeFormationSlots = FORMATIONS[homeClub.formation] || FORMATIONS['4-3-3'];
  const awayFormationSlots = FORMATIONS[awayClub.formation] || FORMATIONS['4-2-3-1'];
  const excludedSet = new Set(excludedPlayerIds);

  const starters = [...userSquad]
    .filter((p) => p.isStarter)
    .sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0));

  const buildSideTokens = (
    team: 'HOME' | 'AWAY',
    isUserTeam: boolean,
    slots: typeof homeFormationSlots,
    club: Club
  ): PitchTokenState[] => {
    const liveAiRoster = !isUserTeam ? aiSquads?.[club.id] : undefined;
    const liveAiStarters = liveAiRoster
      ? [
          ...liveAiRoster
            .filter((p) => p.isStarter)
            .sort((a, b) => (a.slotIndex ?? 0) - (b.slotIndex ?? 0)),
          ...liveAiRoster.filter((p) => !p.isStarter),
        ]
      : null;

    const oppSeeds = REAL_SQUAD_SEEDS[club.id];
    const availableOppPool = oppSeeds
      ? oppSeeds
          .map((seed, seedIdx) => ({
            seed,
            id: `${club.id}-p${seedIdx + 1}`,
          }))
          .filter((item) => !excludedSet.has(item.id))
      : [];

    const pickOppReplacement = (idx: number) => {
      if (!oppSeeds) return null;
      const directId = `${club.id}-p${idx + 1}`;
      if (!excludedSet.has(directId) && oppSeeds[idx]) {
        return { seed: oppSeeds[idx], id: directId };
      }
      // Pick first non-starter or remaining available player not already used in first 11
      const fallbackPool = availableOppPool.filter(
        (item) =>
          oppSeeds.indexOf(item.seed) >= 11 ||
          !slots.some((_, sIdx) => `${club.id}-p${sIdx + 1}` === item.id && sIdx !== idx)
      );
      return fallbackPool[0] || availableOppPool[idx % Math.max(1, availableOppPool.length)] || null;
    };

    return slots.map((slot, idx) => {
      // Home attacks from Left (x: 6..48) to Right (x: 52..94)
      // Base coordinates when ball is at midfield
      const rawX = slot.x * 0.52 + 4; // maps 8..86 -> ~8..49
      const baseX = team === 'HOME' ? rawX : 100 - rawX;
      const baseY = team === 'HOME' ? slot.y : 100 - slot.y;

      if (isUserTeam && starters[idx]) {
        const p = starters[idx];
        const role = getRoleById(p.assignedRole);
        const parts = p.name.split(' ');
        const shortName = parts.length > 1 ? parts[parts.length - 1] : p.name;
        const playerOvr = calculatePlayerOverall(p.attributes, p.position);
        return {
          id: p.id,
          number: p.number,
          ovr: playerOvr,
          name: p.name,
          shortName,
          team,
          sector: p.sector,
          baseX,
          baseY,
          x: baseX,
          y: baseY,
          hasBall: team === 'HOME' && idx === 5,
          roleCode: role.shortCode,
          condition: p.condition,
          rating: 6.8,
        };
      } else if (liveAiStarters && liveAiStarters[idx]) {
        const aiP = liveAiStarters[idx];
        const parts = aiP.name.split(' ');
        const shortName = parts.length > 1 ? parts[parts.length - 1] : aiP.name;
        const aiOvr = calculatePlayerOverall(aiP.attributes, aiP.position);
        return {
          id: aiP.id,
          number: aiP.number,
          ovr: aiOvr,
          name: aiP.name,
          shortName,
          team,
          sector: aiP.sector,
          baseX,
          baseY,
          x: baseX,
          y: baseY,
          hasBall: false,
          roleCode: slot.label,
          condition: Math.max(82, Math.min(99, aiP.condition)),
          rating: 6.8,
        };
      } else {
        const chosenOpp = pickOppReplacement(idx);
        const oppStarter = chosenOpp?.seed;
        const starMatch = club.starPlayers[idx % Math.max(1, club.starPlayers.length)];
        const fallback = OPPONENT_DEFAULT_NAMES[idx] || {
          name: `Jogador ${idx + 1}`,
          pos: slot.label,
          sector: slot.sector,
        };
        const displayName = oppStarter
          ? oppStarter[1]
          : idx >= 7 && starMatch
          ? starMatch.name
          : fallback.name;
        const parts = displayName.split(' ');
        const shortName = parts.length > 1 ? parts[parts.length - 1] : displayName;
        const jerseyNumbers = [1, 2, 3, 4, 6, 5, 8, 10, 7, 11, 9];
        const shirtNumber = oppStarter ? oppStarter[0] : (jerseyNumbers[idx] || idx + 1);
        const oppOvr = oppStarter
          ? oppStarter[5]
          : Math.round(
              (club.overallAttack + club.overallMidfield + club.overallDefense) /
                3
            );
        return {
          id: chosenOpp?.id || `${club.id}-p${idx + 1}`,
          number: shirtNumber,
          ovr: oppOvr,
          name: displayName,
          shortName,
          team,
          sector: slot.sector,
          baseX,
          baseY,
          x: baseX,
          y: baseY,
          hasBall: false,
          roleCode: slot.label,
          condition: 94,
          rating: 6.8,
        };
      }
    });
  };

  const homeTokens = buildSideTokens('HOME', isUserHome, homeFormationSlots, homeClub);
  const awayTokens = buildSideTokens('AWAY', !isUserHome, awayFormationSlots, awayClub);

  return { homeTokens, awayTokens };
}

export function createInitialMatchState(
  roundNumber: number,
  fixture: RoundFixture,
  homeClub: Club,
  awayClub: Club,
  userSquad: Player[],
  userClubId: string = USER_CLUB_ID,
  excludedPlayerIds: string[] = [],
  aiSquads?: Record<string, Player[]>
): LiveMatchState {
  const isUserHome = fixture.homeClubId === userClubId;
  const { homeTokens, awayTokens } = buildPitchTokens(
    homeClub,
    awayClub,
    userSquad,
    isUserHome,
    excludedPlayerIds,
    aiSquads
  );

  const initialCarrier = homeTokens[5] || homeTokens[0];
  const competition = fixture.competition || 'BRASILEIRAO';
  const leagueName =
    fixture.division === 'PL' ||
    homeClub.division === 'PL' ||
    (homeClub.division === 'UCL' && homeClub.countryCode === 'ING')
      ? 'Premier League'
      : fixture.division === 'LALIGA' ||
        homeClub.division === 'LALIGA' ||
        (homeClub.division === 'UCL' && homeClub.countryCode === 'ESP')
      ? 'La Liga'
      : fixture.division === 'BUNDESLIGA' ||
        homeClub.division === 'BUNDESLIGA' ||
        (homeClub.division === 'UCL' && homeClub.countryCode === 'ALE')
      ? 'Bundesliga'
      : fixture.division === 'SERIE_A_IT' ||
        homeClub.division === 'SERIE_A_IT' ||
        (homeClub.division === 'UCL' && homeClub.countryCode === 'ITA')
      ? 'Serie A Italiana'
      : fixture.division === 'LIGUE_1' ||
        homeClub.division === 'LIGUE_1' ||
        (homeClub.division === 'UCL' && homeClub.countryCode === 'FRA')
      ? 'Ligue 1'
      : fixture.division === 'LIGA_PORTUGAL' ||
        homeClub.division === 'LIGA_PORTUGAL' ||
        (homeClub.division === 'UCL' && homeClub.countryCode === 'POR')
      ? 'Liga Portugal'
      : fixture.division === 'B' || homeClub.division === 'B'
      ? 'Brasileirão Série B'
      : 'Brasileirão Série A';
  const competitionLabel =
    competition === 'COPA_DO_BRASIL'
      ? `Copa do Brasil · ${fixture.stageLabel || 'Mata-Mata'}`
      : competition === 'LIBERTADORES'
      ? `Copa Libertadores · ${fixture.stageLabel || 'Fase de Grupos'}`
      : competition === 'CHAMPIONS_LEAGUE'
      ? `UEFA Champions League · ${fixture.stageLabel || 'Mata-Mata'}`
      : competition === 'MUNDIAL'
      ? `Mundial de Clubes · ${fixture.stageLabel || 'Mata-Mata'}`
      : competition === 'SUPER_MUNDIAL'
      ? `Super Mundial de Clubes · ${fixture.stageLabel || 'Fase de Grupos'}`
      : `${leagueName} · ${roundNumber}ª Rodada`;

  const isKnockout =
    competition === 'COPA_DO_BRASIL' ||
    competition === 'CHAMPIONS_LEAGUE' ||
    competition === 'MUNDIAL' ||
    ((competition === 'LIBERTADORES' || competition === 'SUPER_MUNDIAL') &&
      Boolean(fixture.stageLabel && !fixture.stageLabel.startsWith('Grupo')));

  const initialPerformances: Record<string, PlayerMatchPerformance> = {};
  for (const tok of [...homeTokens, ...awayTokens]) {
    initialPerformances[tok.id] = createInitialPlayerPerformance(tok, true);
  }

  return {
    roundNumber,
    fixtureId: fixture.id,
    competition,
    competitionLabel,
    isKnockout,
    homePenalties: null,
    awayPenalties: null,
    winnerClubId: null,
    minute: 0,
    subTick: 0,
    isRunning: false,
    speed: 1,
    phase: 'PRE_MATCH',
    homeClubId: homeClub.id,
    awayClubId: awayClub.id,
    isUserHome,
    homeGoals: 0,
    awayGoals: 0,
    homePossessionTicks: 1,
    awayPossessionTicks: 1,
    homeShots: 0,
    awayShots: 0,
    homeShotsOnTarget: 0,
    awayShotsOnTarget: 0,
    homeXG: 0,
    awayXG: 0,
    homeCorners: 0,
    awayCorners: 0,
    homePasses: 0,
    awayPasses: 0,
    homeFouls: 0,
    awayFouls: 0,
    ballX: 50,
    ballY: 50,
    ballTargetX: 50,
    ballTargetY: 50,
    ballCarrierTeam: 'HOME',
    ballCarrierNumber: initialCarrier.number,
    ballCarrierName: initialCarrier.name,
    activeZone: 'MIDFIELD',
    lastActionLabel: 'Equipes perfiladas no gramado aguardando o apito inicial.',
    events: [
      {
        id: 'evt-pre',
        minute: 0,
        type: 'INICIO',
        team: 'NEUTRAL',
        text: `Tudo pronto no ${homeClub.stadium}! ${homeClub.name} e ${awayClub.name} perfilados pela ${competitionLabel}.`,
      },
    ],
    homeTokens,
    awayTokens,
    substitutionsMade: 0,
    maxSubstitutions: 5,
    roundProcessed: false,
    inMatchInjuries: [],
    shotLog: [],
    playerPerformances: initialPerformances,
  };
}

/**
 * Advances the live match by 1 minute with coherent 2D spatial token movement,
 * tactical possession calculation, xG accumulation, and play-by-play events.
 */
export function stepMatchMinute(
  state: LiveMatchState,
  homeClub: Club,
  awayClub: Club,
  userSquad: Player[],
  rng: () => number = Math.random
): LiveMatchState {
  if (state.phase === 'FULL_TIME') {
    return { ...state, isRunning: false };
  }

  const nextMinute = state.minute + 1;

  // Handle Half-Time transition at minute 45
  if (state.minute === 45 && state.phase === 'FIRST_HALF') {
    return {
      ...state,
      phase: 'HALF_TIME',
      isRunning: false,
      ballX: 50,
      ballY: 50,
      activeZone: 'MIDFIELD',
      lastActionLabel: 'Intervalo de jogo! O árbitro encerra o primeiro tempo.',
      events: [
        {
          id: `evt-ht-${nextMinute}`,
          minute: 45,
          type: 'INTERVALO',
          team: 'NEUTRAL',
          text: `45' — Fim do 1º Tempo: ${homeClub.shortName} ${state.homeGoals} x ${state.awayGoals} ${awayClub.shortName}. Momento para ajustes táticos no vestiário.`,
        },
        ...state.events,
      ],
    };
  }

  // Compute live tactical ratings for user vs opponent factoring in LIVE token fatigue & injuries
  const userLiveTokens = state.isUserHome ? state.homeTokens : state.awayTokens;
  const oppLiveTokens = state.isUserHome ? state.awayTokens : state.homeTokens;
  const userLiveCondMap = new Map(
    userLiveTokens.map((t) => [
      t.id,
      { condition: t.condition, injured: Boolean(t.injuredInMatch) },
    ])
  );

  const userTactics = calculateTeamTacticalRatings(
    userSquad,
    state.isUserHome ? homeClub.formation : awayClub.formation,
    state.isUserHome ? homeClub.instructions : awayClub.instructions,
    userLiveCondMap
  );

  // Opponent live fatigue factor based on its active tokens' condition
  const oppFatigueFactor =
    oppLiveTokens.length > 0
      ? oppLiveTokens.reduce(
          (sum, t) =>
            sum +
            calculateFatiguePerformanceFactor(
              t.condition,
              Boolean(t.injuredInMatch)
            ),
          0
        ) / oppLiveTokens.length
      : 1;

  const homeAtt = state.isUserHome
    ? userTactics.attack
    : homeClub.overallAttack * oppFatigueFactor;
  const homeMid = state.isUserHome
    ? userTactics.midfield
    : homeClub.overallMidfield * oppFatigueFactor;
  const homeDef = state.isUserHome
    ? userTactics.defense
    : homeClub.overallDefense * oppFatigueFactor;

  const awayAtt = !state.isUserHome
    ? userTactics.attack
    : awayClub.overallAttack * oppFatigueFactor;
  const awayMid = !state.isUserHome
    ? userTactics.midfield
    : awayClub.overallMidfield * oppFatigueFactor;
  const awayDef = !state.isUserHome
    ? userTactics.defense
    : awayClub.overallDefense * oppFatigueFactor;

  // Possession check with slight home advantage (+1.5 on 60..99 scale)
  const homeMidStrength = homeMid + 1.5;
  const awayMidStrength = awayMid;
  const homePossessionProb =
    0.5 + (homeMidStrength - awayMidStrength) * 0.011;
  const homeHasBall = rng() < Math.min(0.72, Math.max(0.28, homePossessionProb));
  const possessingTeam: 'HOME' | 'AWAY' = homeHasBall ? 'HOME' : 'AWAY';

  const homePossessionTicks =
    state.homePossessionTicks + (homeHasBall ? 1 : 0);
  const awayPossessionTicks =
    state.awayPossessionTicks + (homeHasBall ? 0 : 1);

  const homePasses = state.homePasses + (homeHasBall ? Math.floor(rng() * 5) + 4 : Math.floor(rng() * 2) + 1);
  const awayPasses = state.awayPasses + (!homeHasBall ? Math.floor(rng() * 5) + 4 : Math.floor(rng() * 2) + 1);

  // Determine active pitch zone based on possession and attacking vs defensive ratings
  let activeZone: 'DEF_HOME' | 'MIDFIELD' | 'DEF_AWAY' = 'MIDFIELD';
  const zoneRoll = rng();
  if (homeHasBall) {
    const attackPushProb = 0.42 + (homeAtt - awayDef) * 0.007;
    activeZone =
      zoneRoll < attackPushProb
        ? 'DEF_AWAY'
        : zoneRoll < 0.82
        ? 'MIDFIELD'
        : 'DEF_HOME';
  } else {
    const awayPushProb = 0.40 + (awayAtt - homeDef) * 0.007;
    activeZone =
      zoneRoll < awayPushProb
        ? 'DEF_HOME'
        : zoneRoll < 0.82
        ? 'MIDFIELD'
        : 'DEF_AWAY';
  }

  // Move tokens coherently according to activeZone and possession
  const zoneShiftX =
    activeZone === 'DEF_AWAY' ? 24 : activeZone === 'MIDFIELD' ? 8 : -10;
  const awayZoneShiftX =
    activeZone === 'DEF_HOME' ? -24 : activeZone === 'MIDFIELD' ? -8 : 10;

  const userSquadMap = new Map(userSquad.map((p) => [p.id, p]));

  const moveTokens = (
    tokens: PitchTokenState[],
    isHome: boolean
  ): PitchTokenState[] => {
    const clubInstructions = isHome
      ? homeClub.instructions
      : awayClub.instructions;

    return tokens.map((t, idx) => {
      const squadPlayer = userSquadMap.get(t.id);
      const drain = calculateMatchMinuteDrain(
        squadPlayer,
        idx === 0 ? 'GOL' : t.sector,
        clubInstructions?.pressingIntensity
      );
      const nextCond = Math.max(
        idx === 0 ? 45 : 32,
        Number((t.condition - drain).toFixed(2))
      );

      // Exhausted or injured players left on the pitch lose match effectiveness & rating
      const ratingFatigueDrop = t.injuredInMatch
        ? 0.055
        : nextCond < 58
        ? 0.022
        : nextCond < 68
        ? 0.008
        : 0;
      const nextRating =
        ratingFatigueDrop > 0
          ? Math.max(4.8, Number((t.rating - ratingFatigueDrop).toFixed(2)))
          : t.rating;

      if (idx === 0) {
        // Goalkeeper stays near goal line
        const gkX = isHome
          ? activeZone === 'DEF_AWAY'
            ? 11
            : 6
          : activeZone === 'DEF_HOME'
          ? 89
          : 94;
        const gkY = 50 + (rng() - 0.5) * 6;
        return {
          ...t,
          x: gkX,
          y: gkY,
          hasBall: false,
          condition: nextCond,
          rating: nextRating,
        };
      }

      const sectorMultiplier =
        t.sector === 'ATA' ? 1.35 : t.sector === 'MEI' ? 1.1 : 0.75;
      const shift = (isHome ? zoneShiftX : awayZoneShiftX) * sectorMultiplier;
      const jitterX = (rng() - 0.5) * 6;
      const jitterY = (rng() - 0.5) * 9;

      const rawX = t.baseX + shift + jitterX;
      const clampedX = Math.min(93, Math.max(7, rawX));
      const clampedY = Math.min(92, Math.max(8, t.baseY + jitterY));

      return {
        ...t,
        x: Number(clampedX.toFixed(1)),
        y: Number(clampedY.toFixed(1)),
        hasBall: false,
        condition: nextCond,
        rating: nextRating,
      };
    });
  };

  let homeTokens = moveTokens(state.homeTokens, true);
  let awayTokens = moveTokens(state.awayTokens, false);

  // Prevent visual overlap between the 22 tokens on the 2D pitch
  const allTokens = [...homeTokens, ...awayTokens];
  const minDistance = 5.2;
  for (let pass = 0; pass < 2; pass++) {
    for (let i = 0; i < allTokens.length; i++) {
      for (let j = i + 1; j < allTokens.length; j++) {
        const dx = allTokens[j].x - allTokens[i].x;
        const dy = allTokens[j].y - allTokens[i].y;
        const dist = Math.hypot(dx, dy);
        if (dist < minDistance && dist > 0.001) {
          const push = (minDistance - dist) * 0.5;
          const nx = dx / dist;
          const ny = dy / dist;
          if (allTokens[i].sector !== 'GOL') {
            allTokens[i].x = Number(
              Math.min(93, Math.max(7, allTokens[i].x - nx * push)).toFixed(1)
            );
            allTokens[i].y = Number(
              Math.min(92, Math.max(8, allTokens[i].y - ny * push)).toFixed(1)
            );
          }
          if (allTokens[j].sector !== 'GOL') {
            allTokens[j].x = Number(
              Math.min(93, Math.max(7, allTokens[j].x + nx * push)).toFixed(1)
            );
            allTokens[j].y = Number(
              Math.min(92, Math.max(8, allTokens[j].y + ny * push)).toFixed(1)
            );
          }
        }
      }
    }
  }

  // Pick ball carrier based on zone
  const activeTokens = homeHasBall ? homeTokens : awayTokens;
  const candidatePool =
    (homeHasBall && activeZone === 'DEF_AWAY') ||
    (!homeHasBall && activeZone === 'DEF_HOME')
      ? activeTokens.filter((t) => t.sector === 'ATA' || t.sector === 'MEI')
      : activeTokens.filter((t) => t.sector !== 'GOL');

  const chosenCarrier =
    candidatePool[Math.floor(rng() * candidatePool.length)] ||
    activeTokens[5] ||
    activeTokens[0];

  // Mark carrier
  if (homeHasBall) {
    homeTokens = homeTokens.map((t) =>
      t.id === chosenCarrier.id ? { ...t, hasBall: true } : t
    );
  } else {
    awayTokens = awayTokens.map((t) =>
      t.id === chosenCarrier.id ? { ...t, hasBall: true } : t
    );
  }

  let ballX = chosenCarrier.x;
  let ballY = chosenCarrier.y;

  let homeGoals = state.homeGoals;
  let awayGoals = state.awayGoals;
  let homeShots = state.homeShots;
  let awayShots = state.awayShots;
  let homeShotsOnTarget = state.homeShotsOnTarget;
  let awayShotsOnTarget = state.awayShotsOnTarget;
  let homeXG = state.homeXG;
  let awayXG = state.awayXG;
  let homeCorners = state.homeCorners;
  let awayCorners = state.awayCorners;
  let homeFouls = state.homeFouls;
  let awayFouls = state.awayFouls;

  const newEvents: MatchEvent[] = [];
  const shotLog: MatchShotRecord[] = [...(state.shotLog || [])];
  const playerPerformances: Record<string, PlayerMatchPerformance> = {};
  if (state.playerPerformances) {
    for (const [pid, perf] of Object.entries(state.playerPerformances)) {
      playerPerformances[pid] = { ...perf };
    }
  }
  for (const tok of [...homeTokens, ...awayTokens]) {
    if (!playerPerformances[tok.id]) {
      playerPerformances[tok.id] = createInitialPlayerPerformance(tok, true);
    }
    const perf = playerPerformances[tok.id];
    const startMin = perf.subbedInMinute ?? 0;
    perf.minutesPlayed = Math.max(perf.minutesPlayed, Math.min(90, nextMinute) - startMin);
    perf.condition = tok.condition;
    perf.injuredInMatch = tok.injuredInMatch;
  }

  const updatePerf = (
    playerId: string,
    updater: (p: PlayerMatchPerformance) => void
  ) => {
    const p = playerPerformances[playerId];
    if (!p) return;
    updater(p);
    p.rating = clampMatchRating(p.rating);
  };

  // Subtle midfield/buildup involvement ticks for ball carrier
  if (nextMinute % 6 === 0 && chosenCarrier) {
    updatePerf(chosenCarrier.id, (p) => {
      p.rating += 0.04;
    });
  }

  const attackingClub = homeHasBall ? homeClub : awayClub;
  const defendingClub = homeHasBall ? awayClub : homeClub;
  const defendingGk = homeHasBall ? awayTokens[0] : homeTokens[0];
  const defendingTeamTokens = homeHasBall ? awayTokens : homeTokens;

  let lastActionLabel = `${chosenCarrier.name} (${attackingClub.abbr}) controla a posse e organiza a jogada no setor ${
    activeZone === 'MIDFIELD' ? 'central' : 'ofensivo'
  }.`;

  // Event generation when in attacking third or midfield buildup
  const eventRoll = rng();
  const isAttackingThird =
    (homeHasBall && activeZone === 'DEF_AWAY') ||
    (!homeHasBall && activeZone === 'DEF_HOME');

  const shotThreshold = isAttackingThird
    ? 0.34 + ((homeHasBall ? homeAtt - awayDef : awayAtt - homeDef) * 0.0035)
    : 0.08;

  if (eventRoll < shotThreshold) {
    // A shot occurs!
    const shooterPool = activeTokens.filter(
      (t) => t.sector === 'ATA' || t.sector === 'MEI'
    );
    const shooter =
      shooterPool[Math.floor(rng() * shooterPool.length)] || chosenCarrier;
    const assisterPool = activeTokens.filter(
      (t) => t.id !== shooter.id && t.sector !== 'GOL'
    );
    const assister =
      assisterPool[Math.floor(rng() * assisterPool.length)] || chosenCarrier;

    const shotXG = Number((0.06 + rng() * (isAttackingThird ? 0.28 : 0.09)).toFixed(2));
    const isBigChance = shotXG >= 0.22;

    let shotZone: MatchShotZone = 'FORA_DA_AREA';
    let shotX = homeHasBall ? 73 + rng() * 9 : 18 + rng() * 9;
    let shotY = 22 + rng() * 56;
    if (isAttackingThird) {
      if (shotXG >= 0.25) {
        shotZone = 'PEQUENA_AREA';
        shotX = homeHasBall ? 91 + rng() * 5 : 4 + rng() * 5;
        shotY = 39 + rng() * 22;
      } else {
        shotZone = 'AREA';
        shotX = homeHasBall ? 83 + rng() * 9 : 8 + rng() * 9;
        shotY = 26 + rng() * 48;
      }
    }
    shotX = Number(shotX.toFixed(1));
    shotY = Number(shotY.toFixed(1));

    if (homeHasBall) {
      homeShots += 1;
      homeXG = Number((homeXG + shotXG).toFixed(2));
    } else {
      awayShots += 1;
      awayXG = Number((awayXG + shotXG).toFixed(2));
    }

    const outcomeRoll = rng();
    const goalProb =
      shotXG * 0.92 +
      ((homeHasBall ? homeAtt - awayDef : awayAtt - homeDef) * 0.003);

    if (outcomeRoll < Math.min(0.42, Math.max(0.09, goalProb))) {
      // GOAL!
      if (homeHasBall) {
        homeGoals += 1;
        homeShotsOnTarget += 1;
        ballX = 98;
        ballY = 50;
      } else {
        awayGoals += 1;
        awayShotsOnTarget += 1;
        ballX = 2;
        ballY = 50;
      }

      updatePerf(shooter.id, (p) => {
        p.goals += 1;
        p.shots += 1;
        p.shotsOnTarget += 1;
        p.xg = Number((p.xg + shotXG).toFixed(2));
        p.rating += 1.0;
      });
      if (assister.id !== shooter.id) {
        updatePerf(assister.id, (p) => {
          p.assists += 1;
          p.keyPasses += 1;
          p.rating += 0.6;
        });
      }
      if (defendingGk) {
        updatePerf(defendingGk.id, (p) => {
          p.rating -= 0.22;
        });
      }
      for (const dt of defendingTeamTokens) {
        if (dt.sector === 'DEF') {
          updatePerf(dt.id, (p) => {
            p.rating -= 0.08;
          });
        }
      }

      shotLog.push({
        id: `shot-goal-${nextMinute}-${shotLog.length}`,
        minute: nextMinute,
        team: possessingTeam,
        shooterId: shooter.id,
        shooterName: shooter.name,
        shooterNumber: shooter.number,
        assistName: assister.id !== shooter.id ? assister.name : undefined,
        x: shotX,
        y: shotY,
        xg: shotXG,
        outcome: 'GOL',
        zone: shotZone,
        isBigChance,
      });

      const goalText = `${nextMinute}' — GOOOL DO ${attackingClub.shortName.toUpperCase()}! ${shooter.name} recebe passe infiltrado de ${assister.name} e finaliza com precisão cirúrgica! (xG: +${shotXG.toFixed(2)})`;
      lastActionLabel = goalText;
      newEvents.push({
        id: `evt-goal-${nextMinute}-${rng()}`,
        minute: nextMinute,
        type: 'GOL',
        team: possessingTeam,
        text: goalText,
        scorerName: shooter.name,
        assistName: assister.name,
        playerId: shooter.id,
        xGAdded: shotXG,
      });
    } else if (outcomeRoll < 0.62) {
      // Saved by Goalkeeper!
      if (homeHasBall) {
        homeShotsOnTarget += 1;
        if (rng() < 0.45) homeCorners += 1;
        ballX = 94;
        ballY = 48 + (rng() - 0.5) * 10;
      } else {
        awayShotsOnTarget += 1;
        if (rng() < 0.45) awayCorners += 1;
        ballX = 6;
        ballY = 48 + (rng() - 0.5) * 10;
      }

      updatePerf(shooter.id, (p) => {
        p.shots += 1;
        p.shotsOnTarget += 1;
        p.xg = Number((p.xg + shotXG).toFixed(2));
        p.rating += isBigChance ? -0.06 : 0.15;
      });
      if (assister.id !== shooter.id) {
        updatePerf(assister.id, (p) => {
          p.keyPasses += 1;
          p.rating += 0.12;
        });
      }
      if (defendingGk) {
        updatePerf(defendingGk.id, (p) => {
          p.saves += 1;
          p.rating += isBigChance ? 0.44 : 0.32;
        });
      }

      shotLog.push({
        id: `shot-save-${nextMinute}-${shotLog.length}`,
        minute: nextMinute,
        team: possessingTeam,
        shooterId: shooter.id,
        shooterName: shooter.name,
        shooterNumber: shooter.number,
        assistName: assister.id !== shooter.id ? assister.name : undefined,
        x: shotX,
        y: shotY,
        xg: shotXG,
        outcome: 'DEFESA',
        zone: shotZone,
        isBigChance,
      });

      const saveText = `${nextMinute}' — Defesa espetacular de ${defendingGk.name}! ${shooter.name} (${attackingClub.abbr}) bateu forte no canto, mas o goleiro salvou!`;
      lastActionLabel = saveText;
      newEvents.push({
        id: `evt-save-${nextMinute}-${rng()}`,
        minute: nextMinute,
        type: 'DEFESA',
        team: possessingTeam,
        text: saveText,
        xGAdded: shotXG,
      });
    } else if (outcomeRoll < 0.70) {
      // Hit the post!
      ballX = homeHasBall ? 96 : 4;
      ballY = 43;

      updatePerf(shooter.id, (p) => {
        p.shots += 1;
        p.xg = Number((p.xg + shotXG).toFixed(2));
        p.rating += 0.14;
      });
      if (assister.id !== shooter.id) {
        updatePerf(assister.id, (p) => {
          p.keyPasses += 1;
          p.rating += 0.1;
        });
      }

      shotLog.push({
        id: `shot-post-${nextMinute}-${shotLog.length}`,
        minute: nextMinute,
        team: possessingTeam,
        shooterId: shooter.id,
        shooterName: shooter.name,
        shooterNumber: shooter.number,
        assistName: assister.id !== shooter.id ? assister.name : undefined,
        x: shotX,
        y: shotY,
        xg: shotXG,
        outcome: 'TRAVE',
        zone: shotZone,
        isBigChance,
      });

      const postText = `${nextMinute}' — NA TRAVE! ${shooter.name} (${attackingClub.abbr}) solta uma bomba da entrada da área e carimba o travessão de ${defendingGk.name}!`;
      lastActionLabel = postText;
      newEvents.push({
        id: `evt-post-${nextMinute}-${rng()}`,
        minute: nextMinute,
        type: 'TRAVE',
        team: possessingTeam,
        text: postText,
        xGAdded: shotXG,
      });
    } else {
      // Shot wide
      ballX = homeHasBall ? 97 : 3;
      ballY = rng() > 0.5 ? 32 : 68;

      updatePerf(shooter.id, (p) => {
        p.shots += 1;
        p.xg = Number((p.xg + shotXG).toFixed(2));
        p.rating += isBigChance ? -0.16 : -0.05;
      });

      shotLog.push({
        id: `shot-wide-${nextMinute}-${shotLog.length}`,
        minute: nextMinute,
        team: possessingTeam,
        shooterId: shooter.id,
        shooterName: shooter.name,
        shooterNumber: shooter.number,
        assistName: assister.id !== shooter.id ? assister.name : undefined,
        x: shotX,
        y: shotY,
        xg: shotXG,
        outcome: 'FORA',
        zone: shotZone,
        isBigChance,
      });

      const wideText = `${nextMinute}' — Pra fora! ${shooter.name} (${attackingClub.abbr}) encontra espaço após passe de ${assister.name}, mas finaliza sobre o travessão.`;
      lastActionLabel = wideText;
      if (shotXG >= 0.14 || nextMinute % 4 === 0) {
        newEvents.push({
          id: `evt-wide-${nextMinute}-${rng()}`,
          minute: nextMinute,
          type: 'CHUTE_FORA',
          team: possessingTeam,
          text: wideText,
          xGAdded: shotXG,
        });
      }
    }
  } else if (eventRoll < shotThreshold + 0.12) {
    // Key tackle or interception
    const defTokens = homeHasBall ? awayTokens : homeTokens;
    const defenders = defTokens.filter(
      (t) => t.sector === 'DEF' || t.sector === 'MEI'
    );
    const tackler =
      defenders[Math.floor(rng() * defenders.length)] || defTokens[2];
    if (tackler) {
      updatePerf(tackler.id, (p) => {
        p.tackles += 1;
        p.rating += 0.24;
      });
    }
    const tackleText = `${nextMinute}' — Desarme preciso de ${tackler.name} (${defendingClub.abbr}), interrompendo a progressão de ${chosenCarrier.name}.`;
    lastActionLabel = tackleText;
    if (nextMinute % 5 === 0) {
      newEvents.push({
        id: `evt-tackle-${nextMinute}-${rng()}`,
        minute: nextMinute,
        type: 'DESARME',
        team: homeHasBall ? 'AWAY' : 'HOME',
        text: tackleText,
      });
    }
  } else if (eventRoll > 0.965) {
    // Yellow card / tactical foul
    const defTokens = homeHasBall ? awayTokens : homeTokens;
    const fouler =
      defTokens[Math.floor(rng() * (defTokens.length - 1)) + 1] || defTokens[2];
    if (fouler) {
      updatePerf(fouler.id, (p) => {
        p.yellowCards += 1;
        p.rating -= 0.35;
      });
    }
    if (homeHasBall) {
      awayFouls += 1;
    } else {
      homeFouls += 1;
    }
    const cardText = `${nextMinute}' — Cartão Amarelo para ${fouler.name} (${defendingClub.abbr}) por falta tática parando o contra-ataque puxado por ${chosenCarrier.name}.`;
    lastActionLabel = cardText;
    newEvents.push({
      id: `evt-yc-${nextMinute}-${rng()}`,
      minute: nextMinute,
      type: 'CARTAO_AMARELO',
      team: homeHasBall ? 'AWAY' : 'HOME',
      text: cardText,
    });
  }

  // Per-minute injury check driven by live fatigue, consecutive matches & pressing intensity
  const inMatchInjuries: InMatchInjuryRecord[] = [
    ...(state.inMatchInjuries || []),
  ];

  if (nextMinute >= 6 && nextMinute <= 89) {
    const checkTeamInjury = (
      teamSide: 'HOME' | 'AWAY',
      tokens: PitchTokenState[],
      club: Club
    ): PitchTokenState[] => {
      const teamInjuriesSoFar = inMatchInjuries.filter(
        (rec) => rec.team === teamSide
      ).length;
      if (teamInjuriesSoFar >= 2) return tokens;

      // Pick one candidate token per minute to evaluate (weighted toward fatigued players)
      const eligible = tokens.filter((t) => !t.injuredInMatch);
      if (eligible.length === 0) return tokens;

      // If already 1 injury this match for this team, only critically fatigued (<64%) players risk a 2nd injury
      const pool =
        teamInjuriesSoFar === 1
          ? eligible.filter((t) => t.condition < 64)
          : eligible;
      if (pool.length === 0) return tokens;

      for (const tok of pool) {
        const sp = userSquadMap.get(tok.id);
        const proxyPlayer = sp || {
          condition: tok.condition,
          age: 26,
          sector: tok.sector,
          attributes: { resistencia: 13 } as Player['attributes'],
          injured: false,
          consecutiveMatches: 0,
        };
        const facilityBonuses = getClubFacilityBonuses(club);
        const rolled = rollMinuteInjuryCheck({
          player: proxyPlayer,
          liveCondition: tok.condition,
          pressingIntensity: club.instructions?.pressingIntensity,
          injuryRiskMultiplier: facilityBonuses.injuryRiskMultiplier,
          rng,
        });
        if (rolled) {
          const rec: InMatchInjuryRecord = {
            playerId: tok.id,
            playerName: tok.name,
            team: teamSide,
            minute: nextMinute,
            injuryType: rolled.injuryType,
            severity: rolled.severity,
            days: rolled.days,
            wasFatigued: rolled.wasFatigued,
          };
          inMatchInjuries.push(rec);

          const fatigueSuffix = rolled.wasFatigued
            ? ' (agravado por desgaste físico)'
            : '';
          const injuryText = `${nextMinute}' — LESÃO! ${tok.name} (${club.abbr}) sente e pede atendimento — ${rolled.injuryType} (~${formatInjuryDurationShort(
            rolled.days
          )})${fatigueSuffix}.`;
          lastActionLabel = injuryText;
          newEvents.push({
            id: `evt-inj-${nextMinute}-${tok.id}`,
            minute: nextMinute,
            type: 'LESAO',
            team: teamSide,
            playerId: tok.id,
            injuryType: rolled.injuryType,
            injuryDays: rolled.days,
            injurySeverity: rolled.severity,
            text: injuryText,
          });

          return tokens.map((t) =>
            t.id === tok.id
              ? {
                  ...t,
                  injuredInMatch: true,
                  condition: Math.min(t.condition, 45),
                }
              : t
          );
        }
      }
      return tokens;
    };

    homeTokens = checkTeamInjury('HOME', homeTokens, homeClub);
    awayTokens = checkTeamInjury('AWAY', awayTokens, awayClub);
  }

  // Check Full Time at minute 90
  let phase: MatchPhase =
    state.phase === 'PRE_MATCH' ? 'FIRST_HALF' : state.phase;
  let isRunning = state.isRunning;
  let homePenalties = state.homePenalties ?? null;
  let awayPenalties = state.awayPenalties ?? null;
  let winnerClubId = state.winnerClubId ?? null;

  if (nextMinute >= 90) {
    phase = 'FULL_TIME';
    isRunning = false;

    // Apply clean-sheet and result bonuses to final individual ratings
    for (const perf of Object.values(playerPerformances)) {
      const conceded = perf.team === 'HOME' ? awayGoals : homeGoals;
      const scored = perf.team === 'HOME' ? homeGoals : awayGoals;
      if (conceded === 0 && perf.minutesPlayed >= 30) {
        if (perf.sector === 'GOL') perf.rating += 0.45;
        else if (perf.sector === 'DEF') perf.rating += 0.25;
      }
      if (scored > conceded && perf.minutesPlayed >= 20) {
        perf.rating += 0.2;
      } else if (scored < conceded && perf.minutesPlayed >= 20) {
        perf.rating -= 0.15;
      }
      perf.rating = clampMatchRating(perf.rating);
    }

    if (state.isKnockout) {
      if (homeGoals > awayGoals) {
        winnerClubId = state.homeClubId;
      } else if (awayGoals > homeGoals) {
        winnerClubId = state.awayClubId;
      } else {
        const homeAdvantage = homeClub.reputation >= awayClub.reputation ? 0.54 : 0.48;
        const homeWinsPens = rng() < homeAdvantage;
        const shootouts: Array<[number, number]> = [
          [5, 4],
          [4, 3],
          [4, 2],
          [5, 3],
          [6, 5],
        ];
        const [wPen, lPen] = shootouts[Math.floor(rng() * shootouts.length)];
        homePenalties = homeWinsPens ? wPen : lPen;
        awayPenalties = homeWinsPens ? lPen : wPen;
        winnerClubId = homeWinsPens ? state.homeClubId : state.awayClubId;
      }
    }

    const winnerClubName =
      winnerClubId === state.homeClubId
        ? homeClub.shortName
        : winnerClubId === state.awayClubId
        ? awayClub.shortName
        : null;

    const penText =
      homePenalties !== null && awayPenalties !== null && winnerClubName
        ? ` Pênaltis: ${homePenalties} x ${awayPenalties} — ${winnerClubName} classificado!`
        : '';

    newEvents.unshift({
      id: `evt-ft-90`,
      minute: 90,
      type: 'FIM',
      team: 'NEUTRAL',
      text: `90' — Apito Final! ${homeClub.name} ${homeGoals} x ${awayGoals} ${awayClub.name}.${penText}`,
    });
    lastActionLabel = `Partida encerrada! ${homeClub.shortName} ${homeGoals} x ${awayGoals} ${awayClub.shortName}.${penText}`;
  }

  // Sync updated ratings & injury status back onto live tokens
  homeTokens = homeTokens.map((t) => {
    const perf = playerPerformances[t.id];
    if (!perf) return t;
    perf.condition = t.condition;
    perf.injuredInMatch = t.injuredInMatch;
    return { ...t, rating: perf.rating };
  });
  awayTokens = awayTokens.map((t) => {
    const perf = playerPerformances[t.id];
    if (!perf) return t;
    perf.condition = t.condition;
    perf.injuredInMatch = t.injuredInMatch;
    return { ...t, rating: perf.rating };
  });

  return {
    ...state,
    minute: Math.min(90, nextMinute),
    phase,
    isRunning,
    homeGoals,
    awayGoals,
    homePenalties,
    awayPenalties,
    winnerClubId,
    homePossessionTicks,
    awayPossessionTicks,
    homeShots,
    awayShots,
    homeShotsOnTarget,
    awayShotsOnTarget,
    homeXG,
    awayXG,
    homeCorners,
    awayCorners,
    homePasses,
    awayPasses,
    homeFouls,
    awayFouls,
    ballX,
    ballY,
    ballCarrierTeam: possessingTeam,
    ballCarrierNumber: chosenCarrier.number,
    ballCarrierName: chosenCarrier.name,
    activeZone,
    lastActionLabel,
    events: [...newEvents, ...state.events].slice(0, 60),
    homeTokens,
    awayTokens,
    inMatchInjuries,
    shotLog,
    playerPerformances,
  };
}

/**
 * Simulates the remaining 9 matches of the round and includes the user's finished match result.
 */
export function simulateRoundFixtures(
  fixtures: RoundFixture[],
  roundNumber: number,
  userMatchResult: {
    fixtureId: string;
    homeGoals: number;
    awayGoals: number;
    homeXG: number;
    awayXG: number;
  },
  clubs: Club[],
  rng: () => number = Math.random
): RoundFixture[] {
  const clubMap = new Map(clubs.map((c) => [c.id, c]));

  return fixtures.map((f) => {
    if (f.roundNumber !== roundNumber) return f;

    if (f.id === userMatchResult.fixtureId) {
      return {
        ...f,
        homeGoals: userMatchResult.homeGoals,
        awayGoals: userMatchResult.awayGoals,
        homeXG: userMatchResult.homeXG,
        awayXG: userMatchResult.awayXG,
        played: true,
      };
    }

    if (f.played) return f;

    const home = clubMap.get(f.homeClubId);
    const away = clubMap.get(f.awayClubId);

    const homePower = home
      ? (home.overallAttack + home.overallMidfield + home.overallDefense) / 3 + 2.0
      : 72;
    const awayPower = away
      ? (away.overallAttack + away.overallMidfield + away.overallDefense) / 3
      : 71;

    const diff = homePower - awayPower;
    const expectedHome = Math.max(0.4, 1.35 + diff * 0.08);
    const expectedAway = Math.max(0.3, 1.05 - diff * 0.07);

    // Sample goals around expected values
    const sampleGoals = (lambda: number) => {
      let goals = 0;
      const steps = 6;
      const p = Math.min(0.55, lambda / steps);
      for (let i = 0; i < steps; i++) {
        if (rng() < p) goals++;
      }
      return goals;
    };

    const homeGoals = sampleGoals(expectedHome);
    const awayGoals = sampleGoals(expectedAway);

    return {
      ...f,
      homeGoals,
      awayGoals,
      homeXG: Number((expectedHome + (rng() - 0.5) * 0.4).toFixed(2)),
      awayXG: Number((expectedAway + (rng() - 0.5) * 0.4).toFixed(2)),
      played: true,
    };
  });
}

/**
 * Updates the 20-club league table with the completed fixtures of a round and sorts by official criteria:
 * Points DESC -> Wins DESC -> Goal Difference DESC -> Goals For DESC.
 */
export function updateStandingsWithRound(
  currentStandings: StandingsRow[],
  roundFixtures: RoundFixture[]
): StandingsRow[] {
  const map = new Map<string, StandingsRow>();
  for (const row of currentStandings) {
    map.set(row.clubId, {
      ...row,
      form: [...row.form],
    });
  }

  for (const fix of roundFixtures) {
    if (!fix.played || fix.homeGoals === null || fix.awayGoals === null) continue;

    const homeRow = map.get(fix.homeClubId);
    const awayRow = map.get(fix.awayClubId);
    if (!homeRow || !awayRow) continue;

    homeRow.played += 1;
    awayRow.played += 1;
    homeRow.goalsFor += fix.homeGoals;
    homeRow.goalsAgainst += fix.awayGoals;
    homeRow.goalDifference = homeRow.goalsFor - homeRow.goalsAgainst;

    awayRow.goalsFor += fix.awayGoals;
    awayRow.goalsAgainst += fix.homeGoals;
    awayRow.goalDifference = awayRow.goalsFor - awayRow.goalsAgainst;

    if (fix.homeGoals > fix.awayGoals) {
      homeRow.won += 1;
      homeRow.points += 3;
      homeRow.form = [...homeRow.form.slice(-4), 'V'];

      awayRow.lost += 1;
      awayRow.form = [...awayRow.form.slice(-4), 'D'];
    } else if (fix.homeGoals < fix.awayGoals) {
      awayRow.won += 1;
      awayRow.points += 3;
      awayRow.form = [...awayRow.form.slice(-4), 'V'];

      homeRow.lost += 1;
      homeRow.form = [...homeRow.form.slice(-4), 'D'];
    } else {
      homeRow.drawn += 1;
      awayRow.drawn += 1;
      homeRow.points += 1;
      awayRow.points += 1;
      homeRow.form = [...homeRow.form.slice(-4), 'E'];
      awayRow.form = [...awayRow.form.slice(-4), 'E'];
    }
  }

  return Array.from(map.values()).sort((a, b) => {
    if (b.points !== a.points) return b.points - a.points;
    if (b.won !== a.won) return b.won - a.won;
    if (b.goalDifference !== a.goalDifference)
      return b.goalDifference - a.goalDifference;
    return b.goalsFor - a.goalsFor;
  });
}
