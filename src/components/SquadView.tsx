import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  ArrowLeftRight,
  AlertTriangle,
  Sparkles,
  FileSignature,
  CheckCircle2,
  Handshake,
  X,
  Smile,
  Meh,
  Frown,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { calculatePlayerOverall } from '../engine/matchEngine';
import { getRenewalEligiblePlayers } from '../engine/contractEngine';
import {
  Club,
  ContractRenewalOutcome,
  MoraleState,
  NaturalPosition,
  Player,
  PositionSector,
} from '../types/football';
import { formatCompactBRL } from '../utils/formatters';

interface SquadViewProps {
  club: Club;
  squad: Player[];
  loanedOutPlayers?: Player[];
  currentYear: number;
  focusRenewalsSignal?: number;
  onInspectPlayer: (player: Player) => void;
  onSwapPlayers: (playerAId: string, playerBId: string) => void;
  onAutoPickBestXI: () => void;
  onTogglePlayerMarketListing?: (
    playerId: string,
    mode: 'TRANSFER' | 'LOAN'
  ) => void;
  onRenewContract?: (
    player: Player,
    offeredSalary: number,
    addYears: 1 | 2 | 3
  ) => ContractRenewalOutcome;
  onToggleDoNotRenewContract?: (player: Player, doNotRenew: boolean) => void;
}

type SortField = 'position' | 'name' | 'age' | 'ovr';
type SortDirection = 'asc' | 'desc';

const POSITION_SORT_ORDER: Record<NaturalPosition, number> = {
  GOL: 0,
  ZAG: 1,
  LE: 2,
  LD: 3,
  VOL: 4,
  MC: 5,
  MEI: 6,
  PE: 7,
  PD: 8,
  ATA: 9,
};

function getPositionPillClass(position: NaturalPosition): string {
  switch (position) {
    case 'GOL':
      return 'bg-emerald-300 text-[#090a0f]';
    case 'ZAG':
    case 'LE':
    case 'LD':
      return 'bg-yellow-300 text-[#090a0f]';
    case 'VOL':
    case 'MC':
    case 'MEI':
      return 'bg-amber-400 text-[#090a0f]';
    case 'PE':
    case 'PD':
    case 'ATA':
    default:
      return 'bg-rose-400 text-[#090a0f]';
  }
}

function renderMoraleFace(morale: MoraleState) {
  if (morale === 'Exuberante' || morale === 'Muito Alta') {
    return (
      <span
        title={`Moral: ${morale}`}
        aria-label={`Moral: ${morale}`}
        className="inline-flex items-center justify-center text-emerald-400"
      >
        <Smile className="w-[19px] h-[19px] stroke-[2.1]" />
      </span>
    );
  }
  if (morale === 'Baixa') {
    return (
      <span
        title={`Moral: ${morale}`}
        aria-label={`Moral: ${morale}`}
        className="inline-flex items-center justify-center text-orange-400"
      >
        <Frown className="w-[19px] h-[19px] stroke-[2.1]" />
      </span>
    );
  }
  return (
    <span
      title={`Moral: ${morale}`}
      aria-label={`Moral: ${morale}`}
      className="inline-flex items-center justify-center text-yellow-300"
    >
      <Meh className="w-[19px] h-[19px] stroke-[2.1]" />
    </span>
  );
}

