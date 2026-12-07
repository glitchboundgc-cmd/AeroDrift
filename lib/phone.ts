export const countryAreaCodes: Record<string, { code: string; format: string; example: string }> = {
  UG: { code: "+256", format: "XXX-XXXXXX", example: "+256701234567" },
  US: { code: "+1", format: "XXX-XXX-XXXX", example: "+12025551234" },
  GB: { code: "+44", format: "XXXX XXXXXX", example: "+442071838750" },
  KE: { code: "+254", format: "XXX-XXXXXX", example: "+254712345678" },
  NG: { code: "+234", format: "XXX-XXXXXX", example: "+2348012345678" },
  ZA: { code: "+27", format: "XX-XXXX-XXXX", example: "+27219724600" },
  IN: { code: "+91", format: "XXXXX-XXXXX", example: "+919876543210" },
  CN: { code: "+86", format: "XXX-XXXX-XXXX", example: "+8613912345678" },
};

export function getAreaCode(countryCode: string) {
  return (countryAreaCodes[countryCode] || countryAreaCodes.US).code;
}

export function validatePhoneNumber(phone: string, countryCode: string): { valid: boolean; message: string } {
  const trimmed = phone.trim();
  if (!trimmed) return { valid: false, message: "Phone number is required." };

  const areaInfo = countryAreaCodes[countryCode] || countryAreaCodes.US;
  const digitsOnly = trimmed.replace(/\D/g, "");

  if (digitsOnly.length < 10 || digitsOnly.length > 15) {
    return { valid: false, message: `Phone number must be between 10 and 15 digits. Format: ${areaInfo.example}` };
  }
  if (!trimmed.includes("+")) {
    return { valid: false, message: `Please include country code. Example: ${areaInfo.example}` };
  }

  return { valid: true, message: "" };
}
