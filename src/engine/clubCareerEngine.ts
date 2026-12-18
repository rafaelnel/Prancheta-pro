import {
  Club,
  ClubDivision,
  ClubFacilitiesState,
  ClubFinanceLedger,
  FacilityConstructionProject,
  FacilityId,
  InboxMessage,
  ManagerCareerState,
  ManagerClubStint,
  ManagerJobOffer,
  ManagerTrophyRecord,
  MatchHistoryRecord,
  PlayableDivision,
  Player,
  SeasonEndReport,
} from '../types/football';
import {
  getPlayableDivisionForClub,
  getPlayableLeagueShortLabel,
  isEuropeanPlayableDivision,
} from '../data/initialDatabase';
import {
  getClubStadiumRenovationLevel,
  getNextStadiumRenovationQuote,
  getStadiumRenovationTierInfo,
  MAX_STADIUM_CAPACITY,
} from './economyAndEvolution';
import { calculatePlayerOverall } from './playerOverall';
import { selectOptimalTacticsForMatch } from './autoTacticsAndSim';
import { formatCalendarDate, formatCompactBRL } from '../utils/formatters';

export type FacilityLevel = 1 | 2 | 3 | 4 | 5;

export interface FacilityTierSpec {
  level: FacilityLevel;
  title: string;
  effectSummary: string;
  weeksToBuild: number;
  baseCostBrl: number;
}

export interface FacilityDefinition {
  id: FacilityId;
  name: string;
  shortName: string;
  tagline: string;
  impactArea: string;
  tiers: Record<FacilityLevel, FacilityTierSpec>;
}

export const FACILITY_ORDER: FacilityId[] = [
  'CT',
  'STADIUM',
  'YOUTH',
  'MEDICAL',
];

export const FACILITY_DEFINITIONS: Record<FacilityId, FacilityDefinition> = {
  CT: {
    id: 'CT',
    name: 'Centro de Treinamento',
    shortName: 'CT',
    tagline: 'Acelera a evolução pós-jogo e o crescimento anual do elenco.',
    impactArea: 'Evolução de Atributos & OVR',
    tiers: {
      1: {
        level: 1,
        title: 'CT Básico',
        effectSummary: 'Ritmo padrão de evolução',
        weeksToBuild: 0,
        baseCostBrl: 0,
      },
      2: {
        level: 2,
        title: 'CT Profissional',
        effectSummary: '+12% evolução pós-jogo e anual',
        weeksToBuild: 4,
        baseCostBrl: 8_500_000,
      },
      3: {
        level: 3,
        title: 'CT de Alto Rendimento',
        effectSummary: '+24% evolução · menos estagnação',
        weeksToBuild: 6,
        baseCostBrl: 18_000_000,
      },
      4: {
        level: 4,
        title: 'Complexo de Performance',
        effectSummary: '+36% evolução · acelera Sub-23',
        weeksToBuild: 8,
        baseCostBrl: 34_000_000,
      },
      5: {
        level: 5,
        title: 'CT Padrão Mundial',
        effectSummary: '+50% evolução Elite do elenco',
        weeksToBuild: 10,
        baseCostBrl: 56_000_000,
      },
    },
  },
  STADIUM: {
    id: 'STADIUM',
    name: 'Estádio & Arena',
    shortName: 'Estádio',
    tagline: 'Amplia capacidade, lotação base e receita de bilheteria em casa.',
    impactArea: 'Público & Receita de Jogos',
    tiers: {
      1: {
        level: 1,
        title: 'Estrutura Original',
        effectSummary: 'Capacidade original · fidelidade base',
        weeksToBuild: 0,
        baseCostBrl: 0,
      },
      2: {
        level: 2,
        title: 'Conforto & Acessos',
        effectSummary: '+4.000 lugares · +3% ocupação',
        weeksToBuild: 6,
        baseCostBrl: 12_000_000,
      },
      3: {
        level: 3,
        title: 'Anel Superior',
        effectSummary: '+6.500 lugares · +5,5% ocupação',
        weeksToBuild: 8,
        baseCostBrl: 24_000_000,
      },
      4: {
        level: 4,
        title: 'Arena VIP & Camarotes',
        effectSummary: '+8.500 lugares · +8% ocupação',
        weeksToBuild: 10,
        baseCostBrl: 42_000_000,
      },
      5: {
        level: 5,
        title: 'Arena Padrão FIFA Elite',
        effectSummary: '+11.000 lugares · +11% ocupação',
        weeksToBuild: 12,
        baseCostBrl: 68_000_000,
      },
    },
  },
  YOUTH: {
    id: 'YOUTH',
    name: 'Base & Captação',
    shortName: 'Base',
    tagline: 'Eleva a qualidade das safras anuais e a maturação do Sub-20.',
    impactArea: 'Joias da Base & Sub-20',
    tiers: {
      1: {
        level: 1,
        title: 'Captação Regional',
        effectSummary: 'Probabilidade padrão de promessas',
        weeksToBuild: 0,
        baseCostBrl: 0,
      },
      2: {
        level: 2,
        title: 'Academia Estruturada',
        effectSummary: '+12% chance de joias 3,5★–5★',
        weeksToBuild: 4,
        baseCostBrl: 7_500_000,
      },
      3: {
        level: 3,
        title: 'Rede de Olheiros Nacional',
        effectSummary: '+26% chance de joias · evolução Sub-20',
        weeksToBuild: 6,
        baseCostBrl: 16_000_000,
      },
      4: {
        level: 4,
        title: 'Centro de Formação Elite',
        effectSummary: '+42% chance de joias · salto Sub-20',
        weeksToBuild: 8,
        baseCostBrl: 30_000_000,
      },
      5: {
        level: 5,
        title: 'Fábrica Global de Talentos',
        effectSummary: '+60% chance de fenômenos 4,5–5★',
        weeksToBuild: 10,
        baseCostBrl: 50_000_000,
      },
    },
  },
  MEDICAL: {
    id: 'MEDICAL',
    name: 'Departamento Médico',
    shortName: 'DM',
    tagline: 'Reduz o risco de lesões em campo e acelera a recuperação física.',
    impactArea: 'Prevenção & Recuperação Física',
    tiers: {
      1: {
        level: 1,
        title: 'DM Tradicional',
        effectSummary: 'Recuperação e risco padrão',
        weeksToBuild: 0,
        baseCostBrl: 0,
      },
      2: {
        level: 2,
        title: 'Fisiologia Aplicada',
        effectSummary: '-12% lesões · +12% recuperação',
        weeksToBuild: 3,
        baseCostBrl: 6_500_000,
      },
      3: {
        level: 3,
        title: 'Centro de Reabilitação',
        effectSummary: '-22% lesões · +24% rec. · -15% DM',
        weeksToBuild: 5,
        baseCostBrl: 14_500_000,
      },
      4: {
        level: 4,
        title: 'Laboratório Biomecânico',
        effectSummary: '-32% lesões · +36% rec. · -22% DM',
        weeksToBuild: 7,
        baseCostBrl: 26_000_000,
      },
      5: {
        level: 5,
        title: 'DM Ciência de Elite',
        effectSummary: '-42% lesões · +50% rec. · -30% DM',
        weeksToBuild: 9,
        baseCostBrl: 44_000_000,
      },
    },
  },
};

