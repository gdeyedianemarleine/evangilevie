const fs = require('fs');
const path = require('path');

function makePoliciesIdempotent(filePath) {
  let content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split('\n');
  const newLines = [];
  let modifiedCount = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const match = line.match(/^\s*CREATE\s+POLICY\s+["']?([a-zA-Z0-9_-]+)["']?\s+ON\s+([a-zA-Z0-9_.]+)/i);
    if (match) {
      const policyName = match[1];
      const tableName = match[2];

      // Check if previous non-empty line already had DROP POLICY IF EXISTS
      let prevIdx = newLines.length - 1;
      while (prevIdx >= 0 && newLines[prevIdx].trim() === '') {
        prevIdx--;
      }
      const prevLine = prevIdx >= 0 ? newLines[prevIdx].trim() : '';

      if (!prevLine.toLowerCase().includes(`drop policy if exists "${policyName.toLowerCase()}" on ${tableName.toLowerCase()}`) &&
          !prevLine.toLowerCase().includes(`drop policy if exists "${policyName.toLowerCase()}"`) &&
          !prevLine.toLowerCase().includes(`drop policy if exists ${policyName.toLowerCase()} on ${tableName.toLowerCase()}`)) {
        const expectedDrop = `DROP POLICY IF EXISTS "${policyName}" ON ${tableName};`;
        newLines.push(expectedDrop);
        modifiedCount++;
      }
    }
    newLines.push(line);
  }

  if (modifiedCount > 0) {
    const result = newLines.join('\n');
    fs.writeFileSync(filePath, result, 'utf8');
    console.log(`✔ ${path.basename(filePath)} : ${modifiedCount} DROP POLICY IF EXISTS ajoutés.`);
  }
}

// 1. Fichiers clés
const mainFiles = [
  path.resolve(__dirname, 'activation_serveur.sql'),
  path.resolve(__dirname, 'setup_complete_database.sql'),
];
mainFiles.forEach(f => {
  if (fs.existsSync(f)) makePoliciesIdempotent(f);
});

// 2. Toutes les migrations
const migDir = path.resolve(__dirname, 'migrations');
if (fs.existsSync(migDir)) {
  fs.readdirSync(migDir).filter(f => f.endsWith('.sql')).forEach(f => {
    makePoliciesIdempotent(path.join(migDir, f));
  });
}

// 3. Régénérer setup_complete_database.sql
console.log('Régénération de setup_complete_database.sql...');
const header = `-- ====================================================================
-- ÉVANGILE CONNECT — SCRIPT COMPLET DE CRÉATION DE LA BASE (MIGRATIONS 001 à 015)
-- Fichier GÉNÉRÉ : concaténation ordonnée de supabase/migrations/*.sql
-- ====================================================================

`;
const migFiles = fs.readdirSync(migDir).filter(f => f.endsWith('.sql')).sort();
let allSql = header;
for (const mf of migFiles) {
  allSql += `\n-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>\n`;
  allSql += `-- MIGRATION : ${mf}\n`;
  allSql += `-- >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>\n\n`;
  allSql += fs.readFileSync(path.join(migDir, mf), 'utf8');
  allSql += '\n';
}
allSql += `\n\nNOTIFY pgrst, 'reload schema';\n`;
fs.writeFileSync(path.resolve(__dirname, 'setup_complete_database.sql'), allSql, 'utf8');
console.log('✔ setup_complete_database.sql synchronisé.');
