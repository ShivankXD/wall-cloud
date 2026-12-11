import * as T from 'three';
import { createAtmosphere, updateWeather, weather } from './storm.mjs';
import { groundHeight, createLandscape } from './world.mjs';
import { createWeatherEffects } from './particles.mjs';
import { loadSurfaces } from './assets.mjs';
import { loadVehicles } from './vehicles.mjs';
import { createSoundscape } from './world-audio.mjs';

const $=(id)=>document.getElementById(id);
const canvas=$('world'), intro=$('intro'), enter=$('enter'), settings=$('settings'), quality=$('quality');
const resolution=$('resolution'), hud=$('hud'), notice=$('notice');
const opening={x:-7,z:34,yaw:-.014,pitch:.253};
const keys=new Set();
let pressed=false;
let playing=false;
let entered=false;
let mouseMode='pointer-lock';

function showNotice(text) {
  notice.hidden=!text;
  notice.textContent=text;
}

async function run() {
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false,powerPreference:'high-performance'});
  if(!gl)throw new Error('WebGL 2 is unavailable.');
  const renderer=new T.WebGLRenderer({canvas,context:gl});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.toneMapping=T.NoToneMapping;
  const sound=createSoundscape();
  const soundButton=document.getElementById('sound-settings');
  let soundEnabled=true, traveled=0, sprinting=false;
  const scene=new T.Scene(), nearRain=new T.Scene();
  const camera=new T.PerspectiveCamera(49,16/9,.18,1900);
  camera.rotation.order='YXZ';
  const [surfaces,vehicles]=await Promise.all([loadSurfaces(),loadVehicles()]);
  const landscape=createLandscape(scene,surfaces,vehicles);
  const atmosphere=createAtmosphere(renderer,camera);
  createWeatherEffects(nearRain,atmosphere.occlusion);
  const drawingSize=new T.Vector2();
  let yaw=0,pitch=0,worldTime=0,velocityX=0,velocityZ=0,smoothed=16.7;
  let tier=3, sampleTime=0, sampleFrames=0, renderFrames=0, previous=0;
  let clock=0, lastResize=0, bob=0;
  const maxTexture=gl.getParameter(gl.MAX_TEXTURE_SIZE);
  const worldLimit={left:-427,right:427,far:-495,near:195};
  const highSizes=[[896,504],[1152,648],[1536,864],[1920,1080],[2560,1440]];
  const atlasScales=[.34,.37,.48,.55,.53];
  const mode4k=quality.querySelector('[value="2160"]');
  if(maxTexture<3840) {
    mode4k.disabled=true;
    mode4k.textContent='4K unavailable';
  }

  function resize(force=false) {
    const setting=quality.value;
    const fixed=setting!=='auto';
    let width, height;
    if(fixed){
      width=setting==='2160'?3840:1920;
      height=setting==='2160'?2160:1080;
    }else{
      const [maxWidth,maxHeight]=highSizes[tier];
      const dpr=Math.min(1.5,window.devicePixelRatio);
      const ratio=Math.min(1,maxWidth/(window.innerWidth*dpr),maxHeight/(window.innerHeight*dpr));
      width=Math.max(2,Math.round(window.innerWidth*dpr*ratio));
      height=Math.max(2,Math.round(window.innerHeight*dpr*ratio));
    }
    renderer.getDrawingBufferSize(drawingSize);
    if (!force&&drawingSize.x===width&&drawingSize.y===height)return;
    renderer.setDrawingBufferSize(width,height,1);
    camera.aspect=width/height;
    camera.updateProjectionMatrix();
    atmosphere.resize(width,height,fixed?(setting==='2160'?.52:.58):atlasScales[tier],fixed||tier>=2);
    resolution.value=width+' × '+height;
    lastResize=clock;
  }

  function reset() {
    yaw=opening.yaw;
    pitch=opening.pitch;
    velocityX=velocityZ=0;
    bob=0;
    camera.position.set(opening.x,groundHeight(opening.x,opening.z)+1.72,opening.z);
    camera.rotation.set(pitch,yaw,0);
  }
  function menu() {
    playing=false;
    sound.setActive(false);
    keys.clear();
    pressed=false;
    document.body.classList.remove('play');
    intro.hidden=false;
    settings.hidden=false;
    hud.hidden=true;
    enter.textContent=entered?'Resume exploring':'Enter world';
  }
  function play() {
    playing=true;
    sound.setActive(true);
    entered=true;
    intro.hidden=true;
    settings.hidden=true;
    document.body.classList.add('play');
    hud.hidden=false;
    hud.innerHTML='<kbd>Esc</kbd> Menu &nbsp;·&nbsp; <kbd>R</kbd> Reset view'+(mouseMode==='drag'?' &nbsp;·&nbsp; Drag to look':'');
  }
  function unlockSound(){sound.unlock().catch((error)=>console.error('Audio could not start',error));}
  function toggleSound(){
    soundEnabled=!soundEnabled;
    sound.setEnabled(soundEnabled);
    soundButton.setAttribute('aria-pressed',String(soundEnabled));
    soundButton.textContent=soundEnabled?'Sound on':'Sound off';
    if(soundEnabled&&playing)unlockSound();
  }
  soundButton.addEventListener('click',toggleSound);
  document.addEventListener('visibilitychange',()=>sound.setVisible(document.visibilityState==='visible'));
  enter.addEventListener('click',()=>{
    if(soundEnabled)unlockSound();
    if(!canvas.requestPointerLock||mouseMode==='drag'){
      mouseMode='drag';
      play();
      return;
    }
    try {
      const lock=canvas.requestPointerLock();
      lock?.catch(()=>{
        if(playing)return;
        mouseMode='drag';
        play();
      });
    } catch {
      mouseMode='drag';
      play();
    }
  });
  document.addEventListener('pointerlockchange',()=>{
    if(document.pointerLockElement===canvas){
      mouseMode='pointer-lock';
      play();
    } else if(mouseMode==='pointer-lock')menu();
  });
  document.addEventListener('pointerlockerror',()=>{
    if(!playing){mouseMode='drag';play();}
  });
  canvas.addEventListener('pointerdown',()=>{ pressed=true; });
  document.addEventListener('pointerup',()=>{ pressed=false; });
  document.addEventListener('mousemove',(event)=>{
    if(!playing||(mouseMode==='drag'&&!pressed))return;
    yaw-=event.movementX*.00245;
    pitch=T.MathUtils.clamp(pitch-event.movementY*.00245,-1.36,1.39);
  });
  const controlled=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight','KeyR','Escape']);
  window.addEventListener('keydown',(event)=>{
    if(event.code==='KeyM'&&!event.repeat){
      event.preventDefault();
      toggleSound();
    }
    if(!playing||!controlled.has(event.code))return;
    if(event.code==='Escape'){
      if(mouseMode==='drag')menu();
      return;
    }
    event.preventDefault();
    if(event.code==='KeyR'&&!event.repeat)reset();
    keys.add(event.code);
  });
  window.addEventListener('keyup',(event)=>keys.delete(event.code));
  window.addEventListener('blur',()=>{keys.clear();pressed=false;});
  window.addEventListener('resize',()=>resize());
  quality.addEventListener('change',()=>{
    tier=3;
    sampleTime=0;
    sampleFrames=0;
    resize(true);
  });
  canvas.addEventListener('webglcontextlost',(event)=>{
    event.preventDefault();
    if(document.pointerLockElement===canvas)document.exitPointerLock();
    menu();
    enter.disabled=true;
    showNotice('The graphics context was interrupted. Reload the file to restore the scene.');
  });

  function blocked(x,z){
    if(x<worldLimit.left||x>worldLimit.right||z<worldLimit.far||z>worldLimit.near)return true;
    const radius=.32;
    return landscape.collisions.some(b=>x>b.x1-radius&&x<b.x2+radius&&z>b.z1-radius&&z<b.z2+radius);
  }
  function walk(dt){
    const forward=+(keys.has('KeyW')||keys.has('ArrowUp'))-+(keys.has('KeyS')||keys.has('ArrowDown'));
    const side=+(keys.has('KeyD')||keys.has('ArrowRight'))-+(keys.has('KeyA')||keys.has('ArrowLeft'));
    const sprint=keys.has('ShiftLeft')||keys.has('ShiftRight');
    sprinting=sprint;
    const speed=(sprint?8.5:3.85)/Math.max(1,Math.hypot(side,forward));
    const p=camera.position,c=Math.cos(yaw),s=Math.sin(yaw),accel=1-Math.exp(-dt*12.5);
    velocityX+=(speed*(side*c-forward*s)-velocityX)*accel;
    velocityZ+=(speed*(-forward*c-side*s)-velocityZ)*accel;
    const oldX=p.x,oldZ=p.z;
    const steps=Math.max(1,Math.ceil(Math.hypot(velocityX,velocityZ)*dt/.24));
    for(let i=0;i<steps;i++){
      const x=p.x+velocityX*dt/steps,z=p.z+velocityZ*dt/steps;
      if(!blocked(x,p.z))p.x=x;
      if(!blocked(p.x,z))p.z=z;
    }
    traveled=Math.hypot(p.x-oldX,p.z-oldZ);
    const moving=forward!==0||side!==0;
    bob+=dt*(sprint?13.:9.5);
    const target=groundHeight(p.x,p.z)+1.72+(moving?Math.sin(bob)*(sprint?.055:.022):0);
    p.y+=(target-p.y)*(1-Math.exp(-dt*14.));
    camera.rotation.set(pitch,yaw,0);
  }

  reset();
  resize(true);
  function frame(ms){
    const delta=previous?Math.min(250,ms-previous):16.7;
    previous=ms;
    clock=ms;
    if(document.visibilityState==='hidden'){requestAnimationFrame(frame);return;}
    worldTime+=Math.min(.25,delta*.001);
    if(playing)walk(Math.min(.12,delta*.001));
    camera.updateMatrixWorld();
    updateWeather(worldTime,camera);
    sound.update(camera,worldTime,weather.vortex.value);
    if(playing) sound.step(traveled,sprinting,()=>landscape.surfaceAt(camera.position.x,camera.position.z));
    landscape.lighting();
    landscape.grassVisibility(camera.position);
    atmosphere.render(scene,nearRain);
    if(renderFrames++===0){
      enter.disabled=false;
      enter.textContent='Enter world';
    }
    if(quality.value==='auto'&&renderFrames>2){
      smoothed+=(delta-smoothed)*.12;
      sampleTime+=delta;
      sampleFrames++;
      if(sampleTime>1150&&clock-lastResize>1950){
        const mean=sampleTime/sampleFrames;
        const maxTier=window.innerWidth>=2250?4:3;
        if((mean>30||smoothed>36)&&tier>0){tier--;resize(true);}
        else if(mean<17.6&&smoothed<18.5&&tier<maxTier){tier++;resize(true);}
        sampleTime=0;
        sampleFrames=0;
      }
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

run().catch((error)=>{
  console.error(error);
  enter.hidden=true;
  settings.hidden=true;
  intro.querySelector('.keys').hidden=true;
  showNotice('The scene could not start. Open it in a desktop browser with WebGL 2 and hardware acceleration enabled.');
});