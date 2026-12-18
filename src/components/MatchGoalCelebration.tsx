import React from 'react';
import { Club } from '../types/football';
import { ClubBadge } from './ClubBadge';

export interface ActiveGoalCelebration {
  eventId: string;
  team: 'HOME' | 'AWAY';
  isUserGoal: boolean;
  scoringClub: Club;
  scorerName: string;
  assistName?: string;
  minute: number;
  homeGoals: number;
  awayGoals: number;
  xGAdded?: number;
  isExiting: boolean;
}

interface MatchPitchGoalEffectsProps {
  celebration: ActiveGoalCelebration | null;
}

/**
 * In-pitch SVG visual effects rendered directly inside the 2D match canvas:
 * - Expanding concentric shockwave rings from the scored goal mouth
 * - Illuminated goal net flash & ripple
 * - Sweeping stadium floodlight cones aimed at the scored goal
 * - Glowing impact halo around the ball inside the net
 */
export const MatchPitchGoalEffects: React.FC<MatchPitchGoalEffectsProps> = ({
  celebration,
}) => {
  if (!celebration) return null;

  // HOME attacks toward right goal (x=975..990); AWAY attacks toward left goal (x=10..25)
  const isRightGoal = celebration.team === 'HOME';
  const goalCenterX = isRightGoal ? 980 : 20;
  const goalCenterY = 312.5;
  const accentColor = celebration.isUserGoal
    ? '#b5ff00'
    : celebration.scoringClub.primaryColor || '#f43f5e';
  const secondaryColor = celebration.isUserGoal ? '#ffffff' : '#fb7185';
  const netX = isRightGoal ? 975 : 10;

  return (
    <g
      key={`pitch-fx-${celebration.eventId}`}
      pointerEvents="none"
      aria-hidden="true"
    >
      {/* Stadium Floodlight Sweep Cones toward the scored goal */}
      <g className="animate-goal-spotlight">
        <polygon
          points={
            isRightGoal
              ? '990,245 640,0 790,0 990,380'
              : '10,245 210,0 360,0 10,380'
          }
          fill={accentColor}
          fillOpacity="0.13"
        />
        <polygon
          points={
            isRightGoal
              ? '990,265 680,625 840,625 990,375'
              : '10,265 160,625 320,625 10,375'
          }
          fill={accentColor}
          fillOpacity="0.1"
        />
      </g>

      {/* Full-goal-zone radial aura flash */}
      <circle
        cx={goalCenterX}
        cy={goalCenterY}
        r="110"
        fill={accentColor}
        fillOpacity="0.16"
        className="animate-goal-net-flash"
      />

      {/* Concentric Shockwave Rings expanding from the goal mouth */}
      <circle
        cx={goalCenterX}
        cy={goalCenterY}
        r="46"
        fill="none"
        stroke={accentColor}
        strokeWidth="4"
        className="animate-goal-shockwave"
      />
      <circle
        cx={goalCenterX}
        cy={goalCenterY}
        r="38"
        fill="none"
        stroke={secondaryColor}
        strokeWidth="2.5"
        className="animate-goal-shockwave-delayed"
      />

      {/* Illuminated Goal Net Flash + Mesh Lines */}
      <g className="animate-goal-net-flash">
        <rect
          x={netX}
          y="263"
          width="17"
          height="99"
          rx="3"
          fill={accentColor}
          fillOpacity="0.58"
          stroke="#ffffff"
          strokeWidth="2.5"
        />
        {[278, 294, 312.5, 330, 346].map((ny) => (
          <line
            key={ny}
            x1={netX}
            y1={ny}
            x2={netX + 17}
            y2={ny}
            stroke="#ffffff"
            strokeOpacity="0.7"
            strokeWidth="1.2"
          />
        ))}
      </g>

      {/* Ball-in-net Glow Burst */}
      <circle
        cx={isRightGoal ? 968 : 32}
        cy={312.5}
        r="18"
        fill={accentColor}
        fillOpacity="0.38"
        className="animate-goal-net-flash"
      />
    </g>
  );
};

