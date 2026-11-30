import { describe, expect, it } from 'vitest';
import { calculateGrandTotal, calculateSalesTaxBreakdown } from '@/services/server/finance';

describe('finance tax calculations', () => {
  it('includes optional green tax in the total breakdown', () => {
    const breakdown = calculateSalesTaxBreakdown({
      state: 'CA',
      subtotalAmount: 100,
      mode: 'mixed',
      serviceAmount: 20,
      localRate: 0.01,
      applyGreenTax: true,
      greenTaxRate: 0.02,
    });

    expect(breakdown.stateTax).toBe(5.8);
    expect(breakdown.localTax).toBe(1);
    expect(breakdown.serviceTax).toBe(0);
    expect(breakdown.greenTax).toBe(2);
    expect(breakdown.greenTaxEnabled).toBe(true);
    expect(breakdown.totalTax).toBe(8.8);

    const total = calculateGrandTotal({
      state: 'CA',
      subtotalAmount: 100,
      mode: 'mixed',
      serviceAmount: 20,
      localRate: 0.01,
      applyGreenTax: true,
      greenTaxRate: 0.02,
    });

    expect(total.totalAmount).toBe(108.8);
  });

  it('does not apply a fallback state tax when only green tax is present', () => {
    const breakdown = calculateSalesTaxBreakdown({
      state: '',
      subtotalAmount: 50,
      applyGreenTax: true,
      greenTaxAmount: 1.25,
    });

    expect(breakdown.state).toBe('NA');
    expect(breakdown.stateTax).toBe(0);
    expect(breakdown.localTax).toBe(0);
    expect(breakdown.serviceTax).toBe(0);
    expect(breakdown.greenTax).toBe(1.25);
    expect(breakdown.totalTax).toBe(1.25);
  });
});
