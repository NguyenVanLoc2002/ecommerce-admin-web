export const RETURN_POLICIES = ['STANDARD', 'SEALED_ONLY', 'REVIEW_REQUIRED', 'CUSTOMIZED_FINAL_SALE'] as const;

export type ReturnPolicy = (typeof RETURN_POLICIES)[number];

export const RETURN_POLICY_LABELS: Record<ReturnPolicy, string> = {
  STANDARD: 'Đổi trả tiêu chuẩn',
  SEALED_ONLY: 'Chỉ đổi trả khi còn nguyên niêm phong',
  REVIEW_REQUIRED: 'Cần xét duyệt',
  CUSTOMIZED_FINAL_SALE: 'Hàng tùy chỉnh, không đổi trả theo nhu cầu',
};

export const RETURN_POLICY_OPTIONS = RETURN_POLICIES.map((value) => ({
  value,
  label: RETURN_POLICY_LABELS[value],
}));

export function isReturnPolicy(value: unknown): value is ReturnPolicy {
  return RETURN_POLICIES.some((policy) => policy === value);
}