function clampFacilityLevel(value: number): FacilityLevel {
  const rounded = Math.round(value);
  if (rounded <= 1) return 1;
  if (rounded === 2) return 2;
  if (rounded === 3) return 3;
  if (rounded === 4) return 4;
  return 5;
}

function getDivisionCostScale(division: ClubDivision): number {
  if (division === 'B') return 0.45;
  if (
    division === 'PL' ||
    division === 'LALIGA' ||
    division === 'BUNDESLIGA' ||
    division === 'SERIE_A_IT' ||
    division === 'LIGUE_1' ||
    division === 'LIGA_PORTUGAL' ||
    division === 'UCL'
  ) {
    return 1.85;
  }
  if (division === 'WORLD') return 1.35;
  return 1.0;
}

/**
 * Derives a club's normalized facilities state (backward-compatible with older saves).
 * Always stays in sync with `club.stadiumRenovationLevel` (0..4 => stadiumLevel 1..5).
 */
export function getClubFacilities(club: Club): ClubFacilitiesState {
  const syncedStadiumLevel = clampFacilityLevel(
    getClubStadiumRenovationLevel(club) + 1
  );

  if (club.facilities) {
    return {
      ctLevel: clampFacilityLevel(club.facilities.ctLevel),
      stadiumLevel: Math.max(
        syncedStadiumLevel,
        clampFacilityLevel(club.facilities.stadiumLevel)
      ) as FacilityLevel,
      youthLevel: clampFacilityLevel(club.facilities.youthLevel),
      medicalLevel: clampFacilityLevel(club.facilities.medicalLevel),
      activeConstruction: club.facilities.activeConstruction ?? null,
    };
  }

  // Calibrate initial baseline levels from club reputation so elite clubs start slightly ahead
  // while leaving meaningful multi-season progression room up to Level 5.
  const baseLevel: FacilityLevel =
    club.reputation >= 89 ? 3 : club.reputation >= 80 ? 2 : 1;

  return {
    ctLevel: baseLevel,
    stadiumLevel: syncedStadiumLevel,
    youthLevel: baseLevel,
    medicalLevel: club.reputation >= 85 ? 2 : 1,
    activeConstruction: null,
  };
}

export function getFacilityLevel(
  club: Club,
  facilityId: FacilityId
): FacilityLevel {
  const fac = getClubFacilities(club);
  switch (facilityId) {
    case 'CT':
      return fac.ctLevel;
    case 'STADIUM':
      return fac.stadiumLevel;
    case 'YOUTH':
      return fac.youthLevel;
    case 'MEDICAL':
      return fac.medicalLevel;
  }
}

export interface FacilityGameplayBonuses {
  ctEvolutionMultiplier: number; // 1.00 .. 1.50
  youthStarBoostMultiplier: number; // 1.00 .. 1.60
  youthExtraGrowthChance: number; // 0 .. 0.24
  injuryRiskMultiplier: number; // 1.00 .. 0.58
  dailyRecoveryMultiplier: number; // 1.00 .. 1.50
  injuryRehabSpeedMultiplier: number; // 1.00 .. 1.40
}

