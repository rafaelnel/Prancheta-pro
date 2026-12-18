import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Trophy,
} from 'lucide-react';
import {
  Club,
  LiveMatchState,
  MatchShotRecord,
  PlayerMatchPerformance,
  PositionSector,
  RoundFixture,
} from '../types/football';
import { ClubBadge } from './ClubBadge';

interface PostMatchReportProps {
  match: LiveMatchState;
  homeClub: Club;
  awayClub: Club;
  roundFixtures: RoundFixture[];
  clubs: Club[];
  onProceedAfterFullTime: () => void;
}

type TeamFilter = 'USER' | 'OPPONENT' | 'ALL';
type SortMode = 'RATING' | 'SECTOR' | 'IMPACT';
type ShotMapFilter = 'ALL' | 'HOME' | 'AWAY' | 'GOALS';

const SECTOR_ORDER: Record<PositionSector, number> = {
  GOL: 0,
  DEF: 1,
  MEI: 2,
  ATA: 3,
};

function getRatingColorClass(rating: number): string {
  if (rating >= 8.0) return 'text-[#b5ff00]';
  if (rating >= 7.2) return 'text-emerald-400';
  if (rating >= 6.4) return 'text-white';
  if (rating >= 5.8) return 'text-amber-300';
  return 'text-rose-400';
}

function getRatingBarClass(rating: number): string {
  if (rating >= 8.0) return 'bg-[#b5ff00]';
  if (rating >= 7.2) return 'bg-emerald-400';
  if (rating >= 6.4) return 'bg-zinc-300';
  if (rating >= 5.8) return 'bg-amber-400';
  return 'bg-rose-500';
}

function getZoneLabel(zone: MatchShotRecord['zone']): string {
  if (zone === 'PEQUENA_AREA') return 'Pequena Área';
  if (zone === 'AREA') return 'Dentro da Área';
  return 'Fora da Área';
}

function getOutcomeLabel(outcome: MatchShotRecord['outcome']): string {
  if (outcome === 'GOL') return 'Gol';
  if (outcome === 'DEFESA') return 'Defesa do Goleiro';
  if (outcome === 'TRAVE') return 'Na Trave';
  return 'Para Fora';
}

/**
 * Fallback builder for older saved matches that don't yet have playerPerformances populated.
 */
function resolvePerformances(match: LiveMatchState): PlayerMatchPerformance[] {
  if (
    match.playerPerformances &&
    Object.keys(match.playerPerformances).length > 0
  ) {
    return Object.values(match.playerPerformances);
  }

  return [...match.homeTokens, ...match.awayTokens].map((tok) => ({
    playerId: tok.id,
    team: tok.team,
    number: tok.number,
    name: tok.name,
    shortName: tok.shortName,
    sector: tok.sector,
    ovr: tok.ovr,
    roleCode: tok.roleCode,
    started: true,
    minutesPlayed: Math.min(90, match.minute || 90),
    goals: match.events.filter(
      (e) =>
        e.type === 'GOL' &&
        (e.playerId === tok.id || e.scorerName === tok.name)
    ).length,
    assists: match.events.filter(
      (e) => e.type === 'GOL' && e.assistName === tok.name
    ).length,
    shots: 0,
    shotsOnTarget: 0,
    xg: 0,
    keyPasses: 0,
    tackles: 0,
    saves: 0,
    yellowCards: 0,
    rating: tok.rating,
    condition: tok.condition,
    injuredInMatch: tok.injuredInMatch,
  }));
}

interface TeamShootingStats {
  total: number;
  onTarget: number;
  goals: number;
  savesAgainst: number;
  woodwork: number;
  offTarget: number;
  xg: number;
  xgPerShot: number;
  accuracyPct: number;
  conversionPct: number;
  overperformance: number;
  bigChances: number;
  bigChancesScored: number;
  insideBox: number;
  outsideBox: number;
  gkSavesMade: number;
}

