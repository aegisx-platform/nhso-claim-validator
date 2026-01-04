#!/usr/bin/env node
/**
 * Validate Schema - Validate YAML against JSON Schema
 *
 * Uses Ajv to validate YAML structure against defined schemas
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import Ajv from 'ajv';
import { glob } from 'glob';

// JSON Schema for Drug J2 Rules
const drugJ2Schema = {
  type: 'object',
  required: ['id', 'version', 'category', 'name', 'drugs'],
  properties: {
    id: { type: 'string' },
    version: { type: 'number' },
    category: { type: 'string' },
    status: { type: 'string', enum: ['draft', 'verified', 'published'] },
    name: {
      type: 'object',
      required: ['th'],
      properties: {
        th: { type: 'string' },
        en: { type: 'string' },
      },
    },
    drugs: {
      type: 'array',
      items: {
        type: 'object',
        required: ['id', 'name', 'conditions'],
        properties: {
          id: { type: 'string' },
          name: {
            type: 'object',
            required: ['th'],
            properties: {
              th: { type: 'string' },
              en: { type: 'string' },
            },
          },
          genericName: { type: 'string' },
          drugCodes: {
            type: 'array',
            items: { type: 'string' },
          },
          conditions: {
            type: 'array',
            items: {
              type: 'object',
              required: ['id', 'type', 'description', 'severity', 'message'],
              properties: {
                id: { type: 'string' },
                type: {
                  type: 'string',
                  enum: [
                    'diagnosis',
                    'specialist',
                    'lab',
                    'age',
                    'sex',
                    'duration',
                    'prior_treatment',
                    'custom',
                  ],
                },
                description: { type: 'string' },
                field: { type: 'string' },
                operator: {
                  type: 'string',
                  enum: [
                    'equals',
                    'in',
                    'startsWith',
                    'contains',
                    'gt',
                    'lt',
                    'gte',
                    'lte',
                    'regex',
                  ],
                },
                values: {
                  type: 'array',
                  items: { type: 'string' },
                },
                severity: {
                  type: 'string',
                  enum: ['error', 'warning', 'info'],
                },
                message: { type: 'string' },
                suggestion: { type: 'string' },
              },
            },
          },
        },
      },
    },
  },
};

// JSON Schema for C Error Codes
const cErrorSchema = {
  type: 'object',
  required: ['id', 'version', 'category', 'errors'],
  properties: {
    id: { type: 'string' },
    version: { type: 'number' },
    category: { type: 'string' },
    errors: {
      type: 'array',
      items: {
        type: 'object',
        required: [
          'code',
          'description',
          'field',
          'validation',
          'solution',
          'severity',
        ],
        properties: {
          code: { type: 'string', pattern: '^C[0-9]{3}$' },
          description: { type: 'string' },
          field: {
            oneOf: [
              { type: 'string' },
              { type: 'array', items: { type: 'string' } },
            ],
          },
          validation: { type: 'string' },
          solution: { type: 'string' },
          severity: {
            type: 'string',
            enum: ['error', 'warning', 'info'],
          },
          patientType: {
            type: 'string',
            enum: ['OPD', 'IPD', 'ALL'],
          },
        },
      },
    },
  },
};

interface ValidationResult {
  file: string;
  valid: boolean;
  errors?: string[];
}

async function validateSchema() {
  console.log('🔍 Validating YAML schemas...\n');

  const ajv = new Ajv({ allErrors: true });
  const rulesDir = path.join(__dirname, '../rules');

  const results: ValidationResult[] = [];
  let totalFiles = 0;
  let validFiles = 0;
  let invalidFiles = 0;

  // Validate Drug J2 files
  console.log('📁 Validating Drug J2 schemas...');
  const drugJ2Files = await glob('**/*.{yaml,yml}', {
    cwd: path.join(rulesDir, 'drug-j2'),
  });

  for (const file of drugJ2Files) {
    totalFiles++;
    const filePath = path.join(rulesDir, 'drug-j2', file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = yaml.load(content);

    const validate = ajv.compile(drugJ2Schema);
    const valid = validate(data);

    if (valid) {
      results.push({ file: `drug-j2/${file}`, valid: true });
      validFiles++;
      console.log(`  ✓ ${file}`);
    } else {
      const errors =
        validate.errors?.map((e) => `${e.instancePath} ${e.message}`) || [];
      results.push({
        file: `drug-j2/${file}`,
        valid: false,
        errors,
      });
      invalidFiles++;
      console.error(`  ✗ ${file}`);
      errors.forEach((err) => console.error(`    - ${err}`));
    }
  }

  // Validate C Error files
  console.log('\n📁 Validating C Error schemas...');
  const cErrorFiles = await glob('**/*.{yaml,yml}', {
    cwd: path.join(rulesDir, 'c-error'),
  });

  for (const file of cErrorFiles) {
    totalFiles++;
    const filePath = path.join(rulesDir, 'c-error', file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = yaml.load(content);

    const validate = ajv.compile(cErrorSchema);
    const valid = validate(data);

    if (valid) {
      results.push({ file: `c-error/${file}`, valid: true });
      validFiles++;
      console.log(`  ✓ ${file}`);
    } else {
      const errors =
        validate.errors?.map((e) => `${e.instancePath} ${e.message}`) || [];
      results.push({
        file: `c-error/${file}`,
        valid: false,
        errors,
      });
      invalidFiles++;
      console.error(`  ✗ ${file}`);
      errors.forEach((err) => console.error(`    - ${err}`));
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log(`📊 Schema Validation Summary:`);
  console.log(`   Total Files:   ${totalFiles}`);
  console.log(`   Valid:         ${validFiles} ✓`);
  console.log(`   Invalid:       ${invalidFiles} ✗`);
  console.log('='.repeat(60));

  if (invalidFiles > 0) {
    console.error('\n❌ Schema validation failed! Fix errors above.');
    process.exit(1);
  } else {
    console.log('\n✅ All schemas are valid!');
  }
}

// Run validation
validateSchema().catch((error) => {
  console.error('❌ Schema validation failed:', error);
  process.exit(1);
});
