import { Vector3 } from 'three';
import windBytes from './audio-wind.mp3';
import gustBytes from './audio-gust.mp3';
import rainBytes from './audio-rain.mp3';
import impactBytes from './audio-impacts.wav';
import waveCues from './audio-cues.json';

const distanceTo=(a,x,z)=>Math.hypot(a.x-x,a.z-z);
const clamp=(a,lo,hi)=>Math.min(hi,Math.max(lo,a));
const smooth=(t)=>t*t*(3-2*t);
function copyBuffer(bytes){
  return bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
}
function moveParam(param,value,time,smoothing=.10){
  param.setTargetAtTime(value,time,smoothing);
}

export function createSoundscape(){
  let context,master,limiter,wind,gust,roar,rain,impacts,initializing;
  let enabled=true,active=false,visible=true,nextTick=0,lastStrike=null,stepDistance=0,stepCount=0;
  let lastStep=null;
  const facing=new Vector3(0,0,-1);
  function volume(){
    if(master)moveParam(master.gain,enabled&&visible?(active?.82:.16):0,context.currentTime,.15);
  }
  function space(x,y,z,refDistance,rolloffFactor){
    const panner=context.createPanner();
    panner.panningModel='HRTF';
    panner.distanceModel='inverse';
    panner.refDistance=refDistance;
    panner.maxDistance=850;
    panner.rolloffFactor=rolloffFactor;
    panner.positionX.value=x;panner.positionY.value=y;panner.positionZ.value=z;
    return panner;
  }
  function coordinates(panner,x,y,z,time){
    moveParam(panner.positionX,x,time,.115);
    moveParam(panner.positionY,y,time,.115);
    moveParam(panner.positionZ,z,time,.115);
  }
  function loop(buffer,{filter='lowpass',frequency,level=0,position=null,offset=0}){
    const source=context.createBufferSource();
    source.buffer=buffer;source.loop=true;
    const filterNode=context.createBiquadFilter();
    filterNode.type=filter;filterNode.frequency.value=frequency;filterNode.Q.value=.54;
    const gain=context.createGain();
    gain.gain.value=level;
    source.connect(filterNode).connect(gain);
    const panner=position?space(...position):null;
    if(panner)gain.connect(panner).connect(limiter);
    else gain.connect(limiter);
    source.start(0,Math.min(buffer.duration*.85,offset));
    return {gain:gain.gain,filter:filterNode.frequency,pitch:source.playbackRate,panner};
  }
  function play(asset,variant,when,amplitude,rate,{pan=0,position=null,dull=16000}={}){
    if(!impacts)return;
    const [offset,length]=waveCues[asset][variant];
    const source=context.createBufferSource();
    source.buffer=impacts;source.playbackRate.value=rate;
    const gain=context.createGain();
    gain.gain.value=amplitude;
    const lowpass=context.createBiquadFilter();
    lowpass.type='lowpass';lowpass.frequency.value=dull;
    const stereo=position?space(...position):context.createStereoPanner();
    if(!position)stereo.pan.value=pan;
    source.connect(lowpass).connect(gain).connect(stereo).connect(limiter);
    source.onended=()=>{
      source.disconnect();lowpass.disconnect();gain.disconnect();stereo.disconnect();
    };
    source.start(when,offset,length);
  }
  async function unlock(){
    if(context){
      await context.resume();
      return initializing;
    }
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)return;
    context=new Audio({latencyHint:'interactive'});
    master=context.createGain();
    master.gain.value=0;
    limiter=context.createDynamicsCompressor();
    limiter.threshold.value=-17;limiter.knee.value=15;limiter.ratio.value=3.3;
    limiter.attack.value=.012;limiter.release.value=.24;
    limiter.connect(master).connect(context.destination);
    const resume=context.resume();
    initializing=Promise.all([windBytes,gustBytes,rainBytes,impactBytes].map(bytes=>
      context.decodeAudioData(copyBuffer(bytes)))).then(([air,trees,water,footsteps])=>{
      impacts=footsteps;
      wind=loop(air,{frequency:5200,offset:3.7});
      gust=loop(trees,{frequency:4600,position:[0,14,-160,92,1.0],offset:7.2});
      roar=loop(trees,{filter:'lowpass',frequency:230,position:[0,15,-215,103,1.18],offset:1.0});
      rain=loop(water,{frequency:9900,offset:1.80});
      volume();
    });
    await resume;
    return initializing;
  }
  function setEnabled(flag){
    enabled=flag;
    volume();
  }
  function setVisible(flag){
    visible=flag;
    volume();
  }
  function setActive(flag){
    active=flag;
    if(!flag){stepDistance=0;lastStep=null;}
    volume();
  }
  function update(camera,seconds,vortex){
    if(!wind||!visible)return;
    const now=context.currentTime;
    const currentStrike=Math.floor((seconds+1.7)/19.7);
    if(lastStrike===null)lastStrike=currentStrike;
    const eye=camera.position;
    if(lastStrike!==currentStrike){
      lastStrike=currentStrike;
      const boltX=vortex.x+101+31*Math.sin(currentStrike*2.9);
      const boltZ=vortex.y-62+27*Math.sin(currentStrike*3.2);
      const range=distanceTo(eye,boltX,boltZ);
      if(active&&enabled)play('thunder',currentStrike%waveCues.thunder.length,now+clamp(range/343,.22,2),.94,
        .90+(currentStrike%3)*.046,{position:[boltX,53,boltZ,195,.93],dull:clamp(2750-range*3.2,500,2250)});
    }
    if(now<nextTick)return;
    nextTick=now+.047;
    camera.getWorldDirection(facing);
    const l=context.listener;
    if(l.positionX){
      moveParam(l.positionX,eye.x,now,.045);
      moveParam(l.positionY,eye.y,now,.045);
      moveParam(l.positionZ,eye.z,now,.045);
      moveParam(l.forwardX,facing.x,now,.055);
      moveParam(l.forwardY,facing.y,now,.055);
      moveParam(l.forwardZ,facing.z,now,.055);
      moveParam(l.upX,0,now,.08);moveParam(l.upY,1,now,.08);moveParam(l.upZ,0,now,.08);
    }else{
      l.setPosition(eye.x,eye.y,eye.z);
      l.setOrientation(facing.x,facing.y,facing.z,0,1,0);
    }
    const distance=distanceTo(eye,vortex.x,vortex.y);
    const near=Math.exp(-distance/245);
    const swell=.52+.21*Math.sin(seconds*1.25+.81-eye.x*.032)
      +.15*Math.sin(seconds*.54-.47+eye.z*.028)+.10*Math.sin(seconds*2.83+eye.x*.024);
    const underRoofs=1-smooth(clamp(Math.abs(eye.z+110)/31,0,1));
    const runoff=clamp(.29+near*.47+underRoofs*.15,0,1);
    moveParam(wind.gain,(.33+.41*swell+.21*near)*(1-.20*underRoofs),now,.32);
    moveParam(wind.filter,2400+1800*swell+1450*near,now,.31);
    moveParam(gust.gain,.43+.53*swell+.44*near,now,.24);
    moveParam(gust.filter,2700+1700*near+930*swell,now,.25);
    moveParam(roar.gain,.23+.81*near+near*swell*.67,now,.40);
    moveParam(roar.filter,125+137*near+91*swell,now,.40);
    moveParam(roar.pitch,.83+near*.13+swell*.07,now,.55);
    moveParam(rain.gain,.31+.45*runoff,now,.36);
    moveParam(rain.filter,7000+2200*runoff-1700*underRoofs,now,.42);
    coordinates(gust.panner,vortex.x+25,21,vortex.y+37,now);
    coordinates(roar.panner,vortex.x+31,17,vortex.y+3,now);
  }
  function step(distance,sprinting,surfaceAt){
    if(!impacts||!enabled||!active||distance<.001)return;
    stepDistance+=distance;
    const stride=sprinting?2.38:1.70;
    const now=context.currentTime;
    if(lastStep!==null&&now-lastStep>.84)stepDistance=Math.max(stepDistance,stride*.75);
    if(lastStep===null)stepDistance=Math.max(stepDistance,stride*.72);
    if(stepDistance<stride||lastStep!==null&&now-lastStep<.176)return;
    stepDistance%=stride;lastStep=now;stepCount++;
    const material=surfaceAt();
    const kind=material==='splash'?'pavement':material;
    const amplitude=sprinting?.92:.68;
    const variation=(stepCount*17)%waveCues[kind].length;
    const pitch=(sprinting?1.11:.95)+.017*(stepCount%7);
    const pan=(stepCount%2===0?1:-1)*.17;
    play(kind,variation,now+.009,amplitude,pitch,{pan,dull:sprinting?9000:7800});
    if(material==='splash')play('splash',(stepCount*5)%waveCues.splash.length,now+.024,
      .61*amplitude,pitch*.97,{pan,dull:10300});
  }
  return {unlock,setActive,setVisible,setEnabled,update,step};
}
