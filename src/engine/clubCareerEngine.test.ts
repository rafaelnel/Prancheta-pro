import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceClubConstructionByDays,
  applySeasonEndManagerProgression,
  buildClubSwitchSquadsAndCareer,
  createInitialManagerCareer,
  getClubFacilities,
  getClubFacilityBonuses,
  getManagerLevelInfo,
  getNextFacilityUpgradeQuote,
  recordManagerMatchResult,
  startFacilityConstruction,
} from './clubCareerEngine';
import { ALL_WORLD_CLUBS, getRealSquadForClub } from '../data/initialDatabase';
import { SeasonEndReport } from '../types/football';

describe('clubCareerEngine — Infrastructure & Timed Construction Works', () => {
  it('starts timed facility construction, deducts cash, blocks concurrent works, and upgrades upon calendar completion', () => {
    const baseClub = {
      ...ALL_WORLD_CLUBS.find((c) => c.id === 'flamengo')!,
      cashBalance: 120_000_000,
      facilities: {
        ctLevel: 1 as const,
        stadiumLevel: 1 as const,
        youthLevel: 1 as const,
        medicalLevel: 1 as const,
        activeConstruction: null,
      },
    };

    const quote = getNextFacilityUpgradeQuote({
      club: baseClub,
      facilityId: 'CT',
      dayOffset: 10,
      currentYear: 2026,
    });
    assert.equal(quote.canStart, true);
    assert.equal(quote.nextLevel, 2);
    assert.equal(quote.weeksToBuild, 4);

    const startRes = startFacilityConstruction({
      club: baseClub,
      facilityId: 'CT',
      dayOffset: 10,
      currentYear: 2026,
    });
    assert.equal(startRes.success, true);
    assert.equal(startRes.updatedClub.cashBalance, baseClub.cashBalance - quote.cost);
    assert.equal(startRes.updatedClub.facilities?.activeConstruction?.daysRemaining, 28);

    // Concurrent work on another facility must be blocked while CT work is active
    const medQuote = getNextFacilityUpgradeQuote({
      club: startRes.updatedClub,
      facilityId: 'MEDICAL',
      dayOffset: 12,
      currentYear: 2026,
    });
    assert.equal(medQuote.canStart, false);
    assert.equal(medQuote.hasOtherActiveWork, true);

    // Partial calendar progression keeps construction active
    const midTick = advanceClubConstructionByDays({
      club: startRes.updatedClub,
      daysElapsed: 14,
      dateLabel: '21 Fev 2026',
    });
    assert.equal(midTick.completedProject, null);
    assert.equal(midTick.updatedClub.facilities?.activeConstruction?.daysRemaining, 14);

    // Completing remaining 14 days finishes construction and applies level + gameplay bonuses
    const finishTick = advanceClubConstructionByDays({
      club: midTick.updatedClub,
      daysElapsed: 14,
      dateLabel: '07 Mar 2026',
    });
    assert.ok(finishTick.completedProject);
    assert.equal(finishTick.updatedClub.facilities?.activeConstruction, null);
    assert.equal(getClubFacilities(finishTick.updatedClub).ctLevel, 2);
    assert.ok(getClubFacilityBonuses(finishTick.updatedClub).ctEvolutionMultiplier > 1);
    assert.ok(finishTick.inboxMessage);
  });

  it('completing STADIUM construction increases stadiumRenovationLevel and capacity', () => {
    const baseClub = {
      ...ALL_WORLD_CLUBS.find((c) => c.id === 'palmeiras')!,
      cashBalance: 150_000_000,
      stadiumRenovationLevel: 0,
      facilities: {
        ctLevel: 2 as const,
        stadiumLevel: 1 as const,
        youthLevel: 2 as const,
        medicalLevel: 2 as const,
        activeConstruction: null,
      },
    };
    const oldCap = baseClub.capacity;

    const startRes = startFacilityConstruction({
      club: baseClub,
      facilityId: 'STADIUM',
      dayOffset: 5,
      currentYear: 2026,
    });
    assert.equal(startRes.success, true);

    const finishRes = advanceClubConstructionByDays({
      club: startRes.updatedClub,
      daysElapsed: 42,
      dateLabel: '20 Mar 2026',
    });
    assert.ok(finishRes.completedProject);
    assert.equal(finishRes.updatedClub.stadiumRenovationLevel, 1);
    assert.equal(getClubFacilities(finishRes.updatedClub).stadiumLevel, 2);
    assert.ok(finishRes.updatedClub.capacity > oldCap);
  });
});

