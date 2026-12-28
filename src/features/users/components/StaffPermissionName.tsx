import { staffPermissionCopy } from '../staffPermissionLabels';

export function StaffPermissionName({ code, showDescription = false }: {
  code: string;
  showDescription?: boolean;
}) {
  const copy = staffPermissionCopy(code);
  return (
    <div className="min-w-0 break-words">
      <div className="font-semibold text-gray-900">{copy.label}</div>
      {showDescription && copy.description && (
        <div className="mt-1 text-xs font-normal text-gray-600">{copy.description}</div>
      )}
      <code className="mt-1 block break-all text-xs font-normal text-gray-500">{code}</code>
    </div>
  );
}
