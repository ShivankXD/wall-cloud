import * as T from 'three';
import { weather, localWind } from './storm.mjs';

const TAU=Math.PI*2;
const up=new T.Vector3(0,1,0);
const PX=1024;
const patches=[
  [735,492,850,573], [594,544,693,610], [273,552,416,636], [579,450,687,515],
  [63,335,203,412], [731,369,862,434]
];

const motion=localWind+`
uniform float flash;
vec2 treeSway(vec3 p,vec4 root){
  vec2 fromStorm=root.xz-vortex;
  float gale=exp(-length(fromStorm)*.009);
  vec2 wind=windAt(root.xz)*.34;
  float pulse=.64+.25*sin(time*2.25+dot(root.xz,vec2(.144,.057)))+.11*sin(time*5.2+p.y*.65+root.x*.09);
  float level=max(0.,(p.y-root.y)/root.w);
  return wind*pulse*level*level*root.w*(.04+.07*gale);
}
`;

export function addTrees(scene, locations, terrainHeight, surfaces, rand) {
  const wood={positions:[],normals:[],uvs:[],roots:[],index:[]};
  const leaves={center:[],across:[],along:[],atlas:[],root:[],tone:[]};

  function limb(nodes, radii, root, sides, grain) {
    let offset=wood.positions.length/3, run=0;
    const ref=new T.Vector3();
    nodes.forEach((point,i)=>{
      const tangent=nodes[Math.min(nodes.length-1,i+1)].clone().sub(nodes[Math.max(0,i-1)]).normalize();
      const a=new T.Vector3().crossVectors(tangent,Math.abs(tangent.y)>.97?ref.set(1,0,0):up).normalize();
      const b=new T.Vector3().crossVectors(tangent,a);
      if(i>0)run+=point.distanceTo(nodes[i-1]);
      for(let j=0;j<=sides;j++){
        const angle=j/sides*TAU;
        const ripple=1.+Math.sin(angle*3.+grain)*.10+Math.sin(angle*5.+grain)*.058;
        const normal=a.clone().multiplyScalar(Math.cos(angle)).addScaledVector(b,Math.sin(angle));
        wood.positions.push(point.x+normal.x*radii[i]*ripple,point.y+normal.y*radii[i]*ripple,point.z+normal.z*radii[i]*ripple);
        wood.normals.push(normal.x,normal.y,normal.z);
        wood.uvs.push(j/sides+grain*.18,run*.82+grain);
        wood.roots.push(...root);
        if(i>0&&j>0){
          const c=offset+i*(sides+1)+j,d=c-1,e=d-sides-1,f=e+1;
          wood.index.push(e,c,d,e,f,c);
        }
      }
    });
  }
  function sprays(base, direction, spread, count, root, scale, tone) {
    const axis=direction.clone().normalize();
    const u=new T.Vector3().crossVectors(axis,Math.abs(axis.y)>.96?new T.Vector3(1,0,0):up).normalize();
    const v=new T.Vector3().crossVectors(axis,u);
    for(let i=0;i<count;i++){
      const t=rand()*.93+.07, angle=rand()*TAU, r=spread*Math.sin(t*Math.PI)*Math.sqrt(rand());
      const point=base.clone().addScaledVector(axis,spread*(t*1.8-.63))
        .addScaledVector(u,r*Math.cos(angle)).addScaledVector(v,r*Math.sin(angle));
      const azimuth=angle+(rand()-.5)*1.84;
      const lean=(rand()-.51)*1.45;
      const leafAxis=new T.Vector3(Math.cos(azimuth)*Math.cos(lean),Math.sin(lean),Math.sin(azimuth)*Math.cos(lean));
      const wide=new T.Vector3().crossVectors(leafAxis,up).normalize();
      const twist=(rand()-.5)*2.0;
      wide.applyAxisAngle(leafAxis,twist);
      const len=scale*(.047+rand()*.097);
      const extent=(.48+rand()*.27)*len;
      const [x0,y0,x1,y1]=patches[Math.floor(rand()*patches.length)];
      leaves.center.push(point.x,point.y,point.z);
      leaves.across.push(wide.x*extent,wide.y*extent,wide.z*extent);
      leaves.along.push(leafAxis.x*len,leafAxis.y*len,leafAxis.z*len);
      leaves.atlas.push(x0/PX,1-y1/PX,x1/PX,1-y0/PX);
      leaves.root.push(...root);
      leaves.tone.push(tone*(.56+rand()*.52),rand());
    }
  }
  const origin=new T.Vector3();
  for(const [x,z] of locations){
    const y=terrainHeight(x,z), type=rand();
    const h=(type<.28?9.6:6.9)*(.75+rand()*.57), radius=h*(.020+rand()*.010);
    const broad=type<.29?1.36:type>.72?.74:1.0;
    const dense=type<.38?1.15:.92;
    const turn=rand()*TAU, leanX=Math.cos(turn)*(.21+rand()*.62), leanZ=Math.sin(turn)*(.24+rand()*.69);
    const root=[x,y,z,h], base=new T.Vector3(x,y-.08,z);
    const trunk=Array.from({length:8},(_item,i)=>{
      const f=i/7;
      return new T.Vector3(x+f*f*leanX+.18*Math.sin(f*5.+turn)*f,y+f*h-.055,z+f*f*leanZ+.17*Math.sin(f*6.+turn)*f);
    });
    const roots=Array.from({length:8},(_item,i)=>Math.max(.012,radius*(i===0?1.68:Math.pow(1-i/7,.91))));
    limb(trunk,roots,root,10,turn);
    for(let t=0;t<4;t++){
      const a=turn+t*TAU/4+rand()*.46;
      const ex=x+Math.cos(a)*radius*4.8,ez=z+Math.sin(a)*radius*4.8;
      const tip=new T.Vector3(ex,terrainHeight(ex,ez)-.035,ez);
      const start=base.clone().addScaledVector(up,radius*1.7);
      limb([start,start.clone().lerp(tip,.55).addScaledVector(up,.064),tip],[radius*.41,radius*.23,.016],root,5,turn+t*.32);
    }
    const isNear=Math.abs(x)<177&&z>-170;
    const tier=isNear?1:.58;
    const branches=type<.24?13:11;
    const tone=.72+rand()*.39;
    for(let i=0;i<branches;i++){
      const f=i/(branches-1);
      const a=turn+i*2.399963+(.46-rand()*.92);
      const length=h*(.15+.25*Math.pow(Math.sin(f*2.55+.47),.75))*broad*(.68+rand()*.53);
      const height=h*(.43+.49*f);
      const start=origin.set(x,height+y,z).addScaledVector(new T.Vector3(leanX,0,leanZ),(height/h)**2).clone();
      const slope=(type<.29?.23:.46)+.32*f+(rand()-.5)*.51;
      const bearing=new T.Vector3(Math.cos(a),0,Math.sin(a));
      const mid=start.clone().addScaledVector(bearing,length*.45).addScaledVector(up,length*slope*.34);
      const outer=start.clone().addScaledVector(bearing,length*.78).addScaledVector(up,length*slope*.72);
      const tip=start.clone().addScaledVector(bearing,length).addScaledVector(up,length*slope*1.26);
      const thick=radius*(.54-.25*f)*(.7+rand()*.48);
      limb([start,mid,outer,tip],[thick,thick*.75,thick*.46,.012],root,7,turn+i*.21);
      const fans=isNear?7:5;
      for(let j=0;j<fans;j++){
        const fraction=.22+j/fans*.69, flip=j%2===0?1:-1;
        const forkBase=start.clone().lerp(outer,Math.min(1,fraction*1.18)).lerp(tip,Math.max(0,fraction-.47)*.46);
        const far=a+flip*(.34+rand()*.83);
        const twigLength=length*(.29+rand()*.48)*(1-fraction*.43);
        const forkDir=new T.Vector3(Math.cos(far),.38+rand()*.64,Math.sin(far)).normalize();
        const forkMid=forkBase.clone().addScaledVector(forkDir,twigLength*.53);
        const forkTip=forkBase.clone().addScaledVector(forkDir,twigLength);
        limb([forkBase,forkMid,forkTip],[thick*.38,thick*.21,.008],root,5,turn+j*.27);
        const sprayCount=Math.round((26+rand()*24)*tier*dense);
        sprays(forkTip,forkDir,twigLength*(.37+rand()*.19)+.29,sprayCount,root,(h/7.1)*(isNear?1:1.23),tone);
        sprays(forkMid,forkDir,twigLength*.42+.19,Math.ceil(sprayCount*.65),root,h/7.1,tone*.91);
      }
      sprays(tip,new T.Vector3(Math.cos(a),.79,Math.sin(a)),length*.24+.28,Math.round(42*tier),root,h/7,tone);
    }
  }

  const branches=new T.BufferGeometry();
  branches.setAttribute('position',new T.Float32BufferAttribute(wood.positions,3));
  branches.setAttribute('normal',new T.Float32BufferAttribute(wood.normals,3));
  branches.setAttribute('uv',new T.Float32BufferAttribute(wood.uvs,2));
  branches.setAttribute('treeRoot',new T.Float32BufferAttribute(wood.roots,4));
  branches.setIndex(wood.index);
  const bark=new T.MeshStandardMaterial({map:surfaces.bark,roughness:.88,color:0x928b7e});
  bark.onBeforeCompile=(shader)=>{
    Object.assign(shader.uniforms,weather);
    shader.vertexShader=motion+'attribute vec4 treeRoot;\n'+shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\ntransformed.xz+=treeSway(position,treeRoot);');
  };
  scene.add(new T.Mesh(branches,bark));

  const geometry=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  geometry.setAttribute('origin',new T.InstancedBufferAttribute(new Float32Array(leaves.center),3));
  geometry.setAttribute('leafAcross',new T.InstancedBufferAttribute(new Float32Array(leaves.across),3));
  geometry.setAttribute('leafAlong',new T.InstancedBufferAttribute(new Float32Array(leaves.along),3));
  geometry.setAttribute('atlas',new T.InstancedBufferAttribute(new Float32Array(leaves.atlas),4));
  geometry.setAttribute('treeRoot',new T.InstancedBufferAttribute(new Float32Array(leaves.root),4));
  geometry.setAttribute('tone',new T.InstancedBufferAttribute(new Float32Array(leaves.tone),2));
  geometry.instanceCount=leaves.tone.length/2;
  const foliage=new T.ShaderMaterial({
    uniforms:{...weather, leafMap:{value:surfaces.leaf}, leafNormalMap:{value:surfaces.leafNormals}, cutout:{value:surfaces.opacity}},
    side:T.DoubleSide, alphaToCoverage:true,
    vertexShader:motion+`
    attribute vec3 origin,leafAcross,leafAlong;
    attribute vec4 atlas,treeRoot;
    attribute vec2 tone;
    varying vec2 tex;
    varying float illumination, leafTone, kind;
    varying vec3 leafNormal, leafSpan, leafLength;
    void main(){
      vec3 p=origin+leafAcross*position.x+leafAlong*position.y;
      p.xz+=treeSway(origin,treeRoot);
      float flicker=sin(time*(4.8+tone.y*2.)+origin.y*2.8+origin.x*.67+origin.z*1.1);
      p+=normalize(cross(leafAlong,leafAcross))*position.y*flicker*length(leafAlong)*.49;
      vec3 fluttered=leafAlong+normalize(cross(leafAlong,leafAcross))*flicker*length(leafAlong)*.40;
      vec3 n=normalize(cross(leafAcross,fluttered));
      leafSpan=normalize(leafAcross);
      leafLength=normalize(fluttered);
      leafNormal=n;
      illumination=.53+.29*clamp((origin.y-treeRoot.y)/treeRoot.w,0.,1.)+.14*abs(n.y);
      float inner=exp(-length(origin.xz-treeRoot.xz)*.70);
      illumination-=.26*inner;
      illumination*=1.-.17*exp(-length(origin.xz-vortex)/148.);
      tex=mix(atlas.xy,atlas.zw,uv);
      leafTone=tone.x;
      kind=tone.y;
      gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`
    uniform sampler2D leafMap,leafNormalMap,cutout;
    uniform float flash;
    varying vec2 tex;
    varying float illumination,leafTone,kind;
    varying vec3 leafNormal, leafSpan, leafLength;
    void main(){
      float mask=texture2D(cutout,tex).g;
      float feather=max(fwidth(mask)*.85,.017);
      float alpha=smoothstep(.54-feather,.54+feather,mask);
      if(alpha<.12)discard;
      vec3 photograph=texture2D(leafMap,tex).rgb;
      vec3 tint=mix(vec3(.64,.81,.66),vec3(.92,.95,.58),smoothstep(.12,.97,kind));
      vec3 mapNormal=texture2D(leafNormalMap,tex).rgb*2.-1.;
      vec3 n=normalize(leafSpan*mapNormal.x*.52+leafLength*mapNormal.y*.49+leafNormal*mapNormal.z);
      vec3 day=vec3(.53,.72,-.43);
      float diffuse=.72+.28*max(0.,dot(n,day))+.19*max(0.,dot(-n,day));
      float gloss=pow(abs(dot(n,day)),14.)*(.013+.024*kind);
      vec3 color=photograph*tint*illumination*leafTone*diffuse*1.39+gloss+flash*.11;
      gl_FragColor=vec4(color,alpha);
      #include <colorspace_fragment>
    }`
  });
  const canopy=new T.Mesh(geometry,foliage);
  canopy.frustumCulled=false;
  scene.add(canopy);
}
