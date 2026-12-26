import type { SubscriptionTier } from "../types/budget";

export interface TierLimits {
  maxWallets: number;
  maxActiveInstallments: number;
  maxProjectionMonths: number;
  canExportCSV: boolean;
}

export const FREE_TIER_LIMITS: TierLimits = {
  maxWallets: 2,
  maxActiveInstallments: 3,
  maxProjectionMonths: 3,
  canExportCSV: false,
};

export const PRO_TIER_LIMITS: TierLimits = {
  maxWallets: Number.POSITIVE_INFINITY,
  maxActiveInstallments: Number.POSITIVE_INFINITY,
  maxProjectionMonths: 12,
  canExportCSV: true,
};

export function getTierLimits(tier: SubscriptionTier): TierLimits {
  return tier === "pro" ? PRO_TIER_LIMITS : FREE_TIER_LIMITS;
}

export function canAddWallet(
  tier: SubscriptionTier,
  currentActiveWalletCount: number
): boolean {
  return currentActiveWalletCount < getTierLimits(tier).maxWallets;
}

export function canAddInstallment(
  tier: SubscriptionTier,
  currentActiveInstallmentCount: number
): boolean {
  return (
    currentActiveInstallmentCount < getTierLimits(tier).maxActiveInstallments
  );
}

export function getMaxProjectionMonths(tier: SubscriptionTier): number {
  return getTierLimits(tier).maxProjectionMonths;
}

export function canExportCSV(tier: SubscriptionTier): boolean {
  return getTierLimits(tier).canExportCSV;
}
