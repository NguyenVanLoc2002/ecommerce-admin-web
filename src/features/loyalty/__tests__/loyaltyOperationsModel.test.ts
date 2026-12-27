import { describe, expect, it } from 'vitest';
import {
  assignmentCoverage, assignmentLabel, canCommand, operationsHistoryLabel, prepLabel, readSafeOperationsRecovery, recoverCommand, reportFilterError,
  safeRecovery, safeRevision, signedPoints, vietnamReportDefaults, visibleOperationsActions,
} from '../lib/loyaltyOperationsModel';
import type { OperationsCommand } from '../types/loyaltyOperations.types';

const cap = { assignmentManage: true, preparationWrite: true, reportRead: true };
const id = '63000000-0000-4000-8000-000000000001';
describe('LOY-A1/B1/C1 Admin contract', () => {
  it('uses server allowedActions intersected with explicit role/capability, never assignment itself', () => {
    const actions = ['ASSIGN', 'UNASSIGN', 'PREPARE', 'READY', 'REOPEN'] as const;
    expect(visibleOperationsActions(actions, cap, 'ADMIN')).toEqual(actions);
    expect(visibleOperationsActions(actions, cap, 'STAFF')).toEqual(['PREPARE', 'READY']);
    expect(visibleOperationsActions(['ASSIGN'], { ...cap, assignmentManage: false }, 'SUPER_ADMIN')).toEqual([]);
    expect(visibleOperationsActions(actions, undefined, 'SUPER_ADMIN')).toEqual([]);
    expect(visibleOperationsActions([], cap, 'SUPER_ADMIN')).toEqual([]);
  });
  it('distinguishes legacy unknown from known nullable assignment and preparation', () => {
    expect(assignmentLabel({ assignmentKnown: false, assigneeId: null })).toContain('UNKNOWN');
    expect(assignmentLabel({ assignmentKnown: true, assigneeId: null })).toBe('Chưa phân công');
    expect(assignmentLabel({ assignmentKnown: true, assigneeId: id })).toBe(id);
    expect(prepLabel(null)).toContain('UNKNOWN');
    expect(prepLabel('NOT_STARTED')).toBe('Chưa bắt đầu');
  });
  it('recovers original revision and assignment, but never persists reason', () => {
    const command: OperationsCommand = { kind: 'assignment', body: { revision: 3, assigneeId: id, reason: 'private evidence' } };
    const safe = safeRecovery(command);
    expect(JSON.stringify(safe)).not.toContain(command.body.reason);
    expect(recoverCommand(safe, command.body.reason)).toEqual(command);
    expect(readSafeOperationsRecovery({ ...safe, revision: -1 })).toBeUndefined();
    expect(readSafeOperationsRecovery({ ...safe, assigneeId: 'not-id' })).toBeUndefined();
    expect(canCommand(cap, recoverCommand(safe, 'reason'), 'STAFF')).toBe(false);
    expect(canCommand(undefined, command, 'ADMIN')).toBe(false);
    expect(canCommand(cap, command, 'ADMIN')).toBe(true);
  });
  it('uses inclusive VN period, validates exact calendar and cap', () => {
    expect(vietnamReportDefaults(Date.parse('2026-12-26T16:59:59Z'))).toEqual({ fromDate: '2026-11-26', toDate: '2026-12-26' });
    expect(vietnamReportDefaults(Date.parse('2026-12-26T17:00:00Z'))).toEqual({ fromDate: '2026-11-27', toDate: '2026-12-27' });
    expect(reportFilterError({ fromDate: '2026-01-01', toDate: '2026-03-31' })).toBeNull();
    expect(reportFilterError({ fromDate: '2026-01-01', toDate: '2026-04-01' })).toContain('90 ngày');
    expect(reportFilterError({ fromDate: '2026-02-30', toDate: '2026-03-01' })).toContain('hợp lệ');
    expect(reportFilterError({ fromDate: '2026-01-01', toDate: '2026-01-01', rewardId: 'not-id' })).toContain('UUID');
  });
  it('distinguishes known unassigned provenance, coverage and lifecycle history events', () => {
    expect(assignmentCoverage(3, 0)).toContain('đầy đủ');
    expect(assignmentCoverage(3, 1)).toContain('PARTIAL');
    expect(assignmentCoverage(0, 3)).toContain('NOT_AVAILABLE');
    expect(assignmentCoverage(undefined, 3)).toContain('NOT_AVAILABLE');
    expect(assignmentCoverage(0, 0)).toBe('Không có sự kiện trong kỳ');
    expect(operationsHistoryLabel('REASSIGN')).toBe('Đổi người phụ trách');
    expect(operationsHistoryLabel('CREATE_CYCLE')).toBe('Khởi tạo chu kỳ');
  });
  it('renders signed canonical ledger points and explicit unknown without fabricated zero', () => {
    expect(signedPoints(-80)).toBe('−80');
    expect(signedPoints(80)).toBe('+80');
    expect(signedPoints(0)).toBe('0');
    expect(signedPoints(null)).toBe('Không có dữ liệu');
    expect(signedPoints(Number.MAX_SAFE_INTEGER + 1)).toBe('Vượt giới hạn số chính xác');
    expect(safeRevision(Number.MAX_SAFE_INTEGER + 1)).toBe(false);
  });
});
