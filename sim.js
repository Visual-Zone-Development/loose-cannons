// The test track's rules: handling numbers, the track, and one fixed physics step (1/120 s).
// Ported line for line from the design page the handling was first tried on, so it drives
// exactly the same. Nothing here draws or reads a controller.

const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>{a=(a+Math.PI)%TAU;return(a<0?a+TAU:a)-Math.PI},lerp=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
/* All handling numbers. Units: world units (the car is 54 long) and seconds. */
const TUNING={
 car:{grip:8.5,driftGrip:3,turn:3.9,accel:620,top:560},
 slipFrom:50,slipTo:260,slipLoss:.5,      // grip eases off as sideways speed rises
 carry:.6,                                // share of sideways speed given back as forward speed
 steerGain:9,yawResponse:16,turnAtTop:.62,turnAtRest:.45,
 driftTurn:1.35,driftTop:.94,stages:[.55,1.1,1.8],boostTime:[.45,.8,1.25],boostTop:1.36,boostAccel:1300,
 brake:1100,coast:260,grassTop:.55,grassGrip:.7,
 half:95,verge:75,radius:20,bounce:.35,wallScrape:.88,
 shotSpeed:1150,shotLife:.8,shotGap:.24,assist:.14,targetBack:4,
 camera:{ahead:.42,smooth:3.6,zoomOut:.1}};
/* The handling of the drift race. feel stands in for the shared numbers above, so the other handlings stay as
   they were. Flat out the car pushes wide; holding a drift is what gets it round, and the boost is the reward.
   chargeBy: how hard the car must be turning (radians a second) for the boost to charge at full rate. */
const KART={grip:9,driftGrip:6,turn:4,accel:760,top:600,feel:{...TUNING,turnAtTop:.42,driftTurn:2.15,driftTop:.97,carry:.85,
 stages:[.4,.8,1.25],boostTime:[.5,.95,1.6],boostTop:1.42,boostAccel:1700,chargeBy:2.2,grassTop:.62,yawResponse:22}};
const PRESETS={Grippy:{grip:11,driftGrip:2.6,turn:4.2,accel:640,top:540},Balanced:{grip:8.5,driftGrip:3,turn:3.9,accel:620,top:560},Slidey:{grip:5,driftGrip:2.4,turn:3.7,accel:600,top:580}};
/* Track */
/* The first track is the one the handling was tuned on, point for point. The longer ones are laid out from
   their corners below: evenly spaced, with the tightest bends opened up. pond: x, y, half width, half height, tilt. */
const TRACKS={
 short:{name:'Test loop',W:2860,H:1800,ponds:[[2090,410,330,170,-.12]],P:[[700,1500],[1500,1520],[2250,1480],[2570,1180],[2380,850],[1960,870],[1640,1080],[1290,960],[1330,600],[1050,300],[560,290],[290,610],[480,930],[330,1240]]},
 lakeside:{name:'Lakeside',ponds:[[3950,1395,205,68,.05],[1130,2650,220,80,-.06],[4080,2420,200,160,.3]],W:5200,H:3300,P:[[900,2950],[1700,2980],[2700,2950],[3650,2990],[4500,2850],[4860,2300],[4560,1780],[3950,1700],[3650,2150],[3150,2380],[2600,2150],[2550,1600],[3000,1180],[3700,1080],[4400,1000],[4720,560],[4200,260],[3300,330],[2400,300],[1500,280],[620,420],[360,1000],[760,1480],[1500,1380],[1950,1750],[1700,2250],[1000,2300],[430,2500]]},
 forest:{name:'Forest run',ponds:[[1650,1150,120,260,.05],[3550,700,330,110,0],[4200,3000,235,110,-.2]],W:6600,H:3900,P:[[1000,3560],[1900,3600],[2900,3560],[3900,3600],[4600,3350],[4750,2800],[5250,2500],[5900,2700],[6250,2200],[6100,1550],[5450,1350],[4900,1700],[4300,1950],[3750,1650],[3900,1050],[4600,800],[5400,780],[5900,450],[5300,270],[4300,300],[3300,270],[2850,650],[2950,1250],[2850,1850],[3250,2350],[3700,2700],[3250,3020],[2550,2900],[2150,2400],[2250,1750],[2150,1050],[1900,450],[1200,300],[500,480],[330,1100],[800,1500],[1450,1650],[1500,2250],[900,2500],[350,2850],[420,3350]]},
 grand:{name:'Grand tour',ponds:[[6700,1500,420,250,.1],[1500,1000,300,180,.2],[3600,3000,300,170,.3],[4500,2300,230,130,0]],W:8200,H:4700,P:[[1200,4350],[2400,4380],[3600,4340],[4800,4390],[6000,4350],[7100,4330],[7800,3950],[7750,3300],[7050,3150],[6350,3450],[5650,3300],[5550,2700],[6100,2300],[6900,2350],[7600,2100],[7850,1450],[7500,800],[6800,350],[5900,300],[5150,550],[5250,1150],[5900,1450],[5500,1850],[4750,1800],[4450,1250],[4500,650],[3900,300],[3100,350],[2850,900],[3350,1300],[3750,1800],[3700,2450],[4300,2850],[4850,3250],[4450,3700],[3500,3680],[2850,3350],[2950,2750],[2850,2100],[2250,1800],[2150,1150],[2100,500],[1400,290],[650,400],[330,950],[700,1450],[1350,1650],[1500,2250],[950,2600],[1300,3100],[2000,3300],[1850,3800],[1000,3700],[400,3900],[550,4280]]}};
