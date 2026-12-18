import React from 'react';
import {
  ArrowRight,
  Trophy,
  MapPin,
  Sliders,
  Play,
  Target,
  AlertTriangle,
  FastForward,
  TrendingUp,
  Handshake,
  Building2,
} from 'lucide-react';
import {
  Club,
  CompetitionType,
  InboxMessage,
  IncomingTransferOffer,
  LibertadoresState,
  NavigationTab,
  Player,
  RoundFixture,
  StandingsRow,
} from '../types/football';
import { IncomingOfferAction } from '../engine/aiMarketEngine';
import { calculateTeamTacticalRatings } from '../engine/matchEngine';
import {
  generateOpponentScoutingSummary,
  resolveOpponentStandingsContext,
} from '../engine/opponentScout';
import {
  getPlayableDivisionForClub,
  getPlayableLeagueLabel,
  getPlayableLeagueShortLabel,
} from '../data/initialDatabase';
import { ClubBadge } from './ClubBadge';
import { CompetitionLogo } from './CompetitionLogo';
import { getCompetitionLogoKeyFromContext } from '../data/competitionLogoAssets';
import { PositionPill } from './PlayerCompactPrimitives';

interface DashboardInboxProps {
  messages: InboxMessage[];
  onMarkMessageRead: (id: string) => void;
  onNavigate: (tab: NavigationTab) => void;
  onInspectPlayer: (player: Player) => void;
  onQuickSwapFatiguedPlayer: () => void;
  userClub: Club;
  nextFixture: RoundFixture | undefined;
  opponentClub: Club | undefined;
  standings: StandingsRow[];
  secondaryStandings?: StandingsRow[];
  libertadores?: LibertadoresState;
  clubs: Club[];
  squad: Player[];
  currentRound: number;
  activeCompetition?: CompetitionType;
  competitionLabel?: string;
  isMatchDay: boolean;
  onGoToMatch: () => void;
  onQuickSimulateMatch?: () => void;
  pendingOffers?: IncomingTransferOffer[];
  dayOffset?: number;
  seasonYear?: number;
  onResolveIncomingOffer?: (
    offerId: string,
    action: IncomingOfferAction
  ) => void;
  hasNewSeasonEvolutionReport?: boolean;
  onOpenNewSeasonEvolutionReport?: () => void;
  onOpenClubCareer?: (tab?: 'INFRA' | 'CAREER' | 'OFFERS') => void;
  hasActiveConstruction?: boolean;
  pendingJobOffersCount?: number;
}

