import { describe, expect, it } from 'vitest';
import { allowedShipmentTransitions, safeTrackingUrl } from '../utils/shipmentDisplay';

describe('shipment controls match the backend contract', () => {
  it('never offers a transition that the backend rejects', () => {
    expect(allowedShipmentTransitions('PENDING')).toEqual(['PICKING', 'FAILED']);
    expect(allowedShipmentTransitions('PICKING')).toEqual(['IN_TRANSIT', 'FAILED']);
    expect(allowedShipmentTransitions('IN_TRANSIT')).toEqual(['OUT_FOR_DELIVERY', 'FAILED']);
    expect(allowedShipmentTransitions('OUT_FOR_DELIVERY')).toEqual(['DELIVERED', 'FAILED']);
    expect(allowedShipmentTransitions('FAILED')).toEqual(['RETURNED']);
    expect(allowedShipmentTransitions('DELIVERED')).toEqual([]);
    expect(allowedShipmentTransitions('RETURNED')).toEqual([]);
  });

  it('renders only plain HTTP(S) carrier tracking links', () => {
    expect(safeTrackingUrl('https://tracking.example.test/123')).toBe('https://tracking.example.test/123');
    expect(safeTrackingUrl('https://name:password@tracking.example.test')).toBeUndefined();
    expect(safeTrackingUrl('javascript:alert(1)')).toBeUndefined();
    expect(safeTrackingUrl('/tracking/123')).toBeUndefined();
    expect(safeTrackingUrl('data:text/html,track')).toBeUndefined();
  });
});
