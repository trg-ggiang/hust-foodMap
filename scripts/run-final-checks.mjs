import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const root=new URL('../',import.meta.url);
const output=new URL('output/database/',root);fs.mkdirSync(output,{recursive:true});
const npmCli='C:/nvm4w/nodejs/node_modules/npm/bin/npm-cli.js';
const commands=[
  ['api-tests',[npmCli,'test']],
  ['database-validation',[npmCli,'run','db:validate']],
  ['database-http-integration',['database/validate-catalog-api.mjs']],
  ['typecheck',[npmCli,'run','typecheck']],
  ['production-build',[npmCli,'run','build']],
  ['dependency-audit',[npmCli,'audit','--json']],
];
const results=[];
for(const [name,args] of commands) {
  console.log('Checking: '+name);
  const start=Date.now();
  const result=spawnSync(process.execPath,args,{cwd:root,encoding:'utf8',timeout:300000});
  const log=(result.stdout||'')+(result.stderr||'');
  fs.writeFileSync(new URL(name==='dependency-audit'?'npm-audit-final.json':name+'.log',output),log);
  results.push({name,passed:result.status===0,exitCode:result.status,seconds:Math.round((Date.now()-start)/100)/10});
  console.log(name+': '+(result.status===0?'PASS':'FAIL'));
}
const versions={node:process.version};
for(const name of ['next','react','@nestjs/core','pg']) versions[name]=require(name+'/package.json').version;
const evidence={checkedAt:new Date().toISOString(),versions,results,passed:results.every(r=>r.passed)};
fs.writeFileSync(new URL('final-checks.json',output),JSON.stringify(evidence,null,2));
console.log(JSON.stringify(evidence));
if(!evidence.passed) process.exitCode=1;