function computeTeamShootingStats(
  side: 'HOME' | 'AWAY',
  match: LiveMatchState,
  shots: MatchShotRecord[]
): TeamShootingStats {
  const teamShots = shots.filter((s) => s.team === side);
  const oppShots = shots.filter((s) => s.team !== side);
  const total = side === 'HOME' ? match.homeShots : match.awayShots;
  const onTarget =
    side === 'HOME' ? match.homeShotsOnTarget : match.awayShotsOnTarget;
  const goals = side === 'HOME' ? match.homeGoals : match.awayGoals;
  const xg = side === 'HOME' ? match.homeXG : match.awayXG;

  const hasLog = teamShots.length > 0;
  const savesAgainst = hasLog
    ? teamShots.filter((s) => s.outcome === 'DEFESA').length
    : Math.max(0, onTarget - goals);
  const woodwork = hasLog
    ? teamShots.filter((s) => s.outcome === 'TRAVE').length
    : match.events.filter((e) => e.type === 'TRAVE' && e.team === side).length;
  const offTarget = hasLog
    ? teamShots.filter((s) => s.outcome === 'FORA').length
    : Math.max(0, total - onTarget - woodwork);
  const bigChances = teamShots.filter((s) => s.isBigChance).length;
  const bigChancesScored = teamShots.filter(
    (s) => s.isBigChance && s.outcome === 'GOL'
  ).length;
  const insideBox = teamShots.filter(
    (s) => s.zone === 'PEQUENA_AREA' || s.zone === 'AREA'
  ).length;
  const outsideBox = teamShots.filter((s) => s.zone === 'FORA_DA_AREA').length;
  const gkSavesMade =
    oppShots.length > 0
      ? oppShots.filter((s) => s.outcome === 'DEFESA').length
      : Math.max(
          0,
          (side === 'HOME' ? match.awayShotsOnTarget : match.homeShotsOnTarget) -
            (side === 'HOME' ? match.awayGoals : match.homeGoals)
        );

  const denom = Math.max(1, total);
  return {
    total,
    onTarget,
    goals,
    savesAgainst,
    woodwork,
    offTarget,
    xg,
    xgPerShot: total > 0 ? xg / total : 0,
    accuracyPct: total > 0 ? Math.round((onTarget / denom) * 100) : 0,
    conversionPct: total > 0 ? Math.round((goals / denom) * 100) : 0,
    overperformance: Number((goals - xg).toFixed(2)),
    bigChances,
    bigChancesScored,
    insideBox,
    outsideBox,
    gkSavesMade,
  };
}

