#!/usr/bin/env node
/**
 * Build Rules - Compile YAML to JSON
 *
 * Compiles all YAML rules into a single JSON file for distribution
 */

import * as fs from 'fs';
import * as path from 'path';
import * as yaml from 'js-yaml';
import { glob } from 'glob';

interface CompiledRules {
  version: string;
  buildDate: string;
  files: {
    structure: any[];
    cErrors: any[];
    drugJ2: any[];
  };
  stats: {
    totalFiles: number;
    totalRules: number;
    totalDrugs: number;
    totalCErrors: number;
  };
}

async function buildRules() {
  console.log('🔨 Building NHSO Claim Rules...\n');

  const rulesDir = path.join(__dirname, '../rules');
  const distDir = path.join(__dirname, '../dist');

  // Ensure dist directory exists
  if (!fs.existsSync(distDir)) {
    fs.mkdirSync(distDir, { recursive: true });
  }

  const compiled: CompiledRules = {
    version: '1.0.0',
    buildDate: new Date().toISOString(),
    files: {
      structure: [],
      cErrors: [],
      drugJ2: [],
    },
    stats: {
      totalFiles: 0,
      totalRules: 0,
      totalDrugs: 0,
      totalCErrors: 0,
    },
  };

  // Load structure rules
  console.log('📁 Loading structure validation rules...');
  const structureFiles = await glob('**/*.{yaml,yml}', {
    cwd: path.join(rulesDir, 'structure'),
  });

  for (const file of structureFiles) {
    const filePath = path.join(rulesDir, 'structure', file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = yaml.load(content);
    compiled.files.structure.push(data);
    compiled.stats.totalFiles++;
    console.log(`  ✓ ${file}`);
  }

  // Load C Error codes
  console.log('\n📁 Loading C Error codes...');
  const cErrorFiles = await glob('**/*.{yaml,yml}', {
    cwd: path.join(rulesDir, 'c-error'),
  });

  for (const file of cErrorFiles) {
    const filePath = path.join(rulesDir, 'c-error', file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = yaml.load(content) as any;
    compiled.files.cErrors.push(data);
    if (data.errors) {
      compiled.stats.totalCErrors += data.errors.length;
    }
    compiled.stats.totalFiles++;
    console.log(`  ✓ ${file} (${data.errors?.length || 0} errors)`);
  }

  // Load Drug J2 rules
  console.log('\n📁 Loading Drug J2 rules...');
  const drugJ2Files = await glob('**/*.{yaml,yml}', {
    cwd: path.join(rulesDir, 'drug-j2'),
  });

  for (const file of drugJ2Files) {
    const filePath = path.join(rulesDir, 'drug-j2', file);
    const content = fs.readFileSync(filePath, 'utf-8');
    const data = yaml.load(content) as any;
    compiled.files.drugJ2.push(data);
    if (data.drugs) {
      compiled.stats.totalDrugs += data.drugs.length;
      compiled.stats.totalRules += data.drugs.length;
    }
    compiled.stats.totalFiles++;
    console.log(`  ✓ ${file} (${data.drugs?.length || 0} drugs)`);
  }

  // Write compiled JSON
  const outputPath = path.join(distDir, 'all-rules.json');
  const outputMinPath = path.join(distDir, 'all-rules.min.json');

  fs.writeFileSync(outputPath, JSON.stringify(compiled, null, 2), 'utf-8');
  fs.writeFileSync(outputMinPath, JSON.stringify(compiled), 'utf-8');

  console.log('\n✅ Build completed!');
  console.log(`\n📊 Statistics:`);
  console.log(`   Total Files:   ${compiled.stats.totalFiles}`);
  console.log(`   Total Rules:   ${compiled.stats.totalRules}`);
  console.log(`   Drug J2:       ${compiled.stats.totalDrugs}`);
  console.log(`   C Errors:      ${compiled.stats.totalCErrors}`);
  console.log(`\n📦 Output:`);
  console.log(`   ${outputPath}`);
  console.log(`   ${outputMinPath}`);

  const sizeNormal = (fs.statSync(outputPath).size / 1024).toFixed(2);
  const sizeMin = (fs.statSync(outputMinPath).size / 1024).toFixed(2);
  console.log(`\n💾 Size:`);
  console.log(`   Normal: ${sizeNormal} KB`);
  console.log(`   Minified: ${sizeMin} KB`);
}

// Run build
buildRules().catch((error) => {
  console.error('❌ Build failed:', error);
  process.exit(1);
});
