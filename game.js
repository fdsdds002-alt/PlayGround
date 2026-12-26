(()=>{'use strict';
const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
const $=id=>document.getElementById(id);
let W=1280,H=720,DPR=1,last=0,started=false,paused=false;
const world={w:2600,h:1500};
let cam={x:0,y:0},keys={},touchJoy={x:0,y:0},active=false;
const player={x:400,y:780,r:16,hp:48,maxHp:48,speed:210,level:1,xp:0,trust:72,facing:0,inv:0,called:true};
let enemies=[],projectiles=[],particles=[],pickups=[],slugs=[]; let kills=0,chapter=1,stage='outer',skillCd=0,bossSpawned=false,ending=false;
const party=[{name:'Voltchip',hp:48,maxHp:48,trust:72,hunger:18,evolved:null},{name:'Trống',locked:true},{name:'Trống',locked:true}];

function resize(){DPR=Math.min(devicePixelRatio||1,2);const r=canvas.getBoundingClientRect();canvas.width=Math.floor(r.width*DPR);canvas.height=Math.floor(r.height*DPR);W=r.width;H=r.height;ctx.setTransform(DPR,0,0,DPR,0,0)}
addEventListener('resize',resize);resize();

function rand(a,b){return a+Math.random()*(b-a)}
function dist(a,b){return Math.hypot(a.x-b.x,a.y-b.y)}
function toast(t){const e=$('toast');e.textContent=t;e.classList.add('show');clearTimeout(toast.t);toast.t=setTimeout(()=>e.classList.remove('show'),1400)}
function updateHud(){
 $('hpBar').style.width=(player.hp/player.maxHp*100)+'%';$('trustBar').style.width=player.trust+'%';$('hungerBar').style.width=party[0].hunger+'%';
 $('hpText').textContent=`HP ${Math.ceil(player.hp)}/${player.maxHp}`;$('trustText').textContent=`Niềm tin ${Math.ceil(player.trust)} · Lv ${player.level}`;
}
function genWorld(){
 enemies=[];pickups=[];
 for(let i=0;i<20;i++){let x=rand(650,2380),y=rand(160,1340); if(Math.abs(x-400)<300&&Math.abs(y-780)<300)continue;
  let type=i<5?'cindertail':i<9?'mossbit':i<13?'dewpup':i<17?'pebbit':'zephyrl'; enemies.push({x,y,r:15,hp:32+chapter*8,maxHp:32+chapter*8,type,level:4+chapter*2,cd:rand(0,2),trustHit:false})}
 for(let i=0;i<14;i++)pickups.push({x:rand(500,2350),y:rand(180,1320),r:8,t:'chip',got:false});
}
function enterChapter(n){chapter=n;if(n===1){stage='outer';$('zone').textContent='KANTO-X // NGOẠI Ô';$('chapter').textContent='Hồi I · TIA ĐẦU TIÊN'}if(n===2){stage='swamp';$('zone').textContent='ĐẤT THỐNG SỤP // ĐẦM SALT';$('chapter').textContent='Hồi II · GIỌNG ĐẦM'}if(n===3){stage='tower';$('zone').textContent='ĐỈNH THÁP RỈ SÉT';$('chapter').textContent='Hồi III · TIẾNG VƯƠNG'}toast('CHƯƠNG '+n);genWorld();}
genWorld();

function spawnPickup(){pickups.push({x:player.x+rand(-80,80),y:player.y+rand(-80,80),r:8,t:'chip',got:false})}
function damagePlayer(n,x,y){if(player.inv>0)return;player.hp-=n;player.inv=.7;player.trust=Math.max(0,player.trust-2);party[0].hunger=Math.min(100,party[0].hunger+5);for(let i=0;i<9;i++)particles.push({x:player.x,y:player.y,vx:rand(-120,120),vy:rand(-120,120),life:.4,c:'#e5b1a4'});toast('BỊ ĐÁNH SAU LƯNG')}

function skill(){if(skillCd>0||paused||ending)return;skillCd=.55;let target=null,best=999;
 for(const e of enemies){let d=dist(player,e);if(d<best&&d<420){best=d;target=e}}
 if(!target&&active){target={x:player.x+Math.cos(player.facing)*120,y:player.y+Math.sin(player.facing)*120}}
 if(target){let a=Math.atan2(target.y-player.y,target.x-player.x);player.facing=a;projectiles.push({x:player.x,y:player.y,vx:Math.cos(a)*520,vy:Math.sin(a)*520,r:7,life:1.1,damage:18}); }
 for(let i=0;i<4;i++)particles.push({x:player.x,y:player.y,vx:rand(-250,250),vy:rand(-250,250),life:.35,c:'#79efcb'})}
function dash(){if(player.inv>.15)return;player.inv=.35;let a=player.facing;player.x+=Math.cos(a)*75;player.y+=Math.sin(a)*75;toast('NÉ');}

function callPartner(){player.called=!player.called;toast(player.called?'VOLTCHIP GỌI CHẠY CẠNH':'VOLTCHIP CHỜ')}

$('startBtn').onclick=()=>{ $('startScreen').classList.remove('visible');started=true;showDialog('VOLTCHIP','Ta còn đủ sức... tạm thời. Chạy thật sát, đừng ép ta bắn mãi.',()=>{$('objectiveText').textContent='Tìm Pokémon nương tựa'})};
$('dialogNext').onclick=()=>{if(dialogCb){const cb=dialogCb;dialogCb=null;$('dialog').classList.remove('visible');cb()}};
let dialogCb=null;
let eventBosses={cryo:false,voltarch:false,umbralis:false};
function showDialog(s,t,cb){$('speaker').textContent=s;$('dialogText').textContent=t;dialogCb=cb;$('dialog').classList.add('visible')}
function spawnEventBoss(name,type,level,x,y,hp){showDialog(name,'Boss sự kiện xuất hiện. Chạm mục tiêu và né tránh các đòn của '+name+'.',()=>{});enemies.push({x,y,r:34,hp,maxHp:hp,type,level,cd:1,boss:true,event:true})}
function showEnding(choice){ending=true;$('endingMenu').classList.remove('visible');paused=true;showDialog('KẾT THÚC',choice==='light'?'Lò đã tắt. Các Pokémon huyền thoại được giải phóng, nhưng bóng tối bao trùm toàn vùng.':'Pokémon gắn bó nhất đã rời đi trong ánh sáng. Lò tiếp tục tồn tại, còn Kanto-X giữ được một tia hy vọng.',()=>{$('startScreen').classList.add('visible');$('startScreen').querySelector('button').textContent='CHƠI LẠI';$('startScreen').querySelector('button').onclick=()=>location.reload()})}
$('pauseBtn').onclick=()=>togglePause();$('resumeBtn').onclick=togglePause;$('resetBtn').onclick=()=>location.reload();

const codex={pokemon:[['Voltchip','Điện · Lv 1','Tia Điện Nhỏ · Dụ Đèn · Lv 8 Sạc Ngược'],['Cindertail','Lửa · Lv 5','Đốm Lửa · Lv 12 Đuôi Than'],['Mossbit','Cỏ · Lv 4','Dây Leo Bắt · Lv 10 Hạt Dưỡng'],['Dewpup','Nước · Lv 3','Giọt Sương Lạnh · Bong Bóng Dò · Lv 11 Lọc Mặn'],['Pebbit','Đất · Lv 6','Đá Chắn Nhỏ · Dò Hang · Lv 14 Nện Đất'],['Zephyrl','Bay · Lv 5','Làn Gió Đẩy · Lv 13 Tiếng Vút'],['Rivetkit','Thép · Lv 7','Hàn Tạm · Lv 15 Tia Hàn'],['Wispkin','Ma · Lv 4','Ánh Lửa Lạc · Lv 12 Thì Thầm'],['Sporeling','Độc · Lv 5','Bào Tử Dò · Lv 13 Nhựa Kháng']],evolution:[['Lumivolt','Điện / Tiên · Lv 18','Vòng Bảo Hộ · Lv 26 Tia Sáng Trị Liệu · Lv 36 Solavolt'],['Arcspark','Điện / Bóng tối · Lv 18','Sét Đen · Lv 26 Chập Mạch · Lv 36 Overloadx'],['Hearthfox / Ashfang','Lửa / Đất hoặc Lửa / Độc · Lv 20','Lửa Trại Ấm / Cắn Tro Độc · cấp cuối Lv 38'],['Bloomdeer / Thornstalk','Cỏ / Nước hoặc Cỏ / Ma · Lv 19','Suối Nguồn / Gai Rút Máu · cấp cuối Lv 37'],['Mistfin / Mirefang','Nước / Băng hoặc Nước / Độc · Lv 20','Màn Sương Tinh Khiết / Vũng Bùn Độc · cấp cuối Lv 38'],['Basaltor / Cragfiend','Đất / Thép hoặc Đất / Bóng tối · Lv 22','Thành Vách / Khe Nứt Đen · cấp cuối Lv 40'],['Skylarkx / Galeclaw','Bay / Điện hoặc Bay / Bóng tối · Lv 21','Cánh Dẫn Đường / Cào Xé Tốc Độ · cấp cuối Lv 39'],['Cogguard / Rustreaper','Thép / Điện hoặc Thép / Ma · Lv 23','Rơ-le Bảo Vệ / Rỉ Ăn Mòn · cấp cuối Lv 41'],['Lanternshade / Hollowmaw','Ma / Tiên hoặc Ma / Bóng tối · Lv 22','Đèn Dẫn Hồn / Nuốt Bóng · cấp cuối Lv 40'],['Herbacure / Venomfang','Độc / Cỏ hoặc Độc / Bóng tối · Lv 21','Thuốc Giải Thảo Dược / Nọc Độc Tích Tụ · cấp cuối Lv 39']],boss:[['Cryo-Zero','Băng / Tâm Linh · Lv 50','Sự kiện Hồi II: đầm lạnh và ký ức đóng băng'],['Voltarch-0','Điện / Thép · Lv 58','Sự kiện Hồi III: răng cưa công nghiệp sống'],['Umbralis','Bóng Tối / Ma · Lv 60','Sự kiện Hồi III: bóng che toàn bộ nghĩa địa'],['Coreon-X','Điện / Tâm Linh · Lv 55','Hút Sinh Lực · Sóng Điện Từ · Lò Vỡ']],journey:[['Hồi I','Ngoại ô · Vùng Tro Tàn · Rừng Chết','Tìm đồng hành, sống sót qua bão và chọn nhánh điện'],['Hồi II','Đầm Lầy Mặn · Mỏ Sập · Động Pha Lê','Vượt vùng muối, thạch và lần truy tìm Cryo-Zero'],['Hồi III','Tháp Rỉ Sét · Công Nghiệp · Nghĩa Địa · Rừng Đột Biến','Đối mặt các boss và tới Lò Phản Ứng Xanh']]};
let codexTab='pokemon';
function renderCodex(){const el=$('codexContent'),data=codex[codexTab];el.innerHTML='<div class="codexGrid">'+data.map((v,i)=>{const unlocked=codexTab==='pokemon'?(i===0||i<3||(i<6&&chapter>1)||(i>=6&&chapter===3)):true;return '<article class="codexCard '+(unlocked?'':'locked')+'"><span class="unlock">'+(unlocked?'●':'○')+'</span><h3>'+v[0]+'</h3><small>'+v[1]+'</small><small>'+v[2]+'</small></article>'}).join('')+'</div>'}
$('codexBtn').onclick=()=>{codexTab='pokemon';document.querySelectorAll('.codexTabs button').forEach(b=>b.classList.toggle('active',b.dataset.tab===codexTab));renderCodex();$('codexMenu').classList.add('visible')};
$('codexClose').onclick=()=>$('codexMenu').classList.remove('visible');
$('endingLight').onclick=()=>showEnding('light');
$('endingSacrifice').onclick=()=>showEnding('sacrifice');
document.querySelectorAll('.codexTabs button').forEach(b=>b.onclick=()=>{codexTab=b.dataset.tab;document.querySelectorAll('.codexTabs button').forEach(x=>x.classList.toggle('active',x===b));renderCodex()});
function togglePause(){paused=!paused;$('pauseMenu').classList.toggle('visible',paused)}
$('skillBtn').addEventListener('pointerdown',e=>{e.prevent;e.preventDefault();skill()});$('dashBtn').onclick=dash;$('callBtn').onclick=callPartner;
$('autoBtn').onclick=()=>toast('AUTO-TARGET: GẦN NHẤT');

document.querySelectorAll('.evolve button').forEach(b=>b.onclick=()=>{party[0].evolved=b.dataset.evolve;party[0].name=b.dataset.evolve.toUpperUpper?b.dataset.evolve:b.dataset.evolve;$('evolveMenu').classList.remove('visible');ending=false;toast('TIẾN HÓA '+party[0].name);player.maxHp+=20;player.hp=player.maxHp;$('objectiveText').textContent='Tiến đến Lò Phản Ứng Xanh'});

addEventListener('keydown',e=>{keys[e.key.toLowerCase()]=true;if(e.key===' ')skill();if(e.key==='Shift')dash()});addEventListener('keyup',e=>keys[e.key.toLowerCase()]=false);
const joy=$('joystick'),stick=$('stick');let joyId=null;
joy.addEventListener('pointerdown',e=>{joyId=e.pointerId;joy.setPointerCapture(e.pointerId)});joy.addEventListener('pointermove',e=>{if(e.pointerId!==joyId)return;let r=joy.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,x=e.clientX-cx,y=e.clientY-cy,m=Math.min(r.width*.38,Math.hypot(x,y));let a=Math.atan2(y,x);touchJoy.x=Math.cos(a)*(m/(r.width*.38));touchJoy.y=Math.sin(a)*(m/(r.width*.38));stick.style.transform=`translate(${touchJoy.x*30}px,${touchJoy.y*30}px)`});
function joyUp(){joyId=null;touchJoy.x=touchJoy.y=0;stick.style.transform=''}joy.addEventListener('pointerup',joyUp);joy.addEventListener('pointercancel',joyUp);

function update(dt){if(!started||paused||ending)return;
 dt=Math.min(dt,.033);skillCd=Math.max(0,skillCd-dt);player.inv=Math.max(0,player.inv-dt);
 let dx=(keys.d||keys.arrowright?1:0)-(keys.a||keys.arrowleft?1:0)+touchJoy.x,dy=(keys.s||keys.arrowdown?1:0)-(keys.w||keys.arrowup?1:0)+touchJoy.y;
 let m=Math.hypot(dx,dy);if(m>.08){dx/=m;dy/=m;player.x+=dx*player.speed*dt;player.y+=dy*player.speed*dt;player.facing=Math.atan2(dy,dx)}
 player.x=Math.max(30,Math.min(world.w-30,player.x));player.y=Math.max(30,Math.min(world.h-30,player.y));
 party[0].hunger=Math.max(0,party[0].hunger-dt*.08);
 if(player.hp<player.maxHp*.25)party[0].trust=Math.max(0,party[0].trust-dt*1.4);else party[0].trust=Math.min(100,party[0].trust+dt*.08);
 
 if(player.called){let a=Math.atan2(player.y-(player.y+Math.sin(performance.now()/400)*20)-(Math.sin(performance.now()/400)*10),player.x-(player.x+Math.cos(performance.now()/400)*18)-(Math.cos(performance.now()/400)*10));}
 for(const p of projectiles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}
 projectiles=projectiles.filter(p=>p.life>0);
 for(const p of projectiles)for(const e of enemies){if(dist(p,e)<e.r+p.r){e.hp-=p.damage;p.life=0;particles.push({x:e.x,y:e.y,vx:rand(-60,60),vy:rand(-60,60),life:.5,c:'#ffe7a1'});if(e.hp<=0){e.dead=true;kills++;player.xp+=18;party[0].trust=Math.min(100,party[0].trust+3);spawnPickup();toast(e.type.toUpperCase()+' LÀ ĐỒNG HÀNH');if(e.core){$('endingMenu').classList.add('visible');paused=true}}}}
 enemies=enemies.filter(e=>!e.dead);
 for(const e of enemies){e.cd-=dt;let d=dist(player,e);if(d<240){let a=Math.atan2(player.y-e.y,player.x-e.x);e.x+=Math.cos(a)*35*dt;e.y+=Math.sin(a)*35*dt;if(d<e.r+player.r+4&&e.cd<=0){damagePlayer(5+chapter,e.x,e.y);e.cd=1.2}}}
 for(const p of pickups){if(!p.got&&dist(player,p)<25){p.got=true;player.hp=Math.min(player.maxHp,player.hp+5);player.trust=Math.min(100,player.trust+2);player.xp+=8}}
 pickups=pickups.filter(p=>!p.got);
 for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.life-=dt}particles=particles.filter(p=>p.life>0);
 cam.x+=(player.x-W/2-cam.x)*.09;cam.y+=(player.y-H/2-cam.y)*.09;cam.x=Math.max(0,Math.min(world.w-W,cam.x));cam.y=Math.max(0,Math.min(world.h-H,cam.y));
 updateHud();
 if(player.xp>=100&&player.level<18){player.level=18;party[0].trust=Math.min(100,party[0].trust+10);$('evolveMenu').classList.add('visible')}
 if(kills>=8&&chapter===1){enterChapter(2);kills=0;player.x=600}
 if(kills>=10&&chapter===2){enterChapter(3);kills=0;player.x=700}
 if(player.hp<=0){paused=true;showDialog('HỆ THỐNG','Niềm tin đang cạn. Voltchip rời khỏi ánh sáng...',$=>{})}
 if(chapter===2&&kills>=5&&!eventBosses.cryo){eventBosses.cryo=true;spawnEventBoss('Cryo-Zero','cryo',50,2100,720,350)}
 if(chapter===3&&player.x>1600&&!eventBosses.voltach){eventBosses.voltach=true;spawnEventBoss('Voltarch-0','voltarch',58,2050,820,430)}
 if(chapter===3&&player.x>2100&&!eventBosses.umbralis){eventBosses.umbralis=true;spawnEventBoss('Umbralis','umbralis',60,2250,620,500)}
 if(chapter===3&&player.x>2350&&!bossSpawned){bossSpawned=true;spawnBoss()}
}

function spawnBoss(){showDialog('COREON-X','Các ngươi dùng Pokéball để dọa nạn nhân. Nhưng thế giới sẽ nhắc ta ai mới là con mồi.',()=>{});enemies.push({x:2440,y:700,r:38,hp:420,maxHp:420,type:'coreon',level:55,cd:1,boss:true,core:true})}

for(let i=0;i<1;i++){}

function draw(){ctx.setTransform(DPR,0,0,DPR,0,0);ctx.clearRect(0,0,W,H);
 ctx.save();ctx.translate(-cam.x,-cam.y);
 // ground
 let base=chapter===1?'#17201c':chapter===2?'#1b2522':'#202020';ctx.fillStyle=base;ctx.fillRect(0,0,world.w,world.h);
 // grid / terrain
 ctx.globalAlpha=.16;ctx.strokeStyle='#94baa8';ctx.lineWidth=1;for(let x=0;x<world.w;x+=80){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,world.h);ctx.stroke()}for(let y=0;y<world.h;y+=80){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(world.w,y);ctx.stroke()}ctx.globalAlpha=1;
 // regions and decor
 for(let i=0;i<18;i++){let x=randFixed(i*137,30),y=randFixed(i*83,31);ctx.fillStyle=chapter===1?'#26352e':chapter===2?'#293935':'#30302e';ctx.beginPath();ctx.ellipse(x,y,35,18,randFixed(i,1),0,7);ctx.fill()}
 if(chapter===2){ctx.fillStyle='#243936';for(let i=0;i<20;i++){ctx.beginPath();ctx.arc(randFixed(i*211,40),randFixed(i*97,50),randFixed(i*19,50),0,7);ctx.fill()}}
 // objective markers
 ctx.fillStyle='#77daba';ctx.globalAlpha=.5;ctx.fillRect(chapter===1?2200:chapter===2?2300:2380,680,8,220);ctx.globalAlpha=1;
 for(const p of pickups){ctx.fillStyle='#b8d999';ctx.beginPath();ctx.moveTo(p.x,p.y-9);ctx.lineTo(p.x+7,p.y);ctx.lineTo(p.x,p.y+9);ctx.lineTo(p.x-7,p.y);ctx.fill()}
 for(const e of enemies){drawEnemy(e)}
 drawPartner();drawPlayer();
 for(const p of projectiles){ctx.fillStyle='#9fffe5';ctx.beginPath();ctx.arc(p.x,p.y,p.r,0,7);ctx.fill();ctx.strokeStyle='#78c7b0';ctx.beginPath();ctx.moveTo(p.x-Math.cos(Math.atan2(p.vy,p.vx))*18,p.y-Math.sin(Math.atan2(p.vy,p.vx))*18);ctx.lineTo(p.x,p.y);ctx.stroke()}
 for(const p of particles){ctx.globalAlpha=Math.max(0,p.life*2);ctx.fillStyle=p.c;ctx.fillRect(p.x,p.y,4,4)}ctx.globalAlpha=1;
 ctx.restore();
 // danger vignette
 if(party[0].hunger>65||player.trust<35){ctx.fillStyle=`rgba(210,90,70,${.04+((party[0].hunger>65?party[0].hunger/100:.2)*.06)})`;ctx.fillRect(0,0,W,H)}
}
function randFixed(seed,n){return (Math.sin(seed*n*12.9898)*43758.5453)%1<0?-(Math.sin(seed*n*12.9898)*43758.5453)%1*world.w/2:Math.abs(Math.sin(seed*n*12.9898)*43758.5453)%world.w}
function drawPlayer(){ctx.save();ctx.translate(player.x,player.y);ctx.rotate(player.facing);ctx.fillStyle='#d3ddd7';ctx.beginPath();ctx.moveTo(18,0);ctx.lineTo(-12,-11);ctx.lineTo(-8,11);ctx.fill();ctx.fillStyle='#6e8a80';ctx.fillRect(-8,-7,11,14);ctx.restore();
 if(player.inv>0){ctx.strokeStyle='#a8f4d6';ctx.beginPath();ctx.arc(player.x,player.y,22,0,7);ctx.stroke()}}
