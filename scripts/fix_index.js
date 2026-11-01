const fs = require('fs');
let content = fs.readFileSync('apps/mobile/src/app/(app)/(tabs)/index.tsx', 'utf8');

content = content.replace(/profile\?\.role === 'admin'[^<]+/, 'roleLabel || "Fidèle & Disciple"\r\n                  ');
content = content.replace(/fonts\.headingBold/g, 'fonts.headingExtraBold');

fs.writeFileSync('apps/mobile/src/app/(app)/(tabs)/index.tsx', content, 'utf8');
console.log('Fixed index.tsx cleanly!');