export const PostMatchReport: React.FC<PostMatchReportProps> = ({
  match,
  homeClub,
  awayClub,
  roundFixtures,
  clubs,
  onProceedAfterFullTime,
}) => {
  const [teamFilter, setTeamFilter] = useState<TeamFilter>('USER');
  const [sortMode, setSortMode] = useState<SortMode>('RATING');
  const [shotFilter, setShotFilter] = useState<ShotMapFilter>('ALL');
  const [selectedShotId, setSelectedShotId] = useState<string | null>(null);
  const [expandedPlayerId, setExpandedPlayerId] = useState<string | null>(null);

  const clubMap = useMemo(() => new Map(clubs.map((c) => [c.id, c])), [clubs]);
  const userSide: 'HOME' | 'AWAY' = match.isUserHome ? 'HOME' : 'AWAY';
  const userClub = match.isUserHome ? homeClub : awayClub;
  const opponentClub = match.isUserHome ? awayClub : homeClub;

  const allPerformances = useMemo(() => resolvePerformances(match), [match]);
  const shotLog = match.shotLog || [];

  const homeStats = useMemo(
    () => computeTeamShootingStats('HOME', match, shotLog),
    [match, shotLog]
  );
  const awayStats = useMemo(
    () => computeTeamShootingStats('AWAY', match, shotLog),
    [match, shotLog]
  );

  const mvp = useMemo(() => {
    if (allPerformances.length === 0) return null;
    return [...allPerformances].sort(
      (a, b) =>
        b.rating - a.rating ||
        b.goals * 3 + b.assists * 2 + b.saves - (a.goals * 3 + a.assists * 2 + a.saves) ||
        b.xg - a.xg
    )[0];
  }, [allPerformances]);

  const homeAvgRating = useMemo(() => {
    const list = allPerformances.filter((p) => p.team === 'HOME');
    if (list.length === 0) return 6.5;
    return (
      list.reduce((sum, p) => sum + p.rating, 0) / list.length
    );
  }, [allPerformances]);

  const awayAvgRating = useMemo(() => {
    const list = allPerformances.filter((p) => p.team === 'AWAY');
    if (list.length === 0) return 6.5;
    return (
      list.reduce((sum, p) => sum + p.rating, 0) / list.length
    );
  }, [allPerformances]);

  const filteredShots = useMemo(() => {
    if (shotFilter === 'HOME') return shotLog.filter((s) => s.team === 'HOME');
    if (shotFilter === 'AWAY') return shotLog.filter((s) => s.team === 'AWAY');
    if (shotFilter === 'GOALS') return shotLog.filter((s) => s.outcome === 'GOL');
    return shotLog;
  }, [shotLog, shotFilter]);

  const activeShot = useMemo(() => {
    if (!selectedShotId) return null;
    return filteredShots.find((s) => s.id === selectedShotId) || null;
  }, [filteredShots, selectedShotId]);

  const filteredPerformances = useMemo(() => {
    const base = allPerformances.filter((p) => {
      if (teamFilter === 'USER') return p.team === userSide;
      if (teamFilter === 'OPPONENT') return p.team !== userSide;
      return true;
    });

    return [...base].sort((a, b) => {
      if (sortMode === 'SECTOR') {
        return (
          SECTOR_ORDER[a.sector] - SECTOR_ORDER[b.sector] ||
          b.rating - a.rating
        );
      }
      if (sortMode === 'IMPACT') {
        const impactA = a.goals * 4 + a.assists * 2.5 + a.xg + a.saves * 0.6;
        const impactB = b.goals * 4 + b.assists * 2.5 + b.xg + b.saves * 0.6;
        return impactB - impactA || b.rating - a.rating;
      }
      return b.rating - a.rating || b.goals - a.goals || b.xg - a.xg;
    });
  }, [allPerformances, teamFilter, userSide, sortMode]);

  const renderShotMetricRow = (
    label: string,
    homeDisplay: string,
    awayDisplay: string,
    homeVal: number,
    awayVal: number,
    subNote?: string
  ) => {
    const safeHome = Math.max(0, homeVal);
    const safeAway = Math.max(0, awayVal);
    const sum = safeHome + safeAway;
    const homePct = sum > 0 ? (safeHome / sum) * 100 : 50;

    return (
      <div className="py-2.5 space-y-1.5">
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-mono tabular-nums font-bold text-[#b5ff00] min-w-[72px]">
            {homeDisplay}
          </span>
          <div className="text-center min-w-0">
            <span className="text-zinc-200 font-medium">{label}</span>
            {subNote && (
              <span className="hidden sm:inline text-[10px] font-mono text-zinc-500 ml-1.5">
                · {subNote}
              </span>
            )}
          </div>
          <span className="font-mono tabular-nums font-bold text-white min-w-[72px] text-right">
            {awayDisplay}
          </span>
        </div>
        <div className="w-full h-1.5 bg-[#0b0c10] rounded-full overflow-hidden flex gap-0.5">
          <div
            className="h-full bg-[#b5ff00] rounded-l-full transition-all duration-300"
            style={{ width: `${homePct}%` }}
          />
          <div
            className="h-full bg-white/85 rounded-r-full transition-all duration-300"
            style={{ width: `${100 - homePct}%` }}
          />
        </div>
      </div>
    );
  };

  const mvpClub = mvp ? (mvp.team === 'HOME' ? homeClub : awayClub) : null;
  const mvpSummaryParts: string[] = [];
  if (mvp) {
    if (mvp.goals > 0)
      mvpSummaryParts.push(`${mvp.goals} ${mvp.goals === 1 ? 'gol' : 'gols'}`);
    if (mvp.assists > 0)
      mvpSummaryParts.push(`${mvp.assists} assist.`);
    if (mvp.saves > 0)
      mvpSummaryParts.push(`${mvp.saves} ${mvp.saves === 1 ? 'defesa' : 'defesas'}`);
    if (mvp.shots > 0)
      mvpSummaryParts.push(`${mvp.shots} fin. (${mvp.xg.toFixed(2)} xG)`);
    if (mvp.tackles > 0 && mvpSummaryParts.length < 3)
      mvpSummaryParts.push(`${mvp.tackles} des.`);
    if (mvpSummaryParts.length === 0)
      mvpSummaryParts.push(`${mvp.minutesPlayed}' em campo · atuação sólida`);
  }

  return (
    <div data-testid="post-match-report" className="space-y-4">
      {/* Top Post-Match Verdict + Primary CTA + Flat MVP/Ratings Strip */}
      <section className="bg-[#14171f] border border-[#b5ff00]/45 rounded-2xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07]">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[#b5ff00] text-xs font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span className="truncate">
                Fim de Jogo (90&apos;) —{' '}
                {match.winnerClubId
                  ? `Classificado: ${clubMap.get(match.winnerClubId)?.name || ''}`
                  : `${match.competitionLabel || `${match.roundNumber}ª Rodada`} encerrada`}
              </span>
            </div>
            <h3 className="font-display text-xl sm:text-2xl font-extrabold uppercase tracking-tight text-white mt-0.5 leading-none">
              Relatório Pós-Jogo
            </h3>
          </div>

          <button
            type="button"
            onClick={onProceedAfterFullTime}
            data-testid="post-match-finish-btn"
            className="min-h-[40px] px-4 sm:px-5 py-2 rounded-xl text-xs font-extrabold bg-[#b5ff00] hover:bg-[#c8ff33] text-[#090a0f] transition-colors flex items-center gap-2 whitespace-nowrap cursor-pointer"
          >
            <Trophy className="w-4 h-4 shrink-0" />
            <span>Encerrar Partida e Voltar à Gestão</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>

        {/* Flat Hairline-Divided MVP & Team Ratings Strip */}
        <div className="grid grid-cols-1 md:grid-cols-12 divide-y md:divide-y-0 md:divide-x divide-white/[0.07]">
          {/* MVP Spotlight (6 cols) */}
          <div
            data-testid="post-match-mvp"
            className="md:col-span-6 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3"
          >
            {mvp && mvpClub ? (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <ClubBadge
                    clubId={mvpClub.id}
                    abbr={mvpClub.abbr}
                    name={mvpClub.name}
                    primaryColor={mvpClub.primaryColor}
                    size="md"
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-[#b5ff00] font-bold">
                      <Award className="w-3.5 h-3.5 shrink-0" />
                      <span>Craque da Partida</span>
                      <span className="text-zinc-500">·</span>
                      <span className="text-zinc-400">{mvpClub.abbr}</span>
                    </div>
                    <div className="text-sm sm:text-base font-bold text-white truncate mt-0.5">
                      #{mvp.number} {mvp.name}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400 truncate tabular-nums">
                      {mvpSummaryParts.join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0 pl-2">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">
                    Nota
                  </div>
                  <div className="font-display text-3xl font-extrabold text-[#b5ff00] tabular-nums leading-none">
                    {mvp.rating.toFixed(1)}
                  </div>
                </div>
              </>
            ) : (
              <span className="text-xs text-zinc-400">
                Sem dados individuais registrados.
              </span>
            )}
          </div>

          {/* Home Team Avg Rating (3 cols) */}
          <div className="md:col-span-3 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase text-zinc-400 truncate">
                Nota Média · {homeClub.shortName}
              </div>
              <div className="text-[11px] font-mono text-zinc-400 tabular-nums mt-1 truncate">
                {homeStats.total} fin. · {homeStats.xg.toFixed(2)} xG
              </div>
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-[#b5ff00] tabular-nums leading-none shrink-0">
              {homeAvgRating.toFixed(1)}
            </div>
          </div>

          {/* Away Team Avg Rating (3 cols) */}
          <div className="md:col-span-3 px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[10px] font-mono uppercase text-zinc-400 truncate">
                Nota Média · {awayClub.shortName}
              </div>
              <div className="text-[11px] font-mono text-zinc-400 tabular-nums mt-1 truncate">
                {awayStats.total} fin. · {awayStats.xg.toFixed(2)} xG
              </div>
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-white tabular-nums leading-none shrink-0">
              {awayAvgRating.toFixed(1)}
            </div>
          </div>
        </div>
      </section>

      {/* Section 1: Advanced Shooting Statistics & 2D Shot Map */}
      <section
        data-testid="post-match-shooting-analytics"
        className="bg-[#14171f] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2.5 pb-3 border-b border-white/[0.07]">
          <div className="flex items-center gap-2 min-w-0">
            <Crosshair className="w-4 h-4 text-[#b5ff00] shrink-0" />
            <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white leading-none">
              Estatísticas Avançadas de Finalizações
            </h3>
          </div>

          {/* Shot Map Filter Controls */}
          <div
            className="flex items-center gap-1 bg-[#0b0c10] p-1 rounded-xl border border-white/[0.07]"
            role="group"
            aria-label="Filtrar mapa de finalizações"
          >
            {(
              [
                { id: 'ALL', label: `Todas (${shotLog.length})` },
                { id: 'HOME', label: homeClub.abbr },
                { id: 'AWAY', label: awayClub.abbr },
                {
                  id: 'GOALS',
                  label: `Gols (${match.homeGoals + match.awayGoals})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setShotFilter(opt.id);
                  setSelectedShotId(null);
                }}
                className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                  shotFilter === opt.id
                    ? 'bg-[#b5ff00] text-[#090a0f]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left (6 cols): Interactive 2D Shot Map */}
          <div className="lg:col-span-6 space-y-2.5">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>
                <strong className="text-[#b5ff00]">{homeClub.shortName}</strong>{' '}
                (→ direita)
              </span>
              <span>
                <strong className="text-white">{awayClub.shortName}</strong>{' '}
                (← esquerda)
              </span>
            </div>

            <div className="relative w-full aspect-[16/10] bg-[#0b0c10] rounded-xl overflow-hidden border border-white/[0.08]">
              <svg
                viewBox="0 0 1000 625"
                className="w-full h-full block"
                aria-label="Mapa de finalizações da partida"
              >
                {/* Pitch Stripes */}
                {Array.from({ length: 10 }).map((_, i) => (
                  <rect
                    key={i}
                    x={i * 100}
                    y={0}
                    width={100}
                    height={625}
                    fill={i % 2 === 0 ? '#0e1418' : '#11191e'}
                  />
                ))}

                {/* Pitch Markings */}
                <rect
                  x="25"
                  y="25"
                  width="950"
                  height="575"
                  rx="12"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <line
                  x1="500"
                  y1="25"
                  x2="500"
                  y2="600"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <circle
                  cx="500"
                  cy="312.5"
                  r="68"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />

                {/* Left Box & Goal */}
                <rect
                  x="25"
                  y="145"
                  width="145"
                  height="335"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <rect
                  x="25"
                  y="225"
                  width="55"
                  height="175"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <rect
                  x="12"
                  y="265"
                  width="13"
                  height="95"
                  fill="rgba(255,255,255,0.1)"
                  stroke="rgba(255,255,255,0.45)"
                  strokeWidth="2"
                />

                {/* Right Box & Goal */}
                <rect
                  x="830"
                  y="145"
                  width="145"
                  height="335"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <rect
                  x="920"
                  y="225"
                  width="55"
                  height="175"
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="2"
                />
                <rect
                  x="975"
                  y="265"
                  width="13"
                  height="95"
                  fill="rgba(181,255,0,0.12)"
                  stroke="#b5ff00"
                  strokeWidth="2"
                />

                {/* Shot Markers */}
                {filteredShots.map((shot) => {
                  const cx = (shot.x / 100) * 950 + 25;
                  const cy = (shot.y / 100) * 575 + 25;
                  const isHome = shot.team === 'HOME';
                  const baseColor = isHome ? '#b5ff00' : '#ffffff';
                  const radius = Math.min(18, Math.max(8, 7 + shot.xg * 30));
                  const isSelected = selectedShotId === shot.id;

                  return (
                    <g
                      key={shot.id}
                      onClick={() =>
                        setSelectedShotId((prev) =>
                          prev === shot.id ? null : shot.id
                        )
                      }
                      className="cursor-pointer"
                    >
                      <title>
                        {`${shot.minute}' · #${shot.shooterNumber} ${shot.shooterName} (${
                          isHome ? homeClub.abbr : awayClub.abbr
                        }) — ${getOutcomeLabel(shot.outcome)} · ${getZoneLabel(
                          shot.zone
                        )} · xG ${shot.xg.toFixed(2)}`}
                      </title>

                      {isSelected && (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={radius + 7}
                          fill="none"
                          stroke="#b5ff00"
                          strokeWidth="2.5"
                          strokeDasharray="4 3"
                        />
                      )}

                      {shot.outcome === 'GOL' ? (
                        <>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={radius + 4}
                            fill={baseColor}
                            fillOpacity="0.24"
                          />
                          <circle
                            cx={cx}
                            cy={cy}
                            r={radius}
                            fill={baseColor}
                            stroke="#090a0f"
                            strokeWidth="2.5"
                          />
                        </>
                      ) : shot.outcome === 'TRAVE' ? (
                        <polygon
                          points={`${cx},${cy - radius} ${cx + radius},${cy} ${cx},${cy + radius} ${cx - radius},${cy}`}
                          fill="#f59e0b"
                          fillOpacity="0.85"
                          stroke="#090a0f"
                          strokeWidth="2"
                        />
                      ) : shot.outcome === 'DEFESA' ? (
                        <>
                          <circle
                            cx={cx}
                            cy={cy}
                            r={radius}
                            fill={baseColor}
                            fillOpacity="0.22"
                            stroke={baseColor}
                            strokeWidth="2.5"
                          />
                          <circle cx={cx} cy={cy} r={3.5} fill={baseColor} />
                        </>
                      ) : (
                        <circle
                          cx={cx}
                          cy={cy}
                          r={radius * 0.85}
                          fill="none"
                          stroke={baseColor}
                          strokeOpacity="0.5"
                          strokeWidth="2"
                        />
                      )}
                    </g>
                  );
                })}
              </svg>

              {filteredShots.length === 0 && (
                <div className="absolute inset-0 flex items-center justify-center text-xs font-mono text-zinc-500">
                  Nenhuma finalização neste filtro.
                </div>
              )}
            </div>

            {/* Shot Map Legend / Selected Shot Readout */}
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-zinc-400 px-1">
              {activeShot ? (
                <div className="text-zinc-200 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <strong className="text-[#b5ff00]">
                    {activeShot.minute}&apos;
                  </strong>
                  <span>
                    #{activeShot.shooterNumber} {activeShot.shooterName} (
                    {activeShot.team === 'HOME' ? homeClub.abbr : awayClub.abbr})
                  </span>
                  <span className="text-zinc-500">·</span>
                  <span>{getOutcomeLabel(activeShot.outcome)}</span>
                  <span className="text-zinc-500">·</span>
                  <span>{getZoneLabel(activeShot.zone)}</span>
                  <span className="text-zinc-500">·</span>
                  <strong className="text-white tabular-nums">
                    xG {activeShot.xg.toFixed(2)}
                  </strong>
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full bg-[#b5ff00] inline-block" />
                      Gol
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full border-2 border-zinc-200 bg-zinc-200/20 inline-block" />
                      Defesa
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rotate-45 bg-amber-400 inline-block" />
                      Trave
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-full border border-zinc-400 inline-block" />
                      Fora
                    </span>
                  </div>
                  <span className="text-[10px] text-zinc-500">
                    Toque em um chute · tamanho = xG
                  </span>
                </>
              )}
            </div>
          </div>

          {/* Right (6 cols): Comparative Advanced Shooting Metrics */}
          <div className="lg:col-span-6 divide-y divide-white/[0.06]">
            <div className="pb-2 flex items-center justify-between text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              <span className="text-[#b5ff00] font-bold">{homeClub.shortName}</span>
              <span>Métrica de Finalização</span>
              <span className="text-white font-bold">{awayClub.shortName}</span>
            </div>

            {renderShotMetricRow(
              'Finalizações Totais',
              `${homeStats.total}`,
              `${awayStats.total}`,
              homeStats.total,
              awayStats.total
            )}
            {renderShotMetricRow(
              'No Alvo · Precisão',
              `${homeStats.onTarget} (${homeStats.accuracyPct}%)`,
              `${awayStats.onTarget} (${awayStats.accuracyPct}%)`,
              homeStats.onTarget,
              awayStats.onTarget
            )}
            {renderShotMetricRow(
              'Conversão de Gols',
              `${homeStats.goals} (${homeStats.conversionPct}%)`,
              `${awayStats.goals} (${awayStats.conversionPct}%)`,
              homeStats.conversionPct,
              awayStats.conversionPct
            )}
            {renderShotMetricRow(
              'xG Total · xG / Chute',
              `${homeStats.xg.toFixed(2)} (${homeStats.xgPerShot.toFixed(2)})`,
              `${awayStats.xg.toFixed(2)} (${awayStats.xgPerShot.toFixed(2)})`,
              homeStats.xg,
              awayStats.xg
            )}
            {renderShotMetricRow(
              'Eficiência (Gols − xG)',
              `${homeStats.overperformance >= 0 ? '+' : ''}${homeStats.overperformance.toFixed(2)}`,
              `${awayStats.overperformance >= 0 ? '+' : ''}${awayStats.overperformance.toFixed(2)}`,
              Math.max(0.1, homeStats.overperformance + 2),
              Math.max(0.1, awayStats.overperformance + 2)
            )}
            {renderShotMetricRow(
              'Grandes Chances',
              `${homeStats.bigChances} (${homeStats.bigChancesScored}g)`,
              `${awayStats.bigChances} (${awayStats.bigChancesScored}g)`,
              homeStats.bigChances,
              awayStats.bigChances,
              'xG ≥ 0,22'
            )}
            {renderShotMetricRow(
              'Área vs Fora da Área',
              `${homeStats.insideBox} / ${homeStats.outsideBox}`,
              `${awayStats.insideBox} / ${awayStats.outsideBox}`,
              homeStats.insideBox,
              awayStats.insideBox
            )}
            {renderShotMetricRow(
              'Na Trave · Defesas GK',
              `${homeStats.woodwork} · ${homeStats.gkSavesMade} def.`,
              `${awayStats.woodwork} · ${awayStats.gkSavesMade} def.`,
              homeStats.gkSavesMade + homeStats.woodwork,
              awayStats.gkSavesMade + awayStats.woodwork
            )}
          </div>
        </div>
      </section>

      {/* Section 2: Detailed Individual Player Ratings */}
      <section
        data-testid="post-match-player-ratings"
        className="bg-[#14171f] border border-white/[0.08] rounded-2xl overflow-hidden"
      >
        <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg sm:text-xl font-extrabold uppercase tracking-tight text-white leading-none">
              Notas Individuais dos Atletas
            </h3>
            <p className="text-[11px] font-mono text-zinc-400 mt-1">
              Toque em um atleta para ver o detalhamento da atuação
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Team Segmented Filter */}
            <div
              className="flex items-center gap-1 bg-[#0b0c10] p-1 rounded-xl border border-white/[0.07]"
              role="group"
              aria-label="Filtrar notas por equipe"
            >
              {(
                [
                  { id: 'USER', label: userClub.shortName },
                  { id: 'OPPONENT', label: opponentClub.shortName },
                  { id: 'ALL', label: `Todos (${allPerformances.length})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTeamFilter(tab.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    teamFilter === tab.id
                      ? 'bg-[#b5ff00] text-[#090a0f]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Sort Control */}
            <div
              className="flex items-center gap-1 bg-[#0b0c10] p-1 rounded-xl border border-white/[0.07]"
              role="group"
              aria-label="Ordenar notas dos atletas"
            >
              {(
                [
                  { id: 'RATING', label: 'Nota' },
                  { id: 'SECTOR', label: 'Posição' },
                  { id: 'IMPACT', label: 'Gols/xG' },
                ] as const
              ).map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSortMode(s.id)}
                  className={`h-7 px-2.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap cursor-pointer ${
                    sortMode === s.id
                      ? 'bg-white/15 text-white'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* High-Density Ratings Table (Zero horizontal scroll on mobile, full columns on desktop) */}
        <div className="overflow-x-auto">
          <table className="w-full md:min-w-[640px] text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-white/[0.07] bg-[#0b0c10]/60 text-[11px] font-mono text-zinc-400">
                <th className="py-2.5 px-3 sm:px-4 font-medium">Atleta</th>
                <th className="py-2.5 px-2 font-medium hidden sm:table-cell">
                  Setor
                </th>
                <th className="py-2.5 px-2 font-medium text-right hidden md:table-cell">
                  Min
                </th>
                <th className="py-2.5 px-2 font-medium text-right whitespace-nowrap">
                  G / A
                </th>
                <th className="py-2.5 px-2 font-medium text-right hidden md:table-cell whitespace-nowrap">
                  Fin (Alvo)
                </th>
                <th className="py-2.5 px-2 font-medium text-right hidden lg:table-cell whitespace-nowrap">
                  xG
                </th>
                <th className="py-2.5 px-2 font-medium text-right hidden md:table-cell whitespace-nowrap">
                  Des / Def
                </th>
                <th className="py-2.5 px-3 sm:px-4 font-medium text-right whitespace-nowrap">
                  Nota
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
              {filteredPerformances.map((perf) => {
                const isMvp = mvp?.playerId === perf.playerId;
                const isExpanded = expandedPlayerId === perf.playerId;
                const teamClub = perf.team === 'HOME' ? homeClub : awayClub;
                const shotAcc =
                  perf.shots > 0
                    ? Math.round((perf.shotsOnTarget / perf.shots) * 100)
                    : 0;
                const ratingPct = Math.min(
                  100,
                  Math.max(12, ((perf.rating - 4.5) / 5.5) * 100)
                );

                return (
                  <React.Fragment key={`${perf.team}-${perf.playerId}`}>
                    <tr
                      onClick={() =>
                        setExpandedPlayerId((prev) =>
                          prev === perf.playerId ? null : perf.playerId
                        )
                      }
                      className={`cursor-pointer transition-colors ${
                        isExpanded
                          ? 'bg-white/[0.05]'
                          : 'hover:bg-white/[0.03]'
                      }`}
                    >
                      <td className="py-2.5 px-3 sm:px-4 font-sans">
                        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                          <span className="font-mono text-[11px] text-zinc-500 w-5 text-right shrink-0">
                            {perf.number}
                          </span>
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-white truncate max-w-[140px] sm:max-w-none">
                                {perf.name}
                              </span>
                              {teamFilter === 'ALL' && (
                                <span className="text-[10px] font-mono text-zinc-500 shrink-0">
                                  {teamClub.abbr}
                                </span>
                              )}
                              {isMvp && (
                                <span className="text-[10px] font-mono font-extrabold text-[#b5ff00] shrink-0">
                                  ★ MVP
                                </span>
                              )}
                              {perf.subbedOutMinute !== undefined && (
                                <span className="text-[10px] font-mono text-rose-400 shrink-0">
                                  ↓{perf.subbedOutMinute}&apos;
                                </span>
                              )}
                              {perf.subbedInMinute !== undefined && (
                                <span className="text-[10px] font-mono text-emerald-400 shrink-0">
                                  ↑{perf.subbedInMinute}&apos;
                                </span>
                              )}
                              {perf.yellowCards > 0 && (
                                <span
                                  title="Cartão Amarelo"
                                  className="inline-block w-2 h-3 rounded-[2px] bg-amber-400 shrink-0"
                                />
                              )}
                              {perf.injuredInMatch && (
                                <span className="text-[10px] font-mono font-bold text-rose-400 shrink-0">
                                  DM
                                </span>
                              )}
                            </div>
                            {/* Compact mobile subtitle: sector · min · key stat */}
                            <div className="sm:hidden text-[10px] font-mono text-zinc-500 tabular-nums mt-0.5 truncate">
                              {perf.sector} · {perf.minutesPlayed}&apos;
                              {perf.sector === 'GOL' && perf.saves > 0
                                ? ` · ${perf.saves} def`
                                : perf.shots > 0
                                ? ` · ${perf.shots} fin (${perf.xg.toFixed(2)} xG)`
                                : perf.tackles > 0
                                ? ` · ${perf.tackles} des`
                                : ''}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-2.5 px-2 text-zinc-400 hidden sm:table-cell">
                        {perf.sector}
                      </td>

                      <td className="py-2.5 px-2 text-right text-zinc-300 hidden md:table-cell">
                        {perf.minutesPlayed}&apos;
                      </td>

                      <td className="py-2.5 px-2 text-right whitespace-nowrap">
                        <span
                          className={
                            perf.goals > 0
                              ? 'text-[#b5ff00] font-bold'
                              : 'text-zinc-500'
                          }
                        >
                          {perf.goals}
                        </span>
                        <span className="text-zinc-600 mx-0.5 sm:mx-1">/</span>
                        <span
                          className={
                            perf.assists > 0
                              ? 'text-emerald-300 font-bold'
                              : 'text-zinc-500'
                          }
                        >
                          {perf.assists}
                        </span>
                      </td>

                      <td className="py-2.5 px-2 text-right text-zinc-300 hidden md:table-cell">
                        {perf.shots > 0 ? (
                          <>
                            {perf.shots}{' '}
                            <span className="text-zinc-500">
                              ({perf.shotsOnTarget})
                            </span>
                          </>
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right text-zinc-300 hidden lg:table-cell">
                        {perf.xg > 0 ? (
                          perf.xg.toFixed(2)
                        ) : (
                          <span className="text-zinc-600">0.00</span>
                        )}
                      </td>

                      <td className="py-2.5 px-2 text-right text-zinc-300 hidden md:table-cell">
                        {perf.sector === 'GOL' ? (
                          <span
                            className={
                              perf.saves > 0
                                ? 'text-emerald-300 font-bold'
                                : 'text-zinc-500'
                            }
                          >
                            {perf.saves} def
                          </span>
                        ) : perf.tackles > 0 ? (
                          `${perf.tackles} des`
                        ) : (
                          <span className="text-zinc-600">—</span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 sm:px-4 text-right">
                        <div className="inline-flex items-center gap-1.5 sm:gap-2 justify-end">
                          <div className="w-12 h-1.5 bg-[#0b0c10] rounded-full overflow-hidden hidden sm:block">
                            <div
                              className={`h-full rounded-full ${getRatingBarClass(
                                perf.rating
                              )}`}
                              style={{ width: `${ratingPct}%` }}
                            />
                          </div>
                          <span
                            className={`text-sm font-extrabold w-7 text-right ${getRatingColorClass(
                              perf.rating
                            )}`}
                          >
                            {perf.rating.toFixed(1)}
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-zinc-500" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-zinc-500" />
                          )}
                        </div>
                      </td>
                    </tr>

                    {isExpanded && (
                      <tr className="bg-[#0b0c10]/80">
                        <td colSpan={8} className="px-3 sm:px-4 py-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[11px] font-mono text-zinc-300">
                            <span>
                              Função:{' '}
                              <strong className="text-white">
                                {perf.roleCode}
                              </strong>
                              {perf.ovr ? ` · OVR ${perf.ovr}` : ''}
                            </span>
                            <span className="md:hidden">
                              Fin.:{' '}
                              <strong className="text-white">
                                {perf.shots} ({perf.shotsOnTarget} alvo) ·{' '}
                                {perf.xg.toFixed(2)} xG
                              </strong>
                            </span>
                            <span className="md:hidden">
                              {perf.sector === 'GOL' ? 'Defesas: ' : 'Desarmes: '}
                              <strong className="text-white">
                                {perf.sector === 'GOL'
                                  ? perf.saves
                                  : perf.tackles}
                              </strong>
                            </span>
                            <span>
                              Condição final:{' '}
                              <strong
                                className={
                                  perf.condition >= 75
                                    ? 'text-emerald-400'
                                    : perf.condition >= 60
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                                }
                              >
                                {Math.round(perf.condition)}%
                              </strong>
                            </span>
                            <span>
                              Passes-chave:{' '}
                              <strong className="text-white">
                                {perf.keyPasses}
                              </strong>
                            </span>
                            <span>
                              Precisão:{' '}
                              <strong className="text-white">
                                {perf.shots > 0 ? `${shotAcc}%` : '—'}
                              </strong>
                            </span>
                            <span>
                              Gols − xG:{' '}
                              <strong
                                className={
                                  perf.goals - perf.xg >= 0
                                    ? 'text-[#b5ff00]'
                                    : 'text-rose-400'
                                }
                              >
                                {perf.goals - perf.xg >= 0 ? '+' : ''}
                                {(perf.goals - perf.xg).toFixed(2)}
                              </strong>
                            </span>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section 3: Compact Round Results */}
      {roundFixtures.length > 0 && (
        <section className="bg-[#14171f] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
            <h3 className="font-display text-base sm:text-lg font-extrabold uppercase tracking-tight text-white leading-none">
              Resultados —{' '}
              {match.competitionLabel || `${match.roundNumber}ª Rodada`}
            </h3>
            <span className="text-[11px] font-mono text-zinc-400">
              {roundFixtures.length} jogos
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2">
            {roundFixtures.slice(0, 16).map((fix) => {
              const hClub = clubMap.get(fix.homeClubId);
              const aClub = clubMap.get(fix.awayClubId);
              const hasPens =
                fix.homePenalties !== null &&
                fix.homePenalties !== undefined &&
                fix.awayPenalties !== null &&
                fix.awayPenalties !== undefined;
              return (
                <div
                  key={fix.id}
                  className={`px-3 py-2 rounded-xl border text-xs font-mono tabular-nums ${
                    fix.isUserMatch
                      ? 'bg-[#b5ff00] text-[#090a0f] border-[#b5ff00] font-bold'
                      : 'bg-[#0b0c10] border-white/[0.07] text-zinc-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-sans font-semibold truncate max-w-[75px]">
                      {hClub?.shortName}
                    </span>
                    <span className="font-extrabold whitespace-nowrap">
                      {fix.homeGoals ?? 0} - {fix.awayGoals ?? 0}
                    </span>
                    <span className="font-sans font-semibold truncate max-w-[75px] text-right">
                      {aClub?.shortName}
                    </span>
                  </div>
                  {hasPens && (
                    <div className="text-[10px] text-center opacity-80 mt-0.5">
                      Pen: {fix.homePenalties} - {fix.awayPenalties}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
