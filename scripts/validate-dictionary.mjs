// Node.js 18+, no third-party dependencies.
function validateDictionary(current, baseline=null){
 const errors=[],warnings=[],stats={files:0,meanings:0,examples:0,original_examples:0,exercises:0,by_type:{},max_bytes:0,linked_confusables:0,patterns:0,forms:0,confusables:0,mistakes:0};
 const nonempty=x=>typeof x==="string"&&x.trim().length>0;
 const strings=x=>Array.isArray(x)&&x.length>0&&x.every(nonempty);
 const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
 const ce=x=>typeof x==="string"&&/^[ABC][12]$/.test(x);
 const slug=x=>typeof x==="string"&&/^[a-z0-9][a-z0-9-]*$/.test(x);
 const ok=(v,msg)=>{if(!v)errors.push(msg);return !!v};
 const canonical=x=>Array.isArray(x)?x.map(canonical):obj(x)?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
 const eq=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const dup=xs=>new Set(xs).size!==xs.length;
 const norm=x=>x.trim().replace(/\s+/g," ").toLowerCase();
 const stripIds=x=>Array.isArray(x)?x.map(stripIds):obj(x)?Object.fromEntries(Object.entries(x).filter(([k])=>k!=="id").map(([k,v])=>[k,stripIds(v)])):x;
 const byteLength=x=>Array.from(x).reduce((n,c)=>n+(c.codePointAt(0)<128?1:c.codePointAt(0)<2048?2:c.codePointAt(0)<65536?3:4),0);
 const oldFields=["word","type","transcription","register","level","added_at"];
 const parsed={},original={},allTasks=new Map();
 function read(raw,path,dst){try{const x=JSON.parse(raw);if(ok(obj(x),path+" must be an object"))dst[path]=x;}catch(e){errors.push(path+" invalid JSON: "+e.message);}}
 for(const [p,raw] of Object.entries(current)){stats.files++;ok(/^words\/[a-z0-9][a-z0-9-]*\.json$/.test(p),p+" invalid filename");const size=byteLength(raw);stats.max_bytes=Math.max(stats.max_bytes,size);ok(size<=122880,p+" exceeds 120 KiB");ok(!/\b(?:TODO|TBD|FIXME)\b|добавить позже|заполнить позже|___/i.test(raw),p+" placeholder");read(raw,p,parsed);}
 if(baseline)for(const [p,raw] of Object.entries(baseline)){ok(Object.hasOwn(current,p),p+" missing from baseline");read(raw,"baseline:"+p,original);}
 for(const [p,d] of Object.entries(parsed)){
  const o=original["baseline:"+p];
  ok(d.schema_version===2,p+" schema_version");
  for(const k of oldFields){ok(Object.hasOwn(d,k),p+" missing "+k);if(k==="level")ok(d[k]===null||ce(d[k]),p+" invalid level");else ok(nonempty(d[k]),p+" invalid "+k);if(o)ok(eq(d[k],o[k]),p+" changed original "+k);}
  ok(/^\d{4}-\d{2}-\d{2}$/.test(d.added_at),p+" added_at format");
  if(!ok(Array.isArray(d.meanings)&&d.meanings.length>0,p+" meanings"))continue;
  const ids=new Set(),examples=new Set(),completed=[];
  function id(x,where){if(ok(slug(x),where+" invalid id")){ok(!ids.has(x),where+" duplicate id "+x);ids.add(x);}}
  if(o&&Array.isArray(o.meanings)){for(const [i,om] of o.meanings.entries()){const m=om.id?d.meanings.find(z=>z.id===om.id):d.meanings[i];if(!ok(!!m,p+" missing old meaning "+(om.id??i)))continue;for(const k of ["translations","description"])ok(eq(m[k],om[k]),p+" changed original "+k+" "+(om.id??i));for(const ex of om.examples??[]){stats.original_examples++;ok(Array.isArray(m.examples)&&m.examples.some(z=>(!ex.id||z.id===ex.id)&&z.en===ex.en&&z.ru===ex.ru),p+" missing/changed original example "+ex.en);}for(const e of om.exercises??[])ok(Array.isArray(m.exercises)&&m.exercises.some(z=>z.id===e.id),p+" removed exercise id "+e.id);}}
  for(const m of d.meanings){
   if(!ok(obj(m),p+" invalid meaning"))continue;stats.meanings++;const w=p+"#"+m.id;id(m.id,w);ok(strings(m.translations),w+" translations");for(const k of ["description","part_of_speech","definition_en","usage_ru"])ok(nonempty(m[k]),w+" "+k);
   const fields={patterns:["pattern_en","explanation_ru"],forms:["form","note_ru"],confusables:["word","difference_ru"],common_mistakes:["wrong_en","correct_en","explanation_ru"]};
   for(const [k,ks] of Object.entries(fields)){if(!ok(Array.isArray(m[k]),w+" "+k))continue;stats[k==="common_mistakes"?"mistakes":k]+=m[k].length;for(const x of m[k]){if(!ok(obj(x),w+" invalid "+k+" item"))continue;for(const key of ks)ok(nonempty(x[key]),w+" "+k+"."+key);if(k==="confusables"){ok(x.word_id===null||slug(x.word_id)&&Object.hasOwn(current,"words/"+x.word_id+".json"),w+" invalid word_id "+x.word_id);if(x.word_id!==null)stats.linked_confusables++;}}}
   if(ok(Array.isArray(m.examples),w+" examples")){ok(m.examples.length>=3&&m.examples.length<=5,w+" example count");stats.examples+=m.examples.length;for(const e of m.examples){if(!ok(obj(e),w+" invalid example"))continue;id(e.id,w);ok(nonempty(e.en)&&nonempty(e.ru)&&ce(e.level)&&["study","transfer"].includes(e.purpose)&&strings(e.topics),w+" example metadata "+e.id);if(nonempty(e.en)){const n=norm(e.en);if(examples.has(n))warnings.push(w+" repeated English example: "+e.en);examples.add(n);}}ok(m.examples.some(e=>e.purpose==="transfer"),w+" missing transfer example");ok(m.examples.some(e=>e.purpose==="study"),w+" missing study example");}
   if(!ok(Array.isArray(m.exercises),w+" exercises"))continue;
   const types={};
   for(const e of m.exercises){if(!ok(obj(e),w+" invalid exercise"))continue;id(e.id,w);stats.exercises++;types[e.type]=(types[e.type]??0)+1;stats.by_type[e.type]=(stats.by_type[e.type]??0)+1;ok(ce(e.level)&&nonempty(e.explanation_ru),w+" exercise metadata "+e.id);const k=JSON.stringify(canonical(stripIds(e)));ok(!allTasks.has(k),w+" duplicate exercise body "+e.id);allTasks.set(k,w);
    if(e.type==="cloze"){const valid=ok(nonempty(e.prompt_en)&&e.prompt_en.split("{{blank}}").length===2&&strings(e.answers)&&!dup(e.answers.map(norm))&&nonempty(e.hint_ru),w+" invalid cloze "+e.id);if(valid)for(const a of e.answers)completed.push([w+" "+e.id,norm(e.prompt_en.replace("{{blank}}",a))]);}
    else if(e.type==="situation"||e.type==="dialogue"){ok(nonempty(e.prompt_ru)&&strings(e.target_forms)&&strings(e.sample_answers)&&e.grading==="open",w+" invalid open exercise "+e.id);if(e.type==="dialogue")ok(nonempty(e.context_en),w+" missing dialogue context "+e.id);}
    else if(e.type==="usage_choice"){ok(nonempty(e.prompt_ru)&&Array.isArray(e.options)&&e.options.length>=2&&e.options.every(x=>obj(x)&&slug(x.id)&&nonempty(x.text)&&typeof x.correct==="boolean")&&e.options.filter(x=>x.correct===true).length===1&&!dup(e.options.map(x=>x.id))&&!dup(e.options.map(x=>norm(x.text))),w+" invalid usage_choice "+e.id);}
    else errors.push(w+" unknown exercise type "+e.type);
   }
   ok((types.cloze??0)>=2&&(types.situation??0)>=1,w+" exercise minimum");
  }
  for(const [where,cloze] of completed)if(examples.has(cloze))warnings.push(where+" completed cloze repeats example");
 }
 ok(stats.files>0,"No vocabulary files");
 return {stats,errors,warnings};
}

import { readFileSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const decode = b => new TextDecoder('utf-8', { fatal: true }).decode(b);
const current = {};
for (const name of readdirSync(resolve(root, 'words'))) {
  if (name.endsWith('.json')) current['words/' + name] = decode(readFileSync(resolve(root, 'words', name)));
}
const args = process.argv.slice(2);
let baseline = null;
if (args.length) {
  if (args.length !== 2 || args[0] !== '--base' || !args[1]) {
    console.error('Usage: node scripts/validate-dictionary.mjs [--base <git-ref>]');
    process.exit(2);
  }
  baseline = {};
  const ref = execFileSync('git', ['rev-parse', '--verify', '--end-of-options', args[1] + '^{commit}'], { cwd: root, encoding: 'utf8' }).trim();
  const names = execFileSync('git', ['ls-tree', '-r', '-z', '--name-only', ref, '--', 'words/'], { cwd: root, encoding: 'utf8' }).split('\0').filter(p => /^words\/[^/]+\.json$/.test(p));
  for (const p of names) baseline[p] = decode(execFileSync('git', ['show', ref + ':' + p], { cwd: root }));
}
const result = validateDictionary(current, baseline);
console.log(JSON.stringify(result, null, 2));
process.exitCode = result.errors.length ? 1 : 0;
