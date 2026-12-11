import * as T from 'three';
import { weather } from './storm.mjs';
import { randomGenerator } from './world.mjs';

function cards(count,seed) {
  const random=randomGenerator(seed);
  const geo=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  const values=new Float32Array(count*4);
  for(let i=0;i<values.length;i++)values[i]=random();
  geo.setAttribute('seed',new T.InstancedBufferAttribute(values,4));
  geo.instanceCount=count;
  return geo;
}

export function createWeatherEffects(effects,occlusion) {
  const testDepth=`
    uniform sampler2D sceneDepth;
    uniform vec2 surfaceSize;
    void occlude() {
      float depth=texture2D(sceneDepth,gl_FragCoord.xy/surfaceSize).r;
      if (gl_FragCoord.z > depth + .0000005) discard;
    }
  `;
  const debris=new T.ShaderMaterial({
    uniforms:{...weather,...occlusion}, side:T.DoubleSide,
    transparent:true,depthTest:false,depthWrite:false,
    vertexShader:`
    uniform float time;
    uniform vec2 vortex;
    uniform vec4 cohesion, history;
    uniform vec3 eye;
    attribute vec4 seed;
    varying vec2 shapeUV;
    varying vec4 variation;
    varying float shade, visibility;
    void main() {
      float rise=fract(seed.x+time*(.032+seed.y*.023));
      float y=1.1+pow(rise,1.52)*(12.+pow(seed.z,2.5)*(138.+65.*cohesion.w));
      float h=clamp(y/175.,0.,1.);
      float radius=8.+pow(seed.w,1.63)*(109.+h*59.)+(1.-rise)*17.3;
      radius*=1.+.24*cos(time*.68-seed.y*12.5+rise*3.8);
      float a=seed.y*6.2831+time*(.99-.68*seed.z)/(1.+seed.w*1.9)+h*3.1+.23*sin(time*1.2+seed.x*12.);
      float arch=(h-.32)*4.2;
      float bx=42.*exp(-7.7*h)-18.*exp(-arch*arch)+15.*sin(h*5.2)-25.*pow(h,5.)
          +3.9*sin(time*.35+h*9.)*sin(h*3.14159);
      vec2 p=vec2(cos(a),sin(a))*radius+vortex+vec2(bx,12.*sin(h*3.)-10.*h);
      float lag=h*h*(3.-2.*h);
      p+=history.xy*lag*.79+history.zw*pow(h,4.8)*.21+cohesion.xy*(.36*h+.72*sin(2.8*h)*sin(2.8*h));
      p+=history.xy*pow(1.-rise,3.)*(.09+seed.w*.41);
      vec2 shift=p-vortex;
      float wind=exp(-length(shift)/108.);
      p+=vec2(4.6,-1.2)*rise*1.9+vec2(-shift.y,shift.x)*wind*.10;
      float localFade=smoothstep(0.,.075,rise)*(1.-smoothstep(.90,1.,rise));
      float size=(.028+pow(seed.w,4.)*.27+pow(seed.z,15.)*.47)*localFade;
      if(seed.z>.978 && seed.w>.80)size*=1.53;
      if(seed.z<.14){
        p=eye.xz+mod(vec2(seed.x*128.+time*(4.6+wind*3.),seed.y*88.+time*(-1.24+wind*2.8))-eye.xz,vec2(128.,88.))-vec2(64.,44.);
        y=.8+seed.w*6.9+1.2*sin(seed.x*72.+time*1.4);
        size*=.49;
      }
      vec4 view=viewMatrix*vec4(p.x,y,p.y,1.);
      float spin=time*(1.8+seed.x*4.)+seed.y*50.;
      float c=cos(spin),s=sin(spin);
      vec2 card=position.xy*vec2(1.,.64+.34*sin(spin+seed.x*7.))*size;
      view.xy+=mat2(c,-s,s,c)*card;
      gl_Position=projectionMatrix*view;
      shapeUV=position.xy;
      variation=seed;
      shade=.55+.43*sin(spin*.9+seed.z*21.);
      float farSide=dot(p-vortex,normalize(eye.xz-vortex+vec2(.01)));
      float behind=(1.-smoothstep(-72.,-18.,farSide))*(1.-smoothstep(14.,57.,length(p-vortex-vec2(bx,0.))));
      visibility=(1.-behind*.94)*(1.-smoothstep(310.,680.,-view.z));
    }`,
    fragmentShader:testDepth+`
    varying vec2 shapeUV;
    varying vec4 variation;
    varying float shade, visibility;
    void main(){
      vec2 p=shapeUV;
      float shape=abs(p.x+.22*p.y)+abs(p.y)*(.56+.41*variation.x);
      float tear=.12*sin(p.x*17.+p.y*8.+variation.x*9.)+.06*sin(p.y*32.+p.x*6.);
      occlude();
      float feather=max(.016,fwidth(shape+tear)*.64);
      float alpha=1.-smoothstep(.95-feather,.95+feather,shape+tear);
      if(alpha<.006)discard;
      vec3 color=mix(vec3(.039,.032,.024),vec3(.169,.116,.067),variation.w)*(.62+shade*.8);
      color=mix(color,vec3(.215,.213,.186),step(.89,variation.x)*shade);
      gl_FragColor=vec4(color,alpha*visibility);
      #include <colorspace_fragment>
    }`
  });
  const scraps=new T.Mesh(cards(2750,93719),debris);
  scraps.frustumCulled=false;
  effects.add(scraps);

  function rain(count, close) {
    const material=new T.ShaderMaterial({
      uniforms:{...weather,...occlusion, range:{value:close?13:114}, close:{value:close?1:0}},
      transparent:true,depthWrite:false,depthTest:false, side:T.DoubleSide,
      vertexShader:`
      attribute vec4 seed;
      uniform vec3 eye;
      uniform vec2 vortex;
      uniform float time, range, close;
      varying vec2 streak;
      varying float strength;
      void main(){
        vec2 delta=eye.xz-vortex;
        float gale=exp(-length(delta)/108.);
        vec2 wind=vec2(4.65,-1.24)+vec2(-delta.y,delta.x)*gale*.31-delta*gale*.12;
        vec2 tile=vec2(range);
        vec2 offset=fract((seed.xy*range+wind*time-eye.xz)/range)*tile-tile*.5;
        float height=close > .5 ? 7. : 23.;
        float speed=14.8+seed.w*7.;
        float y=mod(seed.z*height-time*speed,height)-(close>.5?2.1:1.);
        vec3 point=vec3(eye.x+offset.x,y,eye.z+offset.y);
        float fall=(.125+seed.w*.31)*(1.+gale*.36);
        vec3 vel=vec3(wind.x,-speed,wind.y);
        vec4 view=viewMatrix*vec4(point,1.);
        vec3 dir=normalize(mat3(viewMatrix)*vel);
        vec2 across=normalize(vec2(dir.y,-dir.x));
        view.xyz+=dir*position.y*fall;
        view.xy+=across*position.x*(close>.5?.0055:.020);
        gl_Position=projectionMatrix*view;
        streak=position.xy;
        float dist=length(offset);
        strength=(.36+seed.z*.68)*smoothstep(close>.5?.5:5.,close>.5?2.7:13.,dist)
          *(1.-smoothstep(range*.34,range*.53,dist))*(.73+gale*.42);
      }`,
      fragmentShader:testDepth+`
      uniform float close, flash;
      varying vec2 streak;
      varying float strength;
      void main(){
        occlude();
        float taper=(1.-abs(streak.x))*(1.-smoothstep(.10,1.,abs(streak.y)));
        float alpha=taper*strength*(close>.5?.16:.22);
        gl_FragColor=vec4(vec3(.57,.63,.66)+flash*.45,alpha);
        #include <colorspace_fragment>
      }`
    });
    const mesh=new T.Mesh(cards(count,close?9362:4729),material);
    mesh.frustumCulled=false;
    return mesh;
  }
  effects.add(rain(3600,false),rain(440,true));
  const boltRandom=randomGenerator(6771);
  const boltStart=[], boltEnd=[], boltEnergy=[];
  const addBolt=(from,to,energy)=>{
    boltStart.push(...from);
    boltEnd.push(...to);
    boltEnergy.push(energy);
  };
  let tip=[-4,179,-5];
  for(let i=0;i<26;i++){
    const next=[tip[0]+(boltRandom()-.55)*10.6,tip[1]-4.6-boltRandom()*2.4,tip[2]+(boltRandom()-.56)*7.6];
    addBolt(tip,next,1-i*.026);
    if(i===5||i===11||i===15){
      let branch=tip;
      const sign=i===11?-1:1;
      for(let j=0;j<7;j++){
        const fork=[branch[0]+sign*(1.3+boltRandom()*4.3),branch[1]-1.5-boltRandom()*4.1,branch[2]+(boltRandom()-.5)*7.];
        addBolt(branch,fork,.43-j*.052);
        branch=fork;
      }
    }
    tip=next;
  }
  const strike=new T.InstancedBufferGeometry().copy(new T.PlaneGeometry(2,2));
  strike.setAttribute('fromPoint',new T.InstancedBufferAttribute(new Float32Array(boltStart),3));
  strike.setAttribute('toPoint',new T.InstancedBufferAttribute(new Float32Array(boltEnd),3));
  strike.setAttribute('energy',new T.InstancedBufferAttribute(new Float32Array(boltEnergy),1));
  strike.instanceCount=boltEnergy.length;
  const channel=new T.Mesh(strike,new T.ShaderMaterial({
    uniforms:{...weather,...occlusion},
    transparent:true,depthWrite:false,depthTest:false,side:T.DoubleSide,blending:T.AdditiveBlending,
    vertexShader:`
    attribute vec3 fromPoint,toPoint;
    attribute float energy;
    uniform vec2 vortex;
    uniform float time;
    varying float edge, charge, falloff;
    void main(){
      float count=floor((time+1.7)/19.7);
      vec3 origin=vec3(vortex.x+101.+31.*sin(count*2.9),0.,vortex.y-62.+27.*sin(count*3.2));
      vec3 a=(viewMatrix*vec4(fromPoint+origin,1.)).xyz;
      vec3 b=(viewMatrix*vec4(toPoint+origin,1.)).xyz;
      vec3 path=normalize(b-a);
      vec2 normal=normalize(vec2(path.y,-path.x)+vec2(.00001));
      vec3 p=mix(a,b,position.y*.5+.5)+path*position.y*.38;
      p.xy+=normal*position.x*(1.04+energy*.45);
      gl_Position=projectionMatrix*vec4(p,1.);
      edge=abs(position.x);
      charge=energy;
      falloff=smoothstep(8.,54.,mix(fromPoint.y,toPoint.y,position.y*.5+.5));
    }`,
    fragmentShader:testDepth+`
    uniform float flash;
    varying float edge,charge,falloff;
    void main(){
      if(flash<.035)discard;
      occlude();
      float halo=exp(-edge*edge*10.);
      float core=1.-smoothstep(.055,.26,edge);
      gl_FragColor=vec4(vec3(.63,.78,1.),(halo*.19+core*.76)*flash*charge*falloff);
    }`
  }));
  channel.frustumCulled=false;
  effects.add(channel);
}