function drawPartner(){if(!player.called)return;let t=performance.now()/500,x=player.x-Math.cos(t)*34,y=player.y-Math.sin(t)*34;ctx.save();ctx.translate(x,y);ctx.fillStyle='#d8a94a';ctx.beginPath();ctx.moveTo(0,-15);ctx.lineTo(14,-8);ctx.lineTo(10,9);ctx.lineTo(-10,9);ctx.lineTo(-14,-8);ctx.closePath();ctx.fill();ctx.fillStyle='#dffbe8';ctx.beginPath();ctx.moveTo(-7,-9);ctx.lineTo(-18,-20);ctx.lineTo(-3,-13);ctx.moveTo(7,-9);ctx.lineTo(18,-20);ctx.lineTo(3,-13);ctx.fill();ctx.fillStyle='#1a2421';ctx.fillRect(-6,-3,3,3);ctx.fillRect(4,-3,3,3);ctx.restore()}
function drawEnemy(e){ctx.save();ctx.translate(e.x,e.y);let col=e.boss?'#a14d78':e.type==='cindertail'?'#b96b4d':e.type==='mossbit'?'#6d9661':e.type==='dewpup'?'#5f9ca4':e.type==='pebbit'?'#9d8f72':'#79aeb4';ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,0,e.r,0,7);ctx.fill();ctx.fillStyle='#101614';ctx.fillRect(-e.r*.45,-3,4,4);ctx.fillRect(e.r*.25,-3,4,4);if(e.boss){ctx.strokeStyle='#6edbc1';ctx.lineWidth=3;ctx.beginPath();ctx.arc(0,0,e.r+8,0,7);ctx.stroke()}ctx.restore();if(e.hp<e.maxHp){ctx.fillStyle='#26302d';ctx.fillRect(e.x-e.r,e.y-e.r-10,e.r*2,4);ctx.fillStyle=e.boss?'#d97fa9':'#9dcda9';ctx.fillRect(e.x-e.r,e.y-e.r-10,e.r*2*(e.hp/e.maxHp),4)}}

function loop(t){let dt=(t-last)/1000||0;last=t;update(dt);draw();requestAnimationFrame(loop)}requestAnimationFrame(loop);
})();