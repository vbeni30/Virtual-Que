export function isTurnVenue(businessType: string | undefined) {
  return businessType === "clinic" || businessType === "bank";
}