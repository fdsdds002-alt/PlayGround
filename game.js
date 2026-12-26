const canvas=document.getElementById('game'),ctx=canvas.getContext('2d');
let W,H,t=0,started=false,paused=false,last=0,shake=0,flash=0;
const ui={}; ['roundNum','enemyName','enemyTitle','enemyHp','enemyHpText','playerHp','staminaBar','maskBar','maskText','questBar','questCount','objective','toast','portrait'].forEach(id=>ui[id]=document.getElementById(id));
const keys={};
let player,enemy,particles=[],slashes=[],fog=0,hitCount=0,airCombo=0,gameScore={hits:0,perfect:0,damageTaken:0};
function resize(){W=canvas.width=innerWidth*devicePixelRatio;H=canvas.height=innerHeight*devicePixelRatio;canvas.style.width=innerWidth+'px';canvas.style.height=innerHeight+'px';ctx.setTransform(devicePixelRatio,0,0,devicePixelRatio,0,0)}
addEventListener('resize',resize);resize();
function reset(){
 player={x:innerWidth*.32,y:innerHeight*.68,vx:0,vy:0,w:42,h:96,hp:100,maxHp:100,stamina:100,mask:0,facing:1,ground:true,attacking:0,attackType:'',cooldown:0,inv:0,flash:0,parry:0,dash:0};
 enemy={x:innerWidth*.68,y:innerHeight*.68,vx:0,vy:0,w:46,h:108,hp:100,maxHp:100,attacking:0,cooldown:1.2,flash:0,stunned:0,hitMask:0};
 particles=[];slashes=[];hitCount=0;airCombo=0;fog=0;gameScore={hits:0,perfect:0,damageTaken:0};updateHud();
}
function groundY(){return innerHeight*.68}
function rects(a,b){return Math.abs(a.x-b.x)<(a.w+b.w)*.55&&Math.abs(a.y-b.y)<(a.h+b.h)*.48}
function toast(s){ui.toast.textContent=s;ui.toast.style.opacity=1;ui.toast.style.transform='translate(-50%,0)';clearTimeout(toast.tm);toast.tm=setTimeout(()=>{ui.toast.style.opacity=0;ui.toast.style.transform='translate(-50%,10px)'},900)}
function slash(x,y,dir,type){slashes.push({x,y,dir,type,life:.26,max:.26})}
function spark(x,y,n=8,col='#d9a866'){for(let i=0;i<n;i++)particles.push({x,y,vx:(Math.random-.5)*260,vy:(Math.random-.5)*180,life:.35+Math.random*.25,max:.6,col,size:1+Math.random*3})}
function hurtEnemy(dmg,heavy=false){enemy.hp=Math.max(0,enemy.hp-dmg);enemy.flash=.12;enemy.hitMask+=heavy?15:8;player.mask=Math.min(100,player.mask+(heavy?14:7));gameScore.hits++;hitCount++;spark(enemy.x,enemy.y-45,heavy?18:9);shake=heavy?8:3;if(enemy.hp<=0)win()}
function hurtPlayer(dmg){if(player.inv>0)return;if(player.parry>0){gameScore.perfect++;player.mask=Math.min(100,player.mask+18);enemy.stunned=.8;toast('PHẢN KÍNH — PERFECT');spark(player.x,player.y-50,16,'#72c8cc');return}player.hp=Math.max(0,player.hp-dmg);player.flash=.16;player.inv=.5;gameScore.damageTaken+=dmg;shake=10;spark(player.x,player.y-45,12,'#bf4938');if(player.hp<=0)lose()}
function light(){if(!started||paused||player.cooldown>0||player.attacking)return;player.attacking=.28;player.attackType='light';slash(player.x+player.facing*40,player.y-45,player.facing,'light');if(Math.abs(player.x-enemy.x)<92&&rects(player,enemy)){hurtEnemy(9)}}
function heavy(){if(!started||paused||player.stamina<25||player.attacking)return;player.stamina-=25;player.attacking=.48;player.attackType='heavy';slash(player.x+player.facing*55,player.y-50,player.facing,'heavy');setTimeout(()=>{if(started&&Math.abs(player.x-enemy.x)<125)hurtEnemy(18,true)},120)}
document.addEventListener('keydown',e=>{keys[e.code]=true;if(e.code==='KeyJ'||e.code==='KeyZ')light();if(e.code==='KeyK'||e.code==='KeyX')heavy();if(e.code==='KeyC'||e.code==='ShiftLeft')dash();if(e.code==='KeyQ')useQ();if(e.code==='KeyE')useE();if(e.code==='KeyR')useUltimate()});
document.addEventListener('keyup',e=>keys[e.code]=false);
function dash(){if(!started||paused||player.stamina<18)return;player.stamina-=18;player.inv=.18;player.dash=.24;player.vx=player.facing*520;slash(player.x,player.y-35,-player.facing,'dash');}
let qcd=0,ecd=0,ucd=0;
function useQ(){if(!started||paused||qcd>0)return;qcd=8;for(let i=0;i<4;i++)setTimeout(()=>{if(!started)return;slash(player.x+(i%2?1:-1)*(25+i*12),player.y-50,player.facing,'clone');hurtEnemy(i===3?10:6);spark(player.x+(i%2?1:-1)*30,player.y-50,5)},i*180);toast('ẢO ẢNH NGHÌN GƯƠNG');fog=.8;setCooldown('skillQ',8)}
function useE(){if(!started||paused||ecd>0||!enemy)return;ecd=5;slash(player.x+player.facing*75,player.y-50,player.facing,'cut');hurtEnemy(13,true);enemy.stunned=0.7;toast('CẮT NHỊP');setCooldown('skillE',5)}
function useUltimate(){if(!started||paused||ucd>0||player.mask<100)return;ucd=12;player.mask=0;enemy.stunned=1.8;shake=18;for(let i=0;i<28;i++)setTimeout(()=>spark(enemy.x+(Math.random-.5)*100,enemy.y-(20+Math.random*100),2,'#e0b05d'),i*20);hurtEnemy(28,true);toast('NỨT MẶT NẠ — PHONG ẤN');setCooldown('skillR',12)}
function setCooldown(id,sec){const el=document.getElementById(id);el.classList.add('cooldown');setTimeout(()=>el.classList.remove('cooldown'),sec*1000)}
document.getElementById('skillQ').onclick=useQ;document.getElementById('skillE').onclick=useE;document.getElementById('skillR').onclick=useUltimate;
document.querySelectorAll('[data-action]').forEach(b=>b.addEventListener('pointerdown',()=>({light,heavy,dash}[b.dataset.action]())));
document.querySelectorAll('[data-key]').forEach(b=>{const c=b.dataset.key;b.addEventListener('pointerdown',()=>keys[c]=true);b.addEventListener('pointerup',()=>keys[c]=false)});
function update(dt){if(!started||paused)return;t+=dt;if(qcd>0)qcd-=dt;if(ecd>0)ecd-=dt;if(ucd>0)ucd-=dt;if(shake>0)shake*=.85;if(flash>0)flash-=dt;if(fog>0)fog-=dt;
 player.cooldown=Math.max(0,player.cooldown-dt);player.attacking=Math.max(0,player.attacking-dt);player.inv=Math.max(0,player.inv-dt);player.flash=Math.max(0,player.flash-dt);player.dash=Math.max(0,player.dash-dt);player.parry=Math.max(0,player.parry-dt);enemy.flash=Math.max(0,enemy.flash-dt);enemy.stunned=Math.max(0,enemy.stunned-dt);enemy.attacking=Math.max(0,enemy.attacking-dt);enemy.cooldown-=dt;
 let move=0;if(keys.ArrowLeft||keys.KeyA)move=-1;if(keys.ArrowRight||keys.KeyD)move=1;if(move){player.vx+=move*1600*dt;player.facing=move}else if(player.dash<=0)player.vx*=Math.pow(.002,dt);
 if(keys.Space&&player.ground){player.vy=-620;player.ground=false}if(keys.ArrowDown||keys.KeyS)player.parry=.16;
 player.vx=Math.max(-330,Math.min(330,player.vx));player.vy+=1500*dt;player.x+=player.vx*dt;player.y+=player.vy*dt;if(player.y>=groundY()){player.y=groundY();player.vy=0;player.ground=true}else player.ground=false;
 player.x=Math.max(70,Math.min(innerWidth-70,player.x));player.stamina=Math.min(100,player.stamina+18*dt);
 if(enemy.stunned<=0){let dx=player.x-enemy.x;if(Math.abs(dx)>105){enemy.vx+=Math.sign(dx)*950*dt}else if(enemy.cooldown<=0){enemy.attacking=.55;enemy.cooldown=1.25+Math.random*.5}enemy.vx=Math.max(-180,Math.min(180,enemy.vx));enemy.x+=enemy.vx*dt}else enemy.vx*=.9;enemy.x=Math.max(innerWidth*.48,Math.min(innerWidth*.88,enemy.x));
 if(enemy.attacking>.28&&enemy.attacking<.38&&rects(player,enemy)&&enemy.vx!==0)hurtPlayer(10);
 for(const p of particles){p.life-=dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=300*dt}particles=particles.filter(p=>p.life>0);for(const s of slashes)s.life-=dt;slashes=slashes.filter(s=>s.life>0);updateHud();}
