// a teljes térkép útfelületeinek ellenőrzése: node ellenor.mjs rész/összes [lépték] – minden csempe úttest- és járdapontja, valódi háromszögekkel
import fs from 'fs';import {walkOn} from '../../js/config.js';import {build,rm,GeoB,L,TILE,WORLD,emitCrossing,emitRail,emitLot,emitGate,emitEntrance} from './vilag.mjs';
const [k,N]=(process.argv[2]||'0/1').split('/').map(Number),EVERY=+(process.argv[3]||1),OUT=process.argv[4]||'ell';const t0=Date.now(),W=await build(),{net,geo,gaps}=W;
const nx=Math.ceil((WORLD.maxX-WORLD.minX)/TILE),nz=Math.ceil((WORLD.maxZ-WORLD.minZ)/TILE),key=(x,z)=>Math.floor((x-WORLD.minX)/TILE)*1000+Math.floor((z-WORLD.minZ)/TILE);
const Ei=new Map(),Ni=new Map(),It=new Map(),pu=(M,q,v)=>{const a=M.get(q);a?a.push(v):M.set(q,[v])};
for(const e of net.edges){const S=new Set();for(let i=0;i<=e.n;i++)S.add(key(e.X[i],e.Z[i]));for(const q of S)pu(Ei,q,e)}for(const n of net.nodes)pu(Ni,key(n.x,n.z),n);
for(const c of W.rail.level)pu(It,key(c.x,c.z),g=>emitCrossing(g,c));for(const l of W.rail.lines)for(let i=0;i<l.n;i++)pu(It,key((l.X[i]+l.X[i+1])/2,(l.Z[i]+l.Z[i+1])/2),g=>emitRail(g,net,W.rail,l,i));if(W.tram)for(const t of W.tram.list)for(let i=0;i<t.n;i++)pu(It,key(t.X[i],t.Z[i]),g=>W.tram.emit(g,t,i));for(const l of W.lots){if(!l.real)pu(It,key(l.zx,l.zz),g=>emitLot(g,l,net));else{if(l.gate)pu(It,key(l.gate.x,l.gate.z),g=>emitGate(g,l,net));pu(It,key(l.zx,l.zz),g=>emitEntrance(g,l))}}
if(W.islands)for(const [,m] of W.islands.index){const kx=m[0]*1000+m[1];for(const o of W.islands.tile(m[0],m[1]).polys)pu(It,kx,g=>W.islands.emit(g,o,(x,z)=>geo.groundAt(x,z)))}
const E={},add=(t,v,x,z,i)=>{const c=E[t]||(E[t]={n:0,max:0,hely:new Map()});c.n++;if(v>c.max)c.max=v;const h=Math.round(x/12)+','+Math.round(z/12),o=c.hely.get(h);if(!o||o[0]<v)c.hely.set(h,[+v.toFixed(2),+x.toFixed(1),+z.toFixed(1),i])};
const asph=new Set([L.ASPHALT,L.ZEBRA,L.STOP,L.TRAM,0,1,2,3,4,5,38,39,40,41,51,52,53,54]);const C=0.5;let tiles=0,nt=0,ns=0,msN=0,nN=0;
const segD=(x,z,ax,az,bx,bz)=>{const dx=bx-ax,dz=bz-az,t=Math.max(0,Math.min(1,((x-ax)*dx+(z-az)*dz)/(dx*dx+dz*dz||1)));return Math.hypot(x-ax-dx*t,z-az-dz*t)};
const onCar=(x,z,y,not,m)=>net.hash.query(x-.1,z-.1,x+.1,z+.1,({e,i})=>{if(e===not)return;if(Math.abs((e.Y[i]+e.Y[i+1])/2-y)>1.6)return;return segD(x,z,e.X[i],e.Z[i],e.X[i+1],e.Z[i+1])<e.spec.half+m?true:undefined});
const keys=[...new Set([...Ei.keys()])].sort((a,b)=>a-b);
for(let ti=0;ti<keys.length;ti++){if(ti%N!==k||((ti/N)|0)%EVERY)continue;const q=keys[ti],ix=(q/1000)|0,iz=q%1000,x0=WORLD.minX+ix*TILE,z0=WORLD.minZ+iz*TILE,x1=x0+TILE,z1=z0+TILE,M=60;tiles++;
 const gb=new GeoB(),src=[];const near=new Set(),nn=new Set();for(let a=-1;a<2;a++)for(let b=-1;b<2;b++){for(const e of Ei.get(q+a*1000+b)||[])near.add(e);for(const n of Ni.get(q+a*1000+b)||[])if(n.x>x0-M&&n.x<x1+M&&n.z>z0-M&&n.z<z1+M)nn.add(n)}
 const mark=(s)=>{while(src.length<gb.i.length/3)src.push(s)};
 for(const e of near){const st=rm.stations(e),p={};for(let i=0;i<st.length-1;i++){net.pose(e,1,(st[i][0]+st[i+1][0])/2,0,p);if(p.x<x0-20||p.x>x1+20||p.z<z0-20||p.z>z1+20)continue;rm.emitStrip(gb,net,e,st[i],st[i+1],gaps.get(e));mark('e'+e.id)}}
 for(const n of nn){const a=performance.now();rm.emitNode(gb,net,n);msN+=performance.now()-a;nN++;mark('n'+n.id)}
 for(let a=-1;a<2;a++)for(let b=-1;b<2;b++)for(const f of It.get(q+a*1000+b)||[]){f(gb);mark('x')}
 // minták: [x,z,y,fajta,él] 0 úttest 1 járda 2 fal széle (két oldal)
 const X=[],Z=[],Y=[],K=[],I=[];const put=(x,z,y,t,i)=>{if(x<x0||x>=x1||z<z0||z>=z1)return;X.push(x);Z.push(z);Y.push(y);K.push(t);I.push(i)};
 for(const e of Ei.get(q)){if(e.flag.includes(2))continue;const h=e.spec.half,p={},g=gaps.get(e);for(let s=0.3;s<e.len;){const fl=e.flag[Math.min(e.n,Math.round(s/e.ds))];if(!fl&&Math.abs(s-e.ta)>.03&&Math.abs(s-e.len+e.tb)>.03){net.pose(e,1,s,0,p);
   const nv=s<e.ta?e.a:s>e.len-e.tb?e.b:null,m2=nv&&nv.arms.length===2,dm=m2?Math.abs(nv.arms[0].e.spec.half-nv.arms[1].e.spec.half)+.45:.2;for(let l=-h+dm;l<=h-dm+.01;l+=(2*h-2*dm)/Math.max(4,Math.round(h*1.4)))put(p.x-p.tz*l,p.z+p.tx*l,p.y,0,e.id);
   for(const sd of[1,-1]){const w=walkOn(e.spec,sd);if(w<.9)continue;if(g&&g.some(o=>o.side===sd&&s>o.s0-1.5&&s<o.s1+1.5))continue;for(const l of m2?[h+w/2]:[h+.5,h+w/2,h+w-.3]){const x=p.x-p.tz*l*sd,z=p.z+p.tx*l*sd;if(!onCar(x,z,p.y,null,.1))put(x,z,p.y,1,e.id)}}}
   s+=s<e.ta+4||s>e.len-e.tb-4?.8:4}}
 for(const n of Ni.get(q)||[]){if(n.arms.some(a=>a.e.flag[a.dir===1?0:a.e.n]))continue;const R=(n.maxHalf||6)+5;for(let a=-R;a<=R;a+=1.3)for(let b=-R;b<=R;b+=1.3)if(a*a+b*b<R*R)put(n.x+a,n.z+b,net.nodeHeight(n,n.x+a,n.z+b),4,'n'+n.id)}
 const P=gb.p,G=gb.i,D=gb.d,NT=G.length/3;nt+=NT;
 for(let t=0;t<NT;t++){const a=G[t*3],b=G[t*3+1],c=G[t*3+2],ux=P[b*3]-P[a*3],uy=P[b*3+1]-P[a*3+1],uz=P[b*3+2]-P[a*3+2],vx=P[c*3]-P[a*3],vy=P[c*3+1]-P[a*3+1],vz=P[c*3+2]-P[a*3+2],n1=uy*vz-uz*vy,n2=uz*vx-ux*vz,n3=ux*vy-uy*vx,l=Math.hypot(n1,n2,n3);if(l<1e-4)continue;
  const s=src[t],mx=(P[a*3]+P[b*3]+P[c*3])/3,mz=(P[a*3+2]+P[b*3+2]+P[c*3+2])/3;if(!(l<1e9)){add('hibás csúcs',1,mx||0,mz||0,s);continue}
  if(gb.n[a*3+1]>.9&&n2/l<-.5&&l>.1&&mx>x0&&mx<x1&&mz>z0&&mz<z1&&s[0]!=='x')add('kifordított lap',l/2,mx,mz,s);
  if(s[0]!=='x'&&Math.abs(n2/l)<.2&&mx>x0&&mx<x1&&mz>z0&&mz<z1){ // álló fal: a teteje mellett legyen felület
   const o=[a,b,c].sort((i,j)=>P[j*3+1]-P[i*3+1]);if(P[o[0]*3+1]-P[o[1]*3+1]<.25&&Math.hypot(P[o[0]*3]-P[o[1]*3],P[o[0]*3+2]-P[o[1]*3+2])>.5&&P[o[0]*3+1]-P[o[2]*3+1]>.3&&D[a*4+2]!==26){const x=(P[o[0]*3]+P[o[1]*3])/2,z=(P[o[0]*3+2]+P[o[1]*3+2])/2,y=(P[o[0]*3+1]+P[o[1]*3+1])/2,L2=Math.hypot(n1,n3);const near1=net.nearest(x,z,20,y);if(near1&&!near1.flag){const A=X.length;put(x+n1/L2*.12,z+n3/L2*.12,y,2,s);if(X.length>A){put(x-n1/L2*.12,z-n3/L2*.12,y,3,s);if(X.length===A+1){X.pop();Z.pop();Y.pop();K.pop();I.pop()}}}}}}
 const m=X.length;ns+=m;const cells=new Map(),cw=Math.ceil(TILE/C)+2;for(let i=0;i<m;i++){const h=((X[i]-x0)/C|0)*cw+((Z[i]-z0)/C|0);const a=cells.get(h);a?a.push(i):cells.set(h,[i])}
 const top=new Float32Array(m).fill(-1e9),lay=new Int16Array(m).fill(-1),S=new Array(m),sec=new Float32Array(m).fill(-1e9),S2=new Array(m);
 for(let t=0;t<NT;t++){const a=G[t*3],b=G[t*3+1],c=G[t*3+2],ax=P[a*3],az=P[a*3+2],bx=P[b*3],bz=P[b*3+2],cx=P[c*3],cz=P[c*3+2],den=(bz-cz)*(ax-cx)+(cx-bx)*(az-cz);if(den>-1e-5&&den<1e-5)continue;if((bz-az)*(cx-ax)-(bx-ax)*(cz-az)<=0)continue; // hátlap: nem látszik
  const i0=Math.max(0,(Math.min(ax,bx,cx)-x0)/C|0),i1=Math.min(cw-1,(Math.max(ax,bx,cx)-x0)/C|0),j0=Math.max(0,(Math.min(az,bz,cz)-z0)/C|0),j1=Math.min(cw-1,(Math.max(az,bz,cz)-z0)/C|0);
  for(let i=i0;i<=i1;i++)for(let j=j0;j<=j1;j++){const l=cells.get(i*cw+j);if(l)for(const r of l){const u=((bz-cz)*(X[r]-cx)+(cx-bx)*(Z[r]-cz))/den,v=((cz-az)*(X[r]-cx)+(ax-cx)*(Z[r]-cz))/den;if(u<-1e-4||v<-1e-4||u+v>1.0001)continue;const y=u*P[a*3+1]+v*P[b*3+1]+(1-u-v)*P[c*3+1];if(y>Y[r]+2.2)continue;if(y>top[r]){sec[r]=top[r];S2[r]=S[r];top[r]=y;lay[r]=D[a*4+2];S[r]=src[t]}else if(y>sec[r]&&src[t]!==S[r]){sec[r]=y;S2[r]=src[t]}}}}
 for(let r=0;r<m;r++){const x=X[r],z=Z[r],y=Y[r],g=geo.groundAt(x,z),d=top[r]-y,i=I[r];
  if(K[r]===2){if(K[r+1]!==3)continue;const lo=Math.max(top[r],g),lo2=Math.max(top[r+1],g);if(lo<y-.12&&lo2<y-.12)add('szabadon álló fal',Math.min(y-lo,y-lo2),x,z,i);continue}
  if(K[r]===3)continue;
  if(d>-.45&&d<.8&&W.ground&&S[r]!=='x'){const o=W.ground(x,z,y+.3,{});if((o.type==='road'||o.type==='walk')&&Math.abs(o.y-top[r])>.09)add('fizikai felszín eltér',Math.abs(o.y-top[r]),x,z,i+' '+o.type+' '+S[r]+' '+lay[r])}
  if(K[r]===4)continue;
  if(K[r]===0){if(d<-.45)add('lyuk az úttesten',Math.min(9,-d),x,z,i);else if(lay[r]===L.WALK&&d>.05)add('járda az úttesten',d,x,z,i);else if(!asph.has(lay[r])&&d>.05&&S[r]!=='x')add('más elem az úttesten',d,x,z,i+' '+lay[r]+S[r]);else if(Math.abs(d)>.12)add('lépcső az úton',Math.abs(d),x,z,i+' '+S[r]+' '+d.toFixed(2)+' '+lay[r]);
   if(g>Math.max(top[r],y-.5)-.02)add('terep az úton',g-top[r]>9?9:g-top[r],x,z,i);if(top[r]-sec[r]<.007&&d>-.3&&S[r]!=='x'&&S[r]!==S2[r])add('villódzó úttest',1,x,z,S[r]+' '+S2[r])}
  else{if(d<-.45)add('hiányzó járda',Math.min(9,-d),x,z,i);else if(g>top[r]-.01)add('terep a járdán',g-top[r],x,z,i);if(top[r]-sec[r]<.007&&d>-.3&&S[r]!=='x'&&S[r]!==S2[r])add('villódzó járda',1,x,z,S[r]+' '+S2[r])}}}
const o={tiles,nt,ns,msN,nN,E:Object.fromEntries(Object.entries(E).map(([t,c])=>[t,{n:c.n,max:+c.max.toFixed(2),hely:[...c.hely.values()].sort((a,b)=>b[0]-a[0])}]))};fs.writeFileSync(new URL(OUT+'_'+k+'.json',import.meta.url),JSON.stringify(o));
if(k===0||N===1)console.log('idő',((Date.now()-t0)/1000).toFixed(0)+' s','csempe',tiles,'/',keys.length,'csomópont ms',(msN/nN).toFixed(2));
