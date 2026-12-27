import { Link } from 'react-router-dom';
import { ShoppingBag, User, Phone, MapPin } from 'lucide-react';
import { routes } from '@/constants/routes';
import type { Shipment } from '../types/shipment.types';

interface ShipmentOrderCardProps {
  shipment: Shipment;
  canReadOrder: boolean;
}

export function ShipmentOrderCard({ shipment, canReadOrder }: ShipmentOrderCardProps) {
  const { shippingAddress: addr } = shipment;
  const fullAddress = [addr.street, addr.ward, addr.district, addr.province]
    .filter(Boolean)
    .join(', ');

  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <ShoppingBag className="h-4 w-4 shrink-0 text-gray-400" />
          <p className="text-xs font-medium text-gray-400 uppercase tracking-wide">Đơn và người nhận</p>
        </div>
        {canReadOrder ? (
          <Link className="break-all text-xs font-medium text-primary-700 hover:underline" to={routes.orders.detail(shipment.orderId)}>
            #{shipment.orderCode}
          </Link>
        ) : <span className="break-all text-xs text-gray-500">#{shipment.orderCode}</span>}
      </div>

      <div className="space-y-2">
        <div className="flex items-start gap-2">
          <User className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
          <div>
            <p className="text-sm font-medium text-gray-900">{addr.fullName || shipment.customer.fullName || '—'}</p>
            <p className="break-all text-xs text-gray-500">{shipment.customer.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Phone className="h-4 w-4 shrink-0 text-gray-400" />
          <p className="text-sm text-gray-700">{addr.phone || shipment.customer.phone || '—'}</p>
        </div>

        <div className="flex items-start gap-2">
          <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
          <p className="break-words text-sm text-gray-700">{fullAddress || '—'}</p>
        </div>
      </div>
    </div>
  );
}