function updateHud(){ui.enemyHp.style.width=Math.max(0,enemy.hp)+'%';ui.enemyHpText.textContent=Math.ceil(enemy.hp);ui.playerHp.style.width=player.hp+'%';ui.staminaBar.style.width=player.stamina+'%';ui.maskBar.style.width=player.mask+'%';ui.maskText.textContent=Math.floor(player.mask)+'%';ui.questBar.style.width=Math.min(100,enemy.hp?Math.max(0,(100-enemy.hp)*100/100):100)+'%';ui.questCount.textContent=(enemy.hp<=0?'1':'0')+' / 1'}
function draw(){ctx.save();if(shake>1)ctx.translate((Math.random-.5)*shake,(Math.random-.5)*shake);drawWorld();drawFighter(player,true);drawFighter(enemy,false);for(const s of slashes)drawSlash(s);for(const p of particles){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.col;ctx.fillRect(p.x,p.y,p.size,p.size)}ctx.globalAlpha=1;if(fog>0){ctx.fillStyle=`rgba(65,30,52,${fog*.12})`;ctx.fillRect(0,0,innerWidth,innerHeight)}ctx.restore()}
function drawWorld(){const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#0a0d0e');g.addColorStop(.55,'#15191a');g.addColorStop(1,'#080909');ctx.fillStyle=g;ctx.fillRect(0,0,innerWidth,innerHeight);
 ctx.fillStyle='#090b0c';ctx.beginPath();ctx.moveTo(0,innerHeight*.61);ctx.lineTo(innerWidth*.12,innerHeight*.57);ctx.lineTo(innerWidth*.18,innerHeight*.22);ctx.lineTo(innerWidth*.23,innerHeight*.22);ctx.lineTo(innerWidth*.25,innerHeight*.57);ctx.lineTo(innerWidth*.4,innerHeight*.61);ctx.lineTo(innerWidth*.63,innerHeight*.59);ctx.lineTo(innerWidth*.68,innerHeight*.18);ctx.lineTo(innerWidth*.72,innerHeight*.18);ctx.lineTo(innerWidth*.78,innerHeight*.59);ctx.lineTo(innerWidth,innerHeight*.55);ctx.lineTo(innerWidth,innerHeight);ctx.lineTo(0,innerHeight);ctx.fill();
 ctx.strokeStyle='#2a2d2b';ctx.lineWidth=1;for(let i=0;i<14;i++){let x=i*innerWidth/13;ctx.beginPath();ctx.moveTo(x,groundY()+8);ctx.lineTo(innerWidth/2+(x-innerWidth/2)*1.7,innerHeight);ctx.stroke()}ctx.strokeStyle='rgba(160,151,126,.08)';ctx.beginPath();ctx.moveTo(0,groundY()+10);ctx.lineTo(innerWidth,groundY()+10);ctx.stroke();
 ctx.fillStyle='#111313';ctx.fillRect(0,groundY()+12,innerWidth,innerHeight-groundY());ctx.strokeStyle='rgba(152,138,109,.12)';for(let i=-5;i<35;i++){ctx.beginPath();ctx.moveTo(i*90,groundY()+12);ctx.lineTo(i*90+40,innerHeight);ctx.stroke()}}