const spline=(P,n)=>{const S=[];for(let i=0;i<P.length;i++){const[a,b,c,d]=[-1,0,1,2].map(k=>P[(i+k+P.length)%P.length]);for(let j=0;j<n;j++){const t=j/n,f=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t);S.push([f(0),f(1)])}}return S};
/* The drift race's track: bends that run into each other, and nothing straight for long. */
TRACKS.switchback={name:'Switchback',race:3,ramp:480,half:155,verge:50,ways:[53175,53559],ponds:[],mirror:true,W:4700,H:3100,P:[[3800,2720],[3200,2750],[2550,2740],[2000,2560],[1940,2130],[2340,1950],[2800,2130],[3250,2230],[3570,1960],[3410,1600],[2950,1520],[2450,1480],[1900,1560],[1470,1880],[1410,2330],[1140,2690],[700,2620],[470,2230],[640,1800],[1000,1520],[920,1130],[550,860],[640,470],[1080,360],[1520,560],[1800,930],[2200,1050],[2520,800],[2740,440],[3140,330],[3500,560],[3650,940],[4060,1130],[4310,1500],[4140,1900],[4080,2280],[4220,2560]]};
/* Points one step (10.6) apart, the average spacing of the first track, so drivers look equally far ahead on all. */
function even(raw){const n=raw.length,cum=[0];for(let i=0;i<n;i++){const q=raw[(i+1)%n];cum.push(cum[i]+Math.hypot(q[0]-raw[i][0],q[1]-raw[i][1]))}
 const L=cum[n],N=Math.round(L/10.6),S=[];let j=0;for(let i=0;i<N;i++){const s=i*L/N;while(cum[j+1]<s)j++;const f=(s-cum[j])/(cum[j+1]-cum[j]),a=raw[j],b=raw[(j+1)%n];S.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])}return S}
function openUp(S){for(let pass=0;pass<240;pass++){const N=S.length,sharp=S.map((b,i)=>{const a=S[(i-6+N)%N],c=S[(i+6)%N];return Math.abs(wrap(Math.atan2(c[1]-b[1],c[0]-b[0])-Math.atan2(b[1]-a[1],b[0]-a[0])))>.36});
  if(!sharp.includes(true))break;S=S.map((b,i)=>{let near=false;for(let k=-10;k<=10;k++)near||=sharp[(i+k+N)%N];if(!near)return b;const a=S[(i-5+N)%N],c=S[(i+5)%N];return[b[0]*.6+(a[0]+c[0])*.2,b[1]*.6+(a[1]+c[1])*.2]});if(pass%12===11)S=even(S)}return even(S)}
/* From a list of corners to the road's points. */
const layOut=P=>openUp(even(spline(P,60)));
let W,H,N,trackId,ponds;const START=20,S=[],targets=[];
const at=i=>S[((i%N)+N)%N],dirAt=i=>{const a=at(i-1),b=at(i+1);return Math.atan2(b[1]-a[1],b[0]-a[0])};
const near=(x,y)=>{let m=1e12,k=0;for(let i=0;i<N;i++){const dx=S[i][0]-x,dy=S[i][1]-y,d=dx*dx+dy*dy;if(d<m){m=d;k=i}}return[k,Math.sqrt(m)]};
/* Half the road's width, and how far out the barrier stands: a track may have its own width. */
let HALF=TUNING.half,LIMIT=HALF+TUNING.verge;
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
/* Lay a track: everything that reads S, N, W, H and targets follows it. */
function setTrack(id){if(!TRACKS[id])id='short';if(id===trackId)return;const T=TRACKS[id];trackId=id;HALF=T.half??TUNING.half;LIMIT=HALF+(T.verge??TUNING.verge);W=T.W;H=T.H;ponds=T.ponds;seed=7;S.length=0;for(const p of T.S??(id==='short'?spline(T.P,44):layOut(T.P)))S.push(p);N=S.length;
 const spots=T.race?[]:id==='short'?[60,130,190,250,320,385,450,520,590]:Array.from({length:Math.floor(N/72)-1},(_,i)=>90+i*72);
 targets.length=0;targets.push(...spots.map((i,n)=>{for(const s of n%2?[1,-1]:[-1,1]){const a=dirAt(i)+s*Math.PI/2,r=LIMIT+42,x=at(i)[0]+Math.cos(a)*r,y=at(i)[1]+Math.sin(a)*r;if(near(x,y)[1]>LIMIT+30&&x>40&&y>40&&x<W-40&&y<H-40)return{x,y,down:0}}}).filter(Boolean))}
