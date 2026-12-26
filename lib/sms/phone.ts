/** Ethiopian mobile: +2519XXXXXXXX or +2517XXXXXXXX (12 digits after +251). */
const ETHIOPIAN_MOBILE = /^\+251[79]\d{8}$/;

export function normalizeEthiopianPhone(raw: string): string | null {
  let digits = raw.replace(/\s+/g, "").replace(/-/g, "");

  if (digits.startsWith("+251")) {
    digits = digits.slice(1);
  } else if (digits.startsWith("251")) {
    digits = digits;
  } else if (digits.startsWith("0") && digits.length === 10) {
    digits = `251${digits.slice(1)}`;
  } else if (digits.length === 9 && (digits.startsWith("9") || digits.startsWith("7"))) {
    digits = `251${digits}`;
  }

  const normalized = `+${digits}`;
  if (!ETHIOPIAN_MOBILE.test(normalized)) return null;
  return normalized;
}

export function isEthiopianMobile(phone: string) {
  return ETHIOPIAN_MOBILE.test(phone);
}