function drawFighter(c,hero){ctx.save();ctx.translate(c.x,c.y);ctx.scale(c.facing,1);let low=c.hp<35&&hero;
 ctx.globalAlpha=c.inv>0?.72:1;ctx.strokeStyle=low?'#9d8d72':'#4b4740';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-12,-8);ctx.lineTo(-28,-52);ctx.moveTo(12,-8);ctx.lineTo(28,-52);ctx.stroke();
 ctx.fillStyle=hero?'#1a1d1c':'#23201d';ctx.beginPath();ctx.moveTo(-24,-10);ctx.lineTo(-31,-70);ctx.lineTo(-18,-92);ctx.lineTo(18,-92);ctx.lineTo(31,-70);ctx.lineTo(24,-10);ctx.closePath();ctx.fill();ctx.strokeStyle=hero?'#55584f':'#6a5144';ctx.stroke();
 ctx.beginPath();ctx.moveTo(-18,-45);ctx.lineTo(-8,-12);ctx.lineTo(8,-12);ctx.lineTo(18,-45);ctx.closePath();ctx.fillStyle=hero?'#343838':'#3a312b';ctx.fill();
 ctx.fillStyle=c.flash>0?'#e6c8a4':(hero?'#b6aa8b':'#81705f');ctx.beginPath();ctx.moveTo(-23,-94);ctx.quadraticCurveTo(-25,-122,0,-128);ctx.quadraticCurveTo(25,-122,23,-94);ctx.lineTo(0,-80);ctx.closePath();ctx.fill();ctx.strokeStyle='#6f664f';ctx.lineWidth=2;ctx.stroke();
 ctx.fillStyle=hero?'#d94a37':'#cf3d32';ctx.fillRect(-13,-108,7,2);ctx.fillRect(7,-108,7,2);ctx.shadowBlur=8;ctx.shadowColor='#d94a37';ctx.fillRect(-13,-108,7,2);ctx.fillRect(7,-108,7,2);ctx.shadowBlur=0;
 ctx.strokeStyle='#a7a18c';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(13,-70);ctx.lineTo(52,-55);ctx.stroke();ctx.fillStyle='#c8bda2';ctx.fillRect(48,-59,28,5);
 if(c.attacking>0){ctx.rotate((c.attackType==='heavy'?-.9:.5)*c.attacking);ctx.fillStyle='#d0c5a7';ctx.fillRect(38,-62,58,5)}ctx.restore();
 if(hero&&c.mask>50){ctx.strokeStyle='rgba(204,170,92,.22)';ctx.beginPath();ctx.moveTo(c.x,c.y-128);ctx.lineTo(c.x-20,c.y-155);ctx.moveTo(c.x,c.y-128);ctx.lineTo(c.x+20,c.y-155);ctx.stroke()}}
