/**
 * NHSO Claim Validator - Core Implementation
 *
 * ระบบตรวจสอบ 16 แฟ้ม สำหรับเบิก สปสช.
 * Based on: ประกาศ สปสช. และบัญชียาหลักแห่งชาติ 2567
 *
 * @author รพ.ขอนแก่น - กลุ่มงานสุขภาพดิจิทัล
 * @version 1.0.0
 */

import * as fs from 'fs';
import * as yaml from 'js-yaml';
import * as path from 'path';
import type {
  Rule,
  Condition,
  ValidationResult,
  ClaimData,
  ValidationReport,
} from './types';

// =============================================================================
// VALIDATOR CLASS
// =============================================================================

export class NhsoValidator {
  private rules: Map<string, Rule> = new Map();
  private cErrors: Map<string, any> = new Map();
  private structureRules: any = null;

  /**
   * โหลด rules จาก directory
   */
  async loadRules(rulesDir: string): Promise<void> {
    const categories = ['drug-j2', 'c-error', 'structure'];

    for (const category of categories) {
      const categoryDir = path.join(rulesDir, category);

      if (!fs.existsSync(categoryDir)) continue;

      const files = fs
        .readdirSync(categoryDir)
        .filter((f) => f.endsWith('.yaml') || f.endsWith('.yml'));

      for (const file of files) {
        const filePath = path.join(categoryDir, file);
        const content = fs.readFileSync(filePath, 'utf-8');
        const data = yaml.load(content) as any;

        if (category === 'drug-j2' && data.drugs) {
          // Index drug rules by drug codes
          for (const drug of data.drugs) {
            if (drug.drugCodes) {
              for (const code of drug.drugCodes) {
                this.rules.set(code, drug);
              }
            }
            this.rules.set(drug.id, drug);
          }
        } else if (category === 'c-error' && data.errors) {
          // Index C errors
          for (const error of data.errors) {
            this.cErrors.set(error.code, error);
          }
        } else if (category === 'structure') {
          this.structureRules = data;
        }
      }
    }

    console.log(`Loaded ${this.rules.size} drug rules`);
    console.log(`Loaded ${this.cErrors.size} C error codes`);
  }

  /**
   * โหลด rules จาก JSON file
   */
  loadRulesFromJson(jsonPath: string): void {
    const content = fs.readFileSync(jsonPath, 'utf-8');
    const data = JSON.parse(content);

    if (data.drugs) {
      for (const drug of data.drugs) {
        if (drug.drugCodes) {
          for (const code of drug.drugCodes) {
            this.rules.set(code, drug);
          }
        }
      }
    }
  }

  // ===========================================================================
  // MAIN VALIDATION
  // ===========================================================================

  /**
   * Validate claim data - Main entry point
   */
  validate(claim: ClaimData): ValidationResult[] {
    const results: ValidationResult[] = [];

    // Layer 1: Structure Validation
    results.push(...this.validateStructure(claim));

    // Layer 2: Cross-file Validation
    results.push(...this.validateCrossFile(claim));

    // Layer 3: Business Rules
    results.push(...this.validateBusinessRules(claim));

    // Layer 4: Drug-specific Rules (J2)
    results.push(...this.validateDrugs(claim));

    return results;
  }

  // ===========================================================================
  // LAYER 1: STRUCTURE VALIDATION
  // ===========================================================================

