import * as T from 'three';
import turf from './photo-grass.jpg';
import green from './photo-lawn.jpg';
import path from './photo-path.jpg';
import bark from './photo-bark.jpg';
import leaf from './photo-leaves.jpg';
import opacity from './leaf-opacity.png';
import leafNormals from './leaf-normals.jpg';
import blades from './grass-blades.jpg';
import grassMask from './grass-cutout.png';
import grassNormals from './grass-normals.jpg';
import denseTurf from './thick-grass.jpg';
import turfNormals from './turf-normal.jpg';
import terracotta from './brick-real.jpg';
import asphalt from './street-asphalt.jpg';
import concrete from './walk-concrete.jpg';

export async function loadSurfaces() {
  const loader=new T.TextureLoader();
  const properties={turf,green,path,bark,leaf,opacity,leafNormals,blades,grassMask,grassNormals,denseTurf,turfNormals,terracotta,asphalt,concrete};
  const entries=await Promise.all(Object.entries(properties).map(async([name,src])=>{
    const texture=await loader.loadAsync(src);
    texture.colorSpace=['opacity','leafNormals','grassMask','grassNormals','turfNormals'].includes(name)?T.NoColorSpace:T.SRGBColorSpace;
    texture.wrapS=texture.wrapT=T.RepeatWrapping;
    texture.anisotropy=name==='opacity'?4:8;
    return [name,texture];
  }));
  return Object.fromEntries(entries);
}
