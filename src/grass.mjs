import * as T from 'three';
import { weather, localWind } from './storm.mjs';
import { assembleMeadowAtlas } from './meadow-atlas.mjs';

const atlasSize=2048;
// Rows follow five differently shaped blades in the photographed atlas.
const blades=[
  [[1952,87,24],[1620,89,29],[1210,99,37],[785,116,41],[420,146,47],[230,185,52],[119,257,41],[32,345,15]],
  [[1630,326,23],[1390,325,24],[1150,330,33],[846,346,28],[596,368,28],[435,451,33],[380,545,29],[338,608,14]],
  [[1484,758,25],[1314,766,29],[1105,787,33],[947,798,33],[751,814,27],[598,824,19],[518,808,18],[475,758,15]],
  [[1829,1409,26],[1520,1407,27],[1210,1402,27],[900,1393,24],[590,1387,19],[442,1425,30],[383,1554,34],[350,1681,19]],
  [[2037,1948,27],[1700,1906,38],[1390,1901,42],[1060,1903,56],[741,1907,55],[430,1924,25],[220,1890,27],[46,1765,18]]
];

const grassVertex=localWind+`
attribute vec4 plant;
attribute vec4 look;
uniform vec3 photos[25];
uniform vec4 shape[25];
uniform float startFade,endFade;
varying vec2 atlasUV;
varying vec3 bladeNormal, bladeTangent;
varying float growth,colorVariation,proximity,wetness;
void main(){
  vec2 anchor=plant.xz;
  float distanceSquared=dot(anchor-cameraPosition.xz,anchor-cameraPosition.xz);
  float scale=plant.w;
  scale*=1.-smoothstep(startFade*startFade,endFade*endFade,distanceSquared);
  vec2 sideways=look.xy,facing=vec2(-sideways.y,sideways.x);
  #ifdef SEED_HEADS
    float level=position.y;
    float width=position.x+.052*level;
    float bladeLean=level*level*.17;
    atlasUV=uv;
  #else
    int k=int(look.w)*5+int(position.y);
    vec4 silhouette=shape[k];
    float level=silhouette.x;
    float width=silhouette.y+position.x*silhouette.z;
    float bladeLean=level*level*.51;
    vec3 area=photos[k];
    atlasUV=vec2(area.x+position.x*area.z,area.y);
  #endif
  vec2 gust=windAt(anchor);
  float speed=length(gust),fold=level*level;
  vec2 deform=gust*fold*(.052+look.z*.068)*scale;
  vec2 twist=sideways*sin(time*(3.8+look.z*3.)+anchor.x*2.9+anchor.y*.61+level*3.1)*fold*.042*scale;
  vec3 world=plant.xyz;
  world.xz+=sideways*width*scale+facing*bladeLean*scale+deform+twist;
  world.y+=level*scale*(1.-min(.70,speed*fold*.047));
  vec3 tangent=vec3(facing.x*.29+gust.x*level*.13,1.-min(.65,speed*fold*.055),facing.y*.29+gust.y*level*.13);
  bladeTangent=normalize(tangent);
  bladeNormal=normalize(cross(vec3(sideways.x,0.,sideways.y),bladeTangent));
  growth=level;
  colorVariation=look.z;
  proximity=distanceSquared;
  wetness=clamp(speed*.095,0.,1.);
  gl_Position=projectionMatrix*viewMatrix*vec4(world,1.);
}
`;

const grassFragment=`
uniform sampler2D blades,cutout,normalMap;
uniform float flash;
varying vec2 atlasUV;
varying vec3 bladeNormal,bladeTangent;
varying float growth,colorVariation,proximity,wetness;
void main(){
  float mask=texture2D(cutout,atlasUV).g;
  float feather=max(.02,fwidth(mask)*.46);
  float sliced=smoothstep(.30-feather,.30+feather,mask);
  if(sliced<.10)discard;
  vec3 photograph=texture2D(blades,atlasUV).rgb;
  vec3 n=bladeNormal;
  if(proximity<441.){
    vec3 mapped=texture2D(normalMap,atlasUV).xyz*2.-1.;
    vec3 across=normalize(cross(bladeTangent,bladeNormal));
    n=normalize(across*mapped.x*.54+bladeTangent*mapped.y*.43+bladeNormal*mapped.z);
  }
  if(!gl_FrontFacing)n*=-1.;
  vec3 day=vec3(.42,.80,-.43);
  float light=.53+.42*max(0.,dot(n,day))+.25*max(0.,dot(-n,day));
  float root=mix(.52,1.,smoothstep(0.,.57,growth));
  float dry=smoothstep(.61,.98,colorVariation)*smoothstep(.17,.93,growth);
  vec3 wetLeaf=photograph*vec3(.72,.91,.70);
  vec3 straw=vec3(.34,.273,.126)*(.64+photograph.g*.81);
  vec3 color=mix(wetLeaf,straw,dry*.73)*root*light*(1.04-.12*wetness);
  color+=vec3(.020,.028,.008)*growth;
  color+=flash*.13+pow(abs(dot(n,day)),8.)*(.024+.033*wetness)*growth;
  gl_FragColor=vec4(color,sliced);
  #include <colorspace_fragment>
}
`;

