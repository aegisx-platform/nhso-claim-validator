#!/usr/bin/env node
/**
 * Validate YAML - Check YAML syntax
 *
 * Validates all YAML files for syntax errors
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { glob } from 'glob';

interface ValidationResult {
  file: string;
  valid: boolean;
  error?: string;
}

async function validateYaml() {
  console.log('🔍 Validating YAML files...\n');

  const rulesDir = path.join(__dirname, '../rules');
  const categories = ['structure', 'c-error', 'drug-j2'];

  const results: ValidationResult[] = [];
  let totalFiles = 0;
  let validFiles = 0;
  let invalidFiles = 0;

  for (const category of categories) {
    console.log(`📁 Checking ${category}/`);

    const files = await glob('**/*.{yaml,yml}', {
      cwd: path.join(rulesDir, category),
    });

    for (const file of files) {
      totalFiles++;
      const filePath = path.join(rulesDir, category, file);

      try {
        const content = fs.readFileSync(filePath, 'utf-8');
        yaml.load(content);

        results.push({
          file: `${category}/${file}`,
          valid: true,
        });
        validFiles++;
        console.log(`  ✓ ${file}`);
      } catch (error) {
        results.push({
          file: `${category}/${file}`,
          valid: false,
          error: error instanceof Error ? error.message : String(error),
        });
        invalidFiles++;
        console.error(`  ✗ ${file}`);
        console.error(
          `    Error: ${error instanceof Error ? error.message : error}`,
        );
      }
    }
  }

  console.log('\n' + '='.repeat(60));
  console.log(`📊 Validation Summary:`);
  console.log(`   Total Files:   ${totalFiles}`);
  console.log(`   Valid:         ${validFiles} ✓`);
  console.log(`   Invalid:       ${invalidFiles} ✗`);
  console.log('='.repeat(60));

  if (invalidFiles > 0) {
    console.error('\n❌ Validation failed! Fix errors above.');
    process.exit(1);
  } else {
    console.log('\n✅ All YAML files are valid!');
  }
}

// Run validation
validateYaml().catch((error) => {
  console.error('❌ Validation failed:', error);
  process.exit(1);
});
