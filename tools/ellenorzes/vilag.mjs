// a játék világának útfelületei böngésző nélkül: ROOT = kód helye, TERKEP = budapest | orszag
import './three.mjs';
const R=(process.env.ROOT||new URL('../..',import.meta.url).pathname.replace(/\/$/,''))+'/js/',T=process.env.TERKEP||'budapest';
globalThis.location={search:'?terkep='+T};globalThis.window=globalThis;globalThis.name='';if(!globalThis.navigator)globalThis.navigator={userAgent:'node'};globalThis.self=globalThis;
globalThis.document={createElement:()=>({getContext:()=>new Proxy({},{get:()=>()=>({})}),width:0,height:0})};
const I=(f)=>import('file://'+R+f);
export const BPM=T!=='orszag';
const {BpGeo}=await I('world/bpfold.js'),{Geography}=await I('world/geography.js'),{BpNet}=await I('world/bpnet.js'),{loadBp}=await I('world/bpadat.js'),{RoadNet}=await I('world/roadnet.js'),{Railway}=await I('world/railway.js'),lots=await I('world/lots.js'),kor=await I('world/korhaz.js'),{resolveTrams}=await I('world/roadmesh.js'),{makeOBB}=await I('core/utils.js'),{TramTracks}=await I('world/villamos.js');
export const rm=await I('world/roadmesh.js'),{GeoB}=await I('world/geobuilder.js'),{L}=await I('world/textures.js'),{TILE}=await I('config.js'),{WORLD}=await I('world/mapdata.js'),{emitRail,emitCrossing}=await I('world/railmesh.js'),{emitLot}=lots,{emitGate,emitEntrance}=kor,{listRealLandmarks,emitPortal,emitBridge}=await I('world/landmarks.js');
export async function build(){
 if(BPM)await loadBp();const geo=BPM?new BpGeo():new Geography(),net=BPM?new BpNet(geo):new RoadNet(geo);if(BPM){geo.net=net;for(const e of net.edges)if(e.tunnel)e.f0=e.flag.slice()}
 resolveTrams(net);const rail=net.rail=new Railway(net,geo),LT=lots.placeLots(net,geo),plots=LT.filter(l=>!l.real),real=LT.filter(l=>l.real);
 net.elevate([...plots.map(l=>({e:l.e,s0:l.s-l.w/2-4,s1:l.s+l.w/2+4})),...rail.flats()],rail.overs());rail.elevate();const gaps=new Map();
 for(const l of plots){lots.finishLot(net,l);gaps.set(l.e,[...(gaps.get(l.e)||[]),l.gap])}
 for(const c of rail.level)gaps.set(c.e,[...(gaps.get(c.e)||[]),...[1,-1].map(side=>({side,s0:c.s-c.ext,s1:c.s+c.ext}))]);
 for(const l of real)if(l.gate)gaps.set(l.e,[1,-1].map(side=>({side,s0:l.e.len-13,s1:l.e.len+1})));
 for(const [e,L] of gaps)e.cuts=[...new Set(L.flatMap(g=>[g.s0,g.s1]))].sort((a,b)=>a-b);
 if(BPM)for(const l of LT){const s=l.real?kor.campusStrip(l):lots.lotStrip(l),m=s.flat+4;geo.extra.insert(s,Math.min(s.ax,s.bx)-m,Math.min(s.az,s.bz)-m,Math.max(s.ax,s.bx)+m,Math.max(s.az,s.bz)+m)}else geo.carve([...net.strips(),...rail.strips(),...LT.map(lots.lotStrip)]);
 if(BPM){net.tram=new TramTracks(net);if(!process.env.VASUTNELKUL)net.rails=new (await I('world/vasut.js')).Rails(net);for(const s of [...net.tram.strips(),...(net.rails?net.rails.strips():[])])geo.extra.insert(s,Math.min(s.ax,s.bx)-9,Math.min(s.az,s.bz)-9,Math.max(s.ax,s.bx)+9,Math.max(s.az,s.bz)+9)}
 net.extendTunnels();let islands=null;if(BPM&&!process.env.SZIGETNELKUL){const {BpData}=await I('world/bpadat.js');if(BpData.islands){islands=new (await I('world/sziget.js')).Islands(net.tram,geo);net.tram.flush=true;net.tram.top3=(x,z,y)=>islands.high(x,z,y)}}const self={geo,net,rail,islands,tram:net.tram,lots:LT,gaps};if(!process.env.NOPHY){const {World}=await I('world/world.js');self.inGap=World.prototype.inGap;self.ground=World.prototype.ground;self._area=World.prototype._area}return self;
}