const seedFragment=`
    varying vec2 atlasUV;
    varying float colorVariation;
    uniform float flash;
    void main(){
      float u=atlasUV.x-.5,v=atlasUV.y;
      float kernel=0.;
      for(int i=0;i<7;i++){
        float step=float(i);
        float height=.744+step*.035;
        float side=mod(step,2.)<.5?-.095:.095;
        vec2 p=vec2((u-side*(1.-step*.09))*3.8,(v-height)*23.);
        kernel=max(kernel,1.-smoothstep(.64,1.16,length(vec2(p.x+(side*2.)*p.y,p.y))));
      }
      float stem=(1.-smoothstep(.028,.073,abs(u)))*(1.-smoothstep(.96,1.,v));
      float cover=max(stem,kernel*.93);
      if(cover<.09)discard;
      vec3 grass=mix(vec3(.090,.098,.040),vec3(.205,.148,.062),colorVariation);
      vec3 seeds=mix(vec3(.276,.226,.105),vec3(.43,.328,.147),colorVariation);
      gl_FragColor=vec4(mix(grass,seeds,kernel)+flash*.11,cover);
      #include <colorspace_fragment>
    }`;
const meadowVertex=localWind+`
attribute vec4 plant;
attribute vec4 look;
uniform float startFade,endFade;
varying vec2 clusterUV;
varying float bladeLevel,tone,distanceSquared,sideLight;
void main(){
  vec2 anchor=plant.xz;
  vec2 eyeDelta=anchor-cameraPosition.xz;
  distanceSquared=dot(eyeDelta,eyeDelta);
  float fade=1.-smoothstep(startFade*startFade,endFade*endFade,distanceSquared);
  float height=plant.w*fade;
  vec2 sideways=position.z>.5 ? vec2(-look.y,look.x) : look.xy;
  vec2 facing=vec2(-sideways.y,sideways.x);
  float level=position.y;
  float fold=level*level;
  vec2 gust=windAt(anchor);
  float speed=length(gust);
  float sway=.074+.029*sin(time*2.6+look.z*17.2+anchor.x*.173+anchor.y*.08);
  float width=height*(1.75+look.z*.48);
  vec3 p=plant.xyz;
  p.xz+=sideways*position.x*width*(.84+level*.21);
  p.xz+=gust*height*fold*sway+facing*height*fold*.22;
  p.y+=height*(level-.046)*(1.-min(.48,speed*fold*.034));
  float row=mod(look.w+position.z*3.,8.);
  vec2 tile=vec2(mod(row,4.),1.-floor(row*.25));
  clusterUV=(tile+mix(vec2(.026,.065),vec2(.974,.974),uv))*vec2(.25,.5);
  bladeLevel=level;
  tone=look.z;
  sideLight=abs(dot(facing,vec2(.56,-.83)));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}
`;

const meadowFragment=`
uniform sampler2D clusters;
uniform float flash;
varying vec2 clusterUV;
varying float bladeLevel,tone,distanceSquared,sideLight;
void main(){
  vec4 sampleColor=texture2D(clusters,clusterUV);
  float alpha=sampleColor.a;
  float thin=max(.029,fwidth(alpha)*.32);
  float threshold=mix(.19,.115,smoothstep(90.,1700.,distanceSquared));
  float coverage=smoothstep(threshold-thin,threshold+thin,alpha)
    *mix(.71,1.,smoothstep(.11,.58,alpha));
  if(coverage<.10)discard;
  float young=smoothstep(.03,.96,tone);
  vec3 tint=mix(vec3(.77,1.04,.70),vec3(.98,1.11,.73),young);
  float light=.72+.21*sideLight+.11*bladeLevel;
  float groundShade=mix(.45,1.,smoothstep(0.,.49,bladeLevel));
  vec3 color=sampleColor.rgb*tint*light*groundShade;
  float pale=smoothstep(.11,.35,sampleColor.g);
  color+=(vec3(.015,.023,.006)*pale+flash*.09)*(.28+.72*bladeLevel);
  gl_FragColor=vec4(color,coverage);
  #include <colorspace_fragment>
}
`;

