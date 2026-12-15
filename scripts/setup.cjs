const fs=require('node:fs'),p=require('../package.json')
p.name='geoschema-explorer';p.private=true;p.type='module';p.scripts={dev:'vite',typecheck:'tsc --noEmit',test:'vitest run tests/unit',lint:'eslint src tests/unit scripts/*.ts',build:'tsc --noEmit && vite build && node scripts/offline.js',preview:'vite preview',fixtures:'node scripts/generate-fixtures.ts'}
fs.writeFileSync('package.json',JSON.stringify(p,null,2))
