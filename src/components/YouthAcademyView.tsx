import React, { useMemo, useState } from 'react';
import {
  ShieldAlert,
  CheckCircle2,
  ArrowUpRight,
  UserMinus,
  ChevronDown,
  ChevronUp,
  Star,
} from 'lucide-react';
import {
  Club,
  Player,
  PositionSector,
  YouthAcademyState,
  YouthInvestmentTier,
  YouthFocusSector,
} from '../types/football';
import { YOUTH_TIERS } from '../engine/youthAcademyEngine';
import { calculatePlayerOverall } from '../engine/playerOverall';
import { formatCompactBRL, formatBRL } from '../utils/formatters';
import {
  OvrValuePill,
  POSITION_SORT_ORDER,
  PositionPill,
} from './PlayerCompactPrimitives';

interface YouthAcademyViewProps {
  club: Club;
  academy: YouthAcademyState;
  seasonYear: number;
  onUpdateAcademySettings: (
    tier: YouthInvestmentTier,
    focus: YouthFocusSector
  ) => void;
  onPromoteYouthPlayer: (playerId: string) => void;
  onReleaseYouthPlayer: (playerId: string) => void;
  onInspectPlayer: (player: Player) => void;
}

type YouthSortField = 'position' | 'name' | 'potential' | 'age' | 'ovr';
type SortDirection = 'asc' | 'desc';

