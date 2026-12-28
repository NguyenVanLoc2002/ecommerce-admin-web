import type { AssignableAdminUserRole } from './user.types';

export type OverrideMode = 'INHERIT' | 'ALLOW' | 'DENY';

export const overrideLabels: Record<OverrideMode, string> = {
  INHERIT: 'Theo vai trò',
  ALLOW: 'Cho phép',
  DENY: 'Từ chối',
};

export const GLOBAL_SCOPE = { type: 'GLOBAL', key: '' } as const;

export interface PermissionDecision {
  code: string;
  allowed: boolean;
  source: 'INACTIVE' | 'OUTSIDE_SCOPE' | 'ROLE_LIMIT' | 'DENY' | 'ALLOW' | 'ROLE' | 'DEFAULT_DENY';
  inheritedFrom: string[];
  override: Exclude<OverrideMode, 'INHERIT'> | null;
  reviewRequired: boolean;
}

export interface StaffPermissions {
  userId: string;
  active: boolean;
  roles: string[];
  scope: typeof GLOBAL_SCOPE;
  version: string;
  permissions: PermissionDecision[];
}

export interface StaffRolePreview {
  version: string;
  changes: { before: PermissionDecision; after: PermissionDecision }[];
  reviewRequired: string[];
}

export interface StaffOverridePreview {
  version: string;
  before: PermissionDecision;
  after: PermissionDecision;
}

export interface StaffRoleChange {
  roles: AssignableAdminUserRole[];
  reason: string;
  permissionVersion: string;
}

export interface StaffOverrideDraft {
  code: string;
  mode: OverrideMode;
  version: string;
}

export interface StaffOverrideChange extends StaffOverrideDraft {
  reason: string;
}
