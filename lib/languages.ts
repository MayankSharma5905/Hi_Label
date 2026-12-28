export const LANGUAGES = [
  { code: "hi-IN", name: "Hindi", native: "हिन्दी", speaker: "sanchita_hi_assistant" },
  { code: "en-IN", name: "English", native: "English", speaker: "sanchita_en_companion" },
  { code: "bn-IN", name: "Bengali", native: "বাংলা", speaker: "roopa_bn_conversational" },
  { code: "gu-IN", name: "Gujarati", native: "ગુજરાતી", speaker: "pooja_gu_conversational" },
  { code: "kn-IN", name: "Kannada", native: "ಕನ್ನಡ", speaker: "chaitra_kn_conversation" },
  { code: "ml-IN", name: "Malayalam", native: "മലയാളം", speaker: "nimisha_ml_companion" },
  { code: "mr-IN", name: "Marathi", native: "मराठी", speaker: "ishita_mr_conversational" },
  { code: "od-IN", name: "Odia", native: "ଓଡ଼ିଆ", speaker: "rashmita_or_companion" },
  { code: "pa-IN", name: "Punjabi", native: "ਪੰਜਾਬੀ", speaker: "anand_pa_conversation" },
  { code: "ta-IN", name: "Tamil", native: "தமிழ்", speaker: "thenmozhi_ta_customer" },
  { code: "te-IN", name: "Telugu", native: "తెలుగు", speaker: "kavitha_te_conversation" },
] as const;

export type LanguageCode = (typeof LANGUAGES)[number]["code"];
export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [LanguageCode, ...LanguageCode[]];

export function getLanguage(code: LanguageCode) {
  return LANGUAGES.find((l) => l.code === code)!;
}
