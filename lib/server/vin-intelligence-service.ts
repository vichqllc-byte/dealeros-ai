import type { z } from 'zod';
import { db } from '@/lib/db/client';
import { AppError } from '@/lib/api/responses';
import { writeAuditLog } from '@/lib/audit/write-audit-log';
import { writeActivityLog } from '@/lib/activity/write-activity-log';
import { analyzeVinSchema } from '@/lib/validators/vin-intelligence';
import { vinIntelligenceOrchestrator, type VinIntelligenceOrchestrator, type VinIntelligenceReport } from '@/lib/vin-intelligence/vin-intelligence-orchestrator';
import { evaluateDeal } from '@/lib/acquisition/deal-math';
import { createLogger } from '@/lib/logging/logger';

const logger = createLogger('vin-intelligence-db-service');

function extractPriorMileage(decodedPayload: unknown): number | null {
  if (decodedPayload && typeof decodedPayload === 'object' && !Array.isArray(decodedPayload)) {
    const value = (decodedPayload as Record<string, unknown>).mileageAtAnalysis;
    if (typeof value === 'number') return value;
  }
  return null;
}

type AnalyzeVinInput = z.infer<typeof analyzeVinSchema>;

async function buildDeal(
  organizationId: string,
  input: AnalyzeVinInput,
  dealInput: NonNullable<AnalyzeVinInput['deal']>,
  report: VinIntelligenceReport
) {
  const organization = await db.organization.findUniqueOrThrow({ where: { id: organizationId } });
  const transportCost = input.transportCost ?? Number(organization.defaultTransportCost);
  const auctionFees = input.auctionFees ?? Number(organization.defaultAuctionFees);
  const repairCost = dealInput.repairCost ?? 0;
  return {
    ...evaluateDeal({
      resalePrice: dealInput.resalePrice ?? report.valuation.value.value.retailValue,
      price: dealInput.price,
      repairCost,
      transportCost,
      auctionFees,
      targetRoi: organization.targetRoiPercent / 100,
      maxPurchasePrice: organization.maxPurchasePrice == null ? null : Number(organization.maxPurchasePrice),
      riskLevel: report.risk.value.level
    }),
    transportCost,
    auctionFees,
    repairCost,
    resaleIsEstimate: dealInput.resalePrice == null,
    runAndDrive: dealInput.runAndDrive ?? null,
    insuranceSeller: dealInput.insuranceSeller ?? null
  };
}

/**
 * Runs the full real VIN intelligence pipeline for a vehicle already owned
 * by the caller's organization, persists the result as a VinAnalysis, and
 * records the audit/activity trail - the same tenant-scoping and logging
 * discipline established in Phases 2-3.
 */
export async function analyzeVehicleVin(
  organizationId: string,
  actorUserId: string,
  payload: unknown,
  orchestrator: VinIntelligenceOrchestrator = vinIntelligenceOrchestrator
) {
  const input = analyzeVinSchema.parse(payload);

  const vehicle = await db.vehicle.findFirst({ where: { id: input.vehicleId, organizationId } });
  if (!vehicle) throw new AppError('Vehicle not found', 404, 'NOT_FOUND');

  const priorAnalyses = await db.vinAnalysis.findMany({
    where: { vehicleId: vehicle.id },
    select: { decodedPayload: true }
  });
  const priorMileageReadings = [
    vehicle.mileage,
    ...priorAnalyses.map((a) => extractPriorMileage(a.decodedPayload))
  ].filter((value): value is number => value != null);

  let report: VinIntelligenceReport;
  try {
    report = await orchestrator.analyze({
      vin: input.vin,
      mileageMiles: input.mileage,
      manualMake: input.manualMake ?? vehicle.make,
      manualModel: input.manualModel ?? vehicle.model,
      manualYear: input.manualYear ?? vehicle.year,
      priorMileageReadings,
      damageReports: input.damageReports,
      acquisitionCost: input.acquisitionCost,
      transportCost: input.transportCost,
      auctionFees: input.auctionFees,
      taxesCost: input.taxesCost,
      demandScore: input.demandScore
    });
  } catch (error) {
    logger.error('VIN intelligence analysis failed', { vin: input.vin, error: error instanceof Error ? error.message : String(error) });
    throw new AppError(error instanceof Error ? error.message : 'VIN analysis failed', 502, 'VIN_DECODE_FAILED');
  }

  // A dealer-driven deal check replaces the generic recommendation with one
  // built on their own resale price, costs and buying rules.
  const deal = input.deal ? await buildDeal(organizationId, input, input.deal, report) : null;

  const decodedPayload = {
    ...report.decoded.raw,
    mileageAtAnalysis: input.mileage,
    ...(deal ? { deal, recalls: report.recalls } : {})
  } as any;

  const analysis = await db.vinAnalysis.create({
    data: {
      vehicleId: vehicle.id,
      decodedPayload,
      manualCorrections: input.manualMake || input.manualModel || input.manualYear
        ? { make: input.manualMake, model: input.manualModel, year: input.manualYear }
        : undefined,
      marketValue: report.valuation.value.value.marketValue,
      wholesaleValue: report.valuation.value.value.wholesaleValue,
      retailValue: deal?.resalePrice ?? report.valuation.value.value.retailValue,
      transportEstimate: deal?.transportCost ?? input.transportCost ?? 0,
      repairEstimate: deal?.repairCost ?? report.damage.value.totalCost,
      feesEstimate: deal?.auctionFees ?? input.auctionFees ?? 0,
      taxesEstimate: input.taxesCost ?? 0,
      projectedRoi: deal ? deal.roi : report.profitability.value.projectedRoi,
      confidenceScore: report.confidenceScore,
      riskSummary: report.risk.value.signals.join('; '),
      aiExplanation: deal ? deal.reasons.join(' ') : report.explanation.join('; '),
      recommendation: deal?.verdict ?? report.recommendation
    }
  });

  await db.vehicle.updateMany({
    where: { id: vehicle.id, organizationId },
    data: {
      // Re-checking a car already owned must not reset its progress.
      ...(vehicle.status === 'NEW' ? { status: 'ANALYZED' as const } : {}),
      mileage: input.mileage,
      make: vehicle.make ?? report.decoded.make ?? undefined,
      model: vehicle.model ?? report.decoded.model ?? undefined,
      year: vehicle.year ?? report.decoded.modelYear ?? undefined
    }
  });

  await writeAuditLog({
    organizationId,
    actorUserId,
    action: 'vin_intelligence_analyze',
    entityType: 'vin_analysis',
    entityId: analysis.id,
    afterState: { recommendation: report.recommendation, riskLevel: report.risk.value.level, confidenceScore: report.confidenceScore }
  });
  await writeActivityLog({
    organizationId,
    actorUserId,
    entityType: 'vin_analysis',
    entityId: analysis.id,
    type: 'vin_analysis.ai_analyzed',
    summary: `${[report.decoded.modelYear, report.decoded.make, report.decoded.model].filter(Boolean).join(' ') || vehicle.vin} checked: ${(deal?.verdict ?? report.recommendation).toLowerCase()}`,
    payload: { recallCount: report.recalls.length, desirability: report.desirability.value, healthScore: report.health.value.score }
  });

  return { analysis, report, deal };
}
