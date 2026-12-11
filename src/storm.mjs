import * as T from 'three';

export const weather = {
  time: {value: 0},
  eye: {value: new T.Vector3()},
  basis: {value: new T.Matrix4()},
  lens: {value: new T.Vector2()},
  vortex: {value: new T.Vector2(23,-244)},
  translation: {value:new T.Vector2()},
  windBase: {value:new T.Vector2(4.5,-1.2)},
  cohesion: {value:new T.Vector4()},
  history: {value:new T.Vector4()},
  flash: {value: 0}
};

export const localWind=`
uniform vec2 vortex,windBase;
uniform vec4 cohesion;
uniform float time;
vec2 windAt(vec2 position){
  vec2 offset=position-vortex;
  float radius=length(offset);
  float inflow=exp(-radius*.0088);
  float wave=.82+.23*sin(dot(position,vec2(.057,.031))-time*.92)+.11*sin(dot(position,vec2(-.116,.163))-time*2.7);
  vec2 turn=vec2(-offset.y,offset.x)*inflow*(.27+.06*cohesion.w);
  return (windBase+turn-offset*inflow*.115)*wave;
}
`;

function track(t) {
  const p=t/43.;
  return [23+132*Math.sin(p)+19*Math.sin(p*2.2),-244-28*Math.sin(p*2.)+30*(1-Math.cos(p))+8*Math.sin(p*3.4)];
}
export function updateWeather(time, camera) {
  weather.time.value = time;
  weather.eye.value.copy(camera.position);
  weather.basis.value.copy(camera.matrixWorld);
  const vertical = Math.tan(T.MathUtils.degToRad(camera.fov * .5));
  weather.lens.value.set(vertical * camera.aspect, vertical);
  const [x,z]=track(time);
  const [aheadX,aheadZ]=track(time+.35);
  const [wakeX,wakeZ]=track(time-4.2);
  const [oldX,oldZ]=track(time-10.5);
  weather.vortex.value.set(x,z);
  weather.translation.value.set((aheadX-x)/.35,(aheadZ-z)/.35);
  weather.history.value.set(wakeX-x,wakeZ-z,oldX-x,oldZ-z);
  const pulse=.54+.28*Math.sin(time*.237-.55)+.15*Math.sin(time*.117+1.4);
  weather.cohesion.value.set(9*Math.sin(time*.106)+5*Math.sin(time*.231+.82),
    7*Math.sin(time*.132-1.33)+5*Math.sin(time*.25),.53+.29*Math.sin(time*.149-.65)+.13*Math.sin(time*.34),pulse);
  const shift=.21*Math.sin(time*.24)+.27*Math.sin(time*.103);
  const wind=4.4+1.35*pulse+.65*Math.sin(time*.81);
  weather.windBase.value.set(wind*Math.cos(shift),wind*Math.sin(shift)-1.23);
  const cycle = (time + 1.7) % 19.7;
  weather.flash.value = cycle < .68 ? Math.exp(-cycle * 17) * .58 + Math.exp(-Math.abs(cycle - .28) * 43) * .37 : 0;
}

