import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { routes } from '@/constants/routes';
import { EmptyState } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { DataTable, Pagination, type ColumnDef } from '@/shared/components/table';
import { Badge } from '@/shared/components/ui';
import { SafeImage } from '@/shared/components/ui/SafeImage';
import { LoyaltyTabs } from '../components/LoyaltyTabs';
import { LoyaltyReadState } from '../components/LoyaltyReadState';
import { LoyaltyRowMenu } from '../components/LoyaltyRowMenu';
import { PublicationModal } from '../components/PublicationModal';
import { useRewards } from '../hooks/useLoyalty';
import { useLoyaltyPaging } from '../hooks/useLoyaltyPaging';
import { safeImageUrl } from '../lib/loyaltyForms';
import { pointText } from '../lib/loyaltyModel';
import type { Reward } from '../types/loyalty.types';

export function LoyaltyRewardsPage() {
  const paging = useLoyaltyPaging();
  const query = useRewards({ page: paging.page, size: paging.size });
  const navigate = useNavigate();
  const [publication, setPublication] = useState<Reward>();
  const back = routes.loyalty.rewards + (paging.params.size ? '?' + paging.params.toString() : '');
  const columns: ColumnDef<Reward>[] = [
    { id: 'name', header: 'Quà đổi điểm', cell: ({ row: { original } }) => <div className="flex min-w-40 max-w-80 items-center gap-3 whitespace-normal">
      <SafeImage src={safeImageUrl(original.imageUrl)} alt="" className="size-9 shrink-0 rounded-md object-cover" />
      <div className="min-w-0 break-words"><p className="font-semibold">{original.name}</p>{original.description && <p title={original.description} className="mt-1 line-clamp-2 text-xs text-muted">{original.description}</p>}</div>
    </div> },
    { id: 'program', header: 'Chương trình', cell: ({ row: { original } }) => <span className="block max-w-48 whitespace-normal break-words">{original.program.name}</span> },
    { id: 'points', header: 'Điểm cần', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{pointText(original.points)}</span> },
    { id: 'stock', header: 'Có thể phân phối', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{pointText(original.availableStock)}</span> },
    { id: 'limit', header: 'Giới hạn/khách', cell: ({ row: { original } }) => <span className="whitespace-nowrap tabular-nums">{pointText(original.customerLimit)}</span> },
    { id: 'published', header: 'Công bố', cell: ({ row: { original } }) => <Badge variant={original.published ? 'primary' : 'default'}>{original.published ? 'Đã công bố' : 'Chưa công bố'}</Badge> },
    { id: 'menu', header: 'Thao tác', cell: ({ row: { original } }) => <LoyaltyRowMenu label={original.name} edit={() => navigate(routes.loyalty.rewardEdit(original.id), { state: { back } })} publication={() => setPublication(original)} published={original.published} /> },
  ];
  const ready = !query.isError && query.data;
  return <div className="space-y-5">
    <PageHeader title="Quà đổi điểm" description="Quản lý quà theo chương trình, số điểm và lượng có thể phân phối." actions={ready &&
      <Link to={routes.loyalty.rewardCreate} state={{ back }} className="inline-flex items-center gap-2 rounded-md bg-primary-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-primary-700"><Plus className="size-4" /> Tạo quà</Link>} />
    <LoyaltyTabs />
    {!ready ? <LoyaltyReadState error={query.error} retry={() => void query.refetch()} /> : <>
      <DataTable columns={columns} data={ready.items} getRowId={(row) => row.id} emptyState={<EmptyState title="Chưa có quà đổi điểm" />} />
      <Pagination pagination={ready} onPageChange={(page) => paging.update({ page })} onPageSizeChange={(size) => paging.update({ size, page: 0 })} />
      {publication && <PublicationModal kind="reward" record={publication} close={() => setPublication(undefined)} refresh={() => void query.refetch()} />}
    </>}
  </div>;
}