interface ParticleSpec {
  id: number;
  dx: number;
  dy: number;
  rot: number;
  delay: number;
  dur: number;
  w: number;
  h: number;
  colorIdx: number;
}

// Deterministic particle trajectory table so animations are jitter-free and crisp
const CONFETTI_PARTICLES: ParticleSpec[] = [
  { id: 0, dx: -155, dy: -110, rot: 260, delay: 0, dur: 1180, w: 9, h: 4, colorIdx: 0 },
  { id: 1, dx: -120, dy: -145, rot: -210, delay: 30, dur: 1280, w: 7, h: 7, colorIdx: 1 },
  { id: 2, dx: -85, dy: -130, rot: 310, delay: 60, dur: 1150, w: 10, h: 4, colorIdx: 2 },
  { id: 3, dx: -175, dy: -55, rot: -180, delay: 20, dur: 1220, w: 8, h: 4, colorIdx: 0 },
  { id: 4, dx: -140, dy: 25, rot: 220, delay: 45, dur: 1100, w: 9, h: 5, colorIdx: 1 },
  { id: 5, dx: -165, dy: 85, rot: -290, delay: 15, dur: 1260, w: 8, h: 4, colorIdx: 2 },
  { id: 6, dx: -110, dy: 120, rot: 245, delay: 75, dur: 1200, w: 7, h: 7, colorIdx: 0 },
  { id: 7, dx: -70, dy: 140, rot: -240, delay: 40, dur: 1320, w: 10, h: 4, colorIdx: 1 },
  { id: 8, dx: -210, dy: -85, rot: 340, delay: 55, dur: 1380, w: 9, h: 4, colorIdx: 0 },
  { id: 9, dx: -225, dy: -15, rot: -300, delay: 10, dur: 1300, w: 8, h: 5, colorIdx: 2 },
  { id: 10, dx: -195, dy: 55, rot: 280, delay: 85, dur: 1350, w: 7, h: 7, colorIdx: 1 },
  { id: 11, dx: -130, dy: -75, rot: -195, delay: 95, dur: 1120, w: 10, h: 4, colorIdx: 0 },
  { id: 12, dx: -95, dy: -30, rot: 210, delay: 50, dur: 1050, w: 8, h: 4, colorIdx: 2 },
  { id: 13, dx: -105, dy: 65, rot: -270, delay: 65, dur: 1190, w: 9, h: 4, colorIdx: 0 },
  { id: 14, dx: -240, dy: -125, rot: 370, delay: 90, dur: 1420, w: 8, h: 4, colorIdx: 1 },
  { id: 15, dx: -235, dy: 105, rot: -330, delay: 105, dur: 1400, w: 9, h: 4, colorIdx: 0 },
  { id: 16, dx: -60, dy: -95, rot: 190, delay: 25, dur: 1020, w: 6, h: 6, colorIdx: 2 },
  { id: 17, dx: -55, dy: 95, rot: -220, delay: 80, dur: 1080, w: 6, h: 6, colorIdx: 0 },
  { id: 18, dx: -185, dy: -135, rot: 295, delay: 115, dur: 1360, w: 10, h: 4, colorIdx: 2 },
  { id: 19, dx: -180, dy: 130, rot: -265, delay: 120, dur: 1340, w: 8, h: 4, colorIdx: 1 },
  { id: 20, dx: -145, dy: -10, rot: 250, delay: 35, dur: 1160, w: 7, h: 4, colorIdx: 0 },
  { id: 21, dx: -260, dy: -45, rot: -350, delay: 70, dur: 1460, w: 9, h: 4, colorIdx: 0 },
  { id: 22, dx: -255, dy: 35, rot: 325, delay: 110, dur: 1440, w: 8, h: 5, colorIdx: 2 },
  { id: 23, dx: -115, dy: -115, rot: -235, delay: 130, dur: 1240, w: 7, h: 7, colorIdx: 1 },
];

