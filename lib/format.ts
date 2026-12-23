export const toNumber = (value: string) => {
  const cleaned = value.replace(/[$,\s]/g, '');
  if (cleaned === '') return undefined;
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) ? parsed : undefined;
};
export const usd = (value: unknown) => value == null || value === '' ? '–' : `${Number(value) < 0 ? '-' : ''}$${Math.abs(Math.round(Number(value))).toLocaleString('en-US')}`;
export const miles = (value: number | null | undefined) => value == null ? 'Mileage not set' : `${value.toLocaleString('en-US')} mi`;
export const day = (value: string | Date) => new Date(value).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const dayTime = (value: string | Date) => new Date(value).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const nice = (value: string) => { const s = value.replace(/_/g, ' ').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); };
export const carName = (v: { year?: number | null; make?: string | null; model?: string | null; vin?: string | null } | null | undefined) =>
  v ? [v.year, v.make && nice(v.make), v.model].filter(Boolean).join(' ') || v.vin || 'Vehicle with no VIN yet' : 'No vehicle';

export const STAGES = ['ACQUISITION', 'PURCHASE', 'INSPECTION', 'RECONDITIONING', 'PRICING', 'PUBLISHING', 'SOLD'] as const;
export const STAGE_LABEL: Record<string, string> = {
  ACQUISITION: 'Looking at', PURCHASE: 'Bought', INSPECTION: 'Inspecting', RECONDITIONING: 'In repair', PRICING: 'Pricing', PUBLISHING: 'For sale', SOLD: 'Sold'
};
export const ROLE_LABEL: Record<string, string> = { DEALER_OWNER: 'Owner', DEALER_BUYER: 'Buyer', VENDOR_MANAGER: 'Vendor', ADMIN: 'Admin' };
