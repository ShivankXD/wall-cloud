import * as T from 'three';

function raster(image,size){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=size;
  const dots=canvas.getContext('2d',{willReadFrequently:true});
  dots.drawImage(image,0,0,size,size);
  return dots.getImageData(0,0,size,size).data;
}

function remapPhotographedBlade(profile,photo,mask,size){
  const canvas=document.createElement('canvas');
  canvas.width=128;
  canvas.height=384;
  const context=canvas.getContext('2d');
  const image=context.createImageData(canvas.width,canvas.height);
  const [bottom,root]=profile[0];
  const rise=bottom-profile.at(-1)[0];
  let section=0;
  for(let row=canvas.height-1;row>=0;row--){
    const y=bottom-(canvas.height-1-row)*rise/(canvas.height-1);
    while(section<profile.length-2&&y<profile[section+1][0])section++;
    const [y0,x0,w0]=profile[section], [y1,x1,w1]=profile[section+1];
    const f=(y0-y)/(y0-y1);
    const center=T.MathUtils.lerp(x0,x1,f);
    const width=T.MathUtils.lerp(w0,w1,f);
    const sampleY=Math.max(0,Math.min(size-1,Math.round(y)));
    for(let x=0;x<canvas.width;x++){
      const sampleX=root+(x-49)*rise/(canvas.height-1);
      if(Math.abs(sampleX-center)>width-1.)continue;
      const offset=(sampleY*size+Math.max(0,Math.min(size-1,Math.round(sampleX))))*4;
      const alpha=mask[offset+1];
      if(alpha<24)continue;
      const pixel=(row*canvas.width+x)*4;
      image.data[pixel]=photo[offset];
      image.data[pixel+1]=photo[offset+1];
      image.data[pixel+2]=photo[offset+2];
      image.data[pixel+3]=Math.min(255,(alpha-18)*1.21);
    }
  }
  context.putImageData(image,0,0);
  return canvas;
}

export function assembleMeadowAtlas(surfaces,profiles){
  const size=2048;
  const photo=raster(surfaces.blades.image,size);
  const mask=raster(surfaces.grassMask.image,size);
  const brushes=profiles.map(profile=>remapPhotographedBlade(profile,photo,mask,size));
  const canvas=document.createElement('canvas');
  const panel=384;
  canvas.width=panel*4;
  canvas.height=panel*2;
  const context=canvas.getContext('2d');
  let seed=81723;
  function random(){
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  for(let i=0;i<8;i++){
    const x0=(i%4)*panel,y0=Math.floor(i/4)*panel;
    context.save();
    context.translate(x0,y0);
    context.beginPath();
    context.rect(4,4,panel-8,panel-8);
    context.clip();
    const tall=i%3===1;
    for(let j=0;j<48;j++){
      const brush=brushes[Math.floor(random()*brushes.length)];
      const root=(random()-.50)*(j<23?205:251);
      const stature=(j<20?78+random()*72:128+random()*(tall?124:96));
      const angle=(random()-.49)*1.07+root*.0031;
      const breadth=.40+random()*.35;
      const squash=(j%4===3)?-1:1;
      const r=stature/(brush.height-1);
      context.save();
      context.translate(192+root,352+random()*15);
      context.rotate(angle);
      context.scale(squash,1);
      context.filter=j%6===0?'sepia(20%) brightness(110%)':j%4===0?'brightness(75%) saturate(85%)':'none';
      context.drawImage(brush,-49*r*breadth,-stature,brush.width*r*breadth,stature);
      context.restore();
    }
    context.restore();
  }
  const texture=new T.CanvasTexture(canvas);
  texture.colorSpace=T.SRGBColorSpace;
  texture.anisotropy=8;
  return texture;
}