export function getClubFacilityBonuses(club?: Club | null): FacilityGameplayBonuses {
  if (!club) {
    return {
      ctEvolutionMultiplier: 1,
      youthStarBoostMultiplier: 1,
      youthExtraGrowthChance: 0,
      injuryRiskMultiplier: 1,
      dailyRecoveryMultiplier: 1,
      injuryRehabSpeedMultiplier: 1,
    };
  }

  const fac = getClubFacilities(club);
  const ctTable: Record<FacilityLevel, number> = {
    1: 1.0,
    2: 1.12,
    3: 1.24,
    4: 1.36,
    5: 1.5,
  };
  const youthStarTable: Record<FacilityLevel, number> = {
    1: 1.0,
    2: 1.12,
    3: 1.26,
    4: 1.42,
    5: 1.6,
  };
  const youthGrowthTable: Record<FacilityLevel, number> = {
    1: 0,
    2: 0.06,
    3: 0.12,
    4: 0.18,
    5: 0.24,
  };
  const injuryRiskTable: Record<FacilityLevel, number> = {
    1: 1.0,
    2: 0.88,
    3: 0.78,
    4: 0.68,
    5: 0.58,
  };
  const dailyRecTable: Record<FacilityLevel, number> = {
    1: 1.0,
    2: 1.12,
    3: 1.24,
    4: 1.36,
    5: 1.5,
  };
  const rehabSpeedTable: Record<FacilityLevel, number> = {
    1: 1.0,
    2: 1.08,
    3: 1.18,
    4: 1.28,
    5: 1.4,
  };

  return {
    ctEvolutionMultiplier: ctTable[fac.ctLevel],
    youthStarBoostMultiplier: youthStarTable[fac.youthLevel],
    youthExtraGrowthChance: youthGrowthTable[fac.youthLevel],
    injuryRiskMultiplier: injuryRiskTable[fac.medicalLevel],
    dailyRecoveryMultiplier: dailyRecTable[fac.medicalLevel],
    injuryRehabSpeedMultiplier: rehabSpeedTable[fac.medicalLevel],
  };
}

export interface FacilityUpgradeQuote {
  facilityId: FacilityId;
  currentLevel: FacilityLevel;
  nextLevel: FacilityLevel | null;
  currentTier: FacilityTierSpec;
  nextTier: FacilityTierSpec | null;
  cost: number;
  weeksToBuild: number;
  expectedFinishDate: string | null;
  canAfford: boolean;
  hasOtherActiveWork: boolean;
  isThisFacilityUnderConstruction: boolean;
  canStart: boolean;
  blockReason?: string;
}

export function getNextFacilityUpgradeQuote(params: {
  club: Club;
  facilityId: FacilityId;
  dayOffset: number;
  currentYear: number;
}): FacilityUpgradeQuote {
  const { club, facilityId, dayOffset, currentYear } = params;
  const def = FACILITY_DEFINITIONS[facilityId];
  const facilities = getClubFacilities(club);
  const currentLevel = getFacilityLevel(club, facilityId);
  const currentTier = def.tiers[currentLevel];
  const activeWork = facilities.activeConstruction;
  const isThisUnder = activeWork?.facilityId === facilityId;
  const hasOtherActiveWork = Boolean(activeWork && activeWork.facilityId !== facilityId);

  if (currentLevel >= 5) {
    return {
      facilityId,
      currentLevel,
      nextLevel: null,
      currentTier,
      nextTier: null,
      cost: 0,
      weeksToBuild: 0,
      expectedFinishDate: null,
      canAfford: false,
      hasOtherActiveWork,
      isThisFacilityUnderConstruction: false,
      canStart: false,
      blockReason: 'Nível máximo atingido (Nv. 5/5).',
    };
  }

  const nextLevel = (currentLevel + 1) as FacilityLevel;
  const nextTier = def.tiers[nextLevel];

  let cost: number;
  if (facilityId === 'STADIUM') {
    const stadiumQuote = getNextStadiumRenovationQuote(club);
    cost = stadiumQuote.cost > 0 ? stadiumQuote.cost : nextTier.baseCostBrl;
  } else {
    const scale = getDivisionCostScale(club.division);
    const raw = nextTier.baseCostBrl * scale;
    const step = raw >= 20_000_000 ? 500_000 : 250_000;
    cost = Math.max(2_000_000, Math.round(raw / step) * step);
  }

  const weeksToBuild = nextTier.weeksToBuild;
  const expectedFinishDate = formatCalendarDate(
    dayOffset + weeksToBuild * 7,
    currentYear
  );
  const canAfford = club.cashBalance >= cost;

  let blockReason: string | undefined;
  if (isThisUnder) {
    blockReason = 'Obra já em andamento nesta estrutura.';
  } else if (hasOtherActiveWork && activeWork) {
    blockReason = `Aguarde a conclusão de ${activeWork.title} (${Math.ceil(
      activeWork.daysRemaining / 7
    )} sem. restantes).`;
  } else if (!canAfford) {
    blockReason =
      club.cashBalance < 0
        ? 'Caixa negativo. Equilibre as finanças antes de iniciar obras.'
        : `Saldo insuficiente (${formatCompactBRL(
            Math.max(0, club.cashBalance)
          )} de ${formatCompactBRL(cost)}).`;
  }

  return {
    facilityId,
    currentLevel,
    nextLevel,
    currentTier,
    nextTier,
    cost,
    weeksToBuild,
    expectedFinishDate,
    canAfford,
    hasOtherActiveWork,
    isThisFacilityUnderConstruction: isThisUnder,
    canStart: !isThisUnder && !hasOtherActiveWork && canAfford,
    blockReason,
  };
}

