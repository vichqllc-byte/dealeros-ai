import { describe, expect, it } from 'vitest';
import { buildVinIntelligenceInsights } from '@/lib/ai/vin-intelligence';

describe('vin intelligence', () => {
  it('uses the saved analysis for the recommendation', () => {
    const { insights } = buildVinIntelligenceInsights([
      { vin: '1HGCM82633A004352', mileage: 90000, status: 'ANALYZED', analysisRecommendation: 'BUY' },
      { vin: '2HGCM82633A004352', mileage: 40000, status: 'ANALYZED', analysisRecommendation: 'BUY' },
      { vin: '3HGCM82633A004352', mileage: 40000, status: 'SOLD', analysisRecommendation: 'BUY' }
    ]);
    expect(insights.map((i) => i.recommendation)).toEqual(['NEGOTIATE', 'BUY', 'PASS']);
  });

  it('never recommends buying a vehicle that has not been analyzed', () => {
    const { insights } = buildVinIntelligenceInsights([
      { vin: null, mileage: null, status: 'NEW' },
      { vin: '2HGCM82633A004352', mileage: 40000, status: 'NEW' }
    ]);
    expect(insights.every((i) => i.recommendation === 'NEEDS DATA')).toBe(true);
  });
});
