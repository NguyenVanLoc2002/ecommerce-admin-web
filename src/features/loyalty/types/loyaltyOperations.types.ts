import type { PageInput } from './loyalty.types';

export interface OperationsCapabilities {
  assignmentManage: boolean;
  preparationWrite: boolean;
  reportRead: boolean;
}

export type Preparation = 'NOT_STARTED' | 'PREPARING' | 'READY';
export type OperationsAction = 'ASSIGN' | 'UNASSIGN' | 'PREPARE' | 'READY' | 'REOPEN';

export interface OperationsState {
  cycleId: string | null;
  assigneeId: string | null;
  assignmentKnown: boolean;
  preparation: Preparation | null;
}

export interface RedemptionOperations extends OperationsState {
  redemptionId: string;
  revision: number;
  assigneeEligible: boolean;
  allowedActions: OperationsAction[];
}

export interface Assignee { id: string; displayName: string }
export interface OperationsHistory {
  revision: number;
  action: string;
  scope: 'GLOBAL' | 'LIFECYCLE';
  actorId: string | null;
  occurredAt: string;
  reason: string | null;
  before: OperationsState | null;
  after: OperationsState | null;
}

export interface AssignmentInput {
  revision: number;
  assigneeId: string | null;
  reason: string;
}

export interface PreparationInput {
  revision: number;
  preparation: Preparation;
  reason: string;
}

export type OperationsCommand =
  | { kind: 'assignment'; body: AssignmentInput }
  | { kind: 'preparation'; body: PreparationInput };

export interface ReportFilter {
  fromDate?: string;
  toDate?: string;
  programId?: string;
  rewardId?: string;
}

export interface ResolvedReportFilter {
  fromDate: string;
  toDate: string;
  programId: string | null;
  rewardId: string | null;
}

export interface ReportSummary {
  acceptedCount: number;
  recordedWorkloadCount: number;
  fulfilledCount: number;
  replacementFulfilledCount: number;
  backlogCount: number;
  ledgerEntryCount: number;
  debitPoints: number;
  reversalPoints: number;
  netPoints: number;
  workloadAssignmentKnownCount: number;
  workloadAssignmentUnknownCount: number;
  workloadByAction: Record<string, number>;
  backlogByStatus: Record<string, number>;
  backlogByAssignee: Record<string, number>;
  backlogByStatusAndAssignee: Record<string, Record<string, number>>;
}

export interface ReportSnapshot {
  token: string;
  asOf: string;
  expiresAt: string;
  filter: ResolvedReportFilter;
  summary: ReportSummary;
}

export type ReportSection = 'ACCEPTED' | 'WORKLOAD' | 'BACKLOG' | 'LEDGER';
export interface ReportPageInput extends PageInput { section: ReportSection }
export interface ReportRow {
  id: string;
  redemptionId: string;
  programId: string;
  rewardId: string;
  occurredAt: string | null;
  action: string | null;
  status: string | null;
  assigneeId: string | null;
  assignmentKnown: boolean;
  cycleId: string | null;
  pointsDelta: number | null;
}
