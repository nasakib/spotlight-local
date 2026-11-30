import type { FinancialTaxBreakdown } from '@/lib/types';

const DEFAULT_STATE_TAX_RATE = 0.06;

const STATE_SALES_TAX_RATES: Record<string, number> = {
  AL: 0.04,
  AK: 0,
  AZ: 0.056,
  AR: 0.065,
  CA: 0.0725,
  CO: 0.029,
  CT: 0.0635,
  DE: 0,
  FL: 0.06,
  GA: 0.04,
  HI: 0.04,
  ID: 0.06,
  IL: 0.0625,
  IN: 0.07,
  IA: 0.06,
  KS: 0.065,
  KY: 0.06,
  LA: 0.0445,
  ME: 0.055,
  MD: 0.06,
  MA: 0.0625,
  MI: 0.06,
  MN: 0.06875,
  MS: 0.07,
  MO: 0.04225,
  MT: 0,
  NE: 0.055,
  NV: 0.0685,
  NH: 0,
  NJ: 0.06625,
  NM: 0.05125,
  NY: 0.04,
  NC: 0.0475,
  ND: 0.05,
  OH: 0.0575,
  OK: 0.045,
  OR: 0,
  PA: 0.06,
  RI: 0.07,
  SC: 0.06,
  SD: 0.045,
  TN: 0.07,
  TX: 0.0625,
  UT: 0.061,
  VT: 0.06,
  VA: 0.053,
  WA: 0.065,
  WV: 0.06,
  WI: 0.05,
  WY: 0.04,
};

// States with baseline taxation on common services.
const SERVICE_TAX_RATES: Record<string, number> = {
  HI: 0.04,
  NM: 0.05125,
  SD: 0.045,
  WV: 0.06,
  TX: 0.0625,
};

export type TaxMode = 'goods' | 'services' | 'mixed';

export interface TaxCalculationInput {
  state: string;
  subtotalAmount: number;
  mode?: TaxMode;
  localRate?: number;
  serviceAmount?: number;
  applyGreenTax?: boolean;
  greenTaxRate?: number;
  greenTaxAmount?: number;
  /** County-level tax rate (0-1). Defaults to 0. */
  countyRate?: number;
  /** Special district tax rate (0-1). Defaults to 0. */
  specialDistrictRate?: number;
  /** Whether a tax exemption should be applied (zeroes all tax). */
  applyExemption?: boolean;
}

function roundMoney(value: number): number {
  return Number(value.toFixed(2));
}

export function normalizeStateCode(state: string | undefined | null): string {
  if (!state) return 'NA';
  return state.trim().toUpperCase().slice(0, 2);
}

export function getStateSalesTaxRate(state: string): number {
  const normalized = normalizeStateCode(state);
  if (normalized === 'NA') {
    return 0;
  }

  return STATE_SALES_TAX_RATES[normalized] ?? DEFAULT_STATE_TAX_RATE;
}

export function getServiceTaxRate(state: string): number {
  return SERVICE_TAX_RATES[normalizeStateCode(state)] ?? 0;
}

export function calculateSalesTaxBreakdown(input: TaxCalculationInput): FinancialTaxBreakdown {
  const subtotal = Math.max(0, input.subtotalAmount || 0);
  const state = normalizeStateCode(input.state);
  const localRate = Math.max(0, input.localRate || 0);
  const countyRate = Math.max(0, input.countyRate || 0);
  const specialDistrictRate = Math.max(0, input.specialDistrictRate || 0);
  const mode: TaxMode = input.mode || 'goods';
  const exemptionApplied = Boolean(input.applyExemption);

  // If exemption is applied, return a zeroed breakdown
  if (exemptionApplied) {
    return {
      state,
      stateRate: 0,
      localRate: 0,
      serviceRate: 0,
      greenTaxRate: 0,
      greenTaxEnabled: false,
      stateTax: 0,
      localTax: 0,
      serviceTax: 0,
      greenTax: 0,
      totalTax: 0,
      countyRate: 0,
      countyTax: 0,
      specialDistrictRate: 0,
      specialDistrictTax: 0,
      exemptionApplied: true,
    };
  }

  const requestedServiceAmount = Math.max(0, input.serviceAmount || 0);
  const serviceAmount = mode === 'services'
    ? subtotal
    : mode === 'mixed'
      ? Math.min(subtotal, requestedServiceAmount)
      : 0;
  const goodsAmount = Math.max(0, subtotal - serviceAmount);

  const stateRate = getStateSalesTaxRate(state);
  const serviceRate = getServiceTaxRate(state);
  const requestedGreenTaxRate = Math.max(0, Math.min(input.greenTaxRate || 0, 0.2));
  const requestedGreenTaxAmount = Math.max(0, input.greenTaxAmount || 0);
  const greenTaxEnabled = Boolean(input.applyGreenTax || requestedGreenTaxAmount > 0 || requestedGreenTaxRate > 0);

  const stateTax = roundMoney(goodsAmount * stateRate);
  const serviceTax = roundMoney(serviceAmount * serviceRate);
  const localTax = roundMoney(subtotal * localRate);
  const countyTax = roundMoney(subtotal * countyRate);
  const specialDistrictTax = roundMoney(subtotal * specialDistrictRate);
  const greenTax = greenTaxEnabled
    ? roundMoney(requestedGreenTaxAmount > 0 ? requestedGreenTaxAmount : subtotal * requestedGreenTaxRate)
    : 0;
  const greenTaxRate = greenTaxEnabled
    ? Number((subtotal > 0 ? greenTax / subtotal : requestedGreenTaxRate).toFixed(4))
    : 0;
  const totalTax = roundMoney(stateTax + serviceTax + localTax + countyTax + specialDistrictTax + greenTax);

  return {
    state,
    stateRate,
    localRate,
    serviceRate,
    greenTaxRate,
    greenTaxEnabled,
    stateTax,
    localTax,
    serviceTax,
    greenTax,
    totalTax,
    countyRate,
    countyTax,
    specialDistrictRate,
    specialDistrictTax,
    exemptionApplied,
  };
}

export function calculateGrandTotal(input: TaxCalculationInput): {
  subtotalAmount: number;
  taxBreakdown: FinancialTaxBreakdown;
  totalAmount: number;
} {
  const subtotalAmount = roundMoney(Math.max(0, input.subtotalAmount || 0));
  const taxBreakdown = calculateSalesTaxBreakdown(input);
  const totalAmount = roundMoney(subtotalAmount + taxBreakdown.totalTax);

  return {
    subtotalAmount,
    taxBreakdown,
    totalAmount,
  };
}

