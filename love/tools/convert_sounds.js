// Lifts the browser game's sound recipes (sfx.js) into data/sounds.lua.
// Run from the repo root:  node love/tools/convert_sounds.js
const fs = require('fs'), path = require('path');
const root = path.resolve(__dirname, '../..');
const src = fs.readFileSync(path.join(root, 'sfx.js'), 'utf8');
const { L } = new Function(src.slice(0, src.indexOf('const SFX = (')) + ';return {L:SFX_LIBRARY};')();
const lua = v => typeof v === 'object'
  ? '{' + (Array.isArray(v) ? v.map(lua) : Object.entries(v).map(([k, x]) => k + '=' + lua(x))).join(',') + '}'
  : JSON.stringify(v);
let out = '-- Sound recipes, converted from sfx.js by tools/convert_sounds.js: oscillators and noise, no samples.\nreturn {\n';
for (const [k, d] of Object.entries(L)) {
  const { voices, ...rest } = d;
  out += `  ${k} = {${Object.entries(rest).map(([a, b]) => a + '=' + lua(b)).join(',')}, voices = {\n`;
  for (const v of voices) out += '    ' + lua(v) + ',\n';
  out += '  }},\n';
}
fs.writeFileSync(path.resolve(__dirname, '../data/sounds.lua'), out + '}\n');