setTrack('short');
/* Simulation: a pure fixed step of 1/120 s */
const DT=1/120,noIn=()=>({mx:0,my:0,thr:0,brake:0,drift:false,ax:0,ay:0,fire:false});
const newSim=()=>{const p=at(START),h=dirAt(START);return{t:0,x:p[0],y:p[1],h,px:p[0],py:p[1],ph:h,vx:0,vy:0,yaw:0,charge:0,drift:false,boost:0,boostN:0,aim:h,gap:0,shots:[],lap:0,lapOn:false,cp:0,laps:0,last:0,hits:0,grass:false,slip:0,ev:[]}};
/* A way off the road: tells whether car s, d from the middle of it, may be there. None unless combat.js opens one. */
let detour=null;const setDetour=f=>{detour=f};
/* Which road point a car counts as being at, where the nearest one would be wrong. None unless combat.js sets one. */
let locate=null;const setLocate=f=>{locate=f},place=s=>locate?.(s)??near(s.x,s.y);
function step(s,I,style,C){const T=C.feel??TUNING;s.t+=DT;s.px=s.x;s.py=s.y;s.ph=s.h;
 let c=Math.cos(s.h),n=Math.sin(s.h),vf=s.vx*c+s.vy*n,vs=-s.vx*n+s.vy*c;
 const[k,dist]=place(s);s.k=k;s.dist=dist;s.grass=dist>HALF+6&&!detour?.(s,dist);
 const mag=Math.min(1,Math.hypot(I.mx,I.my)),sp=Math.abs(vf);
 let thr=I.thr,brake=I.brake,rate=0;
 const maxRate=C.turn*lerp(T.turnAtRest,1,sm(0,C.top*.3,sp))*lerp(1,T.turnAtTop,sm(C.top*.4,C.top,sp))*(s.drift?T.driftTurn:1);
 if(style==='classic'){rate=clamp(I.mx,-1,1)*maxRate*clamp(vf/110,-1,1)}
 else if(mag>.02){const d=wrap(Math.atan2(I.my,I.mx)-s.h);rate=clamp(d*T.steerGain,-maxRate,maxRate);
  if(style==='go'){thr=mag;if(Math.abs(d)>2.2&&vf>170){brake=Math.max(brake,.8);thr=0}}}
 s.yaw+=(rate-s.yaw)*(1-Math.exp(-T.yawResponse*DT));s.h=wrap(s.h+s.yaw*DT);
 c=Math.cos(s.h);n=Math.sin(s.h);vf=s.vx*c+s.vy*n;vs=-s.vx*n+s.vy*c;
 s.slip=Math.abs(Math.atan2(vs,Math.max(60,Math.abs(vf))));
 /* drift: hold to slide, release for the boost it charged */
 const was=s.drift;s.drift=I.drift&&vf>C.top*.35;
 if(s.drift){if(s.slip>.1||Math.abs(s.yaw)>.9)s.charge+=T.chargeBy?DT*clamp(Math.abs(s.yaw)/T.chargeBy,0,1.15):DT}
 else if(was){const g=T.stages.filter(q=>s.charge>=q).length;if(g&&I.drift===false&&!s.grass){s.boost=T.boostTime[g-1];s.boostN=g;s.ev.push(['boost',g])}s.charge=0}
 /* sideways grip */
 let grip=s.drift?C.driftGrip:C.grip*lerp(1,1-T.slipLoss,sm(T.slipFrom,T.slipTo,Math.abs(vs)));if(s.grass)grip*=T.grassGrip;
 const v0=Math.abs(vs);vs*=Math.exp(-grip*DT);
 if(vf>0){const e=v0*v0-vs*vs;vf=Math.sqrt(vf*vf+e*T.carry)}
 /* speed */
 let top=C.top*(s.drift?T.driftTop:1)*(s.grass?T.grassTop:1);
 if(s.boost>0){s.boost-=DT;top=C.top*T.boostTop*(s.grass?.75:1);vf+=T.boostAccel*DT*Math.max(0,1-vf/top)}
 const goal=top*thr;
 if(brake>.05){if(vf>8)vf=Math.max(0,vf-T.brake*brake*DT);else if(style!=='go')vf=Math.max(-C.top*.35,vf-C.accel*.6*brake*DT);else vf=0}
 else if(thr>.02&&vf<goal)vf+=C.accel*Math.max(.35,thr)*Math.min(1,1.15-(Math.max(0,vf)/goal)**2)*DT,vf=Math.min(vf,goal);
 else if(vf>goal)vf=Math.max(goal,vf-(T.coast+(s.grass?900:0)+(vf>C.top?300:0))*DT);
 else if(vf<0)vf=Math.min(0,vf+T.coast*3*DT);
 s.vx=c*vf-n*vs;s.vy=n*vf+c*vs;s.x+=s.vx*DT;s.y+=s.vy*DT;
 /* barrier */
 const[k2,d2]=place(s),lim=LIMIT-T.radius;
 if(d2>lim&&!detour?.(s,d2)){const nx=(s.x-S[k2][0])/d2,ny=(s.y-S[k2][1])/d2,vn=s.vx*nx+s.vy*ny;s.x=S[k2][0]+nx*lim;s.y=S[k2][1]+ny*lim;
  if(vn>0){let tx=s.vx-vn*nx,ty=s.vy-vn*ny;const hard=vn>70,q=hard?T.wallScrape:1;s.vx=tx*q-nx*vn*(hard?T.bounce:0);s.vy=ty*q-ny*vn*(hard?T.bounce:0);if(hard)s.ev.push(['wall',vn,s.x+nx*T.radius,s.y+ny*T.radius])}}
 /* aim and fire */
 const am=Math.hypot(I.ax,I.ay);s.aiming=am>.3;s.aim=s.aiming?Math.atan2(I.ay,I.ax):s.h;s.gap-=DT;
 if(I.fire&&s.gap<=0){s.gap=T.shotGap;let a=s.aim,bd=T.assist;for(const q of targets)if(!(q.down>0)){const r=Math.hypot(q.x-s.x,q.y-s.y),d=Math.abs(wrap(Math.atan2(q.y-s.y,q.x-s.x)-s.aim));if(r<T.shotSpeed*T.shotLife&&d<bd){bd=d;a=Math.atan2(q.y-s.y,q.x-s.x)}}
  s.shots.push({x:s.x+Math.cos(a)*30,y:s.y+Math.sin(a)*30,vx:Math.cos(a)*T.shotSpeed,vy:Math.sin(a)*T.shotSpeed,t:T.shotLife});s.ev.push(['shot'])}
 for(const b of s.shots){b.x+=b.vx*DT;b.y+=b.vy*DT;b.t-=DT;for(const q of targets)if(!(q.down>0)&&Math.hypot(q.x-b.x,q.y-b.y)<30){q.down=T.targetBack;b.t=0;s.hits++;s.ev.push(['hit',q.x,q.y])}}
 s.shots=s.shots.filter(b=>b.t>0);for(const q of targets)if(q.down>0)q.down-=DT;
 /* laps: four checkpoints in order */
 const rel=((k-START+N)%N)/N;if(s.lapOn)s.lap+=DT;else if(Math.hypot(s.vx,s.vy)>5){s.lapOn=true}
 if(s.cp<3&&rel>(s.cp+1)*.25&&rel<(s.cp+2)*.25)s.cp++;
 else if(s.cp===3&&rel<.2){s.cp=0;s.laps++;s.last=s.lap;s.ev.push(['lap',s.lap]);s.lap=0}}
/* Demo driver */
function pilot(s){const v=Math.hypot(s.vx,s.vy),k=s.k??START,a=at(k+13+Math.round(v*.013)),I=noIn(),d=Math.atan2(a[1]-s.y,a[0]-s.x),bend=Math.abs(wrap(dirAt(k+34)-dirAt(k+4))),m=clamp(1.06-bend*.36,.45,1);
 I.mx=Math.cos(d)*m;I.my=Math.sin(d)*m;let b=620,g=null;for(const q of targets){const r=Math.hypot(q.x-s.x,q.y-s.y);if(!(q.down>0)&&r<b){b=r;g=q}}if(g){I.ax=(g.x-s.x)/b;I.ay=(g.y-s.y)/b;I.fire=b<430}return I}

export { TAU, clamp, wrap, lerp, TUNING, PRESETS, KART, TRACKS, even, spline, setTrack, trackId, ponds, W, H, N, S, at, dirAt, START, near, HALF, LIMIT, rnd, targets, DT, noIn, newSim, setDetour, setLocate, step, pilot }
