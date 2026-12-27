import { AdminLayout } from '@/shared/components/layout/AdminLayout';
import { LoyaltyProgramsPage as Programs } from './pages/LoyaltyProgramsPage';
import { LoyaltyRewardsPage as Rewards } from './pages/LoyaltyRewardsPage';
import { LoyaltyRewardFormPage as RewardForm } from './pages/LoyaltyRewardFormPage';
import { LoyaltyRedemptionsPage as Redemptions } from './pages/LoyaltyRedemptionsPage';
import { LoyaltyOperationsReportPage as OperationsReport } from './pages/LoyaltyOperationsReportPage';
import { LoyaltyRedemptionPage as Redemption } from './pages/LoyaltyRedemptionPage';

export function LoyaltyProgramsPage() { return <AdminLayout><Programs /></AdminLayout>; }
export function LoyaltyRewardsPage() { return <AdminLayout><Rewards /></AdminLayout>; }
export function LoyaltyRewardFormPage() { return <AdminLayout><RewardForm /></AdminLayout>; }
export function LoyaltyRedemptionsPage() { return <AdminLayout><Redemptions /></AdminLayout>; }
export function LoyaltyRedemptionPage() { return <AdminLayout><Redemption /></AdminLayout>; }

export function LoyaltyOperationsReportPage() { return <AdminLayout><OperationsReport /></AdminLayout>; }