export const YouthAcademyView: React.FC<YouthAcademyViewProps> = ({
  club,
  academy,
  seasonYear,
  onUpdateAcademySettings,
  onPromoteYouthPlayer,
  onReleaseYouthPlayer,
  onInspectPlayer,
}) => {
  const [sectorFilter, setSectorFilter] = useState<
    'ALL' | 'ELIGIBLE_16' | PositionSector
  >('ALL');
  const [sortField, setSortField] = useState<YouthSortField>('position');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [feedbackBanner, setFeedbackBanner] = useState<{
    type: 'success' | 'info';
    text: string;
  } | null>(null);

  const currentTierConfig =
    YOUTH_TIERS.find((t) => t.tier === academy.investmentTier) || YOUTH_TIERS[1];

  const canAfford = club.cashBalance >= currentTierConfig.monthlyCost;
  const youthRoster = academy.youthRoster || [];
  const eligibleCount = youthRoster.filter((p) => p.age >= 16).length;

  const handleSortClick = (field: YouthSortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection(field === 'ovr' || field === 'potential' ? 'desc' : 'asc');
  };

  const filteredRoster = useMemo(() => {
    const list = youthRoster.filter((p) => {
      if (sectorFilter === 'ELIGIBLE_16') return p.age >= 16;
      if (sectorFilter !== 'ALL') return p.sector === sectorFilter;
      return true;
    });

    return [...list].sort((a, b) => {
      const ovrA = calculatePlayerOverall(a.attributes, a.position);
      const ovrB = calculatePlayerOverall(b.attributes, b.position);
      const potA = a.potentialStars ?? 3;
      const potB = b.potentialStars ?? 3;
      const dir = sortDirection === 'asc' ? 1 : -1;

      if (sortField === 'position') {
        const posDiff =
          (POSITION_SORT_ORDER[a.position] ?? 99) -
          (POSITION_SORT_ORDER[b.position] ?? 99);
        if (posDiff !== 0) return posDiff * dir;
        if (ovrB !== ovrA) return ovrB - ovrA;
        return a.name.localeCompare(b.name);
      }
      if (sortField === 'potential') {
        if (potA !== potB) return (potA - potB) * dir;
        return ovrB - ovrA;
      }
      if (sortField === 'age') {
        if (a.age !== b.age) return (a.age - b.age) * dir;
        return ovrB - ovrA;
      }
      if (sortField === 'ovr') {
        if (ovrA !== ovrB) return (ovrA - ovrB) * dir;
        return potB - potA;
      }
      return a.name.localeCompare(b.name) * dir;
    });
  }, [youthRoster, sectorFilter, sortField, sortDirection]);

  const handlePromoteClick = (player: Player) => {
    if (player.age < 16) return;
    onPromoteYouthPlayer(player.id);
    setFeedbackBanner({
      type: 'success',
      text: `${player.name} (${player.position}, ${player.age}a) promovido ao profissional.`,
    });
  };

  const handleReleaseClick = (player: Player) => {
    onReleaseYouthPlayer(player.id);
    setFeedbackBanner({
      type: 'info',
      text: `${player.name} (${player.position}) dispensado da base.`,
    });
  };

  const renderSortIcon = (field: YouthSortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
    ) : (
      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
    );
  };

  return (
    <div data-testid="youth-academy-view" className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2.5 pb-3 border-b border-white/[0.07]">
        <div>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold uppercase tracking-tight text-white leading-none">
            BASE & SUB-20
          </h2>
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-zinc-400 mt-1 tabular-nums">
            <span>{seasonYear}</span>
            <span aria-hidden="true">·</span>
            <span>{youthRoster.length} atletas</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#b5ff00] font-semibold">
              {eligibleCount} aptos (16+)
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <div>
            <span className="text-zinc-500 mr-1.5">Investido</span>
            <strong className="text-white">
              {formatCompactBRL(academy.accumulatedSeasonInvestment)}
            </strong>
          </div>
          <span aria-hidden="true" className="text-zinc-700">
            |
          </span>
          <div>
            <span className="text-zinc-500 mr-1.5">Mensal</span>
            <strong className="text-[#b5ff00]">
              {formatBRL(currentTierConfig.monthlyCost)}
            </strong>
          </div>
        </div>
      </div>

      {feedbackBanner && (
        <div
          className={`rounded-xl border px-3.5 py-2 flex items-center justify-between gap-3 text-xs ${
            feedbackBanner.type === 'success'
              ? 'bg-[#b5ff00]/12 border-[#b5ff00]/40 text-white'
              : 'bg-[#14171f] border-white/15 text-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2 font-medium min-w-0">
            <CheckCircle2 className="w-4 h-4 text-[#b5ff00] shrink-0" />
            <span className="truncate">{feedbackBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackBanner(null)}
            className="text-zinc-400 hover:text-white font-semibold shrink-0 cursor-pointer"
          >
            Fechar
          </button>
        </div>
      )}

      {/* Single Flat Config Container: Investment Tiers + Focus Sector */}
      <div className="bg-[#14171f] border border-white/[0.08] rounded-2xl p-3.5 sm:p-4 space-y-3.5">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-display font-extrabold uppercase tracking-wide text-white">
              Investimento da Base
            </span>
            <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
              ~{formatCompactBRL(currentTierConfig.annualEstimate)}/ano
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {YOUTH_TIERS.map((t) => {
              const isSelected = academy.investmentTier === t.tier;
              const probs = t.starProbabilities;

              return (
                <button
                  key={t.tier}
                  type="button"
                  onClick={() =>
                    onUpdateAcademySettings(t.tier, academy.focusSector)
                  }
                  className={`text-left px-2.5 sm:px-3 py-2.5 rounded-xl border transition-colors flex flex-col justify-between gap-1 cursor-pointer ${
                    isSelected
                      ? 'bg-[#b5ff00]/12 border-[#b5ff00]'
                      : 'bg-[#0b0c10]/60 border-white/[0.07] hover:border-white/20'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-display text-[11px] sm:text-sm font-extrabold uppercase text-white truncate">
                      {t.shortLabel}
                    </span>
                    <span className="font-mono text-[10px] sm:text-[11px] font-bold text-[#b5ff00] tabular-nums shrink-0">
                      {formatCompactBRL(t.monthlyCost)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400 tabular-nums">
                    <span>
                      {t.minRegens}–{t.maxRegens} jov · {t.minOvr}–{t.maxOvr}
                    </span>
                    <span className="text-amber-300 font-bold">
                      5★ {probs.star5}%
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Focus Sector Strip */}
        <div className="pt-3 border-t border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span className="font-display text-xs font-extrabold uppercase tracking-wide text-zinc-300 shrink-0">
            Foco de Captação
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { id: 'EQUILIBRADO', label: 'Equilibrado' },
                { id: 'GOL', label: 'Goleiros' },
                { id: 'DEF', label: 'Defesa' },
                { id: 'MEI', label: 'Meio' },
                { id: 'ATA', label: 'Ataque' },
              ] as const
            ).map((sec) => {
              const isSelected = academy.focusSector === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() =>
                    onUpdateAcademySettings(academy.investmentTier, sec.id)
                  }
                  className={`h-7 px-3 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    isSelected
                      ? 'bg-[#b5ff00] text-[#090a0f]'
                      : 'bg-[#0b0c10] text-zinc-300 border border-white/[0.08] hover:text-white'
                  }`}
                >
                  {sec.label}
                </button>
              );
            })}
          </div>
        </div>

        {!canAfford && (
          <div className="pt-2 border-t border-rose-500/25 flex items-center gap-2 text-[11px] text-rose-300">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 text-rose-400" />
            <span>
              Caixa ({formatCompactBRL(club.cashBalance)}) abaixo da parcela
              mensal ({formatCompactBRL(currentTierConfig.monthlyCost)}).
            </span>
          </div>
        )}
      </div>

      {/* Filter Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(
          [
            { id: 'ALL', label: `Todos (${youthRoster.length})` },
            { id: 'ELIGIBLE_16', label: `Aptos 16+ (${eligibleCount})` },
            { id: 'GOL', label: 'GOL' },
            { id: 'DEF', label: 'DEF' },
            { id: 'MEI', label: 'MEI' },
            { id: 'ATA', label: 'ATA' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSectorFilter(tab.id)}
            className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              sectorFilter === tab.id
                ? 'bg-[#b5ff00] text-[#090a0f]'
                : 'bg-[#14171f] text-zinc-300 hover:text-white border border-white/[0.08]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Unified Compact Youth Player List (Same style as SquadView) */}
      <section
        aria-label="Lista compacta de jogadores da base"
        data-testid="youth-compact-list"
        className="bg-[#14171f] border border-white/[0.08] rounded-2xl sm:rounded-[24px] overflow-hidden"
      >
        {filteredRoster.length === 0 ? (
          <div className="p-8 text-center text-xs text-zinc-400 font-mono">
            Nenhum atleta neste filtro.
          </div>
        ) : (
          <>
            {/* Sortable Column Headers */}
            <div className="grid grid-cols-[56px_1fr_48px_36px_64px] sm:grid-cols-[70px_1fr_72px_52px_84px_124px] items-center gap-2 sm:gap-3 px-3 sm:px-5 py-2.5 border-b border-white/[0.07] bg-[#0b0c10]/70 text-[11px] font-display font-extrabold uppercase tracking-wider text-zinc-400 select-none">
              <button
                type="button"
                onClick={() => handleSortClick('position')}
                className={`inline-flex items-center gap-1 transition-colors cursor-pointer whitespace-nowrap ${
                  sortField === 'position'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>Posição</span>
                {renderSortIcon('position')}
              </button>

              <button
                type="button"
                onClick={() => handleSortClick('name')}
                className={`inline-flex items-center gap-1 transition-colors cursor-pointer text-left whitespace-nowrap ${
                  sortField === 'name'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>Jogador</span>
                {renderSortIcon('name')}
              </button>

              <button
                type="button"
                onClick={() => handleSortClick('potential')}
                className={`inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                  sortField === 'potential'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>Pot.</span>
                {renderSortIcon('potential')}
              </button>

              <button
                type="button"
                onClick={() => handleSortClick('age')}
                className={`inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                  sortField === 'age'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>Idade</span>
                {renderSortIcon('age')}
              </button>

              <button
                type="button"
                onClick={() => handleSortClick('ovr')}
                className={`inline-flex items-center justify-center gap-0.5 transition-colors cursor-pointer whitespace-nowrap ${
                  sortField === 'ovr'
                    ? 'text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span>VAL</span>
                {renderSortIcon('ovr')}
              </button>

              <div className="hidden sm:block text-right">Ações</div>
            </div>

            {/* Youth Rows */}
            <div className="divide-y divide-white/[0.05]">
              {filteredRoster.map((player) => {
                const ovr = calculatePlayerOverall(
                  player.attributes,
                  player.position
                );
                const canPromote = player.age >= 16;
                const delta = player.recentOvrDelta ?? 0;

                return (
                  <div
                    key={player.id}
                    data-testid="youth-compact-row"
                    role="button"
                    tabIndex={0}
                    onClick={() => onInspectPlayer(player)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onInspectPlayer(player);
                      }
                    }}
                    className="w-full min-h-[48px] grid grid-cols-[56px_1fr_48px_36px_64px] sm:grid-cols-[70px_1fr_72px_52px_84px_124px] items-center gap-2 sm:gap-3 px-3 sm:px-5 py-2 hover:bg-white/[0.04] active:bg-white/[0.07] transition-colors cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#b5ff00]"
                  >
                    <PositionPill position={player.position} size="sm" />

                    <div className="min-w-0 flex items-center gap-2">
                      <span className="font-display font-extrabold text-sm sm:text-[15px] uppercase tracking-wide text-white group-hover:text-[#b5ff00] transition-colors truncate">
                        {player.name}
                      </span>
                      <span
                        className={`hidden md:inline text-[10px] font-mono font-semibold shrink-0 ${
                          canPromote ? 'text-[#b5ff00]/80' : 'text-zinc-500'
                        }`}
                      >
                        {canPromote ? 'Sub-20' : 'Sub-17'}
                      </span>
                    </div>

                    <div className="flex items-center justify-center gap-0.5 font-mono text-xs font-bold text-amber-300 tabular-nums">
                      <span>{player.potentialStars ?? 3}</span>
                      <Star className="w-3 h-3 fill-amber-300 text-amber-300 shrink-0" />
                    </div>

                    <div className="font-mono font-extrabold text-xs sm:text-sm text-white tabular-nums text-center">
                      {player.age}
                    </div>

                    <div className="flex items-center justify-center">
                      <OvrValuePill
                        ovr={ovr}
                        delta={delta}
                        exceededExpectations={player.exceededExpectations}
                        size="sm"
                      />
                    </div>

                    {/* Desktop Quick Actions (also available inside PlayerProfileModal on mobile tap) */}
                    <div
                      className="hidden sm:flex items-center justify-end gap-1.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={!canPromote}
                        onClick={() => handlePromoteClick(player)}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-extrabold inline-flex items-center gap-1 whitespace-nowrap transition-colors ${
                          canPromote
                            ? 'bg-[#b5ff00] hover:bg-[#c8ff33] text-[#090a0f] cursor-pointer'
                            : 'bg-white/[0.05] text-zinc-500 cursor-not-allowed'
                        }`}
                      >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        <span>{canPromote ? 'Promover' : '16a+'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReleaseClick(player)}
                        aria-label={`Dispensar ${player.name}`}
                        title="Dispensar da base"
                        className="h-7 w-7 rounded-lg bg-rose-500/12 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <UserMinus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </section>
    </div>
  );
};