  private validateStructure(claim: ClaimData): ValidationResult[] {
    const results: ValidationResult[] = [];

    // Patient required fields
    if (!claim.patient.PID) {
      results.push(
        this.createError(
          'C104',
          'PID',
          'เลขบัตรประชาชนของผู้ป่วย ใช้ไม่ได้หรือไม่มี',
        ),
      );
    } else if (!this.validateCID(claim.patient.PID)) {
      results.push(
        this.createError(
          'C116',
          'PID',
          'เลขบัตรประชาชนของผู้ป่วย ผิดรูปแบบ',
          'ตรวจสอบเลขบัตรประชาชน 13 หลัก',
        ),
      );
    }

    if (!claim.patient.HN) {
      results.push(this.createError('C105', 'HN', 'HN ไม่มีหรือใช้ไม่ได้'));
    }

    if (!claim.patient.FNAME || !claim.patient.LNAME) {
      results.push(
        this.createError('C101', 'FNAME,LNAME', 'ไม่มีชื่อ-สกุลผู้ป่วย'),
      );
    }

    if (!claim.patient.SEX || !['1', '2'].includes(claim.patient.SEX)) {
      results.push(
        this.createError('C103', 'SEX', 'ข้อมูลเพศผู้ป่วยใช้ไม่ได้หรือไม่มี'),
      );
    }

    if (!claim.patient.BIRTH || !this.isValidDate(claim.patient.BIRTH)) {
      results.push(
        this.createError(
          'C102',
          'BIRTH',
          'ข้อมูลวันเกิดผู้ป่วยใช้ไม่ได้หรือไม่มี',
        ),
      );
    }

    // Service required fields
    if (!claim.service.HOSPCODE || claim.service.HOSPCODE.length !== 5) {
      results.push(
        this.createError(
          'C156',
          'HOSPCODE',
          'รหัสสถานพยาบาลที่รักษาไม่มีในฐานข้อมูลหน่วยบริการ',
        ),
      );
    }

    // IPD specific
    if (claim.service.AN) {
      if (!claim.service.DATETIME_ADMIT) {
        results.push(
          this.createError(
            'C107',
            'DATETIME_ADMIT',
            'วันที่รับไว้หรือวันที่จำหน่ายใช้ไม่ได้หรือไม่มี',
          ),
        );
      }
      if (!claim.service.DATETIME_DISCH) {
        results.push(
          this.createError('C108', 'DATETIME_DISCH', 'ไม่มีวันที่จำหน่าย'),
        );
      }
      if (
        !claim.service.DISCHT ||
        !['1', '2', '3', '4', '5', '8', '9'].includes(claim.service.DISCHT)
      ) {
        results.push(
          this.createError(
            'C111',
            'DISCHT',
            'ประเภทการจำหน่าย ใช้ไม่ได้/ไม่มี',
          ),
        );
      }
      if (
        !claim.service.DISCHS ||
        !['1', '2', '3', '4', '5', '6', '7', '8', '9'].includes(
          claim.service.DISCHS,
        )
      ) {
        results.push(
          this.createError(
            'C112',
            'DISCHS',
            'สถานภาพเมื่อจำหน่าย ใช้ไม่ได้/ไม่มี',
          ),
        );
      }
    }

    // Drug codes validation
    for (let i = 0; i < claim.drugs.length; i++) {
      const drug = claim.drugs[i];
      if (!drug.DIDSTD || drug.DIDSTD.length !== 24) {
        results.push(
          this.createError(
            'C187',
            'DIDSTD',
            `ข้อมูลนำเข้ารหัสยามีไม่ครบถ้วนตามเงื่อนไขที่กำหนด (24 หลัก) - รายการที่ ${i + 1}`,
          ),
        );
      }
      if (!drug.AMOUNT || drug.AMOUNT <= 0) {
        results.push(
          this.createError(
            'C303',
            'AMOUNT',
            `บันทึกรายการยา ไม่มีจำนวนที่ใช้หรือขอเบิก - รายการที่ ${i + 1}`,
          ),
        );
      }
    }

    return results;
  }

  // ===========================================================================
  // LAYER 2: CROSS-FILE VALIDATION
  // ===========================================================================

