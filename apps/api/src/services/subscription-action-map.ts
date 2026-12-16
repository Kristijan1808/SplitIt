export const SUBSCRIPTION_ACTIONS = {
  BILL_IMAGE_PARSE: {
    description: "AI receipt image scan and upload",
  },
} as const;

export type SubscriptionActionName = keyof typeof SUBSCRIPTION_ACTIONS;

export function isSubscriptionAction(value: unknown): value is SubscriptionActionName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SUBSCRIPTION_ACTIONS, value);
}
