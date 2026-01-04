/**
 * Type definitions for NHSO Claim Validator
 */

export interface Rule {
  id: string;
  name: { th: string; en?: string };
  category: string;
  drugCodes?: string[];
  conditions: Condition[];
  indications?: Indication[];
  references?: Reference;
}

export interface Condition {
  id: string;
  type:
    | 'diagnosis'
    | 'specialist'
    | 'lab'
    | 'age'
    | 'sex'
    | 'duration'
    | 'prior_treatment'
    | 'custom';
  description: string;
  field?: string;
  operator?:
    | 'equals'
    | 'in'
    | 'startsWith'
    | 'contains'
    | 'gt'
    | 'lt'
    | 'gte'
    | 'lte'
    | 'regex';
  values?: string[];
  severity: 'error' | 'warning' | 'info';
  message: string;
  suggestion?: string;
}

export interface Indication {
  id: string;
  description: string;
  icd10: string[];
}

export interface Reference {
  source: string;
  url?: string;
  effectiveDate?: string;
}

export interface ValidationResult {
  status: 'error' | 'warning' | 'info' | 'pass';
  code: string;
  ruleId?: string;
  conditionId?: string;
  field?: string;
  message: string;
  suggestion?: string;
  line?: number;
}

export interface ClaimData {
  // Patient Info
  patient: {
    PID: string;
    HN: string;
    FNAME: string;
    LNAME: string;
    SEX: string;
    BIRTH: string;
    NATION?: string;
  };

  // Service Info
  service: {
    HOSPCODE: string;
    SEQ?: string;
    AN?: string;
    DATE_SERV?: string;
    DATETIME_ADMIT?: string;
    DATETIME_DISCH?: string;
    DISCHT?: string;
    DISCHS?: string;
    ADM_W?: number;
    PROVIDER_SPECIALTY?: string;
  };

  // Diagnoses
  diagnoses: Array<{
    DIAGCODE: string;
    DIAGTYPE: string;
    DRDX?: string;
  }>;

  // Procedures
  procedures: Array<{
    PROCEDCODE: string;
    SERVICEPRICE?: number;
  }>;

  // Drugs
  drugs: Array<{
    DIDSTD: string;
    AMOUNT: number;
    DRUGPRICE?: number;
    UNIT?: string;
  }>;

  // Charges
  charges: Array<{
    CHRGITEM: string;
    AMOUNT: number;
    PAID?: number;
  }>;

  // Refer
  refer?: {
    REFER_HOSPCODE: string;
    REFERTYPE: string;
    REFERDATE: string;
  };

  // Accident
  accident?: {
    AESSION: string;
    AESSION_CODE: string;
  };
}

export interface ValidationReport {
  timestamp: string;
  summary: {
    totalIssues: number;
    errors: number;
    warnings: number;
    status: 'PASS' | 'WARN' | 'FAIL';
  };
  errors: ValidationResult[];
  warnings: ValidationResult[];
}