const fract = (value) => value - Math.floor(value);
function seed(x,y,z) {
  let h = Math.imul(x + 223, 374761393) ^ Math.imul(y + 147, 668265263) ^ Math.imul(z + 91, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
function noiseTexture() {
  const size = 64;
const data = new Uint8Array(size ** 3 * 4);
  const buildCells=(period,channel)=>{
    const points=new Float32Array(period**3*3);
    for(let z=0;z<period;z++)for(let y=0;y<period;y++)for(let x=0;x<period;x++){
      const i=(x+period*(y+period*z))*3;
      points[i]=.18+.64*seed(x+channel+40,y,z);
      points[i+1]=.18+.64*seed(x,y+channel+77,z);
      points[i+2]=.18+.64*seed(x,y,z+channel+35);
    }
    return points;
  };
  const coarseCells=buildCells(8,8),fineCells=buildCells(16,14);
  const smoothCells=(x,y,z,points,period)=>{
    const ux=x*period/size,uy=y*period/size,uz=z*period/size;
    const ix=Math.floor(ux),iy=Math.floor(uy),iz=Math.floor(uz),mask=period-1;
    let nearest=4;
    for(let dz=-1;dz<=1;dz++)for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const gx=ix+dx,gy=iy+dy,gz=iz+dz;
      const index=((gx&mask)+period*((gy&mask)+period*(gz&mask)))*3;
      const a=gx+points[index]-ux,b=gy+points[index+1]-uy,c=gz+points[index+2]-uz;
      nearest=Math.min(nearest,a*a+b*b+c*c);
    }
    return 1-Math.min(1,Math.sqrt(nearest)*1.02);
  };
  const bands = [4,8,16,32].map(period => {
    const lattice = new Float32Array(period ** 3);
    for(let z=0;z<period;z++) for(let y=0;y<period;y++) for(let x=0;x<period;x++)
      lattice[x + period * (y + period * z)] = seed(x,y,z + period);
    return { lattice, period };
  });
  const mix = (a,b,t) => a+(b-a)*t;
  const curve = (t) => t*t*(3-2*t);
  let i=0;
  for(let z=0;z<size;z++) for(let y=0;y<size;y++) for(let x=0;x<size;x++) {
    let sum=0;
    for(let b=0;b<bands.length;b++) {
      const {period,lattice} = bands[b];
      const gx=x*period/size, gy=y*period/size, gz=z*period/size;
      const ix=gx|0, iy=gy|0, iz=gz|0, mask=period-1;
      const tx=curve(fract(gx)), ty=curve(fract(gy)), tz=curve(fract(gz));
      const a=ix, c=iy*period, e=iz*period*period;
      const d=((iy+1)&mask)*period, f=((iz+1)&mask)*period*period, aa=(ix+1)&mask;
      const near=mix(mix(lattice[a+c+e],lattice[aa+c+e],tx),mix(lattice[a+d+e],lattice[aa+d+e],tx),ty);
      const far=mix(mix(lattice[a+c+f],lattice[aa+c+f],tx),mix(lattice[a+d+f],lattice[aa+d+f],tx),ty);
      sum+=mix(near,far,tz)*[.44,.28,.18,.10][b];
    }
    data[i++]=Math.round(sum*255);
    data[i++]=Math.round(smoothCells(x,y,z,coarseCells,8)*255);
    data[i++]=Math.round(smoothCells(x,y,z,fineCells,16)*255);
    data[i++]=255;
  }
  const texture=new T.Data3DTexture(data,size,size,size);
  texture.format=T.RGBAFormat;
  texture.wrapS=texture.wrapT=texture.wrapR=T.RepeatWrapping;
  texture.minFilter=texture.magFilter=T.LinearFilter;
  texture.unpackAlignment=1;
  texture.needsUpdate=true;
  return texture;
}

const vertex = `
out vec2 uvScreen;
void main() {
  uvScreen = uv;
  gl_Position = vec4(position.xy, 0., 1.);
}`;

const shared = `
precision highp sampler3D;
in vec2 uvScreen;
out vec4 result;
uniform sampler2D depthMap;
uniform sampler3D turbulence;
uniform vec3 eye;
uniform mat4 basis;
uniform vec2 lens, vortex, planes,translation,windBase;
uniform vec4 cohesion,history;
uniform float time, flash;
float n3(vec3 p) { return texture(turbulence,p).r; }
vec3 ray(vec2 uv) { return normalize(vec3((uv*2.-1.) * lens, -1.)); }
float rayLength(float d,vec3 localRay) {
  return (planes.x * planes.y / (planes.y - d * (planes.y - planes.x))) / -localRay.z;
}
float jitter(vec2 pixel) {
  uvec2 p=uvec2(pixel);
  uint seed=p.x*1973u+p.y*9277u+26699u;
  uint state=seed*747796405u+2891336453u;
  uint word=((state>>((state>>28u)+4u))^state)*277803737u;
  return float((word>>22u)^word)*2.3283064365386963e-10;
}
`;

const volume = `
uniform int detail;
const float TOP=175.;
const vec3 lightDir=vec3(.698,.54,-.47);

vec2 bounds(vec3 origin,vec3 dir,vec3 low,vec3 high){
  vec3 inv=1./(dir+vec3(1e-7));
  vec3 a=(low-origin)*inv,b=(high-origin)*inv;
  vec3 near=min(a,b),far=max(a,b);
  return vec2(max(max(near.x,near.y),near.z),min(min(far.x,far.y),far.z));
}
vec2 ellipsoid(vec3 origin,vec3 dir,float extent){
  float a=dot(dir,dir),b=dot(origin,dir);
  float disc=b*b-a*(dot(origin,origin)-extent);
  if(disc<=0.)return vec2(1e7,-1e7);
  float end=sqrt(disc);
  return vec2((-b-end)/a,(-b+end)/a);
}
vec2 clipped(vec2 hit,float far){
  hit=vec2(max(hit.x,0.),min(hit.y,far));
  return hit.y<=hit.x?vec2(1e7,-1e7):hit;
}
vec2 rotate2(vec2 q,float angle){
  float c=cos(angle),s=sin(angle);
  return vec2(c*q.x-s*q.y,s*q.x+c*q.y);
}
vec2 axis(float h) {
  float waist=(h-.32)*4.2;
  float bend=42.*exp(-7.7*h)-18.*exp(-waist*waist)
     +15.*sin(h*5.2)-25.*pow(h,5.);
  bend+=3.9*sin(time*.35+h*9.)*sin(h*3.14159);
  vec2 shape=vec2(bend,12.*sin(h*3.)-10.*h+4.0*sin(time*.27+4.*h)*h);
  float lag=h*h*(3.-2.*h);
  shape+=history.xy*lag*.79+history.zw*pow(h,4.8)*.21;
  shape+=cohesion.xy*(.36*h+.58*sin(2.8*h)*sin(2.8*h))+
    vec2(2.8*sin(time*.32-h*4.),3.26*cos(time*.27-h*3.7))*sin(h*3.14159);
  return shape;
}
void scatter(inout vec4 total,float extinction,float stride,vec3 light){
  float alpha=1.-exp(-extinction*stride);
  total.rgb+=(1.-total.a)*alpha*light;
  total.a+=(1.-total.a)*alpha;
}
void debrisCloud(inout vec4 total,vec3 origin,vec3 dir,float far,float dither){
  vec3 local=origin-vec3(axis(0.).x,0.,0.);
  vec2 hit=clipped(bounds(local,dir,vec3(-117.,-2.,-99.),vec3(139.,45.,103.)),far);
  if(hit.x>hit.y)return;
  int count=detail==0?10:17;
  float stride=(hit.y-hit.x)/float(count);
  for(int i=0;i<17;i++){
    if(i>=count||total.a>.997)break;
    vec3 p=local+dir*(hit.x+(float(i)+dither)*stride);
    vec2 travel=normalize(translation+vec2(.001));
    float trail=clamp(-dot(p.xz,travel)/77.,0.,1.);
    vec2 turbulent=p.xz-history.xy*trail*.55+windBase*trail*.43;
    float r=length(turbulent);
    float helix=time*.29+r*.021-p.y*.065;
    vec2 swirl=rotate2(turbulent,helix);
    float sheets=n3(vec3(swirl.x*.014,p.y*.043-time*.009,swirl.y*.012));
    float grit=n3(p*vec3(.056,.096,.056)+vec3(-time*.022,0.,time*.006));
    vec2 foot=rotate2(turbulent,-atan(travel.y,travel.x));
    float spread=1.-length(vec3((foot.x+22.)*.0081,p.y*.031,foot.y*.015));
    float coneA=time*1.38+1.4;
    float coneB=time*1.07+4.8;
    vec2 subA=vec2(cos(coneA),sin(coneA))*(12.+cohesion.w*12.);
    vec2 subB=vec2(cos(coneB),sin(coneB))*(19.+cohesion.w*9.);
    float eddies=exp(-length(turbulent-subA)*.135)+exp(-length(turbulent-subB)*.168);
    float plumes=smoothstep(.015,.49,spread+(sheets-.58)*1.31+(grit-.53)*.30);
    float wall=exp(-r*.032)*exp(-max(0.,p.y)*.048);
    float swirlColumn=eddies * pow(max(0.,sheets-.25),1.45) * .093 * exp(-max(0.,p.y)*.049);
    float dust=(.031+.046*wall)*plumes*exp(-max(0.,p.y)*(.061-.016*sheets))+swirlColumn*(.53+cohesion.w);
    float sunlight=.30+.40*sheets+.30*grit;
    float lit=dot(normalize(vec3(turbulent.x,7.,turbulent.y)),lightDir)*.5+.5;
    float pocket=exp(-.88*wall-.91*plumes*(1.-lit));
    float colorMix=sunlight*(.54+.46*pocket);
    vec3 color=mix(vec3(.105,.089,.066),vec3(.389,.333,.239),colorMix);
    scatter(total,dust,stride,color+flash*.14);
  }
}
float shaftRadius(float h){
  float waist=9.2+17.6*pow(h,1.30);
  float shoulder=23.0*smoothstep(.47,1.,h)+20.0*pow(h,8.);
  float groundBulge=6.7*exp(-18.*h);
  float breathing=.84+.35*cohesion.z+.042*sin(time*.36-h*4.2);
  return (waist+shoulder+groundBulge)*breathing;
}
vec3 ascendingFlow(vec3 p,vec2 q,float radius){
  float height=p.y/TOP;
  float angularSpeed=.46*time+1.18*height+.39*sin(time*.213+height*3.4);
  vec2 twist=rotate2(q,angularSpeed);
  float rising=p.y*.013-time*.040;
  vec3 world=vec3(twist.x*.016,rising,twist.y*.016);
  vec3 drift=vec3(q.x*.007,p.y*.010-time*.021,q.y*.007)+vec3(.37,0.,.21);
  vec3 eddies=texture(turbulence,drift).rgb-.5;
  return world+eddies.zxy*vec3(.094,.118,.087)+vec3(.057,.0,radius*.00047);
}
vec2 condensation(vec3 p,vec2 q,float h,float radius){
  float r=length(q);
  if(r>radius*1.50+8.)return vec2(0.);
  vec3 flow=ascendingFlow(p,q,r);
  vec3 large=texture(turbulence,flow).rgb;
  vec3 fine=texture(turbulence,flow*2.63+vec3(.38,.57,.16)).rgb;
  float crumbs=texture(turbulence,flow*5.46+vec3(fine.r*.06,.18,.68)).b;
  float wrinkle=(large.g-.51)*(.30*radius+4.4)+(large.r-.52)*(.17*radius+5.3);
  float cells=(fine.g-.52)*(.10*radius+2.7)+(crumbs-.49)*1.5;
  float edge=radius-r+wrinkle+cells;
  float softEdge=1.84+.047*radius;
  float core=smoothstep(-softEdge,softEdge*1.25,edge);
  float sheet=max(0.,r-radius*.79);
  float curls=smoothstep(.54,.81,large.g*.52+large.r*.48+(fine.r-.5)*.28);
  float splinter=smoothstep(.47,.72,crumbs*.48+fine.b*.52)*curls;
  float falloff=exp(-sheet/(2.4+.16*radius));
  float fringe=splinter*falloff*(1.-core*.82);
  float risingTail=smoothstep(-1.5,15.0*(1.-cohesion.z)+1.5,p.y);
  float link=1.-smoothstep(157.,181.,p.y);
  float moisture=.77+.42*large.r+.27*large.g+.16*(fine.r-.5);
  float sigma=(core*.146*moisture+fringe*.116)*link*(.43+.57*risingTail);
  return vec2(sigma,clamp((edge+softEdge)/(radius+softEdge),0.,1.));
}
float cloudTransmittance(vec3 p,vec2 q,float h,float width,float edge){
  vec2 sunXZ=lightDir.xz;
  float aa=dot(sunXZ,sunXZ);
  vec2 axisTilt=(axis(min(h+.043,1.))-axis(max(h-.043,0.)))/15.1;
  vec2 toward=sunXZ-axisTilt*lightDir.y;
  float alignment=dot(q,toward);
  aa=max(.19,dot(toward,toward));
  float farWall=max(0.,(sqrt(max(0.,alignment*alignment+aa*(width*width-dot(q,q))))-alignment)/aa);
  float tau=max(0.,farWall-4.)*.109;
  if(edge < .77){
    vec3 p0=p+lightDir*2.65;
    float h0=clamp(p0.y/TOP,0.,1.);
    vec2 q0=p0.xz-axis(h0);
    float w0=shaftRadius(h0);
    tau+=condensation(p0,q0,h0,w0).x*4.2;
    if(detail>0 && farWall>4.5){
      vec3 p1=p+lightDir*8.3;
      float h1=clamp(p1.y/TOP,0.,1.);
      tau+=condensation(p1,p1.xz-axis(h1),h1,shaftRadius(h1)).x*6.1;
    }
  }
  return exp(-tau);
}
vec4 funnelSample(vec3 p,vec3 rayDirection){
  float h=clamp(p.y/TOP,0.,1.);
  vec2 q=p.xz-axis(h);
  float width=shaftRadius(h);
  vec2 medium=condensation(p,q,h,width);
  if(medium.x<.0004)return vec4(0.);
  float pathLight=cloudTransmittance(p,q,h,width,medium.y);
  float ambient=exp(-1.56*medium.y);
  float cosine=clamp(dot(rayDirection,lightDir),-.96,.96);
  float phase=(1.-.37*.37)/pow(1.+.37*.37-.74*cosine,1.5);
  float softShadow=smoothstep(.53,.94,h)*.43;
  float warmDust=1.-smoothstep(3.,61.,p.y);
  vec3 fill=mix(vec3(.022,.029,.029),vec3(.047,.044,.034),warmDust);
  vec3 direct=mix(vec3(.183,.211,.226),vec3(.266,.246,.199),warmDust);
  float directEnergy=pathLight*(.37+.247*phase)*(1.-softShadow);
  float screen=exp(-medium.y*4.6)*(.057+.085*pathLight);
  float variation=n3(p*vec3(.019,.022,.019)-vec3(time*.010,time*.032,0.));
  vec3 color=fill*(.63+.69*ambient)*(.80+.43*variation)+direct*(directEnergy+screen);
  color+=flash*(.072+.20*pathLight)*vec3(.74,.87,1.);
  return vec4(color,medium.x);
}

vec2 cloudOffset(){ return history.xy*.88+history.zw*.23+cohesion.xy*.67; }
vec4 bankSample(vec3 p){
  p.xz-=cloudOffset();
  vec3 base=vec3((p.x+178.)*.00323,(p.y-242.)*.0076,(p.z+69.)*.00427);
  base.x+=.24*base.z;
  base.y+=.31*base.x;
  vec3 wall=vec3((p.x+34.)*.0097,(p.y-174.)*.0202,(p.z+3.)*.0106);
  wall.y+=.27*wall.x;
  vec3 inlet=vec3((p.x-44.)*.0077,(p.y-248.)*.0126,(p.z+75.)*.0068);
  inlet.y-=.38*inlet.x;
  float broad=1.-length(base), collar=1.-length(wall), inflow=1.-length(inlet);
  float bulk=max(broad,max(collar*.90,inflow*.76));
  if(bulk<-.40)return vec4(0.);
  vec3 pFlow=p*vec3(.0040,.0065,.0043)
    +vec3(-time*.0033+sin(time*.2)*.06,time*.0011,time*.0018);
  vec2 relief=rotate2(p.xz+vec2(40.,16.),time*.072+p.y*.009);
  vec3 wallFlow=vec3(relief.x*.0052,p.y*.0093-time*.0015,relief.y*.0053);
  float spin=smoothstep(.11,.80,collar)*(1.-smoothstep(188.,253.,p.y));
  vec3 flow=mix(pFlow,wallFlow,spin*.72);
  float lobes=n3(flow);
  float shear=n3(flow*2.18+vec3(.37,.023,.72));
  float curls=n3(flow*4.2+vec3(shear*.12,0.,.46));
  float b=bulk+(lobes-.52)*1.19+(shear-.50)*.53+(curls-.52)*.25;
  float dense=smoothstep(-.048,.22,b);
  if(dense<.0008)return vec4(0.);
  float sunSide=n3(flow+vec3(.028,.035,-.022));
  float shape=clamp(.5+(lobes-sunSide)*4.9+(shear-.51)*.77,0.,1.);
  float rim=exp(-max(0.,b)*4.2)*shape;
  float ceiling=smoothstep(138.,266.,p.y);
  vec3 deep=mix(vec3(.013,.018,.022),vec3(.044,.058,.068),ceiling*.65);
  vec3 daylight=mix(vec3(.095,.121,.133),vec3(.27,.319,.346),smoothstep(-40.,207.,p.x+32.*shear));
  vec3 color=deep+daylight*(.17+.69*rim+.085*shear);
  color+=flash*vec3(.36,.42,.50)*(.47+lobes*.68);
  return vec4(color,dense*(.075+lobes*.035));
}
vec2 stormBankBounds(vec3 origin,vec3 dir,float far){
  origin.xz-=cloudOffset();
  vec3 u=vec3(.00323,.0076,.00427),v=vec3(.0097,.0202,.0106),w=vec3(.0077,.0126,.0068);
  vec3 o=(origin+vec3(178.,-242.,69.))*u,a=dir*u;
  vec3 q=(origin+vec3(34.,-174.,3.))*v,b=dir*v;
  vec3 r=(origin+vec3(-44.,-248.,75.))*w,c=dir*w;
  o.x+=.24*o.z;a.x+=.24*a.z;
  o.y+=.31*o.x;a.y+=.31*a.x;
  q.y+=.27*q.x;b.y+=.27*b.x;
  r.y-=.38*r.x;c.y-=.38*c.x;
  vec2 body=ellipsoid(o,a,1.93),wall=ellipsoid(q,b,2.07),inflow=ellipsoid(r,c,2.27);
  return clipped(vec2(min(body.x,min(wall.x,inflow.x)),max(body.y,max(wall.y,inflow.y))),far);
}
void stormVolume(inout vec4 total,vec3 origin,vec3 dir,float far,float dither){
  vec2 shaft=clipped(bounds(origin,dir,vec3(-117.,-4.,-97.),vec3(105.,182.,93.)),far);
  vec2 bank=stormBankBounds(origin,dir,far);
  float stepShaft=max(detail==0?2.02:1.11,(shaft.y-shaft.x)/(detail==0?33.:56.));
  float stepBank=max(detail==0?6.0:4.2,(bank.y-bank.x)/(detail==0?27.:42.));
  float t=min(shaft.x,bank.x),end=max(shaft.y,bank.y);
  for(int i=0;i<108;i++){
    if(t>=end||total.a>.994)break;
    bool inShaft=t>=shaft.x&&t<shaft.y;
    bool inBank=t>=bank.x&&t<bank.y;
    if(!inShaft&&!inBank){
      t=max(t+.01,min(t<shaft.x?shaft.x:1e7,t<bank.x?bank.x:1e7));
      continue;
    }
    float stride=inShaft?stepShaft:stepBank;
    if(!inShaft&&t<shaft.x)stride=min(stride,shaft.x-t);
    stride=min(stride,end-t);
    vec3 p=origin+dir*(t+stride*dither);
    vec4 core=inShaft?funnelSample(p,dir):vec4(0.);
    vec4 cloud=inBank?bankSample(p):vec4(0.);
    float density=core.a+cloud.a;
    if(density>.0002){
      vec3 ink=(core.rgb*core.a+cloud.rgb*cloud.a)/density;
      scatter(total,density,stride,ink);
    }
    t+=max(stride,.012);
  }
}
void distantRain(inout vec4 total,vec3 origin,vec3 dir,float far){
  if(total.a>.995)return;
  vec3 q=origin-vec3(-148.,0.,-131.);
  vec2 hit=clipped(ellipsoid(q*vec3(.008,.0072,.013),dir*vec3(.008,.0072,.013),1.1),far);
  if(hit.x>=hit.y)return;
  float stride=hit.y-hit.x;
  vec3 p=q+dir*(hit.x+stride*.51);
  vec3 slant=vec3(p.x-p.y*.34,p.y,p.z+p.y*.16);
  float bands=n3(slant*vec3(.021,.0041,.012)+vec3(-time*.009,0.,time*.004));
  float natural=smoothstep(.34,.69,bands*.78+n3(slant*vec3(.009,.009,.016))*.22);
  scatter(total,natural*.0035,stride,vec3(.34,.377,.386)+flash*.13);
}
void main(){
  vec3 localRay=ray(uvScreen);
  vec3 dir=mat3(basis)*localRay;
  float depth=texture(depthMap,uvScreen).r;
  float far=depth>.999998?3300.:rayLength(depth,localRay);
  vec3 origin=eye-vec3(vortex.x,0.,vortex.y);
  vec4 total=vec4(0.);
  float grain=.412+.176*jitter(gl_FragCoord.xy);
  debrisCloud(total,origin,dir,far,grain);
  stormVolume(total,origin,dir,far,1.-grain);
  distantRain(total,origin,dir,far);
  result=total;
}

`;

const composite = `
uniform sampler2D surfaceMap, volumeMap;
uniform vec2 volumeSize;
vec3 backdrop(vec3 dir) {
  float height=max(0.,dir.y);
  vec3 low=vec3(.62,.667,.669);
  vec3 high=vec3(.27,.365,.424);
  vec3 base=mix(low,high,pow(height,.67));
  float t=950./max(.09,dir.y+.32);
  vec3 p=(eye+dir*t)*vec3(.00062,.001,.00062);
  float shape=n3(p*vec3(.73,1.53,.73)+vec3(-time*.0014,0.,time*.0007));
  float layers=shape*.55+n3(p*2.48+.63)*.28+n3(p*5.1+.33)*.17;
  float deck=smoothstep(.26,.66,layers);
  base=mix(base,mix(vec3(.277,.316,.354),vec3(.81,.827,.813),deck),.65);
  float veils=n3(dir*vec3(.96,2.6,1.)+vec3(time*.001,.13,.58));
  return base*mix(.81,1.04,veils)+flash*.12;
}
vec4 readVolume(float depth) {
  vec2 stepSize=1./volumeSize;
  vec2 center=(floor(uvScreen*volumeSize)+.5)*stepSize;
  float d=texture(depthMap,center).r;
  if(abs(d-depth)<.00034) return texture(volumeMap,uvScreen);
  vec4 sum=vec4(0.);
  float weights=0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
    vec2 p=center+vec2(float(x),float(y))*stepSize;
    float delta=abs(texture(depthMap,p).r-depth);
    float w=max(0.,1.-length((p-uvScreen)*volumeSize)*.45)*exp(-delta*4800.);
    sum+=texture(volumeMap,p)*w;
    weights+=w;
  }
  return weights>.004?sum/weights:texture(volumeMap,uvScreen)*smoothstep(110.,390.,rayLength(depth,ray(uvScreen)));
}
void main(){
  vec3 localRay=ray(uvScreen), dir=mat3(basis)*localRay;
  float depth=texture(depthMap,uvScreen).r;
  bool sky=depth>.999998;
  float distanceTo=rayLength(depth,localRay);
  vec3 color=backdrop(dir);
  if(!sky) {
    vec3 surface=texture(surfaceMap,uvScreen).rgb;
    float falloff=1.-exp(-distanceTo*(.00066+.0014*exp(-max(0.,eye.y+dir.y*distanceTo*.5)*.11)));
    float bands=n3(vec3(dir.x*.58-dir.y*.35-time*.008,dir.y*1.8,dir.z*.64));
    vec3 haze=mix(vec3(.40,.448,.441),color,.40);
    color=mix(surface,haze,falloff*(.39+bands*.61));
  }
  vec4 storm=readVolume(depth);
  color=color*(1.-storm.a)+storm.rgb;
  float vignette=1.-.21*pow(length((uvScreen-.5)*vec2(1.13,.88)),1.7);
  color=max(vec3(0.),color*vignette);
  color=mix(color*12.92,1.055*pow(color,vec3(.4166667))-.055,step(.0031308,color));
  color+=(jitter(gl_FragCoord.xy)-.5)*.019;
  result=vec4(color,1.);
}
`;

export function createAtmosphere(renderer, camera) {
  const terrain = new T.WebGLRenderTarget(1,1, {depthBuffer: true});
  terrain.samples = Math.min(2, renderer.getContext().getParameter(renderer.getContext().MAX_SAMPLES));
  terrain.depthTexture = new T.DepthTexture(1,1,T.UnsignedIntType);
  terrain.depthTexture.minFilter=terrain.depthTexture.magFilter=T.NearestFilter;
  const cloudColor=renderer.extensions.has("EXT_color_buffer_float")?T.HalfFloatType:T.UnsignedByteType;
  const cloudsTarget = new T.WebGLRenderTarget(1,1,{depthBuffer:false,type:cloudColor});
  const base = { ...weather, turbulence: {value:noiseTexture()}, depthMap:{value:terrain.depthTexture}, planes:{value:new T.Vector2(camera.near,camera.far)} };
  const size={value:new T.Vector2()};
  const surfaceSize={value:new T.Vector2()};
  const detail={value:1};
  const fullScreen=new T.PlaneGeometry(2,2);
  const screenCamera=new T.Camera();
  const createPass=(code,uniforms)=>{
    const scene=new T.Scene();
    const mesh=new T.Mesh(fullScreen,new T.ShaderMaterial({
      uniforms, vertexShader:vertex, fragmentShader:shared+code, depthTest:false, depthWrite:false, glslVersion:T.GLSL3, toneMapped:false
    }));
    mesh.frustumCulled=false;
    scene.add(mesh);
    return scene;
  };
  const scatter = createPass(volume, {...base,detail});
  const screen = createPass(composite, {...base,volumeSize:size,surfaceMap:{value:terrain.texture},volumeMap:{value:cloudsTarget.texture}});
  return {
    occlusion: {sceneDepth:base.depthMap,surfaceSize},
    resize(width,height,volumeScale,highDetail) {
      surfaceSize.value.set(width,height);
      terrain.setSize(width,height);
      const w=Math.max(1,Math.round(width*volumeScale)), h=Math.max(1,Math.round(height*volumeScale));
      cloudsTarget.setSize(w,h);
      size.value.set(w,h);
      detail.value=highDetail?1:0;
    },
    render(scene, precipitation) {
      renderer.setRenderTarget(terrain);
      renderer.render(scene,camera);
      renderer.setRenderTarget(cloudsTarget);
      renderer.render(scatter,screenCamera);
      renderer.setRenderTarget(null);
      renderer.render(screen,screenCamera);
      renderer.autoClear=false;
      renderer.render(precipitation,camera);
      renderer.autoClear=true;
    }
  };
}
