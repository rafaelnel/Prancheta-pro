import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Check,
  Clock,
  Dumbbell,
  GraduationCap,
  HeartPulse,
  Landmark,
  Trophy,
  X,
} from 'lucide-react';
import {
  Club,
  FacilityId,
  ManagerCareerState,
} from '../types/football';
import {
  FACILITY_DEFINITIONS,
  FACILITY_ORDER,
  getClubFacilities,
  getClubFacilityBonuses,
  getManagerLevelInfo,
  getNextFacilityUpgradeQuote,
} from '../engine/clubCareerEngine';
import { formatCompactBRL } from '../utils/formatters';
import { ClubBadge } from './ClubBadge';

export type ClubCareerModalTab = 'INFRA' | 'CAREER' | 'OFFERS';

interface ClubCareerModalProps {
  isOpen: boolean;
  initialTab?: ClubCareerModalTab;
  userClub: Club;
  clubs: Club[];
  managerName: string;
  managerCareer: ManagerCareerState;
  dayOffset: number;
  seasonYear: number;
  onClose: () => void;
  onStartFacilityConstruction: (facilityId: FacilityId) => void;
  onAcceptJobOffer: (offerId: string) => void;
  onRejectJobOffer: (offerId: string) => void;
}

const FACILITY_ICONS: Record<FacilityId, React.ComponentType<{ className?: string }>> = {
  CT: Dumbbell,
  STADIUM: Landmark,
  YOUTH: GraduationCap,
  MEDICAL: HeartPulse,
};