  private validateCrossFile(claim: ClaimData): ValidationResult[] {
    const results: ValidationResult[] = [];

    // Principal Diagnosis required
    const pdxCount = claim.diagnoses.filter((d) => d.DIAGTYPE === '1').length;

    if (pdxCount === 0) {
      results.push(
        this.createError('C201', 'DIAGTYPE', 'ไม่มีรหัสการวินิจฉัยโรคหลัก'),
      );
    } else if (pdxCount > 1) {
      results.push(
        this.createError(
          'C202',
          'DIAGTYPE',
          'มีรหัสการวินิจฉัยโรคหลักมากกว่า 1 รหัส',
        ),
      );
    }

    // Date validations
    if (claim.patient.BIRTH && claim.service.DATE_SERV) {
      if (
        new Date(this.parseDate(claim.service.DATE_SERV)) <
        new Date(this.parseDate(claim.patient.BIRTH))
      ) {
        results.push(
          this.createError('C120', 'DATE_SERV', 'วันที่รับไว้ก่อนวันเกิด'),
        );
      }
    }

    // IPD: Admit before discharge
    if (claim.service.DATETIME_ADMIT && claim.service.DATETIME_DISCH) {
      if (
        new Date(this.parseDateTime(claim.service.DATETIME_ADMIT)) >
        new Date(this.parseDateTime(claim.service.DATETIME_DISCH))
      ) {
        results.push(
          this.createError(
            'C121',
            'DATETIME_ADMIT',
            'วัน/เวลาที่รับไว้ในร.พ. หลังวันที่จำหน่าย',
          ),
        );
      }
    }

    // Diagnosis-Sex validation
    const pdx = claim.diagnoses.find((d) => d.DIAGTYPE === '1');
    if (pdx) {
      const maleOnlyCodes = [
        'C60',
        'C61',
        'C62',
        'C63',
        'N40',
        'N41',
        'N42',
        'N43',
        'N44',
        'N45',
        'N46',
        'N47',
        'N48',
        'N49',
        'N50',
      ];
      const femaleOnlyCodes = [
        'C51',
        'C52',
        'C53',
        'C54',
        'C55',
        'C56',
        'C57',
        'C58',
        'N70',
        'N71',
        'N72',
        'N73',
        'N74',
        'N75',
        'N76',
      ];

      const code3 = pdx.DIAGCODE.substring(0, 3);

      if (claim.patient.SEX === '2' && maleOnlyCodes.includes(code3)) {
        results.push(
          this.createError(
            'C204',
            'DIAGCODE',
            'รหัสการวินิจฉัยโรคหลัก ไม่สอดคล้องกับเพศ',
          ),
        );
      }
      if (
        claim.patient.SEX === '1' &&
        (femaleOnlyCodes.includes(code3) || code3 === 'O')
      ) {
        results.push(
          this.createError(
            'C204',
            'DIAGCODE',
            'รหัสการวินิจฉัยโรคหลัก ไม่สอดคล้องกับเพศ',
          ),
        );
      }
    }

    // Accident: External cause required
    if (claim.accident) {
      const hasExternalCause = claim.diagnoses.some((d) =>
        ['V', 'W', 'X', 'Y'].includes(d.DIAGCODE.charAt(0)),
      );

      if (!hasExternalCause) {
        results.push(
          this.createError(
            'C231',
            'DIAGCODE',
            'เป็นกรณีอุบัติเหตุแต่ไม่มีรหัส ICD ของสาเหตุ (V,W,X,Y)',
            'บันทึกรหัส External cause (V,W,X,Y)',
          ),
        );
      }
    }

    // Injury PDX needs external cause
    if (pdx) {
      const injuryCodes = ['S', 'T'];
      if (injuryCodes.includes(pdx.DIAGCODE.charAt(0))) {
        const hasExternalCause = claim.diagnoses.some((d) =>
          ['V', 'W', 'X', 'Y'].includes(d.DIAGCODE.charAt(0)),
        );

        if (!hasExternalCause) {
          results.push(
            this.createError(
              'C232',
              'DIAGCODE',
              'รหัสวินิจฉัยหลักเป็นการบาดเจ็บ แต่ไม่มีรหัส ICD ของสาเหตุ (V,W,X,Y)',
            ),
          );
        }
      }
    }

    // Total charge validation
    const totalCharge = claim.charges.reduce((sum, c) => sum + c.AMOUNT, 0);
    if (totalCharge <= 0) {
      results.push(
        this.createError(
          'C301',
          'TOTAL',
          'ไม่มีค่าใช้จ่ายในการรักษา หรือ ค่ารักษาพยาบาลเป็นลบ',
        ),
      );
    }

    return results;
  }

  // ===========================================================================
  // LAYER 3: BUSINESS RULES
  // ===========================================================================

