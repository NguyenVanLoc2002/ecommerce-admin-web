import { useFormContext } from 'react-hook-form';
import { FormField } from '@/shared/components/form/FormField';

export type Mode = 'keep' | 'replace' | 'clear';
import { labels } from './credentialLabels';
export function CredentialField({
  name,
  label,
  mode,
  change,
  canClear,
  disabled,
}: {
  name: string;
  label: string;
  mode: Mode;
  change: (mode: Mode) => void;
  canClear: boolean;
  disabled: boolean;
}) {
  const { setValue, clearErrors } = useFormContext();
  return (
    <div className="space-y-3">
      <label className="block text-sm font-medium text-gray-800">
        {label}
        <select
          className="mt-2 block w-full rounded-lg border border-gray-300 bg-white p-2"
          disabled={disabled}
          value={mode}
          onChange={(event) => {
            const next = event.target.value as Mode;
            setValue(name, '', { shouldDirty: true });
            if (canClear)
              setValue('clear' + name[0].toUpperCase() + name.slice(1), next === 'clear', {
                shouldDirty: true,
              });
            clearErrors(name);
            change(next);
          }}
        >
          <option value="keep">{labels.keep}</option>
          <option value="replace">{labels.replace}</option>
          {canClear && <option value="clear">{labels.clear}</option>}
        </select>
      </label>
      {mode === 'replace' && (
        <FormField
          name={name}
          label={label + ' mới'}
          type="password"
          disabled={disabled}
          autoComplete="new-password"
        />
      )}
      {mode === 'clear' && (
        <p className="text-sm text-danger-700">
          Xóa khỏi cơ sở dữ liệu. Cấu hình môi trường có thể vẫn được sử dụng.
        </p>
      )}
    </div>
  );
}