export function startFacilityConstruction(params: {
  club: Club;
  facilityId: FacilityId;
  dayOffset: number;
  currentYear: number;
  financeLedger?: ClubFinanceLedger;
}): {
  success: boolean;
  message: string;
  updatedClub: Club;
  updatedFinanceLedger?: ClubFinanceLedger;
  project?: FacilityConstructionProject;
  inboxMessage?: InboxMessage;
} {
  const { club, facilityId, dayOffset, currentYear, financeLedger } = params;
  const quote = getNextFacilityUpgradeQuote({
    club,
    facilityId,
    dayOffset,
    currentYear,
  });

  if (!quote.canStart || !quote.nextLevel || !quote.nextTier) {
    return {
      success: false,
      message: quote.blockReason || 'Não foi possível iniciar a obra.',
      updatedClub: club,
      updatedFinanceLedger: financeLedger,
    };
  }

  const def = FACILITY_DEFINITIONS[facilityId];
  const startedAtDate = formatCalendarDate(dayOffset, currentYear);
  const totalDays = quote.weeksToBuild * 7;
  const expectedFinishDate =
    quote.expectedFinishDate ||
    formatCalendarDate(dayOffset + totalDays, currentYear);

  const project: FacilityConstructionProject = {
    facilityId,
    title: `${def.name} (Nv.${quote.nextLevel})`,
    fromLevel: quote.currentLevel,
    toLevel: quote.nextLevel,
    cost: quote.cost,
    totalWeeks: quote.weeksToBuild,
    totalDays,
    daysRemaining: totalDays,
    startedAtDate,
    startedYear: currentYear,
    expectedFinishDate,
  };

  const currentFacilities = getClubFacilities(club);
  const updatedClub: Club = {
    ...club,
    cashBalance: club.cashBalance - quote.cost,
    facilities: {
      ...currentFacilities,
      activeConstruction: project,
    },
  };

  const updatedFinanceLedger: ClubFinanceLedger | undefined = financeLedger
    ? {
        ...financeLedger,
        seasonStadiumRenovationSpend:
          (financeLedger.seasonStadiumRenovationSpend || 0) + quote.cost,
      }
    : undefined;

  const inboxMessage: InboxMessage = {
    id: `msg-facility-start-${facilityId}-${Date.now()}`,
    date: `${startedAtDate} · Engenharia`,
    sender: 'Diretoria de Patrimônio',
    senderRole: club.shortName,
    subject: `Obra iniciada: ${project.title} (${quote.weeksToBuild} semanas)`,
    category: 'Diretoria',
    priority: 'positive',
    read: false,
    body: [
      `A diretoria aprovou o investimento de ${formatCompactBRL(
        quote.cost
      )} para elevar ${def.name} ao Nível ${quote.nextLevel} (${
        quote.nextTier.title
      }).`,
      `Prazo estimado no calendário: ${quote.weeksToBuild} semanas (previsão de entrega em ${expectedFinishDate}).`,
    ],
    bulletPoints: [
      `Benefício ao concluir: ${quote.nextTier.effectSummary}`,
      `Investimento debitado do caixa: ${formatCompactBRL(quote.cost)}`,
    ],
  };

  return {
    success: true,
    message: `Obra iniciada: ${project.title} · entrega em ${quote.weeksToBuild} sem.`,
    updatedClub,
    updatedFinanceLedger,
    project,
    inboxMessage,
  };
}

/**
 * Advances active infrastructure construction by `daysElapsed`.
 * When `daysRemaining <= 0`, upgrades the facility level (and stadium capacity/renovation level if STADIUM).
 */
export function advanceClubConstructionByDays(params: {
  club: Club;
  daysElapsed: number;
  dateLabel: string;
}): {
  updatedClub: Club;
  completedProject: FacilityConstructionProject | null;
  inboxMessage: InboxMessage | null;
} {
  const { club, daysElapsed, dateLabel } = params;
  if (daysElapsed <= 0) {
    return { updatedClub: club, completedProject: null, inboxMessage: null };
  }

  const facilities = getClubFacilities(club);
  const active = facilities.activeConstruction;
  if (!active) {
    return { updatedClub: club, completedProject: null, inboxMessage: null };
  }

  const nextDaysRemaining = active.daysRemaining - daysElapsed;
  if (nextDaysRemaining > 0) {
    return {
      updatedClub: {
        ...club,
        facilities: {
          ...facilities,
          activeConstruction: {
            ...active,
            daysRemaining: nextDaysRemaining,
          },
        },
      },
      completedProject: null,
      inboxMessage: null,
    };
  }

  // Construction finished!
  const targetLevel = clampFacilityLevel(active.toLevel);
  const nextFacilities: ClubFacilitiesState = {
    ...facilities,
    activeConstruction: null,
  };

  let nextCapacity = club.capacity;
  let nextStadiumRenovationLevel = getClubStadiumRenovationLevel(club);
  let capacityAdded = 0;

  if (active.facilityId === 'CT') {
    nextFacilities.ctLevel = targetLevel;
  } else if (active.facilityId === 'YOUTH') {
    nextFacilities.youthLevel = targetLevel;
  } else if (active.facilityId === 'MEDICAL') {
    nextFacilities.medicalLevel = targetLevel;
  } else if (active.facilityId === 'STADIUM') {
    nextFacilities.stadiumLevel = targetLevel;
    const mappedRenov = Math.min(4, Math.max(0, targetLevel - 1)) as
      | 0
      | 1
      | 2
      | 3
      | 4;
    nextStadiumRenovationLevel = Math.max(
      nextStadiumRenovationLevel,
      mappedRenov
    ) as 0 | 1 | 2 | 3 | 4;
    const tierInfo = getStadiumRenovationTierInfo(nextStadiumRenovationLevel);
    const projectedCap = Math.min(
      MAX_STADIUM_CAPACITY,
      club.capacity + tierInfo.capacityAdded
    );
    capacityAdded = Math.max(0, projectedCap - club.capacity);
    nextCapacity = projectedCap;
  }

  const def = FACILITY_DEFINITIONS[active.facilityId];
  const tierSpec = def.tiers[targetLevel];

  const updatedClub: Club = {
    ...club,
    capacity: nextCapacity,
    stadiumRenovationLevel: nextStadiumRenovationLevel,
    facilities: nextFacilities,
  };

  const inboxMessage: InboxMessage = {
    id: `msg-facility-done-${active.facilityId}-${targetLevel}-${dateLabel}`,
    date: `${dateLabel} · Patrimônio`,
    sender: 'Diretoria de Patrimônio',
    senderRole: club.shortName,
    subject: `Obra concluída: ${def.name} agora está no Nível ${targetLevel}!`,
    category: 'Diretoria',
    priority: 'positive',
    read: false,
    body: [
      `A modernização de ${def.name} (${tierSpec.title}) foi inaugurada hoje no ${club.shortName}.`,
      active.facilityId === 'STADIUM' && capacityAdded > 0
        ? `A capacidade de ${club.stadium} subiu para ${nextCapacity.toLocaleString(
            'pt-BR'
          )} lugares (+${capacityAdded.toLocaleString('pt-BR')}).`
        : `Os novos ganhos estruturais já estão ativos e impactando diretamente o desempenho do clube.`,
    ],
    bulletPoints: [
      `Novo status: Nível ${targetLevel}/5 · ${tierSpec.title}`,
      `Bônus ativo: ${tierSpec.effectSummary}`,
    ],
  };

  return {
    updatedClub,
    completedProject: { ...active, daysRemaining: 0 },
    inboxMessage,
  };
}

