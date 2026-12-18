import { FormProvider, useForm } from 'react-hook-form';
import { Button } from '@/shared/components/ui/Button';
import { Drawer } from '@/shared/components/ui/Drawer';
import { InventoryVariantSelector } from './InventoryVariantSelector';

interface MovementVariantFilterProps {
  onClose: () => void;
  onApply: (variantId: string | undefined) => void;
}

export function MovementVariantFilter({ onClose, onApply }: MovementVariantFilterProps) {
  const form = useForm({ defaultValues: { variantId: '' } });
  const apply = (variantId?: string) => {
    onApply(variantId);
    onClose();
  };

  return (
    <Drawer
      open
      onClose={onClose}
      title="Lọc lịch sử theo biến thể"
      footer={
        <>
          <Button variant="secondary" onClick={() => apply()}>Bỏ lọc biến thể</Button>
          <Button type="submit" form="movement-variant-filter" disabled={!form.watch('variantId')}>
            Áp dụng
          </Button>
        </>
      }
    >
      <FormProvider {...form}>
        <form id="movement-variant-filter" onSubmit={(event) => void form.handleSubmit(({ variantId }) => apply(variantId))(event)}>
          <InventoryVariantSelector open />
        </form>
      </FormProvider>
    </Drawer>
  );
}