interface MatchGoalCelebrationOverlayProps {
  celebration: ActiveGoalCelebration | null;
  homeClub: Club;
  awayClub: Club;
}

/**
 * Broadcast-grade goal celebration overlay mounted over the 2D pitch.
 * Strictly pointer-events-none so live controls remain uninterrupted.
 */
export const MatchGoalCelebrationOverlay: React.FC<
  MatchGoalCelebrationOverlayProps
> = ({ celebration, homeClub, awayClub }) => {
  if (!celebration) return null;

  const isRightGoal = celebration.team === 'HOME';
  const dirSign = isRightGoal ? 1 : -1;
  const primaryColor = celebration.scoringClub.primaryColor || '#b5ff00';
  const palette = celebration.isUserGoal
    ? ['#b5ff00', primaryColor, '#ffffff']
    : [primaryColor, '#fb7185', '#f4f4f5'];

  const particlesToRender = celebration.isUserGoal
    ? CONFETTI_PARTICLES
    : CONFETTI_PARTICLES.slice(0, 12);

  return (
    <div
      key={`overlay-${celebration.eventId}`}
      data-testid="match-goal-celebration"
      data-goal-team={celebration.team}
      data-user-goal={celebration.isUserGoal ? 'true' : 'false'}
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center overflow-hidden p-3 sm:p-5"
    >
      {/* Subtle radial stadium vignette glow */}
      <div
        className={`absolute inset-0 transition-opacity duration-300 ${
          celebration.isExiting ? 'opacity-0' : 'opacity-100'
        }`}
        style={{
          background: celebration.isUserGoal
            ? 'radial-gradient(circle at center, rgba(181,255,0,0.16) 0%, rgba(11,12,16,0.52) 65%, rgba(11,12,16,0.72) 100%)'
            : 'radial-gradient(circle at center, rgba(244,63,94,0.16) 0%, rgba(11,12,16,0.56) 65%, rgba(11,12,16,0.75) 100%)',
        }}
      />

      {/* Confetti / Stadium Ribbons Bursting from the Scored Goal */}
      <div
        className={`absolute top-1/2 -translate-y-1/2 ${
          isRightGoal ? 'right-3 sm:right-5' : 'left-3 sm:left-5'
        }`}
        aria-hidden="true"
      >
        {particlesToRender.map((pt) => {
          const style = {
            width: `${pt.w}px`,
            height: `${pt.h}px`,
            backgroundColor: palette[pt.colorIdx],
            '--goal-dx': `${pt.dx * dirSign}px`,
            '--goal-dy': `${pt.dy}px`,
            '--goal-rot': `${pt.rot * dirSign}deg`,
            '--goal-delay': `${pt.delay}ms`,
            '--goal-dur': `${pt.dur}ms`,
          } as React.CSSProperties;

          return (
            <span
              key={pt.id}
              className="animate-goal-confetti absolute block rounded-[2px] shadow-sm"
              style={style}
            />
          );
        })}
      </div>

      {/* Broadcast Goal Graphic Card */}
      <div
        className={`relative w-full max-w-[340px] sm:max-w-[430px] rounded-2xl border overflow-hidden shadow-2xl backdrop-blur-md ${
          celebration.isExiting
            ? 'animate-goal-banner-out'
            : 'animate-goal-banner-in'
        } ${
          celebration.isUserGoal
            ? 'bg-[#0b0c10]/90 border-[#b5ff00]/75 shadow-[0_12px_40px_rgba(181,255,0,0.22)]'
            : 'bg-[#0b0c10]/92 border-rose-500/65 shadow-[0_12px_40px_rgba(244,63,94,0.2)]'
        }`}
      >
        {/* Diagonal Broadcast Light Sweep */}
        <div
          aria-hidden="true"
          className="animate-market-sheen-sweep absolute inset-y-0 w-1/3 pointer-events-none"
          style={{
            background: celebration.isUserGoal
              ? 'linear-gradient(90deg, transparent, rgba(181,255,0,0.28), transparent)'
              : 'linear-gradient(90deg, transparent, rgba(251,113,133,0.22), transparent)',
          }}
        />

        {/* Top Accent Hairline */}
        <div
          className="h-1 w-full"
          style={{
            background: celebration.isUserGoal
              ? `linear-gradient(90deg, #b5ff00, ${primaryColor}, #b5ff00)`
              : `linear-gradient(90deg, #f43f5e, ${primaryColor}, #f43f5e)`,
          }}
        />

        <div className="px-4 py-3 sm:px-5 sm:py-4 flex items-center gap-3.5 sm:gap-4">
          {/* Scoring Club Crest with Pulse */}
          <div className="relative shrink-0 animate-goal-crest-pulse">
            <div
              className="absolute -inset-1.5 rounded-full blur-md opacity-45"
              style={{
                backgroundColor: celebration.isUserGoal
                  ? '#b5ff00'
                  : primaryColor,
              }}
            />
            <ClubBadge
              clubId={celebration.scoringClub.id}
              abbr={celebration.scoringClub.abbr}
              name={celebration.scoringClub.name}
              primaryColor={celebration.scoringClub.primaryColor}
              size="lg"
              className="relative"
            />
          </div>

          {/* Goal Headline + Scorer + Assist */}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-[10px] sm:text-[11px] font-mono uppercase tracking-wider text-zinc-400">
              <span
                className={`font-extrabold ${
                  celebration.isUserGoal ? 'text-[#b5ff00]' : 'text-rose-400'
                }`}
              >
                {celebration.minute}&apos;
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate text-zinc-200 font-semibold">
                {celebration.scoringClub.shortName}
              </span>
              {typeof celebration.xGAdded === 'number' && (
                <>
                  <span aria-hidden="true" className="hidden sm:inline">
                    ·
                  </span>
                  <span className="hidden sm:inline tabular-nums text-zinc-400">
                    xG {celebration.xGAdded.toFixed(2)}
                  </span>
                </>
              )}
            </div>

            <div
              className={`animate-goal-word-slam font-display text-3xl sm:text-4xl font-extrabold uppercase tracking-tight leading-none mt-0.5 ${
                celebration.isUserGoal ? 'text-[#b5ff00]' : 'text-white'
              }`}
            >
              {celebration.isUserGoal ? 'GOOOOL!' : 'GOL ADVERSÁRIO'}
            </div>

            <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs sm:text-sm">
              <span className="font-bold text-white truncate">
                {celebration.scorerName}
              </span>
              {celebration.assistName && (
                <span className="text-[11px] font-mono text-zinc-400 truncate">
                  Assist.: {celebration.assistName}
                </span>
              )}
            </div>
          </div>

          {/* Compact Live Score Readout */}
          <div className="shrink-0 text-right border-l border-white/10 pl-3 sm:pl-4 font-mono tabular-nums">
            <div className="text-[9px] uppercase tracking-wider text-zinc-400">
              {homeClub.abbr} × {awayClub.abbr}
            </div>
            <div className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-tight mt-0.5">
              <span
                className={
                  celebration.team === 'HOME'
                    ? celebration.isUserGoal
                      ? 'text-[#b5ff00]'
                      : 'text-rose-400'
                    : 'text-white'
                }
              >
                {celebration.homeGoals}
              </span>
              <span className="text-zinc-500 mx-0.5">:</span>
              <span
                className={
                  celebration.team === 'AWAY'
                    ? celebration.isUserGoal
                      ? 'text-[#b5ff00]'
                      : 'text-rose-400'
                    : 'text-white'
                }
              >
                {celebration.awayGoals}
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
