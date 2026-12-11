import * as T from 'three';
import { weather } from './storm.mjs';
import { overcastReflection } from './vehicles.mjs';
import { addTrees } from './trees.mjs';
import { addGrass } from './grass.mjs';

const TAU = Math.PI * 2;
export function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(1664525, seed)+1013904223)>>>0;
    return seed / 4294967296;
  };
}
export const roadZ=(x)=>-83+5.5*Math.sin(x*.017)+2.8*Math.sin(x*.038);
export function groundHeight(x,z) {
  const hills=.73*Math.sin(x*.019+z*.031)+.46*Math.cos(x*.041-z*.021)+.25*Math.sin(z*.102+x*.032);
  const road=Math.min(1,Math.max(0,(Math.abs(z-roadZ(x))-6)/19));
  return hills*road - .33*Math.exp(-((z+147)**2)/900) + .21;
}

function materialCanvas(kind, hue) {
  const canvas=document.createElement('canvas');
  const size=256;
  canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d');
  const random=randomGenerator(kind.length*113+parseInt(hue.slice(1),16));
  ctx.fillStyle=hue;
  ctx.fillRect(0,0,size,size);
  if(kind==='siding') {
    for(let y=0;y<size;y+=16) {
      ctx.fillStyle='rgba(21,18,14,.29)'; ctx.fillRect(0,y,size,2);
      ctx.fillStyle='rgba(255,247,233,.26)'; ctx.fillRect(0,y+2,size,2);
      ctx.fillStyle='rgba(77,61,44,.08)'; ctx.fillRect(0,y+12,size,4);
    }
  }
  if(kind==='roof') {
    for(let y=0;y<size;y+=24) {
      ctx.fillStyle='rgba(0,0,0,.21)';ctx.fillRect(0,y,size,2);
      for(let x=(y%48===0?-23:0);x<size;x+=45) {
        ctx.fillStyle=random()>.5?'rgba(233,231,223,.07)':'rgba(0,0,0,.19)';
        ctx.fillRect(x,y+2,43,22);
      }
    }
  }
  if(kind==='brick'){
    for(let y=0;y<size;y+=16) for(let x=y%32===0?-16:0;x<size;x+=32){
      ctx.fillStyle='rgba(22,20,15,.32)';ctx.fillRect(x,y,32,1);
      ctx.fillRect(x+31,y+1,1,15);
      ctx.fillStyle=random()>.5?'#eee1cc19':'#3321151a';ctx.fillRect(x,y+1,31,15);
    }
  }
  if(kind==='boards'){
    for(let x=0;x<size;x+=24){
      ctx.fillStyle='rgba(0,0,0,.27)';ctx.fillRect(x,0,2,size);
    }
  }
  if(kind==='glass'){
    const reflection=ctx.createLinearGradient(0,0,140,248);
    reflection.addColorStop(0,'#829499');
    reflection.addColorStop(.31,'#4a585a');
    reflection.addColorStop(.52,'#2e3739');
    reflection.addColorStop(.57,'#151c1e');
    reflection.addColorStop(1,'#222321');
    ctx.fillStyle=reflection;ctx.fillRect(0,0,256,256);
    ctx.fillStyle='#18161966';ctx.fillRect(199,0,57,256);
    ctx.fillStyle='#b3beb92a';ctx.fillRect(20,0,5,256);
  }
  for(let i=0;i<4100;i++){
    ctx.fillStyle=random()>.52?'#f4edde16':'#100f081e';
    const x=random()*size,y=random()*size;
    ctx.fillRect(x,y,.5+random()*5,.6+random()*1.4);
  }
  for(let i=0;i<48;i++){
    const x=random()*size,y=random()*size,r=6+random()*29;
    const grime=ctx.createRadialGradient(x,y,0,x,y,r);
    grime.addColorStop(0,'#312f291c');grime.addColorStop(1,'#312f2900');
    ctx.fillStyle=grime;ctx.fillRect(x-r,y-r,2*r,2*r);
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.wrapS=texture.wrapT=T.RepeatWrapping;
  texture.anisotropy=4;
  return texture;
}

function groundTexture() {
  const size=512, pixels=new Uint8Array(size*size*4);
  const random=randomGenerator(9812);
  const lattice=Array.from({length:64*64},()=>random());
  for (let y=0;y<size;y++) for (let x=0;x<size;x++){
    const ix=x>>3,iy=y>>3,tx=(x%8)/8,ty=(y%8)/8;
    const a=lattice[iy*64+ix]*(1-tx)+lattice[iy*64+((ix+1)%64)]*tx;
    const b=lattice[((iy+1)%64)*64+ix]*(1-tx)+lattice[((iy+1)%64)*64+((ix+1)%64)]*tx;
    const patch=a*(1-ty)+b*ty;
    const flecks=random(), grain=random(), i=4*(x+y*size);
    pixels[i]=255*(patch*.62+flecks*.38);
    pixels[i+1]=255*(grain*.42+patch*.58);
    pixels[i+2]=255*flecks;
    pixels[i+3]=255;
  }
  const tex=new T.DataTexture(pixels,size,size,T.RGBAFormat);
  tex.wrapS=tex.wrapT=T.RepeatWrapping;
  tex.magFilter=T.LinearFilter;
  tex.minFilter=T.LinearMipmapLinearFilter;
  tex.generateMipmaps=true;
  tex.anisotropy=8;
  tex.needsUpdate=true;
  return tex;
}

const shadowCode=`
float overcast(vec2 p, float t, vec2 storm) {
  vec2 d=p-storm+vec2(105.,-11.);
  float shadow=exp(-dot(d*vec2(.0036,.0068),d*vec2(.0036,.0068)));
  float pattern=sin(p.x*.021+p.y*.012-t*.28)*sin(p.y*.025-p.x*.006+t*.13);
  return clamp(.91-.28*shadow+.12*pattern,.45,1.);
}
`;

function terrain(scene,surfaces,paving) {
  const land=new T.PlaneGeometry(1800,1800,290,290);
  land.rotateX(-Math.PI/2);
  land.translate(0,0,-170);
  const p=land.getAttribute('position');
  for(let i=0;i<p.count;i++)p.setY(i,groundHeight(p.getX(i),p.getZ(i)));
  land.computeVertexNormals();
  const turf=new T.ShaderMaterial({
    uniforms:{
      ...weather, groundMap:{value:groundTexture()},
      sparse:{value:surfaces.turf}, meadow:{value:surfaces.green}, gravel:{value:surfaces.path},
      sodMap:{value:surfaces.denseTurf}, sodNormal:{value:surfaces.turfNormals}, pavingMap:{value:paving},
      walkway:{value:surfaces.concrete},roadPhoto:{value:surfaces.asphalt}
    },
    vertexShader:`
    varying vec3 point, normalWorld;
    void main(){
      point=(modelMatrix*vec4(position,1.)).xyz;
      normalWorld=normalize(mat3(modelMatrix)*normal);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
    fragmentShader:`
    varying vec3 point, normalWorld;
    uniform float time, flash;
    uniform vec2 vortex;
    uniform sampler2D groundMap,sparse,meadow,gravel,sodMap,sodNormal,pavingMap,walkway,roadPhoto;
    `+shadowCode+`
    float hash(vec2 p) { return fract(sin(dot(p,vec2(123.3,389.1)))*43758.546); }
    float field(vec2 p) {
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
    }
    void main(){
      vec2 p=point.xz;
      float road=-83.+5.5*sin(p.x*.017)+2.8*sin(p.x*.038);
      float edge=abs(p.y-road);
      vec3 g=texture2D(groundMap,p*.34).rgb;
      vec3 m=texture2D(groundMap,p*.059+.51).rgb;
      float fields=field(p*.029)*.58+field(p*.127)*.28+field(p*.43)*.14;
      float grit=.73+g.r*.49*(.68+m.g*.49);
      mat2 rotation=mat2(.82,.572,-.572,.82);
      vec3 tuft=texture2D(sparse,p*.49).rgb;
      vec3 lawn=texture2D(meadow,rotation*p*.45+vec2(.31,.22)).rgb;
      vec3 exposed=texture2D(gravel,rotation*p*.69+vec2(.17,.52)).rgb;
      float soil=smoothstep(.23,.69,fields+.055*sin(p.x*.23+p.y*.13));
      float earth=dot(tuft,vec3(.37,.54,.09));
      vec3 olive=earth*vec3(1.04,1.34,.52)+vec3(.024,.027,.012);
      vec2 grassUv=rotation*p*.49+vec2(.31,.22);
      vec3 crowded=texture2D(sodMap,grassUv).rgb;
      vec3 imprinted=texture2D(sodNormal,grassUv).rgb*2.-1.;
      vec3 sod=mix(lawn*vec3(.52,.70,.66),crowded*vec3(.82,.96,.79),.72);
      float relief=.83+.25*max(0.,dot(imprinted,vec3(.49,.43,.76)));
      float canopy=clamp(.72+.12*cos(p.x*.19+p.y*.23)*sin(p.y*.16-p.x*.24)+.085*sin(p.x*.068+p.y*.079),0.,1.);
      vec3 grass=mix(olive,sod*relief,soil*.46+.44)*(.91+.17*grit);
      grass*=vec3(.92,1.12,.90)*(.80+.25*field(p*.068+13.)+.18*canopy);
      grass+=vec3(.006,.015,.002)*canopy;
      vec3 bare=exposed*vec3(.81,.76,.62)*(.73+.36*grit);
      float path=(1.-smoothstep(1.1,2.45,abs(p.x+23.+sin(p.y*.051)*2.2)))*smoothstep(-85.,-75.,p.y)*(1.-smoothstep(27.,113.,p.y));
      float drive=1.-smoothstep(1.2,2.65,min(abs(p.x-9.),min(abs(p.x+62.),abs(p.x-51.))));
      drive*=smoothstep(-111.,-100.,p.y)*(1.-smoothstep(-84.,-80.,p.y));
      grass=mix(grass,bare,max(path*.7,drive)*(.55+.5*g.g));
      vec3 col=grass*max(.65,dot(normalize(normalWorld),vec3(.22,.92,-.22)));
      vec2 drivewayUV=vec2((p.x+170.)/340.,1.-(p.y+184.)/123.);
      float paving=texture2D(pavingMap,drivewayUV).r;
      vec3 cement=texture2D(walkway,rotation*p*.36).rgb;
      cement*=vec3(.58,.61,.60)*(.66+.28*paving+.16*m.r);
      col=mix(col,cement,smoothstep(.20,.76,paving));
      float shoulder=1.-smoothstep(4.04,6.7,edge+m.r*.61+field(p*.4)*.34);
      col=mix(col,mix(bare,vec3(.107,.103,.086),.54),shoulder*.89);
      float pavement=1.-smoothstep(3.95,4.37,edge+(g.r-.5)*.21);
      float puddleNoise=field(vec2(p.x*.31,(p.y-road)*1.15))*.79+field(p*4.7)*.21;
      float wet=smoothstep(.58,.664,puddleNoise)*smoothstep(1.18,1.65,edge);
      vec3 asphalt=texture2D(roadPhoto,rotation*p*.24).rgb*vec3(.69,.76,.79)*(.65+.56*g.r+.24*m.r);
      asphalt=mix(asphalt,exposed*vec3(.40,.44,.47),.17+smoothstep(3.42,4.34,edge)*.27);
      vec3 view=normalize(cameraPosition-point);
      float reflection=pow(1.-max(0.,view.y),4.);
      float ripple=sin(p.x*17.5+p.y*14.7-time*12.5)*sin(p.y*28.3+time*14.);
      vec3 gloss=vec3(.16,.19,.195)*(.64+.53*reflection+ripple*.036+flash);
      asphalt=mix(asphalt,gloss,wet*(.33+.66*reflection));
      float mark=(1.-smoothstep(.055,.135,edge))*smoothstep(.04,.10,fract(p.x/10.))*(1.-smoothstep(.43,.49,fract(p.x/10.)));
      asphalt=mix(asphalt,vec3(.254,.224,.105),mark*.76);
      col=mix(col,asphalt,pavement)*overcast(p,time,vortex)+flash*.065;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  });
  scene.add(new T.Mesh(land,turf));
}

export function createLandscape(scene,surfaces,makeVehicle) {
  const pavingCanvas=document.createElement('canvas');
  pavingCanvas.width=2048;
  pavingCanvas.height=768;
  const pads=pavingCanvas.getContext('2d');
  pads.setTransform(2048/340,0,0,768/123,2048*.5,768*184/123);
  pads.fillStyle='#000';pads.fillRect(-170,-184,340,123);
  const paving=new T.CanvasTexture(pavingCanvas);
  terrain(scene,surfaces,paving);

  const ambient=new T.HemisphereLight(0xdbe7ec,0x655943,2.1);
  const light=new T.DirectionalLight(0xe8eded,1.13);
  light.position.set(94,121,-65);
  scene.add(ambient,light);

  const rand=randomGenerator(143973);
  const collisions=[];
  const boxGeo=new T.BoxGeometry(1,1,1);
  const dummy=new T.Object3D();
  const batches=new Map();
  function box(mat,x,y,z,w,h,d, yaw=0,roll=0) {
    if(!batches.has(mat))batches.set(mat,[]);
    dummy.position.set(x,y,z);
    dummy.rotation.set(0,yaw,roll);
    dummy.scale.set(w,h,d);
    dummy.updateMatrix();
    batches.get(mat).push(dummy.matrix.clone());
  }
  const mat=(color,roughness=.89)=>new T.MeshStandardMaterial({color,roughness});
  function textured(kind,color,roughness=.89){
    const isBrick=kind==='brick';
    const map=isBrick?surfaces.terracotta:materialCanvas(kind,color);
    const material=new T.MeshStandardMaterial({map,roughness,color:isBrick?color:0xffffff});
    if(kind==='roof'||isBrick||kind==='siding'){
      material.onBeforeCompile=(shader)=>{
        shader.uniforms.structurePattern={value:kind==='roof'?0:isBrick?1:2};
        shader.vertexShader=`varying vec3 facadePoint,facadeNormal;
varying vec2 roofTile;
`+shader.vertexShader.replace('#include <begin_vertex>', `
          #include <begin_vertex>
          vec4 homePoint=vec4(position,1.);
          roofTile=vec2(position.z,position.x);
          vec3 outward=normal;
          #ifdef USE_INSTANCING
            roofTile*=vec2(length(instanceMatrix[2].xyz),length(instanceMatrix[0].xyz));
            outward=normalize(mat3(instanceMatrix)*normal);
            homePoint=instanceMatrix*homePoint;
          #endif
          facadePoint=(modelMatrix*homePoint).xyz;
          facadeNormal=normalize(mat3(modelMatrix)*outward);
        `);
        shader.fragmentShader=`uniform int structurePattern;
varying vec3 facadePoint,facadeNormal;
varying vec2 roofTile;
`+shader.fragmentShader.replace('#include <map_fragment>',`
          vec2 wall=vec2(abs(facadeNormal.x)>.5?facadePoint.z:facadePoint.x,facadePoint.y);
          vec2 uvPattern=structurePattern==0?roofTile*vec2(.44,.55):
            (structurePattern==1?wall*vec2(.47,.64):wall*vec2(.25,.388));
          vec4 photo=texture2D(map,uvPattern);
          diffuseColor*=photo;
          float weathering=.69+.17*sin(facadePoint.x*.46+facadePoint.z*.41)
            +.12*sin(facadePoint.x*2.4-facadePoint.z*1.83+facadePoint.y*.31);
          if(structurePattern==0){
            float join=fract(roofTile.y*6.7);
            float seam=smoothstep(.031,.115,join)*(1.-smoothstep(.959,1.,join));
            float shingle=.90+.18*weathering+.078*seam;
            diffuseColor.rgb*=shingle;
          } else {
            float runoff=.43+.35*sin(wall.x*5.14+sin(wall.x*1.37))+.15*sin(wall.x*17.1);
            float seepage=(1.-smoothstep(.33,1.88,facadePoint.y))*(.16+.24*weathering);
            diffuseColor.rgb*=1.-seepage*(.68+.29*runoff);
          }
        `);
      };
    }
    return material;
  }
  const cream=textured('siding','#c4c0a8');
  const fadedWhite=textured('siding','#c8c9c2');
  const silver=textured('siding','#959a92');
  const harvest=textured('siding','#aea76b');
  const sage=textured('siding','#929986');
  const wood=textured('boards','#776858');
  const brick=textured('brick','#bdafa5');
  const foundation=new T.MeshStandardMaterial({color:0xa4a49a,map:surfaces.concrete,roughness:.90});
  const roofBlack=textured('roof','#353635');
  const roofGray=textured('roof','#4d4b45');
  const roofCedar=textured('roof','#4b4640');
  const reflection=overcastReflection();
  const glass=new T.MeshPhysicalMaterial({
    map:materialCanvas('glass','#566467'),roughness:.25,metalness:.25,
    clearcoat:.58,clearcoatRoughness:.19,envMap:reflection,envMapIntensity:.47,color:0xb2bab9
  });
  const darkGlass=glass.clone();
  darkGlass.color.set(0x90958f);
  darkGlass.envMapIntensity=.32;
  const brightGlass=glass.clone();
  brightGlass.color.set(0xbdc2bd);
  brightGlass.envMapIntensity=.66;
  const trim=mat(0xb2b4a9);
  const trimDark=mat(0x3e443e);
  const steps=mat(0x7e7d74);
  const gutter=mat(0x484a46);
  const doors=[mat(0x444944),mat(0x5b5141),mat(0x454c48),mat(0x62504a)];

  const shadowTrim=mat(0x666b61);
  const curtain=mat(0xa3a295);
  const garageDoor=textured('boards','#9a9c91');
  const garageShade=textured('boards','#b0b4a6');
  const sageTrim=mat(0x535950);
  const darkHardware=mat(0x353934,.44);
  const pavementOld=mat(0x909087);
  const lantern=new T.MeshStandardMaterial({color:0xb49c75,emissive:0x7c5b2a,emissiveIntensity:.34,roughness:.35});
  const meter=mat(0x87928f,.45);
  const aoSize=96;
  const aoCanvas=document.createElement('canvas');aoCanvas.width=aoCanvas.height=aoSize;
  const ao=aoCanvas.getContext('2d');
  const gradient=ao.createRadialGradient(48,48,14,48,48,46);
  gradient.addColorStop(0,'#090907b7');gradient.addColorStop(.66,'#09090766');gradient.addColorStop(1,'#09090700');
  ao.fillStyle=gradient;ao.fillRect(0,0,aoSize,aoSize);
  const aoTex=new T.CanvasTexture(aoCanvas);
  const contact=new T.MeshBasicMaterial({map:aoTex,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2});
  function shadow(x,z,w,d){
    const mesh=new T.Mesh(new T.PlaneGeometry(w,d,4,4),contact);
    mesh.geometry.rotateX(-Math.PI/2);mesh.geometry.translate(x,0,z);
    const p=mesh.geometry.attributes.position;
    for(let i=0;i<p.count;i++)p.setY(i,groundHeight(p.getX(i),p.getZ(i))+.07);
    scene.add(mesh);
  }

function facadeWindow(x,y,z,front,width,height,style='sash',shutter=null) {
    const fz=front===0?1:front===Math.PI?-1:0;
    const fx=fz===0?Math.sign(front):0;
    const inset=(m,u,v,out,w,h,d)=>box(m,x+fz*u+fx*out,y+v,z-fx*u+fz*out,w,h,d,front);
    inset(shadowTrim,0,0,.075,width+.26,height+.23,.18);
    inset(trim,0,0,.123,width+.17,height+.14,.18);
    const aspect=Math.sin(x*2.17+y*1.64+z*.42);
    const pane=aspect<-.38?darkGlass:aspect>.70?brightGlass:glass;
    inset(pane,0,0,.224,width-.073,height-.081,.029);
    inset(trim,0,-height*.53,.235,width+.29,.091,.25);
    inset(trim,0,height*.54,.216,width+.23,.062,.16);
    if(style==='picture'){
      for(const side of [-1,1])inset(trim,side*width*.267,0,.248,.043,height,.042);
      inset(curtain,0,height*.305,.248,width*.46,height*.28,.012);
      inset(trim,0,-height*.24,.25,width,.037,.034);
    } else {
      inset(trim,0,.032,.25,width,.055,.04);
      inset(trim,0,0,.25,.034,height,.043);
      if(style==='six'){
        for(const sign of [-1,1])inset(trim,sign*width*.163,.036,.254,.026,height-.02,.032);
      } else if(style==='blind') {
        for(let i=0;i<12;i++)inset(i%2===0?curtain:shadowTrim,0,height*.457-i*.030,.25,width*.91,.018,.016);
      }
    }
    if(shutter)for(const side of [-1,1]){
      const off=side*(width*.50+.216);
      inset(shutter,off,.022,.145,.33,height+.13,.065);
      inset(trimDark,off,.022,.184,.25,height+.04,.028);
      for(let i=0;i<13;i++)inset(shutter,off,(i-6)*(height*.065),.207,.236,.032,.023);
    }
  }
  function gable(x,base,z,w,d,r,wall,roof,side=false) {
    const half=w/2+.36;
    const span=d+.82;
    const length=Math.hypot(half,r),tilt=Math.atan2(r,half);
    const yaw=side?Math.PI/2:0;
    const frame=(m,u,y,v,a,b,c,roll=0)=>box(m,x+(side?v:u),y,z+(side?-u:v),a,b,c,yaw,roll);
    frame(roof,-half*.5,base+r*.5,0,length,.217,span,tilt);
    frame(roof,half*.5,base+r*.5,0,length,.217,span,-tilt);
    for(const face of [1,-1]){
      const peak=new T.BufferGeometry();
      const points=face===1?[-w/2,0,0,w/2,0,0,0,r,0]:[w/2,0,0,-w/2,0,0,0,r,0];
      peak.setAttribute('position',new T.Float32BufferAttribute(points,3));
      peak.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,r/3.05],2));
      peak.computeVertexNormals();
      const mesh=new T.Mesh(peak,wall);
      mesh.rotation.y=yaw;
      mesh.position.set(x+(side?face*d*.5:0),base-.103,z+(side?0:face*d*.5));
      scene.add(mesh);
      frame(trim,-half*.5,base+r*.50-.089,face*(span*.5-.05),length,.155,.071,tilt);
      frame(trim,half*.5,base+r*.50-.089,face*(span*.5-.05),length,.155,.071,-tilt);
    }
    for(const eave of [-1,1]) {
      frame(gutter,eave*half,base-.048,0,.172,.152,span+.07);
      frame(trim,eave*(half-.074),base-.18,0,.114,.112,span+.062);
      frame(gutter,eave*(half-.29),base-1.11,-d*.40,.078,1.91,.072);
    }
    frame(roof,0,base+r+.10,0,.19,.126,span+.038);
  }
  function frontWalk(x,z,end,width) {
    const length=end-z;
    if(length<.9)return;
    const panels=Math.max(1,Math.round(length/1.26));
    for(let i=0;i<panels;i++){
      const dz=z+(i+.5)*length/panels;
      pads.fillStyle=i%3===1?'#e7e7e7':'#fdfdfd';
      pads.fillRect(x-width*.50,dz-length/panels*.50+.013,width,length/panels-.026);
    }
  }
  function garage(x,z,w,y,wall,roof){
    const gHeight=2.42, depth=5.65;
    box(foundation,x,y-.29,z,w+.03,.59,depth+.03);
    box(wall,x,y+gHeight/2,z,w,gHeight,depth);
    gable(x,y+gHeight,z,w,depth,1.1,wall,roof);
    const front=z+depth/2;
    box(shadowTrim,x,y+1.05,front,w-.54,2.22,.18);
    box(trim,x,y+1.08,front+.116,w-.71,2.15,.097);
    for(let row=0;row<4;row++){
      box(row%2===0?garageDoor:garageShade,x,y+.29+row*.52,front+.176,w-.89,.491,.038);
      for(const sign of [-1,1])box(trim,x+sign*(w-.89)*.252,y+.29+row*.52,front+.200,.028,.45,.024);
    }
    for(let i=0;i<4;i++)box(glass,x+(i-1.5)*((w-1.01)/4),y+1.90,front+.209,(w-.99)/4-.065,.264,.02);
    box(darkHardware,x,y+.99,front+.219,.24,.033,.021);
    const curb=roadZ(x)-4.47;
    frontWalk(x,front,Math.max(front,curb),w-.49);
    collisions.push({x1:x-w*.5-.14,x2:x+w*.5+.14,z1:z-depth*.5-.12,z2:front+.12});
    shadow(x,z,w+2.4,depth+2.8);
  }
  const addressCanvas=document.createElement('canvas');
  addressCanvas.width=768;
  addressCanvas.height=384;
  const signs=addressCanvas.getContext('2d');
  signs.fillStyle='#3c433d';
  signs.fillRect(0,0,768,384);
  signs.font='bold 47px Arial';
  signs.textAlign='center';
  signs.textBaseline='middle';
  for(let i=0;i<18;i++){
    const u=(i%6)*128,v=Math.floor(i/6)*128;
    signs.fillStyle='#4f554c';signs.fillRect(u+8,v+31,112,66);
    signs.strokeStyle='#888a76';signs.strokeRect(u+10,v+33,108,62);
    signs.fillStyle='#e0dfca';signs.fillText(String(104+i*4),u+64,v+67);
  }
  const addressMap=new T.CanvasTexture(addressCanvas);
  addressMap.colorSpace=T.SRGBColorSpace;
  const addressMaterial=new T.MeshStandardMaterial({map:addressMap,roughness:.79});
  function addAddress(x,y,z,id){
    const geometry=new T.PlaneGeometry(.243,.135);
    const u=(id%6)*128,v=Math.floor(id/6)*128;
    const uv=geometry.getAttribute('uv');
    for(let i=0;i<uv.count;i++)uv.setXY(i,(u+8+uv.getX(i)*112)/768,1-(v+97-uv.getY(i)*66)/384);
    const plaque=new T.Mesh(geometry,addressMaterial);
    plaque.position.set(x,y,z);
    scene.add(plaque);
  }
  function mailbox(x,z,side){
    const y=groundHeight(x,z);
    box(wood,x,y+.502,z,.109,1.074,.114);
    box(darkHardware,x,y+1.028,z,.240,.230,.474);
    const top=new T.Mesh(new T.CylinderGeometry(.122,.122,.477,12),darkHardware);
    top.rotation.x=Math.PI/2;
    top.position.set(x,y+1.143,z);
    scene.add(top);
    box(trimDark,x,y+1.048,z+.245,.220,.219,.015);
    box(gutter,x,y+1.156,z+.255,.101,.025,.021);
    box(brick,x+side*.142,y+1.09,z+.075,.025,.169,.033,.0,side*.29);
  }
  function house(x,z,w,d,floors,wall,roof,style,id) {
    const colonial=style==='colonial', craftsman=style==='craftsman', ranch=style==='ranch', farm=style==='farmhouse';
    const porch=craftsman||farm;
    const floor=2.83, y=groundHeight(x,z)+(colonial?.49:craftsman?.56:.37), h=floors*floor, front=z+d*.5;
    const r=ranch?1.44:Math.min(3.14,1.45+w*.089);
    const sideways=ranch||colonial||style==='split';
    shadow(x,z,w+6,d+7);
    collisions.push({x1:x-w/2-.2,x2:x+w/2+.2,z1:z-d/2-.2,z2:front+(porch?1.95:.29)});
    box(foundation,x,y-.55,z,w+.071,1.084,d+.09);
    box(wall,x,y+h*.5,z,w,h,d);
    if(style==='split')box(brick,x,y+.53,z,w+.04,1.06,d+.043);
    for(const a of [-1,1])for(const b of [-1,1])
      box(trim,x+a*(w*.5-.062),y+h*.5,z+b*(d*.5+.028),.13,h,.088);
    box(trim,x,y+.027,z,w+.11,.106,d+.11);
    if(sideways)gable(x,y+h,z,d,w,r,wall,roof,true);
    else gable(x,y+h,z,w,d,r,wall,roof);
    if(!ranch){
      const chimney=x+w*(rand()>.54?.27:-.28), top=y+h+r*.78;
      box(brick,chimney,top-.61,z-d*.21,.535,2.35,.57);
      box(gutter,chimney,top+.593,z-d*.21,.657,.115,.68);
      box(gutter,chimney,top+.714,z-d*.21,.31,.145,.34);
    }
    if(farm&&floors>1){
      const attic=z+d*.5;
      box(trim,x,y+h+r*.45,attic+.052,.84,.84,.12);
      facadeWindow(x,y+h+r*.45,attic+.074,0,.63,.68,'six');
    }
    const doorX=x+(ranch?w*.184:style==='split'?-w*.185:porch?-.18:0);
    if(ranch){
      facadeWindow(x-w*.235,y+1.39,front,0,2.54,1.42,'picture');
      facadeWindow(x+w*.365,y+1.50,front,0,1.25,1.17,'blind',sageTrim);
    } else if(style==='split'){
      facadeWindow(x+w*.18,y+1.68,front,0,2.15,1.36,'picture');
      facadeWindow(x-w*.36,y+1.57,front,0,.88,1.12,'blind');
      facadeWindow(x+w*.195,y+.38,front+.04,0,1.55,.31,'picture');
    } else {
      const bays=colonial?5:craftsman?3:4;
      for(let floorNo=0;floorNo<floors;floorNo++)for(let bay=0;bay<bays;bay++){
        const wx=x+(bay-(bays-1)*.5)*w/(bays+.40);
        if(floorNo===0&&Math.abs(wx-doorX)<1.17)continue;
        facadeWindow(wx,y+1.53+floorNo*floor,front,0,craftsman?1.40:1.08,1.31,colonial?'six':bay%2?'blind':'sash',colonial?sageTrim:null);
      }
    }
    for(let level=0;level<floors;level++){
      facadeWindow(x-w*.25,y+1.52+floor*level,z-d*.5,Math.PI,1.14,1.20,'sash');
      facadeWindow(x+w*.26,y+1.52+floor*level,z-d*.5,Math.PI,1.20,1.20,'blind');
      for(const side of [-1,1]){
        facadeWindow(x+side*w*.5,y+1.58+floor*level,z-d*.26,side*Math.PI/2,.91,1.14,'sash');
        facadeWindow(x+side*w*.5,y+1.51+floor*level,z+d*.23,side*Math.PI/2,1.07,1.14,'blind');
      }
    }
    box(shadowTrim,doorX,y+1.07,front+.07,1.22,2.21,.22);
    box(trim,doorX,y+1.07,front+.17,1.10,2.16,.17);
    const door=doors[Math.floor(rand()*doors.length)];
    box(door,doorX,y+1.053,front+.278,.91,2.00,.069);
    box(glass,doorX,y+1.63,front+.326,.625,.50,.024);
    for(const dx of [-.17,.17])for(const yy of [.41,.87])box(shadowTrim,doorX+dx,y+yy,front+.314,.259,.305,.019);
    box(darkHardware,doorX+.349,y+1.014,front+.339,.070,.047,.065);
    for(const side of [-1,1]){
      const xx=doorX+side*.83;
      box(darkHardware,xx,y+1.84,front+.178,.125,.28,.13);
      box(lantern,xx,y+1.84,front+.255,.086,.207,.096);
      box(darkHardware,xx,y+1.985,front+.24,.157,.059,.137);
    }
    addAddress(doorX+.603,y+1.846,front+.203,id);
    const landing=front+(porch?1.85:.81);
    const stepsN=porch?4:3;
    for(let step=0;step<stepsN;step++){
      const height=(stepsN-step)*.119;
      box(steps,doorX,y-.51+height*.5,landing+step*.263,1.61+step*.071,height,.56);
    }
    frontWalk(doorX,landing+stepsN*.22,Math.max(landing+stepsN*.22,roadZ(doorX)-5.02),1.17);
    const right=x+w*.5-.24;
    box(gutter,right,y+h*.52,front+.092,.062,h-.18,.067);
    box(gutter,right+.062,y+.105,front+.113,.058,.125,.080,0,-.50);
    box(gutter,right+.123,y+.062,front+.113,.110,.055,.080);
    if(id%3!==1&&z>-122&&roadZ(doorX)-front>7.2)mailbox(doorX-1.22,roadZ(doorX)-5.45,id%2===0?1:-1);
    box(pavementOld,right-.45,y+.25,front+.184,.50,.45,.17);
    box(meter,right-.45,y+.49,front+.282,.23,.27,.055);
    if(craftsman||farm){
      const pw=Math.min(w-.65,craftsman?5.92:8.10);
      box(wood,doorX,y-.025,front+.94,pw,.184,1.95);
      if(craftsman)gable(doorX,y+2.37,front+.76,pw,2.28,1.32,wall,roof);
      else {
        box(roof,doorX,y+2.45,front+.98,pw+.43,.17,2.37);
        box(trim,doorX,y+2.31,front+2.08,pw+.42,.176,.108);
      }
      for(const sign of [-1,1]){
        const px=doorX+sign*pw*.445;
        box(brick,px,y+.526,front+1.72,.476,1.11,.52);
        box(steps,px,y+1.085,front+1.72,.512,.124,.53);
        box(trim,px,y+1.72,front+1.72,.171,1.20,.169);
        box(trim,doorX+sign*(pw*.301),y+.840,front+1.80,pw*.312,.102,.125);
        for(let v=0;v<7;v++)box(trim,doorX+sign*(pw*.157+v*pw*.047),y+.39,front+1.80,.044,.835,.057);
      }
    }
    if(colonial){
      box(roof,doorX,y+2.47,front+.56,2.09,.149,1.37);
      box(trim,doorX,y+2.36,front+1.19,2.15,.186,.14);
      for(const side of [-1,1])box(trim,doorX+side*.86,y+1.13,front+1.06,.135,2.342,.139);
    }
    if((ranch||style==='split')&&x>-51&&x<107){
      const garageX=x+(x<0?-1:1)*(w*.50+1.55);
      garage(garageX,z-.95,3.16,y-.08,wall,roof);
    }
  }

  const styles=['colonial','farmhouse','colonial','ranch','craftsman','ranch','farmhouse','split','craftsman',
    'colonial','split','ranch','ranch','craftsman','split','farmhouse','ranch','craftsman'];

  [
    [-106,-101,16,10,2,brick,roofBlack,true],[-85,-100,13,9,2,silver,roofBlack,true],
    [-69,-110,10.8,8,2,harvest,roofGray,false],[-52,-111,14.2,8.7,1,cream,roofBlack,true],
    [-27,-104,12,9,1,fadedWhite,roofGray,true],[-10,-103,15,9.6,1,fadedWhite,roofBlack,false],
    [11,-108,13.4,8.8,1,cream,roofBlack,true],[28,-103,12.9,9.2,1,sage,roofBlack,false],
    [48,-112,13,9,1,wood,roofCedar,true],[69,-102,13.7,10,2,fadedWhite,roofGray,true],
    [91,-110,12,9,2,silver,roofCedar,false],[111,-104,13,10,1,cream,roofGray,true],
    [-104,-141,14,11,1,wood,roofBlack,false],[-45,-137,13,10,1,sage,roofGray,false],
    [7,-147,15,10,1,brick,roofGray,false],[52,-156,13.5,11,2,cream,roofCedar,true],
    [96,-145,11,9,1,wood,roofBlack,false],[129,-117,12,10,1,sage,roofCedar,false]
  ].forEach((spec,i)=>house(...spec.slice(0,7),styles[i],i));

  function fence(x,z,count,direction=0) {
    const between=2.35;
    const dx=Math.cos(direction),dz=Math.sin(direction);
    for(let i=0;i<=count;i++){
      const px=x+i*between*dx,pz=z+i*between*dz,py=groundHeight(px,pz);
      box(wood,px,py+.46,pz,.118,1.17,.13,0,(rand()-.5)*.1);
      if(i===count)break;
      const mx=px+between*.5*dx,mz=pz+between*.5*dz;
      box(wood,mx,groundHeight(mx,mz)+.42,mz,between,.082,.082,-direction);
      box(wood,mx,groundHeight(mx,mz)+.76,mz,between,.09,.071,-direction);
    }
    const endX=x+count*between*dx,endZ=z+count*between*dz;
    collisions.push({x1:Math.min(x,endX)-.08,x2:Math.max(x,endX)+.08,z1:Math.min(z,endZ)-.08,z2:Math.max(z,endZ)+.08});
  }
  fence(-112,-92,15);fence(-46,-96,5);fence(-2,-96,5);fence(32,-96,6);fence(77,-96,11);
  fence(-47,-35,10,Math.PI/2);fence(46,-90,8,Math.PI/2);
  fence(16,-17,13);fence(-118,-39,12);

  const poles=[];
  const wireMat=new T.LineBasicMaterial({color:0x505854});
  for(let i=0;i<12;i++){
    const x=-163+i*29.5,z=roadZ(x)+8.25,y=groundHeight(x,z);
    const h=8.2+rand()*1.4;
    box(wood,x,y+h*.5,z,.19,h,.20,0,(rand()-.5)*.046);
    box(wood,x,y+h-.45,z,2.3,.14,.13);
    box(gutter,x,y+h-.7,z,.30,.36,.26);
    box(gutter,x+.68,y+h-.61,z,.18,.9,.15,0,-.9);
    box(gutter,x-.68,y+h-.61,z,.18,.9,.15,0,.9);
    for(const offset of [-.94,0,.94])box(trimDark,x+offset,y+h-.31,z,.12,.22,.13);
    if(i%3===0){
      box(gutter,x+.18,y+h-2,z,.36,.64,.37);
      box(trim,x+.18,y+h-1.66,z,.44,.075,.43);
    }
    poles.push([x,y+h-.23,z]);
  }
  for(let i=1;i<poles.length;i++) for(const offset of [-.94,0,.94]){
    const a=poles[i-1],b=poles[i],points=[];
    for(let j=0;j<=20;j++){
      const f=j/20;
      points.push(new T.Vector3(T.MathUtils.lerp(a[0],b[0],f)+offset,T.MathUtils.lerp(a[1],b[1],f)-1.0*Math.sin(f*Math.PI),T.MathUtils.lerp(a[2],b[2],f)));
    }
    const span=new T.CatmullRomCurve3(points);
    scene.add(new T.Line(new T.BufferGeometry().setFromPoints(span.getPoints(42)),wireMat));
  }


  for(const [x,z,type,color,turn] of [
    [-70,-87,'sedan',0x9b9f9d,.04],[50,-92,'sedan',0x283e4b,Math.PI/2+.11],
    [81,-94,'coupe',0x625150,-.13],[-104,-95,'sedan',0x8c836f,Math.PI-.10],
    [23,-93,'coupe',0x717b80,-Math.PI/2+.04],[98,-94,'sedan',0x404e4b,Math.PI/2-.15]
  ]){
    const y=groundHeight(x,z)+.006;
    const {model:vehicle,halfLength,halfWidth}=makeVehicle(type,color,y);
    const across=groundHeight(x-1,z)-groundHeight(x+1,z);
    const down=groundHeight(x,z-1)-groundHeight(x,z+1);
    const normal=new T.Vector3(across,2,down).normalize();
    const up=new T.Vector3(0,1,0);
    vehicle.position.set(x,y,z);
    vehicle.quaternion.setFromUnitVectors(up,normal).multiply(new T.Quaternion().setFromAxisAngle(up,turn));
    scene.add(vehicle);
    const c=Math.abs(Math.cos(turn)),s=Math.abs(Math.sin(turn));
    const w=c*halfLength+s*halfWidth,d=c*halfWidth+s*halfLength;
    collisions.push({x1:x-w,x2:x+w,z1:z-d,z2:z+d});
    shadow(x,z,w*2+.87,d*2+.74);
    for(const tire of [-1,1])for(const side of [-1,1]){
      const u=tire*halfLength*.635,v=side*halfWidth*.74;
      const cw=Math.cos(turn),sw=Math.sin(turn);
      shadow(x+u*cw+v*sw,z-u*sw+v*cw,.59,.59);
    }
    if(z<-90){
      const edge=roadZ(x)-3.4;
      frontWalk(x,Math.min(z-d-1.0,edge),Math.max(z+d+.44,edge),Math.max(2.27,w*2+.56));
    }
  }

  const treeLocations=[[-116,-133],[-79,-124],[-61,-130],[-44,-123],[-22,-138],[15,-127],[23,-127],[38,-130],[58,-125],[81,-130],[104,-127],[120,-140],[-84,-51],[-96,-60],[66,-35],[80,-30],[105,-45],[112,-45],[-130,-157],[137,-155]];
  for(let i=0;i<42;i++)treeLocations.push([(rand()-.5)*880,-177-rand()*147]);
  addTrees(scene,treeLocations,groundHeight,surfaces,randomGenerator(4513));
  for(const [x,z] of treeLocations){
    shadow(x,z,4.5,3.8);
    collisions.push({x1:x-.32,x2:x+.32,z1:z-.32,z2:z+.32});
  }
  for(const [material,matrices] of batches){
    const mesh=new T.InstancedMesh(boxGeo,material,matrices.length);
    matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));
    scene.add(mesh);
  }
  paving.needsUpdate=true;
  const grassVisibility=addGrass(scene,surfaces,paving,randomGenerator(224710),groundHeight,roadZ);
  // Mirror the road material's puddle pattern for footstep effects.
  function surfaceNoise(x,z){
    const hash=(x,z)=>{
      const n=Math.sin(x*123.3+z*389.1)*43758.546;
      return n-Math.floor(n);
    };
    const ix=Math.floor(x),iz=Math.floor(z);
    const u=x-ix,v=z-iz;
    const sx=u*u*(3-2*u),sz=v*v*(3-2*v);
    return T.MathUtils.lerp(
      T.MathUtils.lerp(hash(ix,iz),hash(ix+1,iz),sx),
      T.MathUtils.lerp(hash(ix,iz+1),hash(ix+1,iz+1),sx),sz);
  }
  function surfaceAt(x,z){
    const road=z-roadZ(x);
    const edge=Math.abs(road);
    if(edge<=4.20){
      const wet=surfaceNoise(x*.31,road*1.15)*.79+surfaceNoise(x*4.7,z*4.7)*.21;
      return wet>.623&&edge>1.65?'splash':'pavement';
    }
    if(x>-170&&x<170&&z>-184&&z<-61){
      const u=Math.floor((x+170)/340*pavingCanvas.width),v=Math.floor((z+184)/123*pavingCanvas.height);
      if(pads.getImageData(u,v,1,1).data[0]>105)return 'pavement';
    }
    return edge<5.55||(z>-78&&z<104&&Math.abs(x+23+Math.sin(z*.051)*2.2)<1.61)?'dirt':'grass';
  }
  return {
    collisions,grassVisibility,surfaceAt,
    lighting() { ambient.intensity=2.1+weather.flash.value*2.45; light.intensity=1.13+weather.flash.value*2.2; }
  };
}