describe('clubCareerEngine — Manager Career, Trophies & End-of-Season Job Offers', () => {
  it('tracks W/D/L, levels up, awards trophies, generates end-of-season offers, and switches club cleanly', () => {
    const userClub = ALL_WORLD_CLUBS.find((c) => c.id === 'flamengo')!;
    let career = createInitialManagerCareer(userClub, 2026);

    for (let i = 1; i <= 6; i++) {
      career = recordManagerMatchResult(
        career,
        {
          id: `hist-${i}`,
          fixtureId: `fix-${i}`,
          seasonYear: 2026,
          dateLabel: '01 Mai 2026',
          competition: 'BRASILEIRAO',
          competitionLabel: 'Série A',
          roundNumber: i,
          homeClubId: userClub.id,
          awayClubId: 'palmeiras',
          homeGoals: 2,
          awayGoals: 0,
          played: true,
        } as any,
        userClub
      );
    }

    assert.equal(career.totalMatches, 6);
    assert.equal(career.totalWins, 6);
    assert.ok(getManagerLevelInfo(career.xp).level >= 2);

    const mockReport: SeasonEndReport = {
      seasonYear: 2026,
      serieAChampionId: userClub.id,
      serieAChampionName: userClub.shortName,
      serieBChampionId: 'fortaleza',
      serieBChampionName: 'Fortaleza',
      cdbChampionId: userClub.id,
      cdbChampionName: userClub.shortName,
      libChampionId: null,
      libChampionName: null,
      userFinalDivision: 'A',
      userFinalRank: 1,
      userFinalPoints: 82,
      userSeasonPrize: 48_100_000,
      userPromoted: false,
      userRelegated: false,
      userQualifiedLibertadores: true,
      relegatedClubIds: [],
      promotedClubIds: [],
      libertadoresQualifiedBrIds: [userClub.id],
      awards: { topScorer: null, topAssist: null, bestPlayer: null },
      userEvolutionHighlights: [],
    };

    const aiSquads: Record<string, ReturnType<typeof getRealSquadForClub>> = {};
    for (const c of ALL_WORLD_CLUBS) {
      if (c.id !== userClub.id) {
        aiSquads[c.id] = getRealSquadForClub(c);
      }
    }
    const seasonEnd = applySeasonEndManagerProgression({
      career,
      report: mockReport,
      userClub,
      clubs: ALL_WORLD_CLUBS,
      aiSquads,
      rng: () => 0.42,
    });

    assert.equal(seasonEnd.newTrophies.length, 2);
    assert.ok(seasonEnd.updatedCareer.jobOffers.length >= 2);
    assert.ok(seasonEnd.offersInboxMessage);

    // Accepting an offer switches club while preserving manager trophies and stints
    const chosenOffer = seasonEnd.updatedCareer.jobOffers[0];
    const switched = buildClubSwitchSquadsAndCareer({
      career: seasonEnd.updatedCareer,
      offer: chosenOffer,
      oldClubId: userClub.id,
      oldUserSquad: [],
      aiSquads,
      clubs: ALL_WORLD_CLUBS,
      seasonYear: 2026,
    });

    assert.equal(switched.nextUserClubId, chosenOffer.clubId);
    assert.ok(switched.nextUserSquad.length >= 11);
    assert.equal(switched.nextCareer.trophies.length, 2);
    assert.equal(switched.nextCareer.stints.length, 2);
    assert.equal(switched.nextCareer.stints[0].clubId, chosenOffer.clubId);
    assert.equal(switched.nextCareer.stints[1].endYear, 2026);
  });
});