export const SquadView: React.FC<SquadViewProps> = ({
  club,
  squad,
  loanedOutPlayers = [],
  currentYear,
  focusRenewalsSignal = 0,
  onInspectPlayer,
  onSwapPlayers,
  onAutoPickBestXI,
  onRenewContract,
  onToggleDoNotRenewContract,
}) => {
  const [sectorFilter, setSectorFilter] = useState<
    'ALL' | 'LINEUP' | 'INJURED' | 'RENEWALS' | 'LISTED' | PositionSector
  >('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortField, setSortField] = useState<SortField>('position');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');
  const [swapModeActive, setSwapModeActive] = useState(false);
  const [selectedForSwapId, setSelectedForSwapId] = useState<string | null>(
    null
  );
  const [salaryOfferChoices, setSalaryOfferChoices] = useState<
    Record<string, number>
  >({});
  const [yearOfferChoices, setYearOfferChoices] = useState<
    Record<string, 1 | 2 | 3>
  >({});
  const [renewalResults, setRenewalResults] = useState<
    Record<string, ContractRenewalOutcome>
  >({});

  useEffect(() => {
    if (focusRenewalsSignal > 0) {
      setSectorFilter('RENEWALS');
    }
  }, [focusRenewalsSignal]);

  const renewalCandidates = useMemo(
    () => getRenewalEligiblePlayers(squad, club, currentYear),
    [squad, club, currentYear]
  );

  const pendingRenewalsCount = renewalCandidates.filter(
    (c) =>
      c.player.contractRenewalStatus !== 'RENOVADO' &&
      c.player.contractRenewalStatus !== 'RECUSADO'
  ).length;
  const expiringThisYearCount = renewalCandidates.filter(
    (c) =>
      c.remainingYears <= 1 &&
      c.player.contractRenewalStatus !== 'RENOVADO' &&
      c.player.contractRenewalStatus !== 'RECUSADO'
  ).length;

  const currentPayroll = useMemo(() => {
    const active = squad.reduce(
      (sum, p) => sum + Math.round(p.salary * (p.wageSharePaid ?? 1)),
      0
    );
    const loaned = loanedOutPlayers.reduce(
      (sum, p) => sum + Math.round(p.salary * (p.wageSharePaid ?? 0)),
      0
    );
    return active + loaned;
  }, [squad, loanedOutPlayers]);

  const listedCount = squad.filter(
    (p) => p.isTransferListed || p.isLoanListed
  ).length;

  const injuredCount = squad.filter((p) => p.injured).length;

  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
      return;
    }
    setSortField(field);
    setSortDirection(field === 'ovr' ? 'desc' : 'asc');
  };

  const filteredPlayers = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const list = squad
      .filter((p) => {
        if (sectorFilter === 'LINEUP') return p.isStarter;
        if (sectorFilter === 'INJURED') return p.injured;
        if (sectorFilter === 'LISTED')
          return Boolean(p.isTransferListed || p.isLoanListed);
        if (sectorFilter === 'RENEWALS') return false;
        if (sectorFilter !== 'ALL') return p.sector === sectorFilter;
        return true;
      })
      .filter((p) => !query || p.name.toLowerCase().includes(query));

    return list.sort((a, b) => {
      const ovrA = calculatePlayerOverall(a.attributes, a.position);
      const ovrB = calculatePlayerOverall(b.attributes, b.position);
      const dir = sortDirection === 'asc' ? 1 : -1;

      if (sortField === 'position') {
        const posDiff =
          (POSITION_SORT_ORDER[a.position] ?? 99) -
          (POSITION_SORT_ORDER[b.position] ?? 99);
        if (posDiff !== 0) return posDiff * dir;
        if (ovrB !== ovrA) return ovrB - ovrA;
        return a.name.localeCompare(b.name);
      }

      if (sortField === 'age') {
        if (a.age !== b.age) return (a.age - b.age) * dir;
        if (ovrB !== ovrA) return ovrB - ovrA;
        return a.name.localeCompare(b.name);
      }

      if (sortField === 'ovr') {
        if (ovrA !== ovrB) return (ovrA - ovrB) * dir;
        return a.name.localeCompare(b.name);
      }

      const nameDiff = a.name.localeCompare(b.name);
      if (nameDiff !== 0) return nameDiff * dir;
      return ovrB - ovrA;
    });
  }, [squad, sectorFilter, searchQuery, sortField, sortDirection]);

  const handleRowClick = (player: Player) => {
    if (!swapModeActive) {
      onInspectPlayer(player);
      return;
    }

    if (!selectedForSwapId) {
      setSelectedForSwapId(player.id);
      return;
    }
    if (selectedForSwapId === player.id) {
      setSelectedForSwapId(null);
      return;
    }
    onSwapPlayers(selectedForSwapId, player.id);
    setSelectedForSwapId(null);
    setSwapModeActive(false);
  };

  const selectedSwapPlayer = squad.find((p) => p.id === selectedForSwapId);

  const filterTabs = [
    { id: 'ALL', label: `Todos (${squad.length})` },
    { id: 'RENEWALS', label: `Renovações (${pendingRenewalsCount})` },
    {
      id: 'LINEUP',
      label: `Escalados (${squad.filter((p) => p.isStarter).length})`,
    },
    { id: 'INJURED', label: `DM (${injuredCount})` },
    { id: 'LISTED', label: `Mercado (${listedCount})` },
    { id: 'GOL', label: 'Goleiros' },
    { id: 'DEF', label: 'Defensores' },
    { id: 'MEI', label: 'Meio-Campo' },
    { id: 'ATA', label: 'Atacantes' },
  ] as const;

  const filteredRenewalCandidates = renewalCandidates.filter((item) =>
    item.player.name.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <ChevronDown className="w-3.5 h-3.5 shrink-0" />
    ) : (
      <ChevronUp className="w-3.5 h-3.5 shrink-0" />
    );
  };

  return (
    <div
      data-testid="squad-view"
      className="w-full max-w-full min-w-0 space-y-4 sm:space-y-5 overflow-x-clip"
    >
      {/* Editorial Header + Search & Primary Actions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-4 border-b border-white/[0.08]">
        <div className="min-w-0">
          <span className="block text-xs sm:text-sm font-normal text-zinc-400 tracking-wide">
            Toque em um jogador para abrir sua ficha completa
          </span>
          <h2 className="font-display text-3xl sm:text-5xl font-extrabold uppercase tracking-tight text-white leading-[0.95] mt-1">
            ELENCO ({squad.length})
          </h2>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 sm:w-56 min-w-0">
            <Search
              aria-hidden="true"
              className="w-4 h-4 text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar jogador..."
              aria-label="Buscar jogador pelo nome"
              className="w-full min-h-[44px] bg-[#151821] border border-white/[0.09] rounded-xl pl-10 pr-10 py-2.5 text-sm sm:text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-[#b5ff00] transition-colors"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Limpar busca de jogador"
                className="absolute right-1 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {sectorFilter !== 'RENEWALS' && (
              <button
                type="button"
                onClick={() => {
                  setSwapModeActive((prev) => {
                    const next = !prev;
                    if (!next) setSelectedForSwapId(null);
                    return next;
                  });
                }}
                aria-pressed={swapModeActive}
                className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold border transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial ${
                  swapModeActive
                    ? 'bg-amber-400 text-[#090a0f] border-amber-400'
                    : 'bg-[#151821] hover:bg-white/[0.08] text-zinc-200 border-white/10'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4 shrink-0" />
                <span>{swapModeActive ? 'Cancelar Troca' : 'Trocar Vagas'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onAutoPickBestXI}
              className="min-h-[44px] px-4 sm:px-5 py-2.5 rounded-xl text-xs sm:text-[13px] font-extrabold bg-[#b5ff00] hover:bg-[#c8ff33] active:scale-[0.98] text-[#090a0f] transition-all flex items-center justify-center gap-2 whitespace-nowrap shrink-0 cursor-pointer flex-1 sm:flex-initial"
            >
              <Sparkles className="w-4 h-4 shrink-0" />
              Melhor Escalação
            </button>
          </div>
        </div>
      </div>

      {/* Horizontal Touch Filter Strip */}
      <div
        role="tablist"
        aria-label="Filtros do elenco"
        className="w-full max-w-full flex items-center gap-2 overflow-x-auto pb-1.5 snap-x snap-mandatory [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {filterTabs.map((tab) => {
          const isActive = sectorFilter === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSectorFilter(tab.id)}
              className={`min-h-[44px] px-4 py-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 snap-start cursor-pointer ${
                isActive
                  ? 'bg-[#b5ff00] text-[#090a0f]'
                  : tab.id === 'INJURED' && injuredCount > 0
                  ? 'bg-rose-950/45 text-rose-200 border border-rose-500/40 hover:bg-rose-950/65'
                  : tab.id === 'RENEWALS' && expiringThisYearCount > 0
                  ? 'bg-amber-950/40 text-amber-200 border border-amber-400/40 hover:bg-amber-950/60'
                  : 'bg-[#151821] text-zinc-300 hover:text-white border border-white/[0.08]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Active Swap Mode Banner */}
      {swapModeActive && sectorFilter !== 'RENEWALS' && (
        <div
          role="status"
          className="bg-[#b5ff00]/12 border border-[#b5ff00]/45 rounded-2xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs sm:text-sm text-white"
        >
          <p className="leading-relaxed min-w-0">
            {selectedSwapPlayer ? (
              <>
                Selecionado:{' '}
                <strong className="text-[#b5ff00]">
                  {selectedSwapPlayer.name} ({selectedSwapPlayer.position})
                </strong>
                . Toque em outro jogador na lista para trocar a vaga.
              </>
            ) : (
              'Modo troca ativo: toque no primeiro jogador e depois no segundo para trocar suas vagas.'
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedForSwapId(null);
              setSwapModeActive(false);
            }}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0b0c10] border border-[#b5ff00]/50 text-xs font-bold text-[#b5ff00] hover:bg-[#b5ff00]/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Sair do modo troca
          </button>
        </div>
      )}

      {/* Annual Contract Renewal Panel */}
      {sectorFilter === 'RENEWALS' && (
        <div data-testid="renewals-panel" className="space-y-3">
          <div className="bg-[#14171f] border border-white/[0.08] rounded-xl sm:rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-white font-bold text-xs sm:text-sm min-w-0">
              <FileSignature className="w-4 h-4 text-[#b5ff00] shrink-0" />
              <span className="truncate">
                Renovações — Temporada {currentYear}
              </span>
            </div>
            <div className="font-mono text-xs tabular-nums flex items-center gap-1.5 shrink-0">
              <span className="text-zinc-400">Folha:</span>
              <span className="text-white font-bold">
                {formatCompactBRL(currentPayroll)}/mês
              </span>
            </div>
          </div>

          {filteredRenewalCandidates.length === 0 ? (
            <div className="bg-[#14171f] border border-white/[0.07] rounded-2xl p-6 text-center space-y-2.5">
              <p className="text-xs sm:text-sm text-zinc-400">
                {searchQuery.trim()
                  ? `Nenhum contrato em renovação encontrado para "${searchQuery.trim()}".`
                  : 'Todos os contratos definitivos do elenco têm 3 ou mais anos de duração restante.'}
              </p>
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="h-8 px-3.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-white transition-colors cursor-pointer"
                >
                  Limpar busca
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredRenewalCandidates.map(
                ({ player, remainingYears, endYear, expectation }) => {
                  const chosenSalary =
                    salaryOfferChoices[player.id] ?? expectation.desiredSalary;
                  const chosenYears =
                    yearOfferChoices[player.id] ?? expectation.desiredAddYears;
                  const result = renewalResults[player.id];
                  const isRenewed =
                    player.contractRenewalStatus === 'RENOVADO' ||
                    remainingYears >= 3;
                  const isMarkedDoNotRenew =
                    player.contractRenewalStatus === 'RECUSADO';

                  const flexTextClass =
                    expectation.flexibility === 'Alta'
                      ? 'text-[#b5ff00]'
                      : expectation.flexibility === 'Média'
                      ? 'text-amber-300'
                      : 'text-rose-300';

                  const round5k = (val: number) =>
                    Math.min(
                      Math.max(
                        3_500_000,
                        Math.round(expectation.desiredSalary * 1.4)
                      ),
                      Math.max(20_000, Math.round(val / 5_000) * 5_000)
                    );

                  const presetSalaries = [
                    {
                      label: '-10%',
                      value: round5k(expectation.desiredSalary * 0.9),
                    },
                    {
                      label: 'Pedida',
                      value: expectation.desiredSalary,
                    },
                    {
                      label: '+10%',
                      value: round5k(expectation.desiredSalary * 1.1),
                    },
                    {
                      label: '+20%',
                      value: round5k(expectation.desiredSalary * 1.2),
                    },
                  ];

                  return (
                    <div
                      key={player.id}
                      data-testid="renewal-item"
                      className={`bg-[#14171f] border rounded-xl sm:rounded-2xl px-3.5 py-2.5 sm:px-4 sm:py-3 space-y-2.5 min-w-0 ${
                        isMarkedDoNotRenew
                          ? 'border-rose-500/35 opacity-85'
                          : 'border-white/[0.08]'
                      }`}
                    >
                      {/* Compact Player & Financial Summary Row */}
                      <div className="flex flex-col md:flex-row md:items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-11 h-6 rounded-full inline-flex items-center justify-center font-display font-extrabold text-[11px] tracking-wide uppercase shrink-0 ${getPositionPillClass(
                              player.position
                            )}`}
                          >
                            {player.position}
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                              <button
                                type="button"
                                onClick={() => onInspectPlayer(player)}
                                className="font-display font-extrabold text-sm sm:text-[15px] uppercase tracking-wide text-white hover:text-[#b5ff00] transition-colors text-left truncate cursor-pointer"
                              >
                                {player.name}
                              </button>
                              <span className="font-mono text-xs font-bold text-white tabular-nums">
                                OVR {expectation.currentOvr}
                                {expectation.recentOvrDelta !== 0 && (
                                  <span
                                    className={`ml-1 ${
                                      expectation.recentOvrDelta > 0
                                        ? 'text-[#b5ff00]'
                                        : 'text-rose-400'
                                    }`}
                                  >
                                    {expectation.recentOvrDelta > 0
                                      ? `+${expectation.recentOvrDelta}`
                                      : expectation.recentOvrDelta}
                                  </span>
                                )}
                              </span>
                              <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                                {player.age}a
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono">
                              {isRenewed ? (
                                <span className="text-[#b5ff00] font-bold">
                                  ✓ Renovado até {endYear}
                                </span>
                              ) : isMarkedDoNotRenew ? (
                                <span className="text-rose-300 font-bold">
                                  ✕ Sai fim de {endYear}
                                </span>
                              ) : remainingYears <= 1 ? (
                                <span className="text-rose-300 font-bold">
                                  Vence {endYear}
                                </span>
                              ) : (
                                <span className="text-sky-300 font-semibold">
                                  Vence {endYear}
                                </span>
                              )}
                              <span aria-hidden="true" className="text-zinc-600">
                                ·
                              </span>
                              <span className={`font-semibold ${flexTextClass}`}>
                                Flex. {expectation.flexibility}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums shrink-0 md:justify-end">
                          <span className="text-zinc-400">
                            Atual{' '}
                            <strong className="text-zinc-200">
                              {formatCompactBRL(player.salary)}
                            </strong>
                          </span>
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                          <span className="text-zinc-400">
                            Pedida{' '}
                            <strong className="text-[#b5ff00]">
                              {formatCompactBRL(expectation.desiredSalary)}
                            </strong>{' '}
                            <span
                              className={
                                expectation.salaryDeltaPct > 0
                                  ? 'text-amber-300'
                                  : expectation.salaryDeltaPct < 0
                                  ? 'text-emerald-300'
                                  : 'text-zinc-400'
                              }
                            >
                              ({expectation.salaryDeltaPct >= 0 ? '+' : ''}
                              {expectation.salaryDeltaPct}%)
                            </span>
                          </span>
                        </div>
                      </div>

                      {isMarkedDoNotRenew && !isRenewed && (
                        <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                          <span className="text-rose-200">
                            Marcado para não renovar (livre em {endYear}).
                          </span>
                          {onToggleDoNotRenewContract && (
                            <button
                              type="button"
                              onClick={() => {
                                onToggleDoNotRenewContract(player, false);
                                setRenewalResults((prev) => {
                                  const next = { ...prev };
                                  delete next[player.id];
                                  return next;
                                });
                              }}
                              className="h-7 px-3 rounded-lg text-[11px] font-bold bg-white/[0.08] hover:bg-white/[0.14] text-white border border-white/15 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Reabrir
                            </button>
                          )}
                        </div>
                      )}

                      {onRenewContract && !isRenewed && !isMarkedDoNotRenew && (
                        <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                            <div className="flex items-center gap-1">
                              {presetSalaries.map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() =>
                                    setSalaryOfferChoices((prev) => ({
                                      ...prev,
                                      [player.id]: preset.value,
                                    }))
                                  }
                                  className={`h-7 px-2 rounded-lg text-[11px] font-mono font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                                    chosenSalary === preset.value
                                      ? 'bg-[#b5ff00]/20 border-[#b5ff00] text-[#b5ff00]'
                                      : 'bg-[#0b0c10] border-white/10 text-zinc-300 hover:text-white'
                                  }`}
                                >
                                  {preset.label}
                                </button>
                              ))}
                              <span className="ml-1 font-mono text-[11px] font-bold text-white tabular-nums whitespace-nowrap">
                                {formatCompactBRL(chosenSalary)}
                              </span>
                            </div>

                            <div className="flex items-center gap-1">
                              {([1, 2, 3] as const).map((yrs) => (
                                <button
                                  key={yrs}
                                  type="button"
                                  onClick={() =>
                                    setYearOfferChoices((prev) => ({
                                      ...prev,
                                      [player.id]: yrs,
                                    }))
                                  }
                                  className={`h-7 px-2 rounded-lg text-[11px] font-mono font-bold border transition-colors whitespace-nowrap cursor-pointer ${
                                    chosenYears === yrs
                                      ? 'bg-white text-[#090a0f] border-white'
                                      : 'bg-[#0b0c10] border-white/10 text-zinc-300 hover:text-white'
                                  }`}
                                >
                                  +{yrs}a
                                </button>
                              ))}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0">
                            {onToggleDoNotRenewContract && (
                              <button
                                type="button"
                                onClick={() => {
                                  onToggleDoNotRenewContract(player, true);
                                  setRenewalResults((prev) => {
                                    const next = { ...prev };
                                    delete next[player.id];
                                    return next;
                                  });
                                }}
                                className="h-7 px-2.5 rounded-lg text-[11px] font-bold bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 border border-rose-500/35 transition-colors whitespace-nowrap cursor-pointer"
                              >
                                Não Renovar
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const outcome = onRenewContract(
                                  player,
                                  chosenSalary,
                                  chosenYears
                                );
                                setRenewalResults((prev) => ({
                                  ...prev,
                                  [player.id]: outcome,
                                }));
                              }}
                              className="h-7 px-3 rounded-lg text-[11px] font-extrabold bg-[#b5ff00] hover:bg-[#c8ff33] text-[#090a0f] transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                            >
                              <FileSignature className="w-3.5 h-3.5 shrink-0" />
                              Propor
                            </button>
                          </div>
                        </div>
                      )}

                      {result && (
                        <div
                          className={`rounded-xl border px-3 py-2 text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                            result.outcome === 'ACEITA'
                              ? 'bg-[#b5ff00]/10 border-[#b5ff00]/45 text-white'
                              : result.outcome === 'CONTRAPROPOSTA'
                              ? 'bg-amber-950/35 border-amber-400/45 text-amber-100'
                              : 'bg-rose-950/35 border-rose-500/40 text-rose-100'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {result.outcome === 'ACEITA' ? (
                              <CheckCircle2 className="w-3.5 h-3.5 text-[#b5ff00] shrink-0" />
                            ) : result.outcome === 'CONTRAPROPOSTA' ? (
                              <Handshake className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                            ) : (
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                            )}
                            <span className="font-bold truncate">
                              {result.headline}
                            </span>
                          </div>

                          {result.outcome === 'CONTRAPROPOSTA' &&
                            result.counterSalary &&
                            onRenewContract && (
                              <button
                                type="button"
                                onClick={() => {
                                  const accepted = onRenewContract(
                                    player,
                                    result.counterSalary!,
                                    result.counterAddYears ?? chosenYears
                                  );
                                  setRenewalResults((prev) => ({
                                    ...prev,
                                    [player.id]: accepted,
                                  }));
                                }}
                                className="h-7 px-2.5 rounded-lg text-[11px] font-extrabold bg-amber-400 hover:bg-amber-300 text-[#090a0f] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Aceitar ({formatCompactBRL(result.counterSalary)} · +
                                {result.counterAddYears ?? chosenYears}a)
                              </button>
                            )}
                        </div>
                      )}
                    </div>
                  );
                }
              )}
            </div>
          )}
        </div>
      )}

      {/* Empty Filter / Search State */}
      {sectorFilter !== 'RENEWALS' && filteredPlayers.length === 0 && (
        <div className="bg-[#14171f] border border-white/[0.08] rounded-2xl p-8 text-center space-y-3">
          <p className="text-sm text-zinc-400">
            Nenhum jogador encontrado para o filtro atual.
          </p>
          <button
            type="button"
            onClick={() => {
              setSectorFilter('ALL');
              setSearchQuery('');
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] text-xs font-bold text-white transition-colors cursor-pointer"
          >
            Mostrar todos os atletas
          </button>
        </div>
      )}

      {/* Compact Player List (Unified Mobile + Desktop) */}
      {sectorFilter !== 'RENEWALS' && filteredPlayers.length > 0 && (
        <section
          aria-label="Lista compacta de jogadores do plantel"
          data-testid="squad-compact-list"
          className="bg-[#14171f] border border-white/[0.08] rounded-[24px] overflow-hidden shadow-xl"
        >
          {/* Sortable Column Headers */}
          <div className="grid grid-cols-[62px_1fr_32px_48px_76px] sm:grid-cols-[74px_1fr_44px_64px_88px] items-center gap-2 sm:gap-3 px-3.5 sm:px-5 py-3 border-b border-white/[0.07] bg-[#0b0c10]/70 text-[11px] sm:text-xs font-display font-extrabold uppercase tracking-wider text-zinc-400 select-none">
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

            <div className="flex items-center justify-center">
              <span className="sr-only">Moral</span>
            </div>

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
          </div>

          {/* Player Rows */}
          <div className="divide-y divide-white/[0.05]">
            {filteredPlayers.map((player) => {
              const ovr = calculatePlayerOverall(
                player.attributes,
                player.position
              );
              const delta = player.recentOvrDelta ?? 0;
              const isSelectedSwap = selectedForSwapId === player.id;

              return (
                <button
                  key={player.id}
                  type="button"
                  data-testid="squad-compact-row"
                  onClick={() => handleRowClick(player)}
                  className={`w-full min-h-[48px] grid grid-cols-[62px_1fr_32px_48px_76px] sm:grid-cols-[74px_1fr_44px_64px_88px] items-center gap-2 sm:gap-3 px-3.5 sm:px-5 py-2 text-left transition-colors cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#b5ff00] ${
                    isSelectedSwap
                      ? 'bg-[#b5ff00]/16'
                      : 'hover:bg-white/[0.045] active:bg-white/[0.07]'
                  }`}
                >
                  {/* Position Capsule */}
                  <span
                    className={`w-[58px] sm:w-[66px] h-7 rounded-full inline-flex items-center justify-center font-display font-extrabold text-xs sm:text-[13px] tracking-wide uppercase shrink-0 shadow-sm ${getPositionPillClass(
                      player.position
                    )}`}
                  >
                    {player.position}
                  </span>

                  {/* Player Name + Minimal Contextual Markers */}
                  <div className="min-w-0 flex items-center gap-2">
                    <span className="font-display font-extrabold text-[15px] sm:text-base uppercase tracking-wide text-white group-hover:text-[#b5ff00] transition-colors truncate">
                      {player.name}
                    </span>
                    {player.isStarter && (
                      <span className="hidden sm:inline text-[10px] font-mono font-semibold text-[#b5ff00]/80 shrink-0">
                        Escalado
                      </span>
                    )}
                    {player.injured && (
                      <span
                        title={player.injuryNote || 'Lesionado'}
                        className="inline-flex items-center gap-0.5 text-[10px] font-mono font-bold text-rose-400 shrink-0"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        <span>DM</span>
                      </span>
                    )}
                    {player.isTransferListed && (
                      <span className="hidden md:inline text-[10px] font-mono font-semibold text-sky-300 shrink-0">
                        À Venda
                      </span>
                    )}
                    {player.isLoanListed && (
                      <span className="hidden md:inline text-[10px] font-mono font-semibold text-indigo-300 shrink-0">
                        Emp.
                      </span>
                    )}
                  </div>

                  {/* Morale Face Icon */}
                  <div className="flex items-center justify-center">
                    {renderMoraleFace(player.morale)}
                  </div>

                  {/* Age */}
                  <div className="font-mono font-extrabold text-sm sm:text-[15px] text-white tabular-nums text-center">
                    {player.age}
                  </div>

                  {/* OVR + Evolution Delta White Pill */}
                  <div className="flex items-center justify-center">
                    <span className="w-[72px] sm:w-[82px] h-7 rounded-full bg-white text-[#090a0f] inline-flex items-center justify-center gap-0.5 font-mono font-extrabold text-sm tabular-nums shadow-sm">
                      <span>{ovr}</span>
                      {delta > 0 && (
                        <span
                          className={`text-[11px] font-extrabold leading-none ${
                            player.exceededExpectations
                              ? 'text-amber-600'
                              : 'text-emerald-600'
                          }`}
                        >
                          +{delta}
                        </span>
                      )}
                      {delta < 0 && (
                        <span className="text-[11px] font-extrabold leading-none text-rose-600">
                          {delta}
                        </span>
                      )}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