export const ClubCareerModal: React.FC<ClubCareerModalProps> = ({
  isOpen,
  initialTab = 'INFRA',
  userClub,
  clubs,
  managerName,
  managerCareer,
  dayOffset,
  seasonYear,
  onClose,
  onStartFacilityConstruction,
  onAcceptJobOffer,
  onRejectJobOffer,
}) => {
  const [activeTab, setActiveTab] = useState<ClubCareerModalTab>(initialTab);
  const [confirmOfferId, setConfirmOfferId] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setActiveTab(initialTab);
      setConfirmOfferId(null);
    }
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const facilities = useMemo(() => getClubFacilities(userClub), [userClub]);
  const activeBonuses = useMemo(() => getClubFacilityBonuses(userClub), [userClub]);
  const levelInfo = useMemo(
    () => getManagerLevelInfo(managerCareer.xp),
    [managerCareer.xp]
  );

  const pendingOffers = useMemo(
    () => managerCareer.jobOffers.filter((o) => o.status === 'PENDING'),
    [managerCareer.jobOffers]
  );

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);

  if (!isOpen) return null;

  const activeWork = facilities.activeConstruction;
  const activeWorkDef = activeWork ? FACILITY_DEFINITIONS[activeWork.facilityId] : null;
  const activeWorkProgressPct = activeWork
    ? Math.max(
        4,
        Math.min(
          100,
          Math.round(
            ((activeWork.totalDays - activeWork.daysRemaining) /
              Math.max(1, activeWork.totalDays)) *
              100
          )
        )
      )
    : 0;
  const activeWorkWeeksLeft = activeWork
    ? Math.max(1, Math.ceil(activeWork.daysRemaining / 7))
    : 0;

  const totalPlayed = managerCareer.totalMatches;
  const winRatePct =
    totalPlayed > 0
      ? Math.round(
          ((managerCareer.totalWins * 3 + managerCareer.totalDraws) /
            (totalPlayed * 3)) *
            100
        )
      : 0;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-2.5 sm:p-5"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Gestão do Clube e Carreira"
      data-testid="club-career-modal"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-[#0e1118] border border-white/10 rounded-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header */}
        <div className="shrink-0 flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 border-b border-white/8 bg-[#121620]">
          <div className="flex items-center gap-3 min-w-0">
            <ClubBadge
              clubId={userClub.id}
              abbr={userClub.abbr}
              name={userClub.shortName}
              primaryColor={userClub.primaryColor}
              size="sm"
            />
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-bold text-white tracking-tight truncate">
                Gestão do Clube &amp; Carreira
              </h2>
              <p className="text-[11px] sm:text-xs text-zinc-400 truncate">
                {userClub.shortName} · {managerName} · {levelInfo.title} (Nv.{' '}
                <span className="tabular-nums text-zinc-200">{levelInfo.level}</span>)
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 sm:gap-4 shrink-0">
            <div className="hidden sm:flex flex-col items-end">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500">
                Caixa do Clube
              </span>
              <span className="text-sm font-bold text-[#b5ff00] tabular-nums">
                {formatCompactBRL(userClub.cashBalance)}
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar gestão do clube"
              className="p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Cash Line + Navigation Tabs */}
        <div className="shrink-0 border-b border-white/8 bg-[#10141d] px-4 sm:px-6">
          <div className="sm:hidden flex items-center justify-between pt-2.5 pb-1 text-xs">
            <span className="text-zinc-500">Caixa disponível</span>
            <span className="font-bold text-[#b5ff00] tabular-nums">
              {formatCompactBRL(userClub.cashBalance)}
            </span>
          </div>
          <div className="grid grid-cols-3 sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => setActiveTab('INFRA')}
              data-testid="club-career-tab-infra"
              className={`relative flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
                activeTab === 'INFRA'
                  ? 'border-[#b5ff00] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Infraestrutura</span>
              <span className="sm:hidden">Estrutura</span>
              {activeWork && (
                <span className="w-1.5 h-1.5 rounded-full bg-[#b5ff00] shrink-0" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('CAREER')}
              data-testid="club-career-tab-career"
              className={`relative flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
                activeTab === 'CAREER'
                  ? 'border-[#b5ff00] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Trophy className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Carreira &amp; Troféus</span>
              <span className="sm:hidden">Carreira</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('OFFERS')}
              data-testid="club-career-tab-offers"
              className={`relative flex items-center justify-center sm:justify-start gap-1.5 sm:gap-2 px-2 sm:px-3.5 py-2.5 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer border-b-2 ${
                activeTab === 'OFFERS'
                  ? 'border-[#b5ff00] text-white'
                  : 'border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Briefcase className="w-3.5 h-3.5 shrink-0" />
              <span>
                Propostas
                {pendingOffers.length > 0 ? ` (${pendingOffers.length})` : ''}
              </span>
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 sm:py-5 space-y-5">
          {activeTab === 'INFRA' && (
            <>
              {/* Active Construction Strip or Rules Note */}
              {activeWork && activeWorkDef ? (
                <div
                  className="rounded-lg border border-[#b5ff00]/30 bg-[#151c14] px-4 py-3 space-y-2"
                  data-testid="active-construction-banner"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
                    <div className="flex items-center gap-2 text-white font-semibold">
                      <Clock className="w-4 h-4 text-[#b5ff00] shrink-0" />
                      <span>
                        Obra em andamento: {activeWorkDef.name} (Nv.{' '}
                        <span className="tabular-nums">{activeWork.fromLevel}</span> → Nv.{' '}
                        <span className="tabular-nums">{activeWork.toLevel}</span>)
                      </span>
                    </div>
                    <div className="text-xs text-[#b5ff00] font-semibold tabular-nums">
                      Restam {activeWork.daysRemaining} dias (~{activeWorkWeeksLeft}{' '}
                      {activeWorkWeeksLeft === 1 ? 'sem.' : 'sem.'})
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#b5ff00] transition-all duration-300"
                      style={{ width: `${activeWorkProgressPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                    <span>
                      Progresso: <strong className="text-zinc-200 tabular-nums">{activeWorkProgressPct}%</strong> · Avança automaticamente com o calendário
                    </span>
                    <span>Previsão: {activeWork.expectedFinishDate}</span>
                  </div>
                </div>
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 pb-1 border-b border-white/6">
                  <span>
                    Evolua as 4 estruturas do clube (Nível 1 a 5). Obras avançam em semanas conforme o calendário corre.
                  </span>
                  <span className="text-zinc-300 tabular-nums">
                    CT Nv.{facilities.ctLevel} · Estádio Nv.{facilities.stadiumLevel} · Base Nv.
                    {facilities.youthLevel} · DM Nv.{facilities.medicalLevel}
                  </span>
                </div>
              )}

              {/* 4 Facility Cards */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {FACILITY_ORDER.map((fid) => {
                  const def = FACILITY_DEFINITIONS[fid];
                  const Icon = FACILITY_ICONS[fid];
                  const quote = getNextFacilityUpgradeQuote({
                    club: userClub,
                    facilityId: fid,
                    dayOffset,
                    currentYear: seasonYear,
                  });
                  const currentTier = def.tiers[quote.currentLevel];
                  const nextTier = quote.nextLevel ? def.tiers[quote.nextLevel] : null;
                  const isThisBuilding = activeWork?.facilityId === fid;

                  return (
                    <div
                      key={fid}
                      data-testid={`facility-card-${fid}`}
                      className={`rounded-lg border p-4 flex flex-col justify-between gap-3.5 transition-colors ${
                        isThisBuilding
                          ? 'bg-[#151c14] border-[#b5ff00]/35'
                          : 'bg-[#141822] border-white/8'
                      }`}
                    >
                      <div className="space-y-3">
                        {/* Title + Level */}
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-8 h-8 rounded-lg bg-white/6 flex items-center justify-center shrink-0 mt-0.5">
                              <Icon className="w-4 h-4 text-[#b5ff00]" />
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-bold text-white leading-tight">
                                {def.name}
                              </h3>
                              <p className="text-[11px] text-zinc-400 mt-0.5">
                                {def.impactArea}
                              </p>
                            </div>
                          </div>
                          <span className="text-xs font-bold text-white tabular-nums shrink-0">
                            Nv. {quote.currentLevel}/5
                          </span>
                        </div>

                        {/* 5-step Level Bar */}
                        <div className="grid grid-cols-5 gap-1">
                          {([1, 2, 3, 4, 5] as const).map((step) => {
                            const filled = step <= quote.currentLevel;
                            const buildingStep =
                              isThisBuilding && step === activeWork?.toLevel;
                            return (
                              <div
                                key={step}
                                className={`h-1.5 rounded-sm ${
                                  filled
                                    ? 'bg-[#b5ff00]'
                                    : buildingStep
                                    ? 'bg-[#b5ff00]/40'
                                    : 'bg-white/10'
                                }`}
                              />
                            );
                          })}
                        </div>

                        {/* Current vs Next Impact */}
                        <div className="space-y-1.5 text-xs">
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-zinc-500 shrink-0">Atual</span>
                            <span className="text-zinc-200 text-right font-medium">
                              {currentTier.title} · {currentTier.effectSummary}
                            </span>
                          </div>
                          {fid === 'STADIUM' && (
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-zinc-500 shrink-0">Capacidade</span>
                              <span className="text-zinc-300 text-right tabular-nums">
                                {userClub.stadium} · {userClub.capacity.toLocaleString('pt-BR')}{' '}
                                lugares
                              </span>
                            </div>
                          )}
                          {nextTier && quote.nextLevel && (
                            <div className="flex items-baseline justify-between gap-2">
                              <span className="text-[#b5ff00]/80 shrink-0">
                                Nv. {quote.nextLevel}
                              </span>
                              <span className="text-zinc-300 text-right">
                                {nextTier.effectSummary}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Footer Action */}
                      <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-3">
                        {isThisBuilding && activeWork ? (
                          <>
                            <div className="text-xs text-[#b5ff00] font-medium tabular-nums">
                              Em obras · {activeWork.daysRemaining}d restantes
                            </div>
                            <span className="text-[11px] text-zinc-400 whitespace-nowrap">
                              {activeWork.expectedFinishDate}
                            </span>
                          </>
                        ) : quote.nextLevel === null ? (
                          <div className="flex items-center gap-1.5 text-xs text-[#b5ff00] font-medium">
                            <Check className="w-3.5 h-3.5" />
                            <span>Estrutura no nível máximo</span>
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white tabular-nums">
                                {formatCompactBRL(quote.cost)}
                              </div>
                              <div className="text-[11px] text-zinc-400 tabular-nums">
                                Prazo: {quote.weeksToBuild} semanas
                              </div>
                            </div>
                            <button
                              type="button"
                              disabled={!quote.canStart}
                              onClick={() => onStartFacilityConstruction(fid)}
                              data-testid={`upgrade-facility-${fid}`}
                              title={quote.blockReason}
                              className={`px-3 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                                quote.canStart
                                  ? 'bg-[#b5ff00] text-[#090a0f] hover:bg-[#c8ff33] cursor-pointer'
                                  : 'bg-white/6 text-zinc-500 cursor-not-allowed'
                              }`}
                            >
                              {quote.hasOtherActiveWork
                                ? 'Obra em curso'
                                : !quote.canAfford
                                ? 'Sem caixa'
                                : 'Iniciar Obra'}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Active Impact Summary Strip */}
              <div className="rounded-lg border border-white/8 bg-[#121620] px-4 py-3 flex flex-wrap items-center justify-between gap-y-2 gap-x-6 text-xs">
                <span className="text-zinc-400 font-medium">Bônus ativos em jogo:</span>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-zinc-300 tabular-nums">
                  <span>
                    CT: <strong className="text-white">{Math.round((activeBonuses.ctEvolutionMultiplier - 1) * 100) >= 0 ? `+${Math.round((activeBonuses.ctEvolutionMultiplier - 1) * 100)}%` : '0%'}</strong> evolução
                  </span>
                  <span>
                    Base: <strong className="text-white">+{Math.round((activeBonuses.youthStarBoostMultiplier - 1) * 100)}%</strong> talentos
                  </span>
                  <span>
                    DM: <strong className="text-white">-{Math.round((1 - activeBonuses.injuryRiskMultiplier) * 100)}%</strong> risco lesão ·{' '}
                    <strong className="text-white">+{Math.round((activeBonuses.dailyRecoveryMultiplier - 1) * 100)}%</strong> recuperação
                  </span>
                </div>
              </div>
            </>
          )}

          {activeTab === 'CAREER' && (
            <>
              {/* Flat 4-Metric Manager KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 rounded-lg border border-white/8 bg-[#141822] divide-y sm:divide-y-0 sm:divide-x divide-white/8">
                <div className="p-3.5 sm:p-4">
                  <div className="text-[11px] text-zinc-500">Reputação</div>
                  <div className="mt-1 text-xl font-bold text-[#b5ff00] tabular-nums">
                    {managerCareer.reputation}
                    <span className="text-xs text-zinc-500 font-normal">/100</span>
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">
                    Mercado de técnicos
                  </div>
                </div>

                <div className="p-3.5 sm:p-4">
                  <div className="text-[11px] text-zinc-500">Nível de Carreira</div>
                  <div className="mt-1 text-xl font-bold text-white tabular-nums">
                    Nv. {levelInfo.level}
                  </div>
                  <div className="mt-1.5 h-1 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full bg-[#b5ff00]"
                      style={{ width: `${levelInfo.progressPct}%` }}
                    />
                  </div>
                  <div className="mt-1 text-[11px] text-zinc-400 truncate">
                    {levelInfo.title} ·{' '}
                    <span className="tabular-nums">
                      {levelInfo.currentLevelXp}/{levelInfo.nextLevelXp} XP
                    </span>
                  </div>
                </div>

                <div className="p-3.5 sm:p-4">
                  <div className="text-[11px] text-zinc-500">Aproveitamento</div>
                  <div className="mt-1 text-xl font-bold text-white tabular-nums">
                    {winRatePct}%
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-400 tabular-nums">
                    {managerCareer.totalWins}V · {managerCareer.totalDraws}E ·{' '}
                    {managerCareer.totalLosses}D ({totalPlayed}J)
                  </div>
                </div>

                <div className="p-3.5 sm:p-4">
                  <div className="text-[11px] text-zinc-500">Sala de Troféus</div>
                  <div className="mt-1 text-xl font-bold text-amber-300 tabular-nums">
                    {managerCareer.trophies.length}
                  </div>
                  <div className="mt-0.5 text-[11px] text-zinc-400">
                    {managerCareer.trophies.length === 1
                      ? 'título conquistado'
                      : 'títulos conquistados'}
                  </div>
                </div>
              </div>

              {/* Trophy Room */}
              <section className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                    Sala de Troféus
                  </h3>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    {managerCareer.trophies.length}{' '}
                    {managerCareer.trophies.length === 1 ? 'conquista' : 'conquistas'}
                  </span>
                </div>

                {managerCareer.trophies.length === 0 ? (
                  <div className="rounded-lg border border-white/8 bg-[#141822] px-4 py-6 text-center text-xs text-zinc-400">
                    Nenhum troféu na galeria ainda. Conquiste ligas, copas ou títulos continentais para registrar sua história aqui.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {managerCareer.trophies.map((trophy) => {
                      const club = clubMap.get(trophy.clubId);
                      return (
                        <div
                          key={trophy.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-amber-400/20 bg-[#171612] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {trophy.competition}
                              </div>
                              <div className="text-[11px] text-zinc-400 truncate">
                                {trophy.clubName} · Temporada {trophy.year}
                              </div>
                            </div>
                          </div>
                          {club && (
                            <ClubBadge
                              clubId={club.id}
                              abbr={club.abbr}
                              name={club.shortName}
                              primaryColor={club.primaryColor}
                              size="xs"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Club Stints History */}
              <section className="space-y-2.5">
                <h3 className="text-xs font-bold uppercase tracking-wider text-zinc-400">
                  Histórico de Clubes
                </h3>
                <div className="rounded-lg border border-white/8 bg-[#141822] overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-white/8 text-[11px] text-zinc-500">
                        <th className="py-2.5 px-3.5 font-medium">Clube</th>
                        <th className="py-2.5 px-3 font-medium">Liga</th>
                        <th className="py-2.5 px-3 font-medium">Período</th>
                        <th className="py-2.5 px-3 font-medium text-right">J</th>
                        <th className="py-2.5 px-3 font-medium text-right">V-E-D</th>
                        <th className="py-2.5 px-3.5 font-medium text-right">Títulos</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {managerCareer.stints.map((stint, idx) => {
                        const club = clubMap.get(stint.clubId);
                        const isCurrent = stint.endYear === undefined;
                        return (
                          <tr key={`${stint.clubId}-${stint.startYear}-${idx}`}>
                            <td className="py-2.5 px-3.5">
                              <div className="flex items-center gap-2">
                                {club && (
                                  <ClubBadge
                                    clubId={club.id}
                                    abbr={club.abbr}
                                    name={club.shortName}
                                    primaryColor={club.primaryColor}
                                    size="xs"
                                  />
                                )}
                                <span className="font-semibold text-white whitespace-nowrap">
                                  {stint.clubName}
                                </span>
                                {isCurrent && (
                                  <span className="text-[10px] text-[#b5ff00] font-semibold">
                                    · Atual
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-zinc-400 whitespace-nowrap">
                              {stint.divisionLabel}
                            </td>
                            <td className="py-2.5 px-3 text-zinc-300 tabular-nums whitespace-nowrap">
                              {stint.startYear}–{stint.endYear ?? 'Atual'}
                            </td>
                            <td className="py-2.5 px-3 text-right text-zinc-300 tabular-nums">
                              {stint.matches}
                            </td>
                            <td className="py-2.5 px-3 text-right text-zinc-300 tabular-nums whitespace-nowrap">
                              {stint.wins}-{stint.draws}-{stint.losses}
                            </td>
                            <td className="py-2.5 px-3.5 text-right font-semibold text-amber-300 tabular-nums">
                              {stint.trophiesWon}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}

          {activeTab === 'OFFERS' && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400 pb-1 border-b border-white/6">
                <span>
                  Propostas de outros clubes chegam automaticamente no fim de cada temporada conforme sua reputação e campanha.
                </span>
                <span className="text-zinc-200 tabular-nums font-medium">
                  Reputação: {managerCareer.reputation}/100
                </span>
              </div>

              {pendingOffers.length === 0 ? (
                <div className="rounded-lg border border-white/8 bg-[#141822] px-5 py-10 text-center space-y-2">
                  <Briefcase className="w-6 h-6 text-zinc-500 mx-auto" />
                  <p className="text-sm font-semibold text-white">
                    Nenhuma proposta pendente no momento
                  </p>
                  <p className="text-xs text-zinc-400 max-w-md mx-auto">
                    Conclua a temporada {seasonYear} para receber convites de outros clubes compatíveis com sua reputação ({managerCareer.reputation}/100). Ao aceitar uma oferta, você assume o novo clube mantendo seus títulos e histórico de carreira.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {pendingOffers.map((offer) => {
                    const targetClub = clubMap.get(offer.clubId);
                    const isConfirming = confirmOfferId === offer.id;
                    return (
                      <div
                        key={offer.id}
                        data-testid={`job-offer-${offer.clubId}`}
                        className="rounded-lg border border-white/10 bg-[#141822] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <ClubBadge
                              clubId={offer.clubId}
                              abbr={targetClub?.abbr || offer.clubName.slice(0, 3).toUpperCase()}
                              name={offer.clubName}
                              primaryColor={targetClub?.primaryColor}
                              size="md"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold text-white truncate">
                                {offer.clubName}
                              </div>
                              <div className="text-xs text-zinc-400 tabular-nums">
                                {offer.divisionLabel} · Rep. {offer.reputation} · OVR Elenco{' '}
                                <span className="text-zinc-200 font-semibold">
                                  {offer.squadAvgOvr}
                                </span>
                              </div>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="text-xs font-bold text-[#b5ff00] tabular-nums">
                              {formatCompactBRL(offer.cashBalance)}
                            </div>
                            <div className="text-[11px] text-zinc-500">Caixa inicial</div>
                          </div>
                        </div>

                        <p className="text-xs text-zinc-300 leading-relaxed">
                          {offer.projectHeadline}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-white/8">
                          <span className="text-[11px] text-zinc-400">
                            Meta da diretoria:{' '}
                            <strong className="text-zinc-200">{offer.objective}</strong>
                          </span>

                          {!isConfirming ? (
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onRejectJobOffer(offer.id)}
                                className="px-3 py-1.5 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/8 transition-colors cursor-pointer"
                              >
                                Recusar
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmOfferId(offer.id)}
                                data-testid={`accept-offer-btn-${offer.clubId}`}
                                className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[#b5ff00] text-[#090a0f] hover:bg-[#c8ff33] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                Assumir Clube
                              </button>
                            </div>
                          ) : (
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-[11px] text-amber-300">
                                Trocar para {offer.clubName} em {seasonYear + 1}?
                              </span>
                              <button
                                type="button"
                                onClick={() => setConfirmOfferId(null)}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-zinc-400 hover:text-white hover:bg-white/8 cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => onAcceptJobOffer(offer.id)}
                                data-testid={`confirm-offer-btn-${offer.clubId}`}
                                className="px-3 py-1.5 rounded-lg text-xs font-bold bg-[#b5ff00] text-[#090a0f] hover:bg-[#c8ff33] cursor-pointer whitespace-nowrap"
                              >
                                Confirmar Troca
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
