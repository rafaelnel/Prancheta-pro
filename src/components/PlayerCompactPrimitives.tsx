import React from 'react';
import { NaturalPosition } from '../types/football';

export const POSITION_SORT_ORDER: Record<NaturalPosition, number> = {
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

export function getPositionPillClass(position: NaturalPosition): string {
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

interface PositionPillProps {
  position: NaturalPosition;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

export const PositionPill: React.FC<PositionPillProps> = ({
  position,
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    size === 'xs'
      ? 'w-10 h-5 text-[10px]'
      : size === 'sm'
      ? 'w-12 h-6 text-[11px]'
      : 'w-[58px] sm:w-[66px] h-7 text-xs sm:text-[13px]';

  return (
    <span
      className={`${sizeClass} rounded-full inline-flex items-center justify-center font-display font-extrabold tracking-wide uppercase shrink-0 shadow-sm ${getPositionPillClass(
        position
      )} ${className}`}
    >
      {position}
    </span>
  );
};

interface OvrValuePillProps {
  ovr: number;
  delta?: number;
  exceededExpectations?: boolean;
  size?: 'sm' | 'md';
  className?: string;
}

export const OvrValuePill: React.FC<OvrValuePillProps> = ({
  ovr,
  delta = 0,
  exceededExpectations = false,
  size = 'md',
  className = '',
}) => {
  const sizeClass =
    size === 'sm'
      ? 'w-[54px] sm:w-[62px] h-6 text-xs'
      : 'w-[72px] sm:w-[82px] h-7 text-sm';

  return (
    <span
      className={`${sizeClass} rounded-full bg-white text-[#090a0f] inline-flex items-center justify-center gap-0.5 font-mono font-extrabold tabular-nums shadow-sm shrink-0 ${className}`}
    >
      <span>{ovr}</span>
      {delta > 0 && (
        <span
          className={`text-[10px] sm:text-[11px] font-extrabold leading-none ${
            exceededExpectations ? 'text-amber-600' : 'text-emerald-600'
          }`}
        >
          +{delta}
        </span>
      )}
      {delta < 0 && (
        <span className="text-[10px] sm:text-[11px] font-extrabold leading-none text-rose-600">
          {delta}
        </span>
      )}
    </span>
  );
};