export const DashboardInbox: React.FC<DashboardInboxProps> = ({
  onNavigate,
  userClub,
  nextFixture,
  opponentClub,
  standings,
  secondaryStandings,
  libertadores,
  clubs,
  squad,
  currentRound,
  activeCompetition = 'BRASILEIRAO',
  competitionLabel,
  isMatchDay,
  onGoToMatch,
  onQuickSimulateMatch,
  pendingOffers = [],
  hasNewSeasonEvolutionReport = false,
  onOpenNewSeasonEvolutionReport,
  onOpenClubCareer,
  hasActiveConstruction = false,
  pendingJobOffersCount = 0,
}) => {
  const [matchCardTab, setMatchCardTab] = React.useState<
    'PROJECTION' | 'SCOUT'
  >('PROJECTION');

  const userRatings = calculateTeamTacticalRatings(
    squad,
    userClub.formation,
    userClub.instructions
  );

  const clubMap = new Map(clubs.map((c) => [c.id, c]));
  const userStandingIndex = standings.findIndex(
    (s) => s.clubId === userClub.id
  );
  const opponentStandingIndex = opponentClub
    ? standings.findIndex((s) => s.clubId === opponentClub.id)
    : -1;

  const opponentScoutReport = React.useMemo(() => {
    if (!opponentClub) return null;
    const { table, label } = resolveOpponentStandingsContext({
      opponentClub,
      userClub,
      activeCompetition,
      standings,
      secondaryStandings,
      libertadores,
    });
    return generateOpponentScoutingSummary({
      opponentClub,
      userClub,
      opponentTable: table,
      tableLabel: label,
      userSquad: squad,
      nextFixture,
    });
  }, [
    opponentClub,
    userClub,
    activeCompetition,
    standings,
    secondaryStandings,
    libertadores,
    squad,
    nextFixture,
  ]);

  const userOverall =
    (userRatings.attack + userRatings.midfield + userRatings.defense) / 3;
  const oppOverall = opponentClub
    ? (opponentClub.overallAttack +
        opponentClub.overallMidfield +
        opponentClub.overallDefense) /
      3
    : 15;
  const diff =
    userOverall -
    oppOverall +
    (nextFixture?.homeClubId === userClub.id ? 2.0 : -0.9);
  const userWinProb = Math.min(68, Math.max(22, Math.round(44 + diff * 2.1)));
  const drawProb = 24;
  const oppWinProb = Math.max(10, 100 - userWinProb - drawProb);

  const userPlayableDiv = getPlayableDivisionForClub(userClub);
  const userLeagueLabel = getPlayableLeagueLabel(userPlayableDiv);
  const userLeagueShort = getPlayableLeagueShortLabel(userPlayableDiv);
  const activeCompLogoKey = getCompetitionLogoKeyFromContext(
    activeCompetition,
    userPlayableDiv
  );

  const resolvedCompLabel =
    competitionLabel || `${userLeagueLabel} · ${currentRound}ª Rodada`;

  const shortCompLabel =
    activeCompetition === 'COPA_DO_BRASIL'
      ? `COPA DO BRASIL · ${nextFixture?.stageLabel || 'MATA-MATA'}`
      : activeCompetition === 'LIBERTADORES'
      ? `LIBERTADORES · ${nextFixture?.stageLabel || 'GRUPOS'}`
      : activeCompetition === 'MUNDIAL'
      ? `MUNDIAL DE CLUBES · ${nextFixture?.stageLabel || 'MATA-MATA'}`
      : activeCompetition === 'SUPER_MUNDIAL'
      ? `SUPER MUNDIAL · ${nextFixture?.stageLabel || 'GRUPOS'}`
      : activeCompetition === 'CHAMPIONS_LEAGUE'
      ? `CHAMPIONS LEAGUE · ${nextFixture?.stageLabel || 'MATA-MATA'}`
      : `${userLeagueShort.toUpperCase()} · R${currentRound}`;

  const activePendingOffers = pendingOffers.filter(
    (o) => o.status === 'PENDING'
  );

  const renderComparisonBar = (
    label: string,
    userVal: number,
    oppVal: number
  ) => {
    const userAdvantage = userVal >= oppVal;
    return (
      <div className="space-y-1">
        <div className="flex items-center justify-between text-xs">
          <span
            className={`font-mono tabular-nums font-bold ${
              userAdvantage ? 'text-[#b5ff00]' : 'text-zinc-300'
            }`}
          >
            {Math.round(userVal)}
          </span>
          <span className="text-zinc-400 text-[11px]">{label}</span>
          <span
            className={`font-mono tabular-nums font-bold ${
              !userAdvantage ? 'text-amber-400' : 'text-zinc-300'
            }`}
          >
            {Math.round(oppVal)}
          </span>
        </div>
        <div className="grid grid-cols-2 gap-1.5 h-1.5">
          <div className="bg-[#0b0c10] rounded-l-full overflow-hidden flex justify-end">
            <div
              className="bg-[#b5ff00] h-full rounded-l-full"
              style={{
                width: `${Math.min(100, Math.max(8, (userVal / 95) * 100))}%`,
              }}
            />
          </div>
          <div className="bg-[#0b0c10] rounded-r-full overflow-hidden">
            <div
              className="bg-zinc-300 h-full rounded-r-full"
              style={{
                width: `${Math.min(100, Math.max(8, (oppVal / 95) * 100))}%`,
              }}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div data-testid="dashboard-hub" className="space-y-4">
      {/* Compact Top Strip */}
      <div className="flex items-center justify-between gap-3 pb-2.5 border-b border-white/[0.07]">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white leading-none">
            CENTRAL
          </h2>
          <span className="text-xs font-mono text-zinc-400 truncate hidden sm:inline">
            {userClub.stadium} · {userClub.instructions.mentality}
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onOpenClubCareer && (
            <button
              type="button"
              data-testid="open-club-career-dashboard-btn"
              onClick={() =>
                onOpenClubCareer(pendingJobOffersCount > 0 ? 'OFFERS' : 'INFRA')
              }
              className="h-8 px-3 rounded-xl text-xs font-bold bg-[#14171f] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.09] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5 text-[#b5ff00]" />
              <span className="hidden xs:inline sm:inline">Clube &amp; Carreira</span>
              <span className="sm:hidden">Clube</span>
              {pendingJobOffersCount > 0 ? (
                <span className="text-[#b5ff00] tabular-nums">
                  ({pendingJobOffersCount})
                </span>
              ) : hasActiveConstruction ? (
                <span
                  className="w-1.5 h-1.5 rounded-full bg-[#b5ff00]"
                  aria-label="Obra em andamento"
                />
              ) : null}
            </button>
          )}

          <button
            type="button"
            onClick={() => onNavigate('tactics')}
            className="h-8 px-3 rounded-xl text-xs font-bold bg-[#14171f] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.09] transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Sliders className="w-3.5 h-3.5 text-[#b5ff00]" />
            <span>Táticas ({userClub.formation})</span>
          </button>
        </div>
      </div>

      {/* Urgent Contextual Banners (Single-Line Flat Strips) */}
      {(activePendingOffers.length > 0 ||
        (hasNewSeasonEvolutionReport && onOpenNewSeasonEvolutionReport)) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {activePendingOffers.length > 0 && (
            <div className="bg-[#14171f] border border-amber-400/35 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <Handshake className="w-4 h-4 text-amber-300 shrink-0" />
                <span className="text-xs font-bold text-white truncate">
                  {activePendingOffers.length}{' '}
                  {activePendingOffers.length === 1
                    ? 'proposta pendente no mercado'
                    : 'propostas pendentes no mercado'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('market')}
                className="h-7 px-3 rounded-lg text-[11px] font-extrabold bg-[#b5ff00] hover:bg-[#c8ff33] text-[#090a0f] transition-colors flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>Ver Mercado</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          )}

          {hasNewSeasonEvolutionReport && onOpenNewSeasonEvolutionReport && (
            <div className="bg-[#14171f] border border-[#b5ff00]/35 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 min-w-0">
                <TrendingUp className="w-4 h-4 text-[#b5ff00] shrink-0" />
                <span className="text-xs font-bold text-white truncate">
                  Relatório de Evolução da Temporada
                </span>
              </div>
              <button
                type="button"
                onClick={onOpenNewSeasonEvolutionReport}
                className="h-7 px-3 rounded-lg text-[11px] font-bold bg-[#b5ff00]/15 hover:bg-[#b5ff00]/25 border border-[#b5ff00]/40 text-[#b5ff00] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Abrir Relatório Completo
              </button>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Left Column: Match Card + Flattened Scout/Projection (7 cols) */}
        <div className="xl:col-span-7">
          {opponentClub && nextFixture && (
            <div className="rounded-2xl sm:rounded-[24px] overflow-hidden border border-white/[0.08] bg-[#14171f]">
              {/* Upper Match Banner */}
              <div className="bg-gradient-to-b from-[#b5ff00] to-[#96de00] px-4 sm:px-5 pt-4 pb-5 text-[#090a0f]">
                <div className="flex items-center justify-between text-[11px] font-mono font-bold uppercase tracking-wider text-[#090a0f]/75 mb-3">
                  <span className="inline-flex items-center gap-1.5 min-w-0 pr-2">
                    <CompetitionLogo competition={activeCompLogoKey} size="xs" />
                    <span className="truncate">{resolvedCompLabel}</span>
                  </span>
                  <span className="shrink-0">
                    {isMatchDay ? 'DIA DE JOGO' : 'PRÓXIMO JOGO'}
                  </span>
                </div>

                <div className="grid grid-cols-3 items-center text-center">
                  <div className="flex flex-col items-center">
                    <ClubBadge
                      clubId={userClub.id}
                      abbr={userClub.abbr}
                      name={userClub.name}
                      primaryColor={userClub.primaryColor}
                      size="lg"
                      surface="light"
                    />
                    <div className="font-display font-extrabold text-base uppercase tracking-tight leading-tight mt-1.5 text-[#090a0f]">
                      {userClub.shortName}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-[#090a0f]/75 tabular-nums">
                      {userStandingIndex + 1}º · {userClub.formation}
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center">
                    <div className="w-10 h-10 rounded-full bg-[#0b0c10] text-white font-display font-extrabold text-sm flex items-center justify-center">
                      VS
                    </div>
                    <div className="text-[11px] font-bold text-[#090a0f]/80 mt-1.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3" />
                      <span>
                        {nextFixture.homeClubId === userClub.id ? 'Casa' : 'Fora'}
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-col items-center">
                    <ClubBadge
                      clubId={opponentClub.id}
                      abbr={opponentClub.abbr}
                      name={opponentClub.name}
                      primaryColor={opponentClub.primaryColor}
                      size="lg"
                      surface="light"
                    />
                    <div className="font-display font-extrabold text-base uppercase tracking-tight leading-tight mt-1.5 text-[#090a0f]">
                      {opponentClub.shortName}
                    </div>
                    <div className="text-[11px] font-mono font-bold text-[#090a0f]/75 tabular-nums">
                      {opponentStandingIndex >= 0
                        ? `${opponentStandingIndex + 1}º · ${opponentClub.formation}`
                        : opponentClub.countryCode
                        ? `${opponentClub.countryCode} · ${opponentClub.formation}`
                        : `${getPlayableLeagueShortLabel(
                            getPlayableDivisionForClub(opponentClub)
                          )} · ${opponentClub.formation}`}
                    </div>
                  </div>
                </div>
              </div>

              {/* Clean Compact Match Metadata Strip */}
              <div className="px-4 sm:px-5 py-2.5 bg-[#0b0c10]/70 border-b border-white/[0.07] flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className="font-semibold text-zinc-200 truncate">
                  {shortCompLabel}
                </span>
                <span className="text-zinc-400 truncate hidden sm:inline">
                  {nextFixture.homeClubId === userClub.id
                    ? userClub.stadium
                    : opponentClub.stadium}
                </span>
                <span className="font-bold text-[#b5ff00] shrink-0">
                  {activeCompetition === 'BRASILEIRAO' ? '16:00' : '21:30'}
                </span>
              </div>

              {/* Flattened Match Analysis Body */}
              <div className="p-4 sm:p-5 space-y-4">
                {opponentScoutReport && (
                  <div className="grid grid-cols-2 gap-1 bg-[#0b0c10] p-1 rounded-xl border border-white/[0.07]">
                    <button
                      type="button"
                      onClick={() => setMatchCardTab('PROJECTION')}
                      className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        matchCardTab === 'PROJECTION'
                          ? 'bg-[#b5ff00] text-[#090a0f] font-extrabold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <span>Comparativo & 1X2</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatchCardTab('SCOUT')}
                      className={`h-8 px-3 rounded-lg text-xs font-bold transition-colors flex items-center justify-center gap-1.5 cursor-pointer ${
                        matchCardTab === 'SCOUT'
                          ? 'bg-[#b5ff00] text-[#090a0f] font-extrabold'
                          : 'text-zinc-400 hover:text-white'
                      }`}
                    >
                      <Target className="w-3.5 h-3.5 shrink-0" />
                      <span>
                        Raio-X ({opponentScoutReport.weaknesses.length})
                      </span>
                    </button>
                  </div>
                )}

                {matchCardTab === 'PROJECTION' || !opponentScoutReport ? (
                  <>
                    {/* Flat Hairline-Divided 1X2 Probability Strip */}
                    <div className="grid grid-cols-3 divide-x divide-white/[0.07] border border-white/[0.07] rounded-xl bg-[#0b0c10]/50 py-2.5 text-center">
                      <div className="px-2">
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          {userClub.abbr}
                        </div>
                        <div className="font-display text-2xl font-extrabold tabular-nums text-[#b5ff00] leading-tight mt-0.5">
                          {userWinProb}%
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          Empate
                        </div>
                        <div className="font-display text-2xl font-extrabold tabular-nums text-white leading-tight mt-0.5">
                          {drawProb}%
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          {opponentClub.abbr}
                        </div>
                        <div className="font-display text-2xl font-extrabold tabular-nums text-zinc-300 leading-tight mt-0.5">
                          {oppWinProb}%
                        </div>
                      </div>
                    </div>

                    {/* Strength Comparison Bars */}
                    <div className="space-y-2.5">
                      {renderComparisonBar(
                        'Ataque',
                        userRatings.attack,
                        opponentClub.overallAttack
                      )}
                      {renderComparisonBar(
                        'Meio-Campo',
                        userRatings.midfield,
                        opponentClub.overallMidfield
                      )}
                      {renderComparisonBar(
                        'Defesa',
                        userRatings.defense,
                        opponentClub.overallDefense
                      )}
                    </div>

                    {/* Flat Key Opponent Players List */}
                    <div className="pt-3 border-t border-white/[0.07] space-y-2">
                      <div className="flex items-center justify-between text-[11px] text-zinc-400">
                        <span>Destaques do {opponentClub.shortName}</span>
                        <span className="font-mono text-zinc-300">
                          {opponentClub.instructions.mentality}
                        </span>
                      </div>
                      <div className="divide-y divide-white/[0.05]">
                        {opponentClub.starPlayers.slice(0, 2).map((sp, i) => (
                          <div
                            key={i}
                            className="py-1.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <PositionPill position={sp.position} size="xs" />
                              <span className="font-semibold text-white truncate">
                                {sp.name}
                              </span>
                              <span className="text-[11px] text-zinc-400 truncate hidden sm:inline">
                                · {sp.highlightAttribute}
                              </span>
                            </div>
                            <span className="font-mono font-extrabold text-xs text-white tabular-nums shrink-0">
                              {Math.round(sp.overall)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="space-y-3">
                    {/* Flat 3-Column Opponent Campaign Strip */}
                    <div className="grid grid-cols-3 divide-x divide-white/[0.07] border border-white/[0.07] rounded-xl bg-[#0b0c10]/50 py-2.5 text-center">
                      <div className="px-2">
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          Campanha
                        </div>
                        <div className="font-mono text-xs font-bold text-white mt-0.5 tabular-nums">
                          {opponentScoutReport.won}V · {opponentScoutReport.drawn}E ·{' '}
                          {opponentScoutReport.lost}D
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          Gols
                        </div>
                        <div className="font-mono text-xs font-bold text-white mt-0.5 tabular-nums">
                          <span className="text-[#b5ff00]">
                            {opponentScoutReport.goalsFor}
                          </span>
                          /{opponentScoutReport.goalsAgainst}
                        </div>
                      </div>
                      <div className="px-2">
                        <div className="text-[10px] font-mono uppercase text-zinc-400">
                          Forma
                        </div>
                        <div className="flex items-center justify-center gap-1 mt-0.5 font-mono text-xs font-extrabold">
                          {opponentScoutReport.recentForm.length > 0 ? (
                            opponentScoutReport.recentForm.map((res, idx) => (
                              <span
                                key={idx}
                                className={
                                  res === 'V'
                                    ? 'text-[#b5ff00]'
                                    : res === 'E'
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                                }
                              >
                                {res}
                              </span>
                            ))
                          ) : (
                            <span className="text-zinc-400 font-normal">
                              Estreia
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Flat Weaknesses List */}
                    <div className="divide-y divide-white/[0.06] border-t border-white/[0.06]">
                      {opponentScoutReport.weaknesses.map((wk) => (
                        <div key={wk.id} className="py-2.5 space-y-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white flex items-center gap-1.5 min-w-0">
                              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                              <span className="truncate">{wk.title}</span>
                            </span>
                            <span
                              className={`text-[10px] font-mono font-bold uppercase shrink-0 ${
                                wk.severity === 'alta'
                                  ? 'text-rose-300'
                                  : 'text-amber-300'
                              }`}
                            >
                              {wk.severity === 'alta' ? 'Prioridade' : 'Atenção'}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-400 leading-snug">
                            {wk.evidence}
                          </p>
                          <p className="text-[11px] text-[#b5ff00] font-medium leading-snug">
                            {wk.exploitationTip}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] text-[11px] text-zinc-300">
                      Sugestão tática:{' '}
                      <strong className="text-[#b5ff00]">
                        {opponentScoutReport.tacticalRecommendation}
                      </strong>
                    </div>
                  </div>
                )}

                {/* Primary Match Action Row */}
                <div className="pt-3 border-t border-white/[0.07] grid grid-cols-2 gap-2.5">
                  <button
                    onClick={onGoToMatch}
                    className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold bg-[#b5ff00] hover:bg-[#c8ff33] active:scale-[0.98] text-[#090a0f] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Assistir 2D</span>
                  </button>
                  {onQuickSimulateMatch ? (
                    <button
                      onClick={onQuickSimulateMatch}
                      className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-extrabold bg-white hover:bg-zinc-200 active:scale-[0.98] text-[#090a0f] transition-all flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <FastForward className="w-3.5 h-3.5" />
                      <span>Simular Rápido</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => onNavigate('tactics')}
                      className="min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold bg-[#0b0c10] hover:bg-white/[0.08] text-zinc-100 border border-white/10 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Prancheta
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column: Standings Summary (G-6) (5 cols) */}
        <div className="xl:col-span-5">
          <div className="bg-[#14171f] border border-white/[0.08] rounded-2xl sm:rounded-[24px] overflow-hidden">
            <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#b5ff00]" />
                <h3 className="font-display text-base sm:text-lg font-extrabold uppercase tracking-tight text-white">
                  Tabela (G-6)
                </h3>
              </div>
              <button
                onClick={() => onNavigate('competitions')}
                className="text-xs text-[#b5ff00] hover:underline font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                Completa →
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-white/[0.07] text-[11px] text-zinc-400 bg-[#0b0c10]/60">
                    <th className="py-2 px-3 font-medium">#</th>
                    <th className="py-2 px-2 font-medium">Clube</th>
                    <th className="py-2 px-2 font-medium text-right">P</th>
                    <th className="py-2 px-2 font-medium text-right">J</th>
                    <th className="py-2 px-2 font-medium text-right">V</th>
                    <th className="py-2 px-2 font-medium text-right">SG</th>
                    <th className="py-2 px-3 font-medium text-right">Forma</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                  {standings.slice(0, 6).map((row, index) => {
                    const club = clubMap.get(row.clubId);
                    const isUser = row.clubId === userClub.id;
                    const isOpponent = row.clubId === opponentClub?.id;
                    return (
                      <tr
                        key={row.clubId}
                        className={
                          isUser
                            ? 'bg-[#b5ff00]/10 text-[#b5ff00] font-semibold'
                            : isOpponent
                            ? 'bg-white/[0.04] text-white'
                            : 'hover:bg-white/[0.03] text-zinc-300'
                        }
                      >
                        <td className="py-2.5 px-3 text-zinc-400">
                          {index + 1}
                        </td>
                        <td className="py-2.5 px-2 font-sans max-w-[155px]">
                          <div className="flex items-center gap-2 min-w-0">
                            <ClubBadge
                              clubId={club?.id || row.clubId}
                              abbr={club?.abbr}
                              name={club?.name}
                              primaryColor={club?.primaryColor}
                              size="xs"
                            />
                            <span className="truncate">
                              {club?.shortName || row.clubId}
                            </span>
                          </div>
                        </td>
                        <td className="py-2.5 px-2 text-right font-bold text-white">
                          {row.points}
                        </td>
                        <td className="py-2.5 px-2 text-right text-zinc-400">
                          {row.played}
                        </td>
                        <td className="py-2.5 px-2 text-right text-zinc-400">
                          {row.won}
                        </td>
                        <td className="py-2.5 px-2 text-right text-zinc-300">
                          {row.goalDifference > 0
                            ? `+${row.goalDifference}`
                            : row.goalDifference}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <span className="inline-flex items-center gap-1">
                            {row.form.slice(-3).map((res, idx) => (
                              <span
                                key={idx}
                                className={`text-[10px] font-bold ${
                                  res === 'V'
                                    ? 'text-[#b5ff00]'
                                    : res === 'E'
                                    ? 'text-amber-400'
                                    : 'text-rose-400'
                                }`}
                              >
                                {res}
                              </span>
                            ))}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
