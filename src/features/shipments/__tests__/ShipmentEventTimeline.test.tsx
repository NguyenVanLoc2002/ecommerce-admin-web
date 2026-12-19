import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ShipmentEventTimeline } from '../components/ShipmentEventTimeline';

describe('ShipmentEventTimeline', () => {
  it('translates known system captions but preserves provider and operator details', () => {
    const notes = [
      'Carrier booking confirmed.',
      'Manual shipment created. Fulfillment is managed internally.',
      'Shipment cancellation confirmed. Manual reconciliation: REF_PROVIDER_A7',
      'Raw provider status: READY_TO_PICK',
    ];
    const events = notes.map((note, index) => ({
      id: `event-${index}`, status: 'PENDING' as const, note, createdAt: '2026-12-19T00:00:00Z', createdBy: null,
    }));
    const html = renderToStaticMarkup(<ShipmentEventTimeline events={events} isLoading={false} isError={false} onRetry={vi.fn()} />);

    expect(html).toContain('Hãng đã xác nhận đặt vận đơn.');
    expect(html).toContain('Đã tạo vận đơn thủ công. Đơn được giao nội bộ.');
    expect(html).toContain('Đối soát thủ công: REF_PROVIDER_A7');
    expect(html).toContain('Raw provider status: READY_TO_PICK');
    expect(html).not.toContain('Carrier booking confirmed.');
    expect(events[0].note).toBe(notes[0]);
  });
});
