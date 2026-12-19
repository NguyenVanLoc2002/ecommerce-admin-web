import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { InvoiceActionPanel } from '../components/InvoiceActionPanel';
import { voidInvoiceSchema } from '../schemas/voidInvoiceSchema';

const onUpdateStatus = vi.fn();

describe('invoice voiding affordance', () => {
  it('only offers void for issued invoices and an effective write grant', () => {
    const render = (status: 'ISSUED' | 'PAID' | 'PARTIALLY_REFUNDED', canVoid: boolean) =>
      renderToStaticMarkup(<InvoiceActionPanel status={status} canVoid={canVoid} isUpdatingStatus={false} onUpdateStatus={onUpdateStatus} />);

    expect(render('ISSUED', true)).toContain('>Vô hiệu hóa</button>');
    expect(render('ISSUED', false)).not.toContain('>Vô hiệu hóa</button>');
    expect(render('PAID', true)).not.toContain('>Vô hiệu hóa</button>');
    expect(render('PARTIALLY_REFUNDED', true)).toContain('Hoàn tiền một phần');
    expect(render('PARTIALLY_REFUNDED', true)).not.toContain('>Vô hiệu hóa</button>');
  });

  it('requires a real note and preserves its trimmed text', () => {
    expect(voidInvoiceSchema.safeParse({ note: '    ' }).success).toBe(false);
    expect(voidInvoiceSchema.parse({ note: ' Đối chiếu số hồ sơ ' }).note).toBe('Đối chiếu số hồ sơ');
    expect(voidInvoiceSchema.safeParse({ note: 'X'.repeat(501) }).success).toBe(false);
  });
});
