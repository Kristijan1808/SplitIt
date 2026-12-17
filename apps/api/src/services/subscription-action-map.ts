export const SUBSCRIPTION_ACTION_NAMES = ["BILL_IMAGE_PARSE"] as const;
export type SubscriptionActionName = typeof SUBSCRIPTION_ACTION_NAMES[number];

export const SUBSCRIPTION_ACTIONS = {
  BILL_IMAGE_PARSE: {
    nameKey: "subscriptionActionBillImageParseName",
    descriptionKey: "subscriptionActionBillImageParseDescription",
  },
} satisfies Record<SubscriptionActionName, { nameKey: string; descriptionKey: string }>;

export function isSubscriptionAction(value: unknown): value is SubscriptionActionName {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(SUBSCRIPTION_ACTIONS, value);
}
