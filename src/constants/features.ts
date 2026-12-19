/** UI rollout flag only. The backend still enforces permissions and pilot eligibility. */
export const isLoyaltyPilotEnabled = () => import.meta.env.VITE_ENABLE_LOYALTY_PILOT === 'true';
