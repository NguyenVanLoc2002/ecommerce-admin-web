import { describe, expect, it } from 'vitest';
import { defaultFilter, filterError, formatFinanceMoney, minorUnits, paramsFor, parseFinanceDay, dateLabel, readFilter, vietnamToday, metricValue, metricEvidence } from './financePresentation';
import type { Metric } from './financeTypes';

describe('finance exact recorded presentation',()=>{
  it('formats decimal strings without unsafe Number conversion or false zero',()=>{
    expect(formatFinanceMoney('987654321098765432.12')).toBe('987.654.321.098.765.432,12 ₫');
    expect(formatFinanceMoney('-200000.00')).toBe('−200.000 ₫');
    expect(formatFinanceMoney('0.00')).toBe('0 ₫');
    expect(formatFinanceMoney(null)).toBe('—');
    expect(minorUnits('987654321098765432.12')).toBe(98765432109876543212n);
  });
  it('uses Vietnam calendar at midnight, inclusive 30 days and max 90',()=>{
    expect(vietnamToday(new Date('2026-12-25T16:59:59Z'))).toBe('2026-12-25');
    expect(vietnamToday(new Date('2026-12-25T17:00:00Z'))).toBe('2026-12-26');
    expect(defaultFilter(new Date('2026-12-25T17:00:00Z'))).toEqual({fromDate:'2026-11-27',toDate:'2026-12-26',method:'ALL'});
    expect(filterError({fromDate:'2025-01-01',toDate:'2025-04-01',method:'COD'},'2025-12-01')).toContain('90');
    expect(filterError({fromDate:'2025-02-30',toDate:'2025-03-01',method:'ALL'},'2025-12-01')).toBeTruthy();
    expect(dateLabel('2025-03-05')).toBe('05/03/2025');
    expect(parseFinanceDay('05/03/2025')).toBe('2025-03-05');
    expect(parseFinanceDay('31/02/2025')).toBe('');
    expect(filterError(readFilter(new URLSearchParams('fromDate=2025-03-01&toDate=2025-03-05&method=INVALID')),'2025-12-01')).toContain('Phương thức');
  });
  it('preserves parent filters without exposing an opaque report token',()=>{
    const filter={fromDate:'2025-03-01',toDate:'2025-03-05',method:'ALL'} as const;
    const query=paramsFor(filter,{metric:'NET_RECORDED',day:'2025-03-04',group:'COD'});
    expect(readFilter(query)).toEqual(filter);expect(query.has('reportToken')).toBe(false);
  });
  it('labels covered subtotal separately and never displays incomplete total',()=>{
    const partial:Metric={coverage:'PARTIAL',value:null,knownSubtotal:'500000.00',knownCount:2,missingCount:null,undatedEvidence:true,reason:'UNDATED_SOURCE',basis:'RECORDED_EVENT'};
    expect(metricValue(partial)).toBe('—');expect(metricEvidence(partial)).toBe('Phần đã xác định: 500.000 ₫');
  });
});
