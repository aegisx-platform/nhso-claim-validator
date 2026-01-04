/**
 * @aegisx/claim-validator
 *
 * NHSO 16 Files Claim Validation Rules for Thai Healthcare
 *
 * @packageDocumentation
 */

// Export validator class
export { default as NhsoValidator } from './lib/validator';

// Export types
export type {
  Rule,
  Condition,
  Indication,
  Reference,
  ValidationResult,
  ClaimData,
  ValidationReport,
} from './lib/types';