// ============================================================================
// MANAGER CAREER PROGRESSION, TROPHY ROOM & END-OF-SEASON JOB OFFERS
// ============================================================================

export interface ManagerLevelInfo {
  level: number;
  title: string;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
}

export function getManagerLevelInfo(xp: number): ManagerLevelInfo {
  const safeXp = Math.max(0, Math.floor(xp));
  let level = 1;
  let threshold = 0;
  let step = 120;

  while (level < 25 && safeXp >= threshold + step) {
    threshold += step;
    level += 1;
    step = Math.round(120 + (level - 1) * 55);
  }

  const currentLevelXp = safeXp - threshold;
  const nextLevelXp = level >= 25 ? step : step;
  const progressPct =
    level >= 25
      ? 100
      : Math.min(100, Math.round((currentLevelXp / nextLevelXp) * 100));

  let title = 'Técnico Promissor';
  if (level >= 18) title = 'Lenda Mundial';
  else if (level >= 13) title = 'Ídolo Continental';
  else if (level >= 9) title = 'Técnico de Elite';
  else if (level >= 5) title = 'Estrategista Nacional';
  else if (level >= 3) title = 'Treinador Consolidado';

  return {
    level,
    title,
    currentLevelXp,
    nextLevelXp,
    progressPct,
  };
}

export function createInitialManagerCareer(
  club: Club,
  seasonYear: number
): ManagerCareerState {
  const initialRep = Math.min(
    82,
    Math.max(54, Math.round(club.reputation - 10))
  );
  const divLabel = getPlayableLeagueShortLabel(getPlayableDivisionForClub(club));

  return {
    reputation: initialRep,
    xp: 0,
    level: 1,
    totalMatches: 0,
    totalWins: 0,
    totalDraws: 0,
    totalLosses: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    trophies: [],
    stints: [
      {
        clubId: club.id,
        clubName: club.shortName,
        divisionLabel: divLabel,
        startYear: seasonYear,
        matches: 0,
        wins: 0,
        draws: 0,
        losses: 0,
        trophiesWon: 0,
      },
    ],
    jobOffers: [],
    processedMatchIds: [],
  };
}

/**
 * Ensures an existing save has a populated ManagerCareerState,
 * retroactively hydrating W/D/L and XP from `matchHistory` if upgrading an older save.
 */
export function ensureManagerCareer(params: {
  existing?: ManagerCareerState | null;
  club: Club;
  seasonYear: number;
  matchHistory?: MatchHistoryRecord[];
}): ManagerCareerState {
  const { existing, club, seasonYear, matchHistory = [] } = params;
  if (existing && Array.isArray(existing.stints) && existing.stints.length > 0) {
    return {
      ...existing,
      jobOffers: existing.jobOffers || [],
      trophies: existing.trophies || [],
      processedMatchIds: existing.processedMatchIds || [],
    };
  }

  let career = createInitialManagerCareer(club, seasonYear);
  for (const record of matchHistory) {
    career = recordManagerMatchResult(career, record, club);
  }
  return career;
}

