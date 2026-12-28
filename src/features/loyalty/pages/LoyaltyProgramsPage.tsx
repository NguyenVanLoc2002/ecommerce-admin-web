import { useState } from 'react';
import { Plus } from 'lucide-react';
import { EmptyState } from '@/shared/components/feedback';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { DataTable, Pagination, type ColumnDef } from '@/shared/components/table';
import { Badge, Button } from '@/shared/components/ui';
import { formatDateTime } from '@/shared/utils/formatDate';
import { LoyaltyTabs } from '../components/LoyaltyTabs';
import { LoyaltyReadState } from '../components/LoyaltyReadState';
import { LoyaltyRowMenu } from '../components/LoyaltyRowMenu';
import { ProgramEditor } from '../components/ProgramEditor';
import { PublicationModal } from '../components/PublicationModal';
import { usePrograms } from '../hooks/useLoyalty';
import { useLoyaltyPaging } from '../hooks/useLoyaltyPaging';
import { publicationState } from '../lib/loyaltyModel';
import type { Program } from '../types/loyalty.types';

export function LoyaltyProgramsPage() {
  const paging = useLoyaltyPaging();
  const query = usePrograms({ page: paging.page, size: paging.size });
  const [edit, setEdit] = useState<{ id?: string }>();
  const [publication, setPublication] = useState<Program>();
  const columns: ColumnDef<Program>[] = [
    { id: 'name', header: 'Chương trình', cell: ({ row: { original } }) => <div className="max-w-72 whitespace-normal break-words"><p className="font-semibold">{original.name}</p>{original.description && <p className="mt-1 line-clamp-2 text-xs text-muted" title={original.description}>{original.description}</p>}</div> },
    { id: 'time', header: 'Thời gian áp dụng', cell: ({ row: { original } }) => <div className="space-y-1 whitespace-nowrap text-xs"><div>{formatDateTime(original.startsAt)}</div><div className="text-muted">đến {formatDateTime(original.endsAt)}</div></div> },
    { id: 'location', header: 'Mã tỉnh', cell: ({ row: { original } }) => <span className="block max-w-40 whitespace-normal break-words">{original.provinceCodes.join(', ')}</span> },
    { id: 'published', header: 'Công bố', cell: ({ row: { original } }) => <Badge variant={original.published ? 'primary' : 'default'}>{original.published ? 'Đã công bố' : 'Chưa công bố'}</Badge> },
    { id: 'active', header: 'Hiệu lực', cell: ({ row: { original } }) => <Badge variant={publicationState(original) === 'Đang hiệu lực' ? 'success' : 'default'}>{publicationState(original)}</Badge> },
    { id: 'menu', header: 'Thao tác', cell: ({ row: { original } }) => <LoyaltyRowMenu label={original.name} edit={() => setEdit({ id: original.id })} publication={() => setPublication(original)} published={original.published} /> },
  ];
  const ready = !query.isError && query.data;
  return <div className="space-y-5">
    <PageHeader title="Chương trình tích điểm" description="Quản lý chương trình, phạm vi và thời gian áp dụng." actions={ready &&
      <Button leftIcon={<Plus className="size-4" />} onClick={() => setEdit({})}>Tạo chương trình</Button>} />
    <LoyaltyTabs />
    {!ready ? <LoyaltyReadState error={query.error} retry={() => void query.refetch()} /> : <>
      <DataTable columns={columns} data={ready.items} getRowId={(row) => row.id} emptyState={<EmptyState title="Chưa có chương trình tích điểm" />} />
      <Pagination pagination={ready} onPageChange={(page) => paging.update({ page })} onPageSizeChange={(size) => paging.update({ size, page: 0 })} />
      {edit && <ProgramEditor id={edit.id} close={() => setEdit(undefined)} />}
      {publication && <PublicationModal kind="program" record={publication} close={() => setPublication(undefined)} refresh={() => void query.refetch()} />}
    </>}
  </div>;
}
