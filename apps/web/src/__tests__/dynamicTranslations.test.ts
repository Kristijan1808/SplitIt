import { describe, expect, it } from "vitest";
import { translateDynamicKey } from "../i18n";

describe("database translation keys", () => {
  it("looks up offer/action keys in the active language", () => {
    expect(translateDynamicKey("subscriptionActionBillImageParseName", "hr")).toBe("AI prepoznavanje računa");
    expect(translateDynamicKey("subscriptionActionBillImageParseName", "en")).toBe("AI receipt recognition");
  });

  it("falls back to the key until a translation is added", () => {
    expect(translateDynamicKey("futureOfferName", "hr")).toBe("futureOfferName");
  });
});
