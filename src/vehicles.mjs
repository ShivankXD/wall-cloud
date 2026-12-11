import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import bmwBytes from './mike-pan-bmw.glb';
import sedanBytes from './rural-sedan.glb';

export function overcastReflection(){
  const canvas=document.createElement('canvas');
  canvas.width=256;canvas.height=128;
  const context=canvas.getContext('2d');
  const sky=context.createLinearGradient(0,0,0,128);
  sky.addColorStop(0,'#56616b');
  sky.addColorStop(.30,'#838d93');
  sky.addColorStop(.48,'#adb2af');
  sky.addColorStop(.515,'#959b96');
  sky.addColorStop(.545,'#555e53');
  sky.addColorStop(.61,'#41493c');
  sky.addColorStop(1,'#2e372b');
  context.fillStyle=sky;
  context.fillRect(0,0,256,128);
  for(let i=0;i<27;i++){
    const x=(i*47.32)%256,y=12+(i*11.8)%49;
    const patch=context.createRadialGradient(x,y,0,x,y,14+(i*7.2)%25);
    patch.addColorStop(0,i%3===0?'#c2ccd177':'#9aa4ab54');
    patch.addColorStop(1,'#7e8d9400');
    context.save();
    context.translate(x,y);
    context.scale(1.38,.56);
    context.translate(-x,-y);
    context.fillStyle=patch;
    context.fillRect(x-49,y-49,98,98);
    context.restore();
  }
  const reflection=new T.CanvasTexture(canvas);
  reflection.mapping=T.EquirectangularReflectionMapping;
  reflection.colorSpace=T.SRGBColorSpace;
  return reflection;
}

function standardize(scene, yaw, length) {
  const yawed=new T.Group();
  yawed.rotation.y=yaw;
  yawed.add(scene);
  yawed.updateMatrixWorld(true);
  const bounds=new T.Box3().setFromObject(yawed);
  const dimensions=bounds.getSize(new T.Vector3());
  const center=bounds.getCenter(new T.Vector3());
  const scale=length/dimensions.x;
  yawed.scale.setScalar(scale);
  yawed.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  const model=new T.Group();
  model.add(yawed);
  return {model,paint:new Set(),halfLength:length*.5,halfWidth:dimensions.z*scale*.5};
}

function adaptMaterials(vehicle, reflection, bodyMaterialName){
  const adapted=new Map();
  function replacement(source){
    if(adapted.has(source))return adapted.get(source);
    const material=source.clone();
    const name=material.name.toLowerCase();
    material.envMap=reflection;
    material.envMapIntensity=.60;
    if(name===bodyMaterialName){
      material.dispose();
      const finish=new T.MeshPhysicalMaterial({
        color:0xa4aaa9,envMap:reflection,envMapIntensity:.81,roughness:.36,
        metalness:.25,clearcoat:.65,clearcoatRoughness:.22
      });
      adapted.set(source,finish);
      vehicle.paint.add(finish);
      return finish;
    }
    if(name==='glass'){
      material.color.set(0x36434a);
      material.roughness=.16;
      material.metalness=.37;
      material.transparent=false;
      material.opacity=1;
      material.depthWrite=true;
      material.envMapIntensity=.92;
    }else if(name==='headlightglass'&&material.transparent){
      material.color.set(0xa8b4bc);
      material.opacity=.20;
      material.metalness=.06;
      material.roughness=.17;
      material.depthWrite=false;
    }else if(/chrome|steel|mirror|bmwsilver/.test(name)){
      if(material.color.getHex()===0)material.color.set(0x9fa7a8);
      material.metalness=.69;
      material.roughness=.32;
      material.envMapIntensity=.84;
    }else if(/rubber|plastic|matteblack/.test(name)){
      material.roughness=.89;
      material.envMapIntensity=.17;
    }else if(name.startsWith('tail')){
      material.color.set(0x902623);
      material.emissive.set(0x000000);
      material.roughness=.34;
      material.metalness=.07;
    }else if(/bulb|lamp|angeleye/.test(name)){
      material.roughness=.40;
      material.metalness=.06;
    }
    adapted.set(source,material);
    return material;
  }
  vehicle.model.traverse(node=>{
    if(!node.isMesh)return;
    node.material=Array.isArray(node.material)?node.material.map(replacement):replacement(node.material);
  });
}

export async function loadVehicles() {
  const loader=new GLTFLoader();
  const reflection=overcastReflection();
  const parse=async(bytes)=>{
    const data=bytes.byteOffset===0&&bytes.byteLength===bytes.buffer.byteLength?
      bytes.buffer:bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
    return (await loader.parseAsync(data,'')).scene;
  };
  const [bmw,sedan]=await Promise.all([parse(bmwBytes),parse(sedanBytes)]);
  const coupe=standardize(bmw,Math.PI,4.39);
  const commuter=standardize(sedan,Math.PI*.5,4.70);
  adaptMaterials(coupe,reflection,'carshellnew');
  adaptMaterials(commuter,reflection,'blue');
  const fleet={coupe,sedan:commuter};
  return (type,color,roadLevel)=>{
    const asset=fleet[type];
    const model=asset.model.clone(true);
    const customized=new Map();
    function tint(material){
      if(!asset.paint.has(material))return material;
      if(!customized.has(material)){
        const paint=material.clone();
        paint.color.set(color);
        paint.onBeforeCompile=(shader)=>{
          shader.uniforms.roadLevel={value:roadLevel};
          shader.vertexShader='varying vec3 wetBody;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
            #include <begin_vertex>
            wetBody=(modelMatrix*vec4(transformed,1.)).xyz;
          `);
          shader.fragmentShader='uniform float roadLevel; varying vec3 wetBody;\n'+shader.fragmentShader
            .replace('#include <color_fragment>',`
              #include <color_fragment>
              float grit=.53+.24*sin(dot(wetBody,vec3(57.1,37.9,45.4)))*sin(dot(wetBody,vec3(-27.8,86.6,23.5)));
              float spray=(1.-smoothstep(.26,.65,wetBody.y-roadLevel+(grit-.53)*.151));
              diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.134,.128,.112),spray*(.13+grit*.21));
            `)
            .replace('#include <roughnessmap_fragment>',`
              #include <roughnessmap_fragment>
              roughnessFactor=min(.87,roughnessFactor+spray*.16);
            `);
        };
        customized.set(material,paint);
      }
      return customized.get(material);
    }
    model.traverse(node=>{
      if(!node.isMesh)return;
      node.material=Array.isArray(node.material)?node.material.map(tint):tint(node.material);
    });
    return {model,halfLength:asset.halfLength,halfWidth:asset.halfWidth};
  };
}