function clusterGeometry(){
  const geo=new T.BufferGeometry();
  const positions=[],uv=[],faces=[];
  for(let crossing=0;crossing<2;crossing++){
    const start=positions.length/3;
    for(const y of [0,.57,1])for(const x of [-.5,.5]){
      positions.push(x,y,crossing);
      uv.push(x+.5,y);
    }
    for(let n=start;n<start+4;n+=2)faces.push(n,n+1,n+2,n+1,n+3,n+2);
  }
  geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));
  geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geo.setIndex(faces);
  return geo;
}

const tileSize=24;
const drawRange=106;
const fadeRange=76;
const foliageRows=[0,2,4,6,7];
const extent={x0:-432,x1:432,z0:-504,z1:204};
const corners=[-1,1];

function prepareBladeProfiles(){
  const photos=[],shape=[],points=[],triangles=[];
  for(const profile of blades){
    const [bottom,baseX]=profile[0];
    const length=bottom-profile.at(-1)[0];
    for(const row of foliageRows){
      const [y,x,half]=profile[row];
      photos.push(new T.Vector3(x/atlasSize,1-y/atlasSize,half/atlasSize));
      shape.push(new T.Vector4((bottom-y)/length,(x-baseX)/length*1.35,half/length*1.35,0));
    }
  }
  for(let row=0;row<foliageRows.length;row++){
    for(const side of corners)points.push(side,row,0);
    if(row>0){
      const j=row*2;
      triangles.push(j-2,j-1,j,j-1,j+1,j);
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3));
  geometry.setIndex(triangles);
  return {photos,shape,geometry};
}