  private validateBusinessRules(claim: ClaimData): ValidationResult[] {
    const results: ValidationResult[] = [];

    // IPD: Invalid PDX for inpatient
    if (claim.service.AN) {
      const pdx = claim.diagnoses.find((d) => d.DIAGTYPE === '1');
      if (pdx) {
        const invalidIPDCodes = ['Z13', 'Z763'];
        const code3 = pdx.DIAGCODE.substring(0, 3);
        const code4 = pdx.DIAGCODE.substring(0, 4);

        if (
          invalidIPDCodes.includes(code3) ||
          invalidIPDCodes.includes(code4)
        ) {
          results.push(
            this.createError(
              'C206',
              'DIAGCODE',
              'รหัสการวินิจฉัยโรคหลักไม่เหมาะกับการเป็นผู้ป่วยใน',
              'ตรวจสอบรหัสโรค Z13, Z76.3 ไม่ควรเป็น PDX สำหรับ IPD',
            ),
          );
        }

        // V,W,X,Y as PDX for IPD
        if (['V', 'W', 'X', 'Y'].includes(pdx.DIAGCODE.charAt(0))) {
          results.push(
            this.createError(
              'C206',
              'DIAGCODE',
              'รหัส V,W,X,Y ไม่ควรเป็นรหัสโรคหลักสำหรับผู้ป่วยใน',
            ),
          );
        }
      }

      // Newborn weight validation
      const age = this.calculateAge(
        claim.patient.BIRTH,
        claim.service.DATETIME_ADMIT || '',
      );
      if (age < 28) {
        // days
        if (claim.service.ADM_W) {
          if (claim.service.ADM_W < 500 || claim.service.ADM_W > 6000) {
            results.push(
              this.createError(
                'C153',
                'ADM_W',
                'เด็กแรกเกิด นน.น้อยกว่า 0.5 กก. หรือ มากกว่า 6 กก.',
              ),
            );
          }
        } else {
          results.push(
            this.createError(
              'C114',
              'ADM_W',
              'น้ำหนักตัวแรกรับ ใช้ไม่ได้หรือไม่มี(กลุ่มเด็กแรกเกิด)',
            ),
          );
        }
      }
    }

    // Discharge status consistency
    if (claim.service.DISCHT && claim.service.DISCHS) {
      if (claim.service.DISCHT === '2' && claim.service.DISCHS !== '9') {
        results.push(
          this.createError(
            'C113',
            'DISCHT,DISCHS',
            'ประเภทการจำหน่าย และสถานภาพเมื่อจำหน่าย ไม่สอดคล้องกัน',
            'กรณีจำหน่ายประเภท 2 (เสียชีวิต) สถานภาพต้องเป็น 9',
          ),
        );
      }
    }

    return results;
  }

  // ===========================================================================
  // LAYER 4: DRUG VALIDATION (J2)
  // ===========================================================================

  private validateDrugs(claim: ClaimData): ValidationResult[] {
    const results: ValidationResult[] = [];

    for (const drug of claim.drugs) {
      const rule = this.rules.get(drug.DIDSTD);

      if (!rule) continue; // No special rules for this drug

      // Check each condition
      for (const condition of rule.conditions || []) {
        const passed = this.checkCondition(condition, claim);

        if (!passed) {
          results.push({
            status: condition.severity,
            code: `${rule.id}-${condition.id}`,
            ruleId: rule.id,
            conditionId: condition.id,
            message: condition.message,
            suggestion: condition.suggestion,
          });
        }
      }
    }

    return results;
  }

  private checkCondition(condition: Condition, claim: ClaimData): boolean {
    switch (condition.type) {
      case 'diagnosis':
        return this.checkDiagnosisCondition(condition, claim);

      case 'specialist':
        return this.checkSpecialistCondition(condition, claim);

      case 'age':
        return this.checkAgeCondition(condition, claim);

      case 'sex':
        return this.checkSexCondition(condition, claim);

      default:
        return true; // Unknown condition types pass by default (warning only)
    }
  }