export function recordManagerMatchResult(
  career: ManagerCareerState,
  record: MatchHistoryRecord,
  userClub: Club
): ManagerCareerState {
  const processed = new Set(career.processedMatchIds || []);
  if (processed.has(record.id)) {
    return career;
  }
  processed.add(record.id);

  const isHome = record.homeClubId === userClub.id;
  const isAway = record.awayClubId === userClub.id;
  if (!isHome && !isAway) {
    return career;
  }

  const gf = isHome ? record.homeGoals : record.awayGoals;
  const ga = isHome ? record.awayGoals : record.homeGoals;

  let outcome: 'W' | 'D' | 'L' = 'D';
  if (gf > ga) outcome = 'W';
  else if (gf < ga) outcome = 'L';
  else if (record.winnerClubId) {
    outcome = record.winnerClubId === userClub.id ? 'W' : 'L';
  }

  const isBigComp =
    record.competition === 'LIBERTADORES' ||
    record.competition === 'CHAMPIONS_LEAGUE' ||
    record.competition === 'MUNDIAL' ||
    record.competition === 'SUPER_MUNDIAL';

  const xpGain =
    outcome === 'W'
      ? isBigComp
        ? 40
        : 24
      : outcome === 'D'
      ? isBigComp
        ? 16
        : 10
      : 4;

  const repDelta =
    outcome === 'W'
      ? isBigComp
        ? 0.55
        : 0.25
      : outcome === 'D'
      ? 0.03
      : -0.2;

  const nextXp = career.xp + xpGain;
  const levelInfo = getManagerLevelInfo(nextXp);
  const nextRep = Number(
    Math.min(99, Math.max(40, career.reputation + repDelta)).toFixed(2)
  );

  const stints = [...career.stints];
  const currentIdx = stints.findIndex(
    (s) => s.clubId === userClub.id && s.endYear === undefined
  );
  if (currentIdx >= 0) {
    const s = stints[currentIdx];
    stints[currentIdx] = {
      ...s,
      matches: s.matches + 1,
      wins: s.wins + (outcome === 'W' ? 1 : 0),
      draws: s.draws + (outcome === 'D' ? 1 : 0),
      losses: s.losses + (outcome === 'L' ? 1 : 0),
    };
  } else {
    stints.unshift({
      clubId: userClub.id,
      clubName: userClub.shortName,
      divisionLabel: getPlayableLeagueShortLabel(
        getPlayableDivisionForClub(userClub)
      ),
      startYear: record.seasonYear,
      matches: 1,
      wins: outcome === 'W' ? 1 : 0,
      draws: outcome === 'D' ? 1 : 0,
      losses: outcome === 'L' ? 1 : 0,
      trophiesWon: 0,
    });
  }

  return {
    ...career,
    xp: nextXp,
    level: levelInfo.level,
    reputation: nextRep,
    totalMatches: career.totalMatches + 1,
    totalWins: career.totalWins + (outcome === 'W' ? 1 : 0),
    totalDraws: career.totalDraws + (outcome === 'D' ? 1 : 0),
    totalLosses: career.totalLosses + (outcome === 'L' ? 1 : 0),
    goalsFor: career.goalsFor + gf,
    goalsAgainst: career.goalsAgainst + ga,
    stints,
    processedMatchIds: Array.from(processed).slice(-250),
  };
}

function getClubAverageSquadOvr(
  club: Club,
  aiSquads: Record<string, Player[]>
): number {
  const roster = aiSquads[club.id];
  if (roster && roster.length > 0) {
    const top11 = [...roster]
      .map((p) => calculatePlayerOverall(p.attributes, p.position))
      .sort((a, b) => b - a)
      .slice(0, 11);
    return Math.round(top11.reduce((s, v) => s + v, 0) / top11.length);
  }
  return Math.round(
    (club.overallAttack + club.overallMidfield + club.overallDefense) / 3
  );
}

/**
 * Generates 2 to 4 realistic end-of-season job offers from other playable clubs
 * based on the manager's earned reputation & campaign performance.
 */
