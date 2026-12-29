import { useRef, useState } from 'react';
import { Controller, FormProvider, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Modal } from '@/shared/components/ui/Modal';
import { Button } from '@/shared/components/ui/Button';
import { FormField } from '@/shared/components/form/FormField';
import { Select } from '@/shared/components/ui/Select';
import { toast } from '@/shared/stores/uiStore';
import { promotionRuleSchema, type PromotionRuleFormValues } from '../schemas/promotionRuleSchema';
import { useCreateRule } from '../hooks/useCreateRule';
import { RULE_LABELS, promotionWriteFailure } from '../lib/promotionPresentation';

const RULE_HINTS = {
  MIN_ORDER_AMOUNT: 'Nhập số tiền bằng VND.',
  SPECIFIC_PRODUCTS: 'Nhập UUID sản phẩm từ Danh mục hàng hóa, ngăn cách bằng dấu phẩy.',
  SPECIFIC_CATEGORIES: 'Nhập UUID danh mục, ngăn cách bằng dấu phẩy.',
  SPECIFIC_BRANDS: 'Nhập UUID thương hiệu, ngăn cách bằng dấu phẩy.',
  FIRST_ORDER: 'Chỉ áp dụng cho đơn đầu tiên đáp ứng quy tắc của máy chủ.',
};

interface RuleFormModalProps {
  promotionId: string;
  onClose: () => void;
  onCheck: () => void;
  recheckWrite: () => Promise<boolean>;
}

export function RuleFormModal({ promotionId, onClose, onCheck, recheckWrite }: RuleFormModalProps) {
  const create = useCreateRule(promotionId);
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<{ message: string; blocked: boolean }>();
  const form = useForm<PromotionRuleFormValues>({
    resolver: zodResolver(promotionRuleSchema),
    defaultValues: { ruleType: 'MIN_ORDER_AMOUNT', ruleValue: '', description: '' },
  });
  const ruleType = form.watch('ruleType');

  const submit = form.handleSubmit(async (values) => {
    if (lock.current || failure?.blocked) return;
    lock.current = true;
    setBusy(true);
    setFailure(undefined);
    try {
      if (!(await recheckWrite())) {
        setFailure({ message: 'Không xác minh được quyền ghi điều kiện khuyến mãi.', blocked: true });
        return;
      }
      await create.mutateAsync({
        ruleType: values.ruleType,
        ruleValue: values.ruleValue.split(',').map((part) => part.trim()).join(','),
        description: values.description || undefined,
      });
      toast.success('Đã thêm điều kiện.');
      onClose();
    } catch (error) {
      setFailure(promotionWriteFailure(error));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  });

  return (
    <Modal open onClose={onClose} closeDisabled={busy} size="md" title="Thêm điều kiện"
      description="Điều kiện được lưu ngay cho khuyến mãi này, không lưu cùng bản nháp phía trên."
      footer={
        <>
          <Button type="button" variant="secondary" disabled={busy} onClick={onClose}>Hủy</Button>
          {failure?.blocked ? <Button onClick={onCheck}>Đóng và đối chiếu điều kiện</Button>
            : <Button type="submit" form="promotion-rule-form" isLoading={busy}>Thêm điều kiện</Button>}
        </>
      }>
      <FormProvider {...form}>
        <form id="promotion-rule-form" noValidate onSubmit={(event) => void submit(event)} className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-sm font-medium" htmlFor="promotion-rule-type">Loại điều kiện</label>
            <Controller name="ruleType" control={form.control} render={({ field }) => (
              <Select id="promotion-rule-type" aria-required options={Object.entries(RULE_LABELS).map(([value, label]) => ({ value, label }))}
                {...field} onChange={(event) => {
                  field.onChange(event);
                  form.setValue('ruleValue', event.target.value === 'FIRST_ORDER' ? 'true' : '', { shouldDirty: true });
                }} />
            )} />
          </div>
          {ruleType === 'FIRST_ORDER' ? <p className="text-sm text-muted">{RULE_HINTS.FIRST_ORDER}</p>
            : <FormField name="ruleValue" label="Giá trị điều kiện" required hint={RULE_HINTS[ruleType]} />}
          <FormField name="description" label="Mô tả" placeholder="Ghi chú không bắt buộc" />
          {failure && <p role="alert" className="text-sm text-danger-700">{failure.message}</p>}
        </form>
      </FormProvider>
    </Modal>
  );
}
