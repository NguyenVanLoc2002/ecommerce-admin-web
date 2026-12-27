import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Trash2, Plus } from 'lucide-react';
import { Button } from '@/shared/components/ui/Button';
import { Badge } from '@/shared/components/ui/Badge';
import { useConfirmDialog } from '@/shared/hooks/useConfirmDialog';
import { toast } from '@/shared/stores/uiStore';
import { queryKeys } from '@/constants/queryKeys';
import { formatMoney } from '@/shared/utils/formatMoney';
import type { Promotion, PromotionRule } from '../types/promotion.types';
import { useDeleteRule } from '../hooks/useDeleteRule';
import { RULE_LABELS, promotionWriteFailure } from '../lib/promotionPresentation';
import { PromotionPanel } from './PromotionForm';
import { RuleFormModal } from './RuleFormModal';

interface RuleListProps {
  promotionId: string;
  scope: Promotion['scope'];
  rules: PromotionRule[];
  canWrite: boolean;
  recheckWrite: () => Promise<boolean>;
}

const scopeRule = {
  PRODUCT: 'SPECIFIC_PRODUCTS',
  CATEGORY: 'SPECIFIC_CATEGORIES',
  BRAND: 'SPECIFIC_BRANDS',
} as const;

export function RuleList({ promotionId, scope, rules, canWrite, recheckWrite }: RuleListProps) {
  const [open, setOpen] = useState(false);
  const [issue, setIssue] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const lock = useRef(false);
  const addButton = useRef<HTMLButtonElement>(null);
  const [completedRemoval, setCompletedRemoval] = useState<{ id: string; opener: HTMLButtonElement }>();
  const { confirm } = useConfirmDialog();
  const mutation = useDeleteRule(promotionId);
  const queryClient = useQueryClient();
  const expectedRule = scope === 'PRODUCT' || scope === 'CATEGORY' || scope === 'BRAND' ? scopeRule[scope] : undefined;
  const missingRule = expectedRule && !rules.some((rule) => rule.ruleType === expectedRule);

  useEffect(() => {
    if (!completedRemoval || mutation.isPending) return;
    const stillPresent = rules.some((rule) => rule.id === completedRemoval.id);
    // Only recover lost focus, never move an operator's new focus.
    if (document.activeElement === document.body) {
      (stillPresent ? completedRemoval.opener : addButton.current)?.focus();
    }
    if (!stillPresent) setCompletedRemoval(undefined);
  }, [completedRemoval, mutation.isPending, rules]);

  async function refreshRules() {
    setOpen(false);
    setRefreshing(true);
    try {
      await queryClient.refetchQueries({ queryKey: queryKeys.promotions.detail(promotionId), exact: true }, { throwOnError: true });
      setIssue('');
    } catch {
      setIssue('Chưa đối chiếu được kết quả. Không gửi lại yêu cầu khi chưa kiểm tra được dữ liệu.');
    } finally {
      setRefreshing(false);
    }
  }

  async function removeRule(rule: PromotionRule, opener: HTMLButtonElement) {
    if (!canWrite || lock.current || issue || refreshing) return;
    lock.current = true;
    try {
      const ok = await confirm({
        title: 'Gỡ điều kiện áp dụng?',
        description: `Gỡ “${RULE_LABELS[rule.ruleType] ?? rule.ruleType}” khỏi khuyến mãi. Việc này có thể đổi điều kiện cho các đơn mới.`,
        confirmLabel: 'Gỡ điều kiện',
        cancelLabel: 'Hủy',
        variant: 'destructive',
      });
      if (!ok) return;
      if (!(await recheckWrite())) {
        setIssue('Không xác minh được quyền gỡ điều kiện.');
        return;
      }
      await mutation.mutateAsync(rule.id);
      setCompletedRemoval({ id: rule.id, opener });
      toast.success('Đã gỡ điều kiện.');
    } catch (error) {
      const outcome = promotionWriteFailure(error);
      if (outcome.blocked) setIssue(outcome.message);
      else toast.error(outcome.message);
    } finally {
      lock.current = false;
    }
  }

  return (
    <PromotionPanel title="Điều kiện áp dụng">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="text-sm text-muted">Thêm hoặc gỡ điều kiện cho khuyến mãi đã lưu. Các thao tác này độc lập với biểu mẫu.</p>
        {canWrite && <Button ref={addButton} type="button" variant="secondary" size="sm" disabled={refreshing || Boolean(issue)}
          leftIcon={<Plus className="h-4 w-4" />} onClick={() => setOpen(true)}>Thêm điều kiện</Button>}
      </div>
      {missingRule && <p className="rounded-md bg-warning-50 px-3 py-2 text-sm text-warning-700">
        Phạm vi đã chọn chưa có điều kiện “{RULE_LABELS[expectedRule]}”. Máy chủ chưa thể áp dụng cho dòng hàng tương ứng.
      </p>}
      {issue && <div role="alert" className="space-y-2 rounded-md bg-warning-50 p-3 text-sm">
        <p>{issue}</p>
        <Button type="button" variant="secondary" size="sm" isLoading={refreshing}
          onClick={() => void refreshRules()}>Đối chiếu điều kiện đã lưu</Button>
      </div>}
      {rules.length === 0 ? <p className="rounded-md border border-dashed border-line p-4 text-center text-sm text-muted">Chưa có điều kiện bổ sung.</p>
        : <ul className="divide-y divide-line rounded-md border border-line">
          {rules.map((rule) => (
            <li key={rule.id} className="flex min-w-0 items-start gap-3 px-3 py-3">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <Badge variant="primary">{RULE_LABELS[rule.ruleType] ?? rule.ruleType}</Badge>
                  <span className="min-w-0 text-sm text-ink [overflow-wrap:anywhere]">
                    {rule.ruleType === 'FIRST_ORDER' ? 'Có' : rule.ruleType === 'MIN_ORDER_AMOUNT'
                      ? formatMoney(Number(rule.ruleValue)) : rule.ruleValue}
                  </span>
                </div>
                {rule.description && <p className="whitespace-pre-wrap break-words text-xs text-muted">{rule.description}</p>}
              </div>
              {canWrite && <Button type="button" variant="ghost" size="icon-sm" className="shrink-0 text-danger-700"
                disabled={mutation.isPending || refreshing || Boolean(issue)}
                aria-label={`Gỡ điều kiện: ${RULE_LABELS[rule.ruleType] ?? rule.ruleType}`}
                onClick={(event) => void removeRule(rule, event.currentTarget)}><Trash2 className="h-4 w-4" /></Button>}
            </li>
          ))}
        </ul>}
      {open && canWrite && <RuleFormModal promotionId={promotionId} recheckWrite={recheckWrite}
        onClose={() => setOpen(false)} onCheck={() => { setIssue('Hãy kiểm tra điều kiện đã lưu trước khi gửi lại.'); void refreshRules(); }} />}
    </PromotionPanel>
  );
}
