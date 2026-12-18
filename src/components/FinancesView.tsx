import React from 'react';
import {
  Wallet,
  TrendingUp,
  ShieldCheck,
  Building2,
  Ticket,
  Handshake,
  ArrowLeftRight,
  Award,
} from 'lucide-react';
import { Club, ClubFinanceLedger, Player } from '../types/football';
import {
  getEffectivePayroll,
  getPlayerPaidSalary,
} from '../engine/transferEngine';
import {
  calculateOperationalCost,
  createInitialFinanceLedger,
} from '../engine/economyAndEvolution';
import { formatBRL, formatCompactBRL } from '../utils/formatters';

interface FinancesViewProps {
  club: Club;
  squad: Player[];
  loanedOutPlayers?: Player[];
  financeLedger?: ClubFinanceLedger;
  seasonYear?: number;
}

export const FinancesView: React.FC<FinancesViewProps> = ({
  club,
  squad,
  loanedOutPlayers = [],
  financeLedger,
  seasonYear = 2026,
}) => {
  const ledger =
    financeLedger || createInitialFinanceLedger(club, squad, seasonYear);
  const totalMonthlyPayroll = getEffectivePayroll(squad, loanedOutPlayers);
  const annualPayrollProjection = totalMonthlyPayroll * 12;
  const totalSquadValuation = squad.reduce((acc, p) => acc + p.marketValue, 0);
  const isInDebt = club.cashBalance < 0;

  const sortedBySalary = [...squad].sort(
    (a, b) => getPlayerPaidSalary(b) - getPlayerPaidSalary(a)
  );

  const sponsor = ledger.sponsorshipContract;
  const monthlySponsorOpCost = calculateOperationalCost(sponsor.monthlyInstallment);
  const netMonthlySponsor = sponsor.monthlyInstallment - monthlySponsorOpCost;
  const monthlyFixedNet = netMonthlySponsor - totalMonthlyPayroll;
  const payrollExceedsSponsor = totalMonthlyPayroll > netMonthlySponsor;

  const seasonGateNet =
    ledger.seasonGateRevenue -
    calculateOperationalCost(ledger.seasonGateRevenue);
  const transferNet = ledger.seasonTransferIncome - ledger.seasonTransferSpend;

  const threeRevenuePillars = [
    {
      id: 'gate',
      label: 'Bilheteria',
      amount: ledger.seasonGateRevenue,
      note:
        ledger.lastMatchGateRevenue > 0
          ? `Bruto ${formatCompactBRL(
              ledger.seasonGateRevenue
            )} · Líq. ${formatCompactBRL(seasonGateNet)} (${ledger.lastMatchAttendance.toLocaleString(
              'pt-BR'
            )} pag.)`
          : `Bruto ${formatCompactBRL(
              ledger.seasonGateRevenue
            )} · Líq. ${formatCompactBRL(seasonGateNet)}`,
      Icon: Ticket,
    },
    {
      id: 'transfers',
      label: 'Vendas & Empréstimos',
      amount: ledger.seasonTransferIncome,
      note: `Compras -${formatCompactBRL(
        ledger.seasonTransferSpend
      )} · Saldo ${transferNet >= 0 ? '+' : ''}${formatCompactBRL(transferNet)}`,
      Icon: ArrowLeftRight,
    },
    {
      id: 'sponsorship',
      label: `Patrocínio (${sponsor.sponsorName})`,
      amount: ledger.seasonSponsorshipRevenue,
      note: `Bruto ${formatCompactBRL(
        sponsor.monthlyInstallment
      )}/m · Líq. ${formatCompactBRL(netMonthlySponsor)}/m`,
      Icon: Handshake,
    },
  ];

  const totalThreePillarsRevenue =
    ledger.seasonGateRevenue +
    ledger.seasonTransferIncome +
    ledger.seasonSponsorshipRevenue;
  const totalSeasonInflow =
    totalThreePillarsRevenue + ledger.seasonPrizeRevenue;
  const payrollSpend = ledger.seasonPayrollExpense || 0;
  const youthSpend = ledger.seasonYouthAcademySpend || 0;
  const stadiumSpend = ledger.seasonStadiumRenovationSpend || 0;
  const totalSeasonOutflow =
    payrollSpend +
    ledger.seasonTransferSpend +
    ledger.seasonOperationalExpense +
    youthSpend +
    stadiumSpend;

  return (
    <div data-testid="finances-view" className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
        <div className="flex items-baseline gap-2.5 min-w-0">
          <h2 className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-tight text-white leading-none">
            FINANÇAS
          </h2>
          <span className="text-xs font-mono text-zinc-400">
            Temporada {ledger.seasonYear}
          </span>
        </div>

        <div className="text-xs font-mono text-zinc-400">
          Master:{' '}
          <strong className="text-[#b5ff00]">{sponsor.sponsorName}</strong>
        </div>
      </div>

      {/* Debt Alert Banner if cashBalance < 0 */}
      {isInDebt && (
        <div
          data-testid="finances-debt-alert"
          className="rounded-2xl bg-rose-950/50 border border-rose-500/45 px-4 py-2.5 text-xs text-rose-200 flex flex-wrap items-center justify-between gap-2"
        >
          <div>
            <strong className="text-rose-100 uppercase font-mono">
              Dívida Ativa:
            </strong>{' '}
            {formatCompactBRL(club.cashBalance)} em caixa. Reduza folha ou venda atletas para recuperar o saldo.
          </div>
          <span className="font-mono font-bold text-rose-300 tabular-nums shrink-0">
            Folha/ano: {formatCompactBRL(annualPayrollProjection)}
          </span>
        </div>
      )}

      {/* Flat Hairline-Divided KPI Strip (Matching MarketView) */}
      <div
        data-testid="finances-kpi-strip"
        className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-white/[0.07] bg-[#14171f] border border-white/[0.08] rounded-2xl overflow-hidden"
      >
        <div className="px-3.5 sm:px-5 py-3 min-w-0 border-r lg:border-r-0 border-white/[0.07]">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
            <span className="truncate">{isInDebt ? 'Dívida' : 'Caixa'}</span>
            <Wallet
              className={`w-3.5 h-3.5 shrink-0 ${
                isInDebt ? 'text-rose-400' : 'text-[#b5ff00]'
              }`}
            />
          </div>
          <div
            className={`font-display text-xl sm:text-2xl font-extrabold tabular-nums mt-1 leading-none truncate ${
              isInDebt ? 'text-rose-400' : 'text-[#b5ff00]'
            }`}
          >
            {formatCompactBRL(club.cashBalance)}
          </div>
          <div className="text-[10px] text-zinc-500 font-mono tabular-nums mt-1 truncate">
            {formatBRL(club.cashBalance)}
          </div>
        </div>

        <div className="px-3.5 sm:px-5 py-3 min-w-0">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
            <span className="truncate">Folha/Mês</span>
            <Building2 className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-extrabold tabular-nums text-white mt-1 leading-none truncate">
            {formatCompactBRL(totalMonthlyPayroll)}
          </div>
          <div
            className={`text-[10px] font-mono tabular-nums mt-1 truncate ${
              payrollExceedsSponsor ? 'text-rose-400' : 'text-[#b5ff00]'
            }`}
          >
            Fixo: {monthlyFixedNet >= 0 ? '+' : ''}
            {formatCompactBRL(monthlyFixedNet)}/mês
          </div>
        </div>

        <div className="px-3.5 sm:px-5 py-3 min-w-0 border-r lg:border-r-0 border-white/[0.07]">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
            <span className="truncate">Patrocínio/Ano</span>
            <TrendingUp className="w-3.5 h-3.5 text-[#b5ff00] shrink-0" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-extrabold tabular-nums text-white mt-1 leading-none truncate">
            {formatCompactBRL(sponsor.annualValue)}
          </div>
          <div className="text-[10px] text-zinc-400 font-mono tabular-nums mt-1 truncate">
            Líq. {formatCompactBRL(netMonthlySponsor)}/mês
          </div>
        </div>

        <div className="px-3.5 sm:px-5 py-3 min-w-0">
          <div className="flex items-center justify-between text-[10px] font-mono uppercase text-zinc-400">
            <span className="truncate">Elenco ({squad.length})</span>
            <ShieldCheck className="w-3.5 h-3.5 text-[#b5ff00] shrink-0" />
          </div>
          <div className="font-display text-xl sm:text-2xl font-extrabold tabular-nums text-white mt-1 leading-none truncate">
            {formatCompactBRL(totalSquadValuation)}
          </div>
          <div className="text-[10px] text-zinc-400 font-mono tabular-nums mt-1 truncate">
            Anual: {formatCompactBRL(annualPayrollProjection)}/ano
          </div>
        </div>
      </div>

      {/* Main Split: 3 Direct Revenue Pillars & Expenses + Squad Payroll Ledger */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* 3 Revenue Pillars & Expenses (6 cols) */}
        <div className="xl:col-span-6 bg-[#14171f] border border-white/[0.08] rounded-2xl p-4 sm:p-5 space-y-5">
          <div>
            <h3 className="font-display text-lg font-extrabold uppercase tracking-tight text-white pb-2 border-b border-white/[0.07] flex items-center justify-between">
              <span>Receitas ({ledger.seasonYear})</span>
              <span className="font-mono text-sm tabular-nums text-[#b5ff00]">
                +{formatCompactBRL(totalSeasonInflow)}
              </span>
            </h3>
            <div className="divide-y divide-white/[0.05] mt-1">
              {threeRevenuePillars.map((pillar) => {
                const Icon = pillar.Icon;
                return (
                  <div
                    key={pillar.id}
                    className="py-3 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Icon className="w-4 h-4 text-[#b5ff00] shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate">
                          {pillar.label}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400 tabular-nums mt-0.5 truncate">
                          {pillar.note}
                        </div>
                      </div>
                    </div>
                    <span className="font-mono tabular-nums font-bold text-[#b5ff00] shrink-0">
                      +{formatCompactBRL(pillar.amount)}
                    </span>
                  </div>
                );
              })}

              {ledger.seasonPrizeRevenue > 0 && (
                <div className="py-3 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Award className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-white">Premiações</div>
                      <div className="text-[11px] font-mono text-zinc-400 mt-0.5">
                        Copas & Liga ({ledger.seasonYear})
                      </div>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-amber-300 shrink-0">
                    +{formatCompactBRL(ledger.seasonPrizeRevenue)}
                  </span>
                </div>
              )}
            </div>
          </div>

          <div>
            <h3 className="font-display text-lg font-extrabold uppercase tracking-tight text-white pb-2 border-b border-white/[0.07] flex items-center justify-between">
              <span>Saídas & Custos</span>
              <span className="font-mono text-sm tabular-nums text-rose-400">
                -{formatCompactBRL(totalSeasonOutflow)}
              </span>
            </h3>
            <div className="divide-y divide-white/[0.05] mt-1 text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white">Folha Salarial</div>
                  <div className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {squad.length} ativos
                    {loanedOutPlayers.length > 0
                      ? ` + ${loanedOutPlayers.length} cedido(s)`
                      : ''}{' '}
                    · {formatCompactBRL(totalMonthlyPayroll)}/mês
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-rose-400 shrink-0">
                  -{formatCompactBRL(payrollSpend)}
                </span>
              </div>

              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white">Contratações</div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    Compras e taxas de empréstimo
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-rose-400 shrink-0">
                  -{formatCompactBRL(ledger.seasonTransferSpend)}
                </span>
              </div>

              {stadiumSpend > 0 && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">
                      Infraestrutura
                    </div>
                    <div className="text-[11px] font-mono text-zinc-400">
                      Despesas patrimoniais ({ledger.seasonYear})
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-rose-400 shrink-0">
                    -{formatCompactBRL(stadiumSpend)}
                  </span>
                </div>
              )}

              {youthSpend > 0 && (
                <div className="py-2.5 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-white">Base Sub-20</div>
                    <div className="text-[11px] font-mono text-zinc-400">
                      Captação e formação mensal
                    </div>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-rose-400 shrink-0">
                    -{formatCompactBRL(youthSpend)}
                  </span>
                </div>
              )}

              <div className="py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-white">
                    Custo Operacional (30%)
                  </div>
                  <div className="text-[11px] font-mono text-zinc-400">
                    30% sobre bilheteria e patrocínio
                  </div>
                </div>
                <span className="font-mono tabular-nums font-bold text-rose-400 shrink-0">
                  -{formatCompactBRL(ledger.seasonOperationalExpense)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Squad Salary & Market Value Ledger (6 cols) */}
        <div className="xl:col-span-6 bg-[#14171f] border border-white/[0.08] rounded-2xl overflow-hidden flex flex-col">
          <div className="px-4 sm:px-5 py-3.5 border-b border-white/[0.07] flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-extrabold uppercase tracking-tight text-white">
              Folha Salarial por Atleta
            </h3>
            <span className="text-[11px] font-mono text-zinc-400 shrink-0">
              Maior salário
            </span>
          </div>

          <div className="overflow-x-auto overflow-y-auto max-h-[460px]">
            <table className="w-full min-w-[440px] text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-white/[0.07] bg-[#0b0c10]/60 text-[11px] text-zinc-400">
                  <th className="py-3 px-4 font-medium">Atleta</th>
                  <th className="py-3 px-2 font-medium">Pos</th>
                  <th className="py-3 px-2 font-medium">Escalação</th>
                  <th className="py-3 px-3 font-medium text-right">
                    Valor de Mercado
                  </th>
                  <th className="py-3 px-4 font-medium text-right">
                    Salário Mensal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                {sortedBySalary.map((p) => (
                  <tr key={p.id} className="hover:bg-white/[0.03]">
                    <td className="py-2.5 px-4 font-sans font-semibold text-white">
                      #{p.number} {p.name}
                    </td>
                    <td className="py-2.5 px-2 text-zinc-400">{p.position}</td>
                    <td className="py-2.5 px-2 font-sans">
                      <span
                        className={
                          p.isStarter
                            ? 'text-[#b5ff00] font-semibold'
                            : 'text-zinc-300'
                        }
                      >
                        {p.isStarter ? 'Escalado' : 'Elenco'}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right text-zinc-300">
                      {formatCompactBRL(p.marketValue)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-bold text-[#b5ff00]">
                      {formatBRL(getPlayerPaidSalary(p))}
                      {p.contractType === 'EMPRESTADO' && (
                        <span className="block text-[10px] font-normal text-zinc-400">
                          Emp. ({Math.round((p.wageSharePaid ?? 1) * 100)}%)
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
};