export function addGrass(scene,surfaces,paving,rand,groundHeight,roadZ){
  const {photos,shape,geometry}=prepareBladeProfiles();
  const commonUniforms={...weather,photos:{value:photos},shape:{value:shape},
    startFade:{value:fadeRange},endFade:{value:drawRange}};
  const material=new T.ShaderMaterial({
    uniforms:{...commonUniforms,blades:{value:surfaces.blades},cutout:{value:surfaces.grassMask},normalMap:{value:surfaces.grassNormals}},
    vertexShader:grassVertex,fragmentShader:grassFragment,side:T.DoubleSide,alphaToCoverage:true
  });
  const seedMaterial=new T.ShaderMaterial({
    defines:{SEED_HEADS:1},uniforms:commonUniforms,
    vertexShader:grassVertex,fragmentShader:seedFragment,side:T.DoubleSide,alphaToCoverage:true
  });
  const clusters=clusterGeometry();
  const meadow=new T.ShaderMaterial({
    uniforms:{...commonUniforms,clusters:{value:assembleMeadowAtlas(surfaces,blades)}},
    vertexShader:meadowVertex,fragmentShader:meadowFragment,side:T.DoubleSide,alphaToCoverage:true
  });
  const seedGeometry=new T.PlaneGeometry(.090,1,1,5);
  seedGeometry.translate(0,.5,0);
  const surface=paving.image;
  const paved=surface.getContext('2d').getImageData(0,0,surface.width,surface.height).data;
  function chooseSpot(x,z){
    const edge=Math.abs(z-roadZ(x));
    if(edge<4.45)return false;
    if(z>-78&&z<104&&Math.abs(x+23+Math.sin(z*.051)*2.2)<1.37)return false;
    if(z<-80&&z>-112&&Math.min(Math.abs(x-9),Math.abs(x+62),Math.abs(x-51))<2.)return false;
    if(x>-170&&x<170&&z>-184&&z<-61){
      const px=Math.floor((x+170)/340*surface.width),py=Math.floor((z+184)/123*surface.height);
      if(paved[(py*surface.width+px)*4]>82)return false;
    }
    return true;
  }
  const tiles=[];
  let capacity=0;
  for(let z=extent.z0;z<extent.z1;z+=tileSize)for(let x=extent.x0;x<extent.x1;x+=tileSize){
    const distance=Math.hypot(Math.max(0,Math.abs(x+tileSize*.5)-135),Math.max(0,Math.abs(z+19+tileSize*.5)-87));
    const meadow=1-T.MathUtils.smoothstep(distance,6,104);
    const budget=Math.round(tileSize*tileSize*(1.05+5.40*meadow));
    const tuftGrid=Math.max(1,Math.round(tileSize*Math.sqrt(.81+5.82*meadow)));
    tiles.push({x,z,budget,tuftGrid,meadow});
    capacity+=budget+tuftGrid*tuftGrid+57;
  }
  // All tiles refer to ranges of one immutable buffer, uploaded together on the first draw.
  const packed=new Float32Array(capacity*8);
  let cursor=0;
  function stemAt(x,z,kind,size){
    const angle=rand()*6.28318530718;
    packed[cursor++]=x;
    packed[cursor++]=groundHeight(x,z)-.024;
    packed[cursor++]=z;
    packed[cursor++]=size;
    packed[cursor++]=Math.cos(angle);
    packed[cursor++]=Math.sin(angle);
    packed[cursor++]=rand();
    packed[cursor++]=kind;
  }
  const distribution=(x,z)=>.72+.12*Math.cos(x*.19+z*.23)*Math.sin(z*.16-x*.24)+.085*Math.sin(x*.068+z*.079);
  for(const tile of tiles){
    tile.start=cursor;
    const cx=tile.x+tileSize*.5,cz=tile.z+tileSize*.5;
    for(let i=0;i<tile.budget;i++){
      const x=tile.x+rand()*tileSize,z=tile.z+rand()*tileSize;
      const coverage=distribution(x,z);
      if(rand()>coverage||!chooseSpot(x,z))continue;
      const height=(.119+Math.pow(rand(),1.71)*(.36+.085*tile.meadow))*(.79+coverage*.30);
      stemAt(x,z,Math.floor(rand()*blades.length),height);
    }
    tile.tufts=cursor;
    const spacing=tileSize/tile.tuftGrid;
    for(let row=0;row<tile.tuftGrid;row++)for(let col=0;col<tile.tuftGrid;col++){
      const x=tile.x+(col+.16+rand()*.68)*spacing;
      const z=tile.z+(row+.16+rand()*.68)*spacing;
      const growth=distribution(x,z);
      const occupancy=.69+.23*tile.meadow+.08*growth;
      if(rand()>occupancy||!chooseSpot(x,z))continue;
      const height=(.28+Math.pow(rand(),1.23)*(.32+tile.meadow*.08))*(.67+growth*.43);
      stemAt(x,z,Math.floor(rand()*8),height);
    }
    tile.seeds=cursor;
    for(let i=0;i<Math.floor(14+43*tile.meadow);i++){
      const x=tile.x+rand()*tileSize,z=tile.z+rand()*tileSize;
      if(chooseSpot(x,z))stemAt(x,z,0,.25+Math.pow(rand(),.77)*.42);
    }
    tile.end=cursor;
    tile.bounds=new T.Sphere(new T.Vector3(cx,.5,cz),Math.hypot(tileSize*.5,tileSize*.5)+3.2);
  }
  const data=new T.InstancedInterleavedBuffer(packed.slice(0,cursor),8);
  function makeRange(tile,source,shader,start,end){
    if(end===start)return null;
    const geo=new T.InstancedBufferGeometry();
    geo.index=source.index;
    for(const [name,attribute] of Object.entries(source.attributes))geo.setAttribute(name,attribute);
    geo.setAttribute('plant',new T.InterleavedBufferAttribute(data,4,start));
    geo.setAttribute('look',new T.InterleavedBufferAttribute(data,4,start+4));
    geo.instanceCount=(end-start)/8;
    geo.boundingSphere=tile.bounds;
    const batch=new T.Mesh(geo,shader);
    scene.add(batch);
    return batch;
  }
  for(const tile of tiles){
    tile.grass=makeRange(tile,geometry,material,tile.start,tile.tufts);
    tile.cover=makeRange(tile,clusters,meadow,tile.tufts,tile.seeds);
    tile.heads=makeRange(tile,seedGeometry,seedMaterial,tile.seeds,tile.end);
    tile.inRange=null;
  }
  return (eye)=>{
    for(const tile of tiles){
      const dx=Math.max(0,Math.abs(eye.x-tile.bounds.center.x)-tileSize*.5-2);
      const dz=Math.max(0,Math.abs(eye.z-tile.bounds.center.z)-tileSize*.5-2);
      const inRange=dx*dx+dz*dz<drawRange*drawRange;
      if(inRange===tile.inRange)continue;
      tile.inRange=inRange;
      if(tile.grass)tile.grass.visible=inRange;
      if(tile.cover)tile.cover.visible=inRange;
      if(tile.heads)tile.heads.visible=inRange;
    }
  };
}
