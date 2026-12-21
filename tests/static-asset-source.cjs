// Load the same dependency order as index.html without changing test assertions.
const fs=require('node:fs'),path=require('node:path');
const dependencies=JSON.parse(fs.readFileSync(path.join(__dirname,'static_asset_dependencies.json'),'utf8'));
function readFileSync(file,options) {
  const source=fs.readFileSync(file,options);
  if(typeof source!=='string')return source;
  return [...(dependencies[path.basename(file)]||[]).map(name=>readFileSync(path.join(path.dirname(file),name),options)),source].join('\n');
}
module.exports={readFileSync};