  private checkDiagnosisCondition(
    condition: Condition,
    claim: ClaimData,
  ): boolean {
    if (!condition.values || condition.values.length === 0) return true;

    return claim.diagnoses.some((d) => {
      const code = d.DIAGCODE.replace('.', '');

      switch (condition.operator) {
        case 'equals':
          return condition.values!.includes(code);
        case 'in':
          return condition.values!.includes(code);
        case 'startsWith':
          return condition.values!.some((v) => code.startsWith(v));
        case 'contains':
          return condition.values!.some((v) => code.includes(v));
        default:
          return condition.values!.includes(code);
      }
    });
  }

  private checkSpecialistCondition(
    condition: Condition,
    claim: ClaimData,
  ): boolean {
    if (!condition.values || !claim.service.PROVIDER_SPECIALTY) return true;
    return condition.values.includes(claim.service.PROVIDER_SPECIALTY);
  }

  private checkAgeCondition(condition: Condition, claim: ClaimData): boolean {
    // Implement age checking logic
    return true;
  }

  private checkSexCondition(condition: Condition, claim: ClaimData): boolean {
    if (!condition.values) return true;
    return condition.values.includes(claim.patient.SEX);
  }

  // ===========================================================================
  // HELPER METHODS
  // ===========================================================================

  private createError(
    code: string,
    field: string,
    message: string,
    suggestion?: string,
  ): ValidationResult {
    return {
      status: 'error',
      code,
      field,
      message,
      suggestion,
    };
  }

  private createWarning(
    code: string,
    field: string,
    message: string,
    suggestion?: string,
  ): ValidationResult {
    return {
      status: 'warning',
      code,
      field,
      message,
      suggestion,
    };
  }

  /**
   * Validate Thai CID checksum
   */
  validateCID(cid: string): boolean {
    if (!cid || cid.length !== 13 || !/^\d+$/.test(cid)) return false;

    let sum = 0;
    for (let i = 0; i < 12; i++) {
      sum += parseInt(cid[i]) * (13 - i);
    }
    const checkDigit = (11 - (sum % 11)) % 10;
    return checkDigit === parseInt(cid[12]);
  }

  private isValidDate(dateStr: string): boolean {
    if (!dateStr || dateStr.length !== 8) return false;
    const year = parseInt(dateStr.substring(0, 4));
    const month = parseInt(dateStr.substring(4, 6));
    const day = parseInt(dateStr.substring(6, 8));

    if (month < 1 || month > 12) return false;
    if (day < 1 || day > 31) return false;
    if (year < 1900 || year > 2100) return false;

    return true;
  }

  private parseDate(dateStr: string): string {
    // YYYYMMDD -> YYYY-MM-DD
    return `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`;
  }

  private parseDateTime(datetimeStr: string): string {
    // YYYYMMDDHHMM -> YYYY-MM-DDTHH:MM
    return `${datetimeStr.substring(0, 4)}-${datetimeStr.substring(4, 6)}-${datetimeStr.substring(6, 8)}T${datetimeStr.substring(8, 10)}:${datetimeStr.substring(10, 12)}`;
  }

  private calculateAge(birthDate: string, serviceDate: string): number {
    const birth = new Date(this.parseDate(birthDate));
    const service = new Date(
      this.parseDateTime(serviceDate) || this.parseDate(serviceDate),
    );
    const diffTime = Math.abs(service.getTime() - birth.getTime());
    return Math.floor(diffTime / (1000 * 60 * 60 * 24)); // Return days for newborn check
  }

  // ===========================================================================
  // EXPORT METHODS
  // ===========================================================================

  /**
   * Generate validation report
   */
  generateReport(results: ValidationResult[]): ValidationReport {
    const errors = results.filter((r) => r.status === 'error');
    const warnings = results.filter((r) => r.status === 'warning');

    return {
      timestamp: new Date().toISOString(),
      summary: {
        totalIssues: results.length,
        errors: errors.length,
        warnings: warnings.length,
        status:
          errors.length > 0 ? 'FAIL' : warnings.length > 0 ? 'WARN' : 'PASS',
      },
      errors,
      warnings,
    };
  }
}

// =============================================================================
// EXPORT
// =============================================================================

export default NhsoValidator;
