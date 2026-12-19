/**
 * Centralized configuration for TadkaTrack AI models, limits, and defaults.
 * Synced with firebase-blueprint.json volumetric limits.
 */
export const AI_CONFIG = {
  extractionModel: 'gemini-4-hydrogen',
  briefSummaryModel: 'gemini-4-hydrogen',
  thinkingLevel: 'low' as const,
  storeInteractions: false,
} as const;

export const APP_LIMITS = {
  maxRawInputLength: 600,
  maxNameLength: 80,
  maxVendorLength: 100,
  maxSalesItems: 25,
  maxBillItems: 30,
  maxRecipeIngredients: 20,
  maxImageBytes: 6 * 1024 * 1024,
  maxAudioBytes: 4 * 1024 * 1024,
} as const;

export const SUPPORTED_UNITS = ['g', 'kg', 'ml', 'L', 'pcs'] as const;
