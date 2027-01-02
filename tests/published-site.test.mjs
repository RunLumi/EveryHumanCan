import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile,readdir } from 'node:fs/promises';
import { sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishedBase,routes,validateDeployment,verifyPage } from '../scripts/check-published.mjs';
import { readBuild,readPage } from '../scripts/indexnow.mjs';
const rev='a'.repeat(40);
const sample=Buffer.from('<!doctype html><title>Draft</title>');
const html=(body=sample,status=200,type='text/html; charset=utf-8')=>new Response(body,{status,headers:{'content-type':type}});
test('published routes cover the standalone learner activity and adult pack',async()=>{
 assert.equal(routes.length,9);
 assert.equal(new Set(routes.map(([route])=>route)).size,9);
 for(const [,path] of routes)assert.ok((await readFile(new URL('../docs/'+path,import.meta.url))).length>0);
});
test('deployment verification accepts exact HTML and uses a revision-specific HTTPS URL',async()=>{
 await verifyPage(publishedBase,rev,'educators/',sample,async(url,options)=>{
  assert.equal(url.href,publishedBase+'educators/?rev='+rev);
  assert.equal(options.redirect,'follow');assert.equal(options.cache,'no-store');
  return html();
 });
});
test('deployment verification fails closed on stale bytes, error responses and wrong media',async()=>{
 await assert.rejects(verifyPage(publishedBase,rev,'',sample,async()=>html('old')),/deployed bytes differ/);
 await assert.rejects(verifyPage(publishedBase,rev,'',sample,async()=>html('missing',404)),/HTTP 404/);
 await assert.rejects(verifyPage(publishedBase,rev,'',sample,async()=>html(sample,200,'text/plain')),/unexpected content type/);
 const elsewhere=html();Object.defineProperty(elsewhere,'url',{value:'https://example.org/'});
 await assert.rejects(verifyPage(publishedBase,rev,'',sample,async()=>elsewhere),/redirected outside/);
 assert.throws(()=>validateDeployment('https://example.org/',rev),/unexpected deployment/);
 assert.throws(()=>validateDeployment(publishedBase,'main'),/immutable commit/);
});
test('only the learner activity is indexable; the adult pack, worksheets and assessments stay noindex',async()=>{
 // strategy/SEO-GEO.md: an assessment found in search is no longer independent.
 const docs=fileURLToPath(new URL('../docs/',import.meta.url));
 const built=(await readdir(docs,{recursive:true})).filter(name=>name.endsWith('.html')).map(name=>name.split(sep).join('/')).sort();
 assert.deepEqual(built,routes.map(([,path])=>path).sort(),'every published HTML file must be a verified route');
 for(const [route,path] of routes){
  const {noindex}=readPage(await readFile(new URL('../docs/'+path,import.meta.url),'utf8'));
  assert.equal(noindex,route!=='',path+(route===''?' must stay indexable':' must stay noindex'));
 }
 assert.deepEqual([...(await readBuild(docs,new URL(publishedBase))).keys()],[publishedBase],'IndexNow may announce the learner activity only');
});
test('the learner page names its official address, says it is a draft and is the only sitemap entry',async()=>{
 const read=path=>readFile(new URL('../docs/'+path,import.meta.url),'utf8');
 const page=await read('index.html');
 const meta=name=>page.match(new RegExp('<meta (?:name|property)="'+name+'" content="([^"]*)"'))?.[1];
 assert.equal(readPage(page).canonical,publishedBase);
 assert.equal(meta('og:url'),publishedBase);
 assert.equal(meta('og:description'),meta('description'));
 assert.match(meta('description'),/draft/i);
 const data=JSON.parse(page.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
 assert.equal(data.url,publishedBase);
 assert.equal(data.creativeWorkStatus,'Draft');
 assert.equal(data.description,meta('description'));
 const image=meta('og:image');
 assert.ok(image.startsWith(publishedBase));
 const png=await readFile(new URL('../docs/'+image.slice(publishedBase.length),import.meta.url));
 assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1200,630]);
 assert.deepEqual([...(await read('sitemap.xml')).matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]),[publishedBase]);
 for(const [,link] of (await read('llms.txt')).matchAll(/\]\((https?:[^)]+)\)/g))
  assert.ok(!link.startsWith(publishedBase+'educators/'),'llms.txt must not send readers to the adult pack');
});
