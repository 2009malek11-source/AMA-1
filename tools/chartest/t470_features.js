const {chromium}=require('playwright');
(async()=>{const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});const errs=[];let ok=0,tot=0;const T=(n,c,x='')=>{tot++;if(c)ok++;console.log(c?'PASS':'FAIL',n,x)};
const p=await b.newPage({viewport:{width:900,height:520}});p.on('pageerror',e=>errs.push(e.message));p.on('console',m=>{if(m.type()==='error')errs.push(m.text())});
await p.goto('http://localhost:8890/index.html?nosw=1&q=med&at=city&hr=10&spf=1&auto=1&new=1');await p.waitForFunction(()=>window.__game&&window.__game.ready,null,{timeout:120000});await p.waitForTimeout(8000);
const g=f=>p.evaluate(f);
// perf numbers
const info=await g(()=>window.__game.rinfo());const tri=await g(()=>{let n=0,m=0;window.__game.hum().root.traverse(o=>{if(o.isMesh){m++;n+=(o.geometry.index?o.geometry.index.count:o.geometry.attributes.position.count)/3}});return {n:Math.round(n),m}});
console.log('scene calls',info.calls,'tris',info.tris,'player human tris',tri.n,'meshes',tri.m);T('player model triangles < 25000',tri.n<25000,tri.n);
// F1 wardrobe persist
await g(()=>window.__game.openWard());await p.waitForTimeout(600);await p.click('[data-k=cloth]');await p.click('[data-id=t_green]');await p.click('[data-a=ok]');await p.waitForTimeout(500);
T('wardrobe saves look',await g(()=>JSON.parse(localStorage.getItem('ama1.look')).eq.top==='t_green'));
// F2 pickup + inventory
await g(()=>{const q=window.__game,s=q.state();q.addPickup('dates',s.x+.8,.12,s.z+.3,0)});await p.waitForTimeout(500);
await g(()=>window.__game.interact());T('pickup to inventory',await g(()=>window.__game.INV.count('dates'))===1);
// F3 rebinding
await g(()=>window.__game.openFS());await p.click('[data-k=interact]');await p.keyboard.press('KeyJ');
T('rebind interact to J',await g(()=>window.__game.FS.keys.interact)==='KeyJ');
await p.click('[data-k=crouch]');await p.keyboard.press('KeyW');T('movement key refused',await g(()=>window.__game.FS.keys.crouch)==='KeyC');
await p.click('[data-k=crouch]');await p.keyboard.press('KeyJ');T('swap on conflict',(await g(()=>window.__game.FS.keys.crouch))==='KeyJ'&&(await g(()=>window.__game.FS.keys.interact))==='KeyC');
await p.click('[data-close]');
await g(()=>{const q=window.__game,s=q.state();q.addPickup('bread',s.x+.7,.12,s.z+.3,0)});await p.waitForTimeout(400);
await p.keyboard.press('KeyJ');await p.waitForTimeout(300);const afterJ=await g(()=>window.__game.INV.count('bread'));
T('old key crouch now = J (no pickup), E-default blocked? ',afterJ===0,'bread '+afterJ);
await p.keyboard.press('KeyC');await p.waitForTimeout(300);T('new interact key C picks up',await g(()=>window.__game.INV.count('bread'))===1);
// F4 touch settings
await g(()=>window.__game.openFS());await p.evaluate(()=>{const r=document.querySelector('[data-s=scale]');r.value=130;r.dispatchEvent(new Event('input',{bubbles:true}))});
T('touch scale applied',(await g(()=>document.getElementById('footCss').textContent)).includes('scale:1.3'));
await p.click('[data-reset]');T('reset restores keys',await g(()=>window.__game.FS.keys.interact)==='KeyE');await p.click('[data-close]');
// F5 persistence across reload
await g(()=>window.__game.openFS());await p.click('[data-k=wardrobe]');await p.keyboard.press('KeyK');await p.click('[data-close]');
await p.reload();await p.waitForFunction(()=>window.__game&&window.__game.ready,null,{timeout:120000});await p.waitForTimeout(3000);
T('key binding persists',await g(()=>window.__game.FS.keys.wardrobe)==='KeyK');
await g(()=>{localStorage.removeItem('ama1.foot')});
// F6 NPC variety
await p.waitForTimeout(6000);const profs=await g(()=>[...new Set(window.__game.peds.map(x=>x.prof).filter(Boolean))]);T('NPC variety >=3 professions',profs.length>=3,profs.join(','));
const info2=await g(()=>window.__game.rinfo());console.log('scene calls',info2.calls,'tris',info2.tris,'peds',await g(()=>window.__game.peds.length));
console.log(`TOTAL ${ok}/${tot}`,'errs',errs.slice(0,4));await b.close();})();
