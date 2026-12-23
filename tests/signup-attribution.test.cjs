const {readFileSync}=require('node:fs');
const {join}=require('node:path');
const vm=require('node:vm');
const assert=require('node:assert/strict');
const source=readFileSync(join(__dirname,'../destination-board/signup-attribution.js'),'utf8');
function run({query='?gclid=sample_Click_12345',privacy=false,rejected=false}={}) {
  const hrefs=['https://destinationboard.co.uk/signup','https://destination-board.onrender.com/web','https://outside.example/signup','https://destinationboard.co.uk/signup#existing'];
  const links=hrefs.map(href=>({href}));let writes=0;
  const storage={getItem:()=>rejected?JSON.stringify({value:'rejected',savedAt:Date.now()}):null,setItem:()=>writes++};
  vm.runInNewContext(source,{navigator:{globalPrivacyControl:privacy},window:{localStorage:storage,sessionStorage:storage},URL,URLSearchParams,location:{search:query,href:'https://destinationboard.co.uk/'+query},document:{querySelectorAll:()=>links}});
  assert.equal(writes,0);assert.equal(links[2].href,hrefs[2]);assert.equal(links[3].href,hrefs[3]);return links;
}
assert.match(run()[0].href,/#db_adclick=gclid%3Asample_Click_12345$/);
assert.match(run()[1].href,/#db_adclick=gclid%3Asample_Click_12345$/);
for(const config of [{privacy:true},{rejected:true},{query:'?gclid=bad%3Cscript%3E'},{query:''}])assert.equal(run(config)[0].href,'https://destinationboard.co.uk/signup');
assert.match(run({query:'?wbraid=braid_12345'})[0].href,/#db_adclick=wbraid%3Abraid_12345$/);
console.log('PASS signup attribution: own signup links only, no storage writes, privacy/rejection/validation respected');
