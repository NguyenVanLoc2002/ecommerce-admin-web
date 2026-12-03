export const membershipTierLabels = {
  BRONZE: 'Đồng',
  SILVER: 'Bạc',
  GOLD: 'Vàng',
  DIAMOND: 'Kim cương',
} as const;

type MembershipTier = keyof typeof membershipTierLabels;

export interface MembershipProgress {
  availablePoints: number;
  qualifyingPoints: number;
  tier: MembershipTier;
  nextTier: MembershipTier | null;
  pointsToNextTier: number;
  progressPercent: number;
}
