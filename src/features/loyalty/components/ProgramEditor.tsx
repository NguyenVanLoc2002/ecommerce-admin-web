import { zodResolver } from '@hookform/resolvers/zod';
import { FormProvider, useForm } from 'react-hook-form';
import type { z } from 'zod';
import { FormField } from '@/shared/components/form';
import { Button, Modal } from '@/shared/components/ui';
import { toast } from '@/shared/stores/uiStore';
import { AppError } from '@/shared/types/api.types';
import { useLoyaltyMutation, useProgram } from '../hooks/useLoyalty';
import { programSchema, provinceCodes } from '../lib/loyaltyForms';
import { asVietnamInput, backendCode, forbidden, fromVietnamInput, loyaltyErrorText } from '../lib/loyaltyModel';
import { loyaltyService } from '../services/loyaltyService';
import type { Program, ProgramInput } from '../types/loyalty.types';
import { LoyaltyReadState } from './LoyaltyReadState';

type Values = z.infer<typeof programSchema>;

export function ProgramEditor({ id, close }: { id?: string; close: () => void }) {
  const current = useProgram(id);
  if (id && (current.isError || !current.data)) {
    return <Modal open onClose={close} title="Chỉnh sửa chương trình"><LoyaltyReadState error={current.error} retry={() => void current.refetch()} /></Modal>;
  }
  return <ProgramForm key={current.data?.version ?? 'create'} record={current.data} close={close} refresh={() => void current.refetch()} />;
}

function ProgramForm({ record, close, refresh }: { record?: Program; close: () => void; refresh: () => void }) {
  const form = useForm<Values>({
    resolver: zodResolver(programSchema),
    defaultValues: {
      name: record?.name ?? '',
      description: record?.description ?? '',
      startsAt: asVietnamInput(record?.startsAt),
      endsAt: asVietnamInput(record?.endsAt),
      provinceCodes: record?.provinceCodes.join(', ') ?? '',
    },
  });
  const write = useLoyaltyMutation<ProgramInput, Program>(
    `program:${record?.id ?? 'new'}:save`, (body, key) => loyaltyService.saveProgram(record?.id, body, key),
  );
  const blocked = forbidden(write.error) || backendCode(write.error) === 'CONCURRENT_MODIFICATION';
  const onSubmit = form.handleSubmit(async (values) => {
    if (blocked || write.isPending) return;
    const startsAt = fromVietnamInput(values.startsAt);
    const endsAt = fromVietnamInput(values.endsAt);
    if (!startsAt || !endsAt) return;
    const fields = form.getValues();
    try {
      await write.mutateAsync({
        name: values.name, description: values.description || null,
        startsAt: values.startsAt === asVietnamInput(record?.startsAt) && record ? record.startsAt : startsAt,
        endsAt: values.endsAt === asVietnamInput(record?.endsAt) && record ? record.endsAt : endsAt,
        provinceCodes: provinceCodes(values.provinceCodes), version: record?.version,
      });
      toast.success('Đã lưu chương trình.');
      close();
    } catch (error) {
      if (error instanceof AppError) error.fieldErrors?.forEach(({ field }) => {
        if (Object.prototype.hasOwnProperty.call(fields, field)) form.setError(field as keyof Values, { message: 'Giá trị không hợp lệ theo máy chủ.' });
      });
    }
  });
  return (
    <Modal open onClose={close} closeDisabled={write.isPending} title={record ? 'Chỉnh sửa chương trình' : 'Tạo chương trình'}
      description="Cấu hình riêng thời hạn áp dụng và trạng thái công bố." size="lg"
      footer={<>
        <Button variant="secondary" onClick={close} disabled={write.isPending}>Hủy</Button>
        {blocked
          ? <Button onClick={forbidden(write.error) ? close : refresh}>{forbidden(write.error) ? 'Đóng' : 'Tải lại phiên bản'}</Button>
          : <Button type="submit" form="loyalty-program-form" disabled={write.isPending}>
            {write.isPending ? 'Đang lưu…' : write.isError ? 'Thử lại' : 'Lưu chương trình'}
          </Button>}
      </>}>
      <FormProvider {...form}>
        <form id="loyalty-program-form" onSubmit={(event) => void onSubmit(event)} noValidate className="min-w-0 space-y-4">
          <FormField name="name" label="Tên chương trình" required disabled={write.isPending || blocked} />
          <FormField name="description" label="Mô tả" multiline disabled={write.isPending || blocked} />
          <div className="grid min-w-0 gap-4 sm:grid-cols-2">
            <FormField name="startsAt" label="Bắt đầu (giờ Việt Nam)" type="datetime-local" required disabled={write.isPending || blocked} />
            <FormField name="endsAt" label="Kết thúc (giờ Việt Nam)" type="datetime-local" required disabled={write.isPending || blocked} />
          </div>
          <FormField name="provinceCodes" label="Mã tỉnh áp dụng" hint="Nhập mã hai chữ số, ví dụ: 01, 79." required disabled={write.isPending || blocked} />
          {write.isError && <p className="text-sm text-danger-700" role="alert">{loyaltyErrorText(write.error)}</p>}
        </form>
      </FormProvider>
    </Modal>
  );
}