function drawSlash(s){ctx.save();ctx.translate(s.x,s.y);ctx.scale(s.dir,1);ctx.globalAlpha=Math.max(0,s.life/s.max);ctx.strokeStyle=s.type==='heavy'||s.type==='ult'?'#e7b85f':'#dcd0b1';ctx.lineWidth=s.type==='heavy'?8:4;ctx.beginPath();ctx.arc(0,0,s.type==='clone'?35:55,-1.1,1.1);ctx.stroke();ctx.restore()}
function win(){paused=true;enemy.hp=0;updateHud();setTimeout(()=>{document.getElementById('endTitle').textContent='CHÚNG TA CHIẾN THẮNG';document.getElementById('endText').textContent=`Chuỗi đòn: ${gameScore.hits} · Perfect parry: ${gameScore.perfect} · Phong cách: Sát thủ im lặng`;document.getElementById('gameOver').querySelector('.kicker').textContent='MẢNH GIÁP ĐÃ MỞ KHÓA';document.getElementById('gameOver').classList.add('show')},700)}
function lose(){paused=true;setTimeout(()=>{document.getElementById('endTitle').textContent='BẠN ĐÃ NGÃ';document.getElementById('endText').textContent='Mặt nạ không quên, nhưng nó đã quên tên bạn.';document.getElementById('gameOver').querySelector('.kicker').textContent='KÝ ỨC BỊ NUỐT CHỬNG';document.getElementById('gameOver').classList.add('show')},500)}
document.getElementById('startBtn').onclick=()=>{document.getElementById('startScreen').classList.remove('show');reset();started=true;paused=false;toast('CỬA THỦ ĐẦU TIÊN')};
document.getElementById('retryBtn').onclick=()=>{document.getElementById('gameOver').classList.remove('show');reset();started=true;paused=false};
reset();
function loop(now){let dt=Math.min(.033,(now-last)/1000||0);last=now;update(dt);draw();requestAnimationFrame(loop)}requestAnimationFrame(loop);