export function generateEndOfSeasonJobOffers(params: {
  career: ManagerCareerState;
  report: SeasonEndReport;
  userClub: Club;
  clubs: Club[];
  aiSquads: Record<string, Player[]>;
  rng?: () => number;
}): ManagerJobOffer[] {
  const { career, report, userClub, clubs, aiSquads, rng = Math.random } = params;

  const playableDivisions = new Set<PlayableDivision>([
    'A',
    'B',
    'PL',
    'LALIGA',
    'BUNDESLIGA',
    'SERIE_A_IT',
    'LIGUE_1',
    'LIGA_PORTUGAL',
  ]);

  const candidates = clubs.filter(
    (c) =>
      c.id !== userClub.id &&
      playableDivisions.has(c.division as PlayableDivision)
  );
  if (candidates.length === 0) return [];

  const rep = Math.round(career.reputation);
  const strongCampaign =
    report.userFinalRank <= 4 ||
    report.userPromoted ||
    report.cdbChampionId === userClub.id ||
    report.libChampionId === userClub.id ||
    report.uclChampionId === userClub.id;

  const maxTargetRep = Math.min(97, rep + (strongCampaign ? 10 : 4));
  const minTargetRep = Math.max(64, rep - 12);

  const scored = candidates
    .filter((c) => c.reputation >= minTargetRep && c.reputation <= maxTargetRep)
    .map((c) => {
      const cDiv = getPlayableDivisionForClub(c);
      const userDiv = getPlayableDivisionForClub(userClub);
      const sameRegion =
        isEuropeanPlayableDivision(cDiv) === isEuropeanPlayableDivision(userDiv);
      const repFit = 12 - Math.abs(c.reputation - (rep + (strongCampaign ? 3 : -1)));
      const crossLeagueBonus = !sameRegion && rep >= 76 ? 5 : 0;
      const stepUpBonus =
        strongCampaign && c.reputation > userClub.reputation ? 4 : 0;
      return {
        club: c,
        score: repFit + crossLeagueBonus + stepUpBonus + rng() * 6,
      };
    })
    .sort((a, b) => b.score - a.score);

  const pool =
    scored.length >= 2
      ? scored
      : candidates
          .map((club) => ({
            club,
            score: 20 - Math.abs(club.reputation - rep) + rng() * 5,
          }))
          .sort((a, b) => b.score - a.score);

  const desiredCount = strongCampaign ? 3 : 2;
  const picked: Club[] = [];
  const usedLeagues = new Set<string>();

  for (const item of pool) {
    if (picked.length >= desiredCount) break;
    const div = getPlayableDivisionForClub(item.club);
    // Prefer league diversity once we already have 2 clubs from the same league
    const sameLeagueCount = picked.filter(
      (p) => getPlayableDivisionForClub(p) === div
    ).length;
    if (sameLeagueCount >= 2 && pool.length > desiredCount + 3) continue;
    picked.push(item.club);
    usedLeagues.add(div);
  }

  return picked.map((club, idx) => {
    const div = getPlayableDivisionForClub(club);
    const divLabel = getPlayableLeagueShortLabel(div);
    const avgOvr = getClubAverageSquadOvr(club, aiSquads);
    const isStepUp = club.reputation >= userClub.reputation + 2;
    const isEuro = isEuropeanPlayableDivision(div);

    const projectHeadline = isStepUp
      ? isEuro
        ? `Convite europeu: liderar projeto ambicioso na ${divLabel}`
        : `Salto na carreira: assumir gigante na ${divLabel}`
      : club.division === 'B'
      ? `Missão acesso: recolocar o ${club.shortName} na elite`
      : `Novo desafio: comandar reformulação competitiva na ${divLabel}`;

    const objective =
      club.reputation >= 88
        ? `Disputar título da ${divLabel} e chegar às fases finais continentais`
        : club.reputation >= 80
        ? `Classificar para o G-4 da ${divLabel} e brigar por taças`
        : club.division === 'B'
        ? `Conquistar o acesso à Série A`
        : `Garantir permanência tranquila e vaga continental na ${divLabel}`;

    return {
      id: `job-${report.seasonYear}-${club.id}-${idx + 1}`,
      seasonYear: report.seasonYear,
      clubId: club.id,
      clubName: club.name,
      clubShortName: club.shortName,
      clubAbbr: club.abbr,
      clubPrimaryColor: club.primaryColor,
      division: div,
      divisionLabel: divLabel,
      reputation: club.reputation,
      cashBalance: club.cashBalance,
      squadAvgOvr: avgOvr,
      projectHeadline,
      objective,
      status: 'PENDING',
    };
  });
}

/**
 * Processes end-of-season trophies, reputation/XP rewards, and generates job offers.
 * Idempotent per `report.seasonYear`.
 */
