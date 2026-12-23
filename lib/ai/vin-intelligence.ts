export type VinIntelligenceInsight = {
  vin: string;
  summary: string;
  flags: string[];
  recommendation: 'BUY' | 'NEGOTIATE' | 'WAIT' | 'PASS' | 'NEEDS DATA';
};

export type VinIntelligenceResult = {
  insights: VinIntelligenceInsight[];
  total: number;
};

export function buildVinIntelligenceInsights(items: Array<{ vin?: string | null; mileage?: number | null; status?: string | null; analysisRecommendation?: string | null }>): VinIntelligenceResult {
  const insights = items.map((item) => {
    const vin = item.vin ?? 'UNKNOWN';
    const mileage = item.mileage ?? 0;
    const isHighMileage = mileage > 80000;
    const isPass = item.status === 'PASSED' || item.status === 'SOLD';

    const flags = [
      isHighMileage ? 'High mileage' : null,
      item.status === 'RECONDITIONING' ? 'Reconditioning needed' : null
    ].filter(Boolean) as string[];

    // Never infer BUY from missing problems: a purchase signal must come from a
    // saved analysis. A vehicle nobody has analyzed has no recommendation yet.
    const analyzed = item.analysisRecommendation;
    let recommendation: VinIntelligenceInsight['recommendation'] = 'NEEDS DATA';
    if (isPass) recommendation = 'PASS';
    else if (analyzed === 'BUY' || analyzed === 'NEGOTIATE' || analyzed === 'WAIT' || analyzed === 'PASS') recommendation = analyzed;
    if (recommendation === 'BUY' && isHighMileage) recommendation = 'NEGOTIATE';

    return {
      vin,
      summary: recommendation === 'NEEDS DATA'
        ? 'Not analyzed yet. Add mileage and run an analysis before deciding.'
        : 'Based on the latest saved analysis. Confirm repairs, auction fees and transport before bidding.',
      flags,
      recommendation
    };
  });

  return { insights, total: insights.length };
}
