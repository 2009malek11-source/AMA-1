const { chromium } = require('playwright');
(async()=>{
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']});
 const p=await b.newPage({viewport:{width:1280,height:720}});
 const errs=[];
 p.on('console',m=>{if(m.type()==='error'&&!/ERR_FAILED/.test(m.text()))errs.push(m.text())});
 p.on('pageerror',e=>errs.push('PAGEERROR: '+e.message));
 const L='/home/claude/webtest/libs/node_modules/';
 await p.route('**/*',r=>{const u=r.request().url();
  if(u.includes('three.min.js'))return r.fulfill({path:L+'three/build/three.min.js',contentType:'application/javascript'});
  if(u.includes('supabase-js'))return r.fulfill({path:L+'@supabase/supabase-js/dist/umd/supabase.js',contentType:'application/javascript'});
  if(u.includes('qrcode-generator'))return r.fulfill({path:L+'qrcode-generator/qrcode.js',contentType:'application/javascript'});
  if(u.startsWith('http://localhost:8765'))return r.continue();
  return r.abort();});
 await p.goto('http://localhost:8765/index.html'); await p.waitForTimeout(2500);
 await p.click('#devBtn'); await p.waitForTimeout(1000);
 await p.click('#mGarage'); await p.waitForTimeout(1000);
 const n=await p.$$eval('#gStrip button',e=>e.length); console.log('cars in garage:',n);
 for(let i=0;i<n;i++){ const bs=await p.$$('#gStrip button'); await bs[i].click(); await p.waitForTimeout(700);
   console.log(i, await p.textContent('#gName'),'|',await p.textContent('#gTag'));
   if(i===0||i===n-1||i===3) await p.screenshot({path:`g${i}.png`}); }
 // categories
 const cats=await p.$$eval('#cats button',e=>e.length); console.log('categories:',cats);
 // buy current
 await p.click('#gAction'); await p.waitForTimeout(800); console.log('buy msg:', (await p.textContent('#gMsg')).trim(), '| coins', await p.textContent('#garageCoins'));
 await p.click('#gBack'); await p.waitForTimeout(500);
 await p.click('#mFleet'); await p.waitForTimeout(800); await p.screenshot({path:'fleet.png'});
 console.log('fleet items:', await p.$$eval('#fleet .card, #fleet li, #fleet .vrow',e=>e.length));
 await p.click('#fBack'); await p.waitForTimeout(400);
 await p.click('#mPlay'); await p.waitForTimeout(3500);
 await p.keyboard.down('KeyW'); await p.waitForTimeout(25000); await p.screenshot({path:'far.png'});
 console.log('speed hud:', (await p.textContent('#hudSpeed').catch(()=>'?')));
 await p.keyboard.press('KeyC'); await p.waitForTimeout(800); await p.screenshot({path:'cam.png'});
 await p.keyboard.press('KeyM'); await p.waitForTimeout(1200); await p.screenshot({path:'map.png'});
 await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.screenshot({path:'menu.png'});
 await p.keyboard.up('KeyW');
 console.log('ERRORS:',errs.length?errs.slice(0,15).join('\n'):'none');
 await b.close();
})();
