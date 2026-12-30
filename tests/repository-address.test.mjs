// GitHub Pages does not redirect after a repository changes owner. A workflow guard that
// names the old owner skips the deployment without an error, and the check after
// deployment rejects the new address. All of them must name the same repository.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { publishedBase } from '../scripts/check-published.mjs';
const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');
const all=(text,pattern)=>[...text.matchAll(pattern)].map(match=>match[1]);
const pages=await read('.github/workflows/pages.yml');
const guards=all(pages,/github\.repository\s*==\s*'([^']+)'/g);

test('the deployment guard, IndexNow plan and published check name the same repository',async()=>{
 assert.equal(guards.length,1,'expected one guarded Pages build');
 const [owner,name]=guards[0].split('/');
 const {official,mirror}=JSON.parse(await read('hosting.json'));
 assert.equal(mirror,`https://${owner.toLowerCase()}.github.io/${name}/`);
 assert.equal(publishedBase,official);
 assert.deepEqual(all(pages,/indexnow\.mjs plan \S+ "([^"]+)"/g),[publishedBase]);
});
test('documents that send adults to the site use its current address',async()=>{
 for(const path of ['README.md','pilots/numeracy/DISCOVERY.md','strategy/DISTRIBUTION.md','strategy/SEO-GEO.md']){
  const text=await read(path);
  const origins=all(text,/(https:\/\/(?:[a-z0-9-]+\.github\.io|runlumi\.app))/g);
  assert.ok(origins.length,path+': expected a link to the site');
  assert.deepEqual([...new Set(origins)],[new URL(publishedBase).origin],path);
  for(const repository of all(text,/github\.com\/([\w.-]+\/EveryHumanCan)/g))assert.equal(repository,guards[0],path);
 }
});
