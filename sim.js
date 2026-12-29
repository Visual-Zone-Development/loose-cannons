// The driving: handling numbers, the track, and one fixed physics step (1/120 s).
// Ported line for line from the design page the handling was first tried on, so it drives
// exactly the same. Nothing here draws or reads a controller.

const TAU=Math.PI*2,clamp=(v,a,b)=>Math.max(a,Math.min(b,v)),wrap=a=>{a=(a+Math.PI)%TAU;return(a<0?a+TAU:a)-Math.PI},lerp=(a,b,t)=>a+(b-a)*t,sm=(a,b,x)=>{x=clamp((x-a)/(b-a),0,1);return x*x*(3-2*x)};
/* All handling numbers. Units: world units (the car is 54 long) and seconds. */
const TUNING={
 slipFrom:50,slipTo:260,slipLoss:.5,      // grip eases off as sideways speed rises
 carry:.6,                                // share of sideways speed given back as forward speed
 steerGain:9,yawResponse:16,turnAtTop:.62,turnAtRest:.45,
 driftTurn:1.35,driftTop:.94,stages:[.55,1.1,1.8],boostTime:[.45,.8,1.25],boostTop:1.36,boostAccel:1300,
 brake:1100,coast:260,grassTop:.55,grassGrip:.7,
 half:95,verge:75,radius:20,bounce:.35,wallScrape:.88,
 camera:{ahead:.42,smooth:3.6,zoomOut:.1}};
/* How a car handles. feel stands in for the shared numbers above. Flat out the car pushes wide; holding a drift is
   what gets it round, and the boost is the reward. chargeBy: how hard the car must be turning (radians a second) for the
   boost to charge at full rate. */
const KART={grip:9,driftGrip:6,turn:4,accel:760,top:600,feel:{...TUNING,turnAtTop:.42,driftTurn:2.15,driftTop:.97,carry:.85,
 stages:[.4,.8,1.25],boostTime:[.5,.95,1.6],boostTop:1.42,boostAccel:1700,chargeBy:2.2,grassTop:.62,yawResponse:22}};
/* Track */
/* Every track by its id: the set maps and made-up ones (maker.js) and the arenas (arenas.js). pond: x, y, half width, half height, tilt. */
const TRACKS={};
const spline=(P,n)=>{const S=[];for(let i=0;i<P.length;i++){const[a,b,c,d]=[-1,0,1,2].map(k=>P[(i+k+P.length)%P.length]);for(let j=0;j<n;j++){const t=j/n,f=k=>.5*(2*b[k]+(c[k]-a[k])*t+(2*a[k]-5*b[k]+4*c[k]-d[k])*t*t+(3*b[k]-a[k]-3*c[k]+d[k])*t*t*t);S.push([f(0),f(1)])}}return S};
/* Points one step (10.6) apart, so drivers look equally far ahead on all. */
function even(raw){const n=raw.length,cum=[0];for(let i=0;i<n;i++){const q=raw[(i+1)%n];cum.push(cum[i]+Math.hypot(q[0]-raw[i][0],q[1]-raw[i][1]))}
 const L=cum[n],N=Math.round(L/10.6),S=[];let j=0;for(let i=0;i<N;i++){const s=i*L/N;while(cum[j+1]<s)j++;const f=(s-cum[j])/(cum[j+1]-cum[j]),a=raw[j],b=raw[(j+1)%n];S.push([a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f])}return S}
let W,H,N,trackId,ponds;const START=20;let S=[];
const at=i=>S[((i%N)+N)%N],dirAt=i=>{const a=at(i-1),b=at(i+1);return Math.atan2(b[1]-a[1],b[0]-a[0])};
const near=(x,y)=>{let m=1e12,k=0;for(let i=0;i<N;i++){const dx=S[i][0]-x,dy=S[i][1]-y,d=dx*dx+dy*dy;if(d<m){m=d;k=i}}return[k,Math.sqrt(m)]};
/* Half the road's width, and how far out the barrier stands: a track may have its own width. */
let HALF=TUNING.half,LIMIT=HALF+TUNING.verge;
let seed=7;const rnd=()=>(seed=(seed*16807)%2147483647)/2147483647;
/* Lay a track: everything that reads S, N, W and H follows it. Going back to one laid before costs nothing, so a server can step races on several in turn. */
function setTrack(id){if(id===trackId)return;const T=TRACKS[id];trackId=id;HALF=T.half??TUNING.half;LIMIT=HALF+(T.verge??TUNING.verge);W=T.W;H=T.H;ponds=T.ponds;seed=7;S=T.S;N=S.length}
/* Simulation: a pure fixed step of 1/120 s */
const DT=1/120,noIn=()=>({mx:0,my:0,thr:0,brake:0,drift:false,ax:0,ay:0,fire:false});
const newSim=()=>{const p=at(START),h=dirAt(START);return{t:0,x:p[0],y:p[1],h,px:p[0],py:p[1],ph:h,vx:0,vy:0,yaw:0,charge:0,drift:false,boost:0,boostN:0,aim:h,lap:0,lapOn:false,cp:0,laps:0,last:0,grass:false,slip:0,ev:[]}};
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
 /* aim */
 const am=Math.hypot(I.ax,I.ay);s.aiming=am>.3;s.aim=s.aiming?Math.atan2(I.ay,I.ax):s.h;
 /* laps: four checkpoints in order */
 const rel=((k-START+N)%N)/N;if(s.lapOn)s.lap+=DT;else if(Math.hypot(s.vx,s.vy)>5){s.lapOn=true}
 if(s.cp<3&&rel>(s.cp+1)*.25&&rel<(s.cp+2)*.25)s.cp++;
 else if(s.cp===3&&rel<.2){s.cp=0;s.laps++;s.last=s.lap;s.ev.push(['lap',s.lap]);s.lap=0}}
export { TAU, clamp, wrap, lerp, TUNING, KART, TRACKS, even, spline, setTrack, trackId, ponds, W, H, N, S, at, dirAt, START, near, HALF, LIMIT, rnd, DT, noIn, newSim, setDetour, setLocate, step }