export function applySeasonEndManagerProgression(params: {
  career: ManagerCareerState;
  report: SeasonEndReport;
  userClub: Club;
  clubs: Club[];
  aiSquads: Record<string, Player[]>;
  rng?: () => number;
}): {
  updatedCareer: ManagerCareerState;
  newTrophies: ManagerTrophyRecord[];
  offersInboxMessage: InboxMessage | null;
} {
  const { career, report, userClub, clubs, aiSquads, rng } = params;

  if (career.lastProcessedSeasonYear === report.seasonYear) {
    return {
      updatedCareer: career,
      newTrophies: [],
      offersInboxMessage: null,
    };
  }

  const newTrophies: ManagerTrophyRecord[] = [];
  const addTrophy = (
    competition: string,
    tier: ManagerTrophyRecord['tier']
  ) => {
    const id = `trophy-${report.seasonYear}-${userClub.id}-${competition}`;
    if (!career.trophies.some((t) => t.id === id)) {
      newTrophies.push({
        id,
        year: report.seasonYear,
        competition,
        clubId: userClub.id,
        clubName: userClub.shortName,
        tier,
      });
    }
  };

  if (report.serieAChampionId === userClub.id) {
    addTrophy('Brasileirão Série A', 'LEAGUE');
  }
  if (report.serieBChampionId === userClub.id) {
    addTrophy('Brasileirão Série B', 'LEAGUE');
  }
  if (report.premierLeagueChampionId === userClub.id) {
    addTrophy('Premier League', 'LEAGUE');
  }
  if (report.laLigaChampionId === userClub.id) {
    addTrophy('La Liga', 'LEAGUE');
  }
  if (report.bundesligaChampionId === userClub.id) {
    addTrophy('Bundesliga', 'LEAGUE');
  }
  if (report.serieAItChampionId === userClub.id) {
    addTrophy('Serie A Italiana', 'LEAGUE');
  }
  if (report.ligue1ChampionId === userClub.id) {
    addTrophy('Ligue 1', 'LEAGUE');
  }
  if (report.ligaPortugalChampionId === userClub.id) {
    addTrophy('Liga Portugal', 'LEAGUE');
  }
  if (report.cdbChampionId === userClub.id) {
    addTrophy('Copa do Brasil', 'DOMESTIC_CUP');
  }
  if (report.libChampionId === userClub.id) {
    addTrophy('Copa Libertadores', 'CONTINENTAL');
  }
  if (report.uclChampionId === userClub.id) {
    addTrophy('UEFA Champions League', 'CONTINENTAL');
  }
  if (report.mundialChampionId === userClub.id) {
    addTrophy('Mundial de Clubes', 'WORLD');
  }
  if (report.superMundialChampionId === userClub.id) {
    addTrophy('Super Mundial de Clubes', 'WORLD');
  }

  let seasonXpBonus = 60;
  let seasonRepDelta = 0;

  for (const t of newTrophies) {
    if (t.tier === 'WORLD') {
      seasonXpBonus += 320;
      seasonRepDelta += 6;
    } else if (t.tier === 'CONTINENTAL') {
      seasonXpBonus += 260;
      seasonRepDelta += 5;
    } else if (t.tier === 'LEAGUE') {
      seasonXpBonus += 200;
      seasonRepDelta += 4;
    } else {
      seasonXpBonus += 150;
      seasonRepDelta += 3;
    }
  }

  if (report.userPromoted) {
    seasonXpBonus += 120;
    seasonRepDelta += 3;
  } else if (report.userRelegated) {
    seasonRepDelta -= 4;
  } else if (report.userFinalRank <= 4) {
    seasonXpBonus += 90;
    seasonRepDelta += 2;
  } else if (report.userFinalRank <= 8) {
    seasonXpBonus += 40;
    seasonRepDelta += 1;
  }

  const nextXp = career.xp + seasonXpBonus;
  const levelInfo = getManagerLevelInfo(nextXp);
  const nextRep = Math.min(99, Math.max(45, Math.round(career.reputation + seasonRepDelta)));

  const nextStints = career.stints.map((s) =>
    s.clubId === userClub.id && s.endYear === undefined
      ? { ...s, trophiesWon: s.trophiesWon + newTrophies.length }
      : s
  );

  const interimCareer: ManagerCareerState = {
    ...career,
    xp: nextXp,
    level: levelInfo.level,
    reputation: nextRep,
    trophies: [...newTrophies, ...career.trophies],
    stints: nextStints,
    lastProcessedSeasonYear: report.seasonYear,
  };

  const jobOffers = generateEndOfSeasonJobOffers({
    career: interimCareer,
    report,
    userClub,
    clubs,
    aiSquads,
    rng,
  });

  const updatedCareer: ManagerCareerState = {
    ...interimCareer,
    jobOffers,
  };

  const offersInboxMessage: InboxMessage | null =
    jobOffers.length > 0
      ? {
          id: `msg-manager-offers-${report.seasonYear}`,
          date: `Fim de ${report.seasonYear} · Carreira`,
          sender: 'Agente do Treinador',
          senderRole: 'Mercado de Técnicos',
          subject: `${jobOffers.length} propostas de emprego recebidas para ${
            report.seasonYear + 1
          }!`,
          category: 'Diretoria',
          priority: 'positive',
          read: false,
          body: [
            `Seu trabalho à frente do ${userClub.shortName} despertou interesse no mercado. Chegaram ${jobOffers.length} propostas oficiais para a próxima temporada.`,
            `Abra o modal Clube & Carreira na aba Propostas para avaliar os projetos ou seguir no ${userClub.shortName}.`,
          ],
          bulletPoints: jobOffers.map(
            (o) =>
              `${o.clubShortName} (${o.divisionLabel} · Rep. ${o.reputation} · Elenco OVR ${o.squadAvgOvr}) — ${o.objective}`
          ),
        }
      : null;

  return {
    updatedCareer,
    newTrophies,
    offersInboxMessage,
  };
}

/**
 * Transitions the manager's career state and squads when accepting a job offer at season end.
 */
export function buildClubSwitchSquadsAndCareer(params: {
  career: ManagerCareerState;
  offer: ManagerJobOffer;
  oldClubId: string;
  oldUserSquad: Player[];
  aiSquads: Record<string, Player[]>;
  clubs: Club[];
  seasonYear: number;
}): {
  nextUserClubId: string;
  nextUserSquad: Player[];
  nextAiSquads: Record<string, Player[]>;
  nextCareer: ManagerCareerState;
} {
  const {
    career,
    offer,
    oldClubId,
    oldUserSquad,
    aiSquads,
    clubs,
    seasonYear,
  } = params;

  const targetClub =
    clubs.find((c) => c.id === offer.clubId) || clubs[0];
  const incomingRawSquad = aiSquads[offer.clubId] || [];

  // Ensure the new club has a valid 11-player starting XI assigned to formation slots
  const pickedXI =
    incomingRawSquad.length >= 11
      ? selectOptimalTacticsForMatch({
          squad: incomingRawSquad,
          userClub: targetClub,
          opponentClub: targetClub,
          isUserHome: true,
        }).updatedSquad
      : incomingRawSquad;

  const nextAiSquads: Record<string, Player[]> = {
    ...aiSquads,
    [oldClubId]: oldUserSquad,
  };
  delete nextAiSquads[offer.clubId];

  const nextStints: ManagerClubStint[] = career.stints.map((s) =>
    s.clubId === oldClubId && s.endYear === undefined
      ? { ...s, endYear: seasonYear }
      : s
  );

  nextStints.unshift({
    clubId: targetClub.id,
    clubName: targetClub.shortName,
    divisionLabel: offer.divisionLabel,
    startYear: seasonYear + 1,
    matches: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    trophiesWon: 0,
  });

  const nextOffers: ManagerJobOffer[] = career.jobOffers.map((o) =>
    o.id === offer.id
      ? { ...o, status: 'ACCEPTED' }
      : o.status === 'PENDING'
      ? { ...o, status: 'REJECTED' }
      : o
  );

  const nextCareer: ManagerCareerState = {
    ...career,
    stints: nextStints,
    jobOffers: nextOffers,
  };

  return {
    nextUserClubId: targetClub.id,
    nextUserSquad: pickedXI,
    nextAiSquads,
    nextCareer,
  };
}
