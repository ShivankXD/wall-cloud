import { build } from 'esbuild';
import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const local = (name) => new URL(name, import.meta.url);
const [template, license, bundle] = await Promise.all([
  readFile(local('shell.html'), 'utf8'),
  readFile(local('../node_modules/three/LICENSE'), 'utf8'),
  build({
    entryPoints: [fileURLToPath(local('main.mjs'))],
    bundle: true,
    format: 'iife',
    minify: true,
    legalComments: 'inline',
    target: 'es2022',
    loader: { '.jpg':'dataurl', '.png':'dataurl', '.glb':'binary', '.mp3':'binary', '.wav':'binary' },
    write: false
  })
]);
const credits = `
Bundled CC0 photographs from Poly Haven (https://polyhaven.com/license):
Sparse Grass – Amal Kumar
Leafy Grass – Charlotte Baglioni
Grass Path 2 – Rob Tuytel
Bark Brown 02 – https://polyhaven.com/a/bark_brown_02
Tree Small 02 foliage textures – Rico Cilliers
Grass Medium 02 blade textures – Rico Cilliers
Grass Ground, Exterior Wall Cladding 02, Asphalt 05, Brushed Concrete – Poly Haven

Vehicle models distributed as CC0:
BMW by Mike Pan and Morgan McGuire (McGuire Computer Graphics Archive, https://casual-effects.com/data/).
Converted to GLB, simplified and given new paint and reflective materials for this scene.
Sedan car by Innerscene Corp (https://www.innerscene.com/tools/library/3d-parts/sedan-car-42109739).
https://creativecommons.org/publicdomain/zero/1.0/

CC0 field recordings from Freesound:
teadrinker (403050), timsc (204239), rasunter255 (416227), unfa (177478, 126005),
Fission9 (521587, 521588), Yuval (205817) and NachtmahrTV (553238).
https://freesound.org/
`;
await writeFile(process.argv[2], template.replace('<!-- THREE_LICENSE -->', () =>
  '<!-- Bundled Three.js\n' + license + '\n' + credits + '\n-->')
  .replace('/* BUNDLE */', () => bundle.outputFiles[0].text.replace(/<\/script/gi, '<\\/script')), 'utf8');
