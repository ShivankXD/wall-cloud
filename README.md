# Wall Cloud

Explore a small rural town as a tornado crosses the fields. Wall Cloud is an interactive Three.js simulation with a moving funnel, wind-driven grass and trees, and directional storm audio.

**[Play Wall Cloud](https://shivankxd.github.io/wall-cloud/)** · **[Watch the flythrough](https://shivankxd.github.io/wall-cloud/flythrough.html)** · **[Download the offline build](https://github.com/ShivankXD/wall-cloud/releases/latest/download/wall-cloud.html)**

![A curved tornado behind houses and utility poles, seen from just above the grass](docs/media/meadow.jpg)

## 60-second flythrough

https://github.com/user-attachments/assets/bd33eace-c797-4129-905a-e2e512d832d1

[Watch in the browser](https://shivankxd.github.io/wall-cloud/flythrough.html) · [Download the 4K MP4](https://github.com/ShivankXD/wall-cloud/releases/latest/download/wall-cloud-4k.mp4) · [Download the 1080p MP4](https://github.com/ShivankXD/wall-cloud/releases/latest/download/wall-cloud-1080p.mp4)

The clip was captured in the simulation at 3840 × 2160 and 30 fps. The inline player uses a 720p preview. The soundtrack uses recorded wind, rain, and thunder.

**Video credit and reuse.** The original audiovisual work in the 4K, 1080p, and preview versions is © 2026 ShivankXD and available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Give credit, include a link to the license, and indicate any changes you make. [Video license and credit to copy](docs/media/VIDEO-LICENSE.txt)

## Screenshots

| Street level | Above the neighborhood |
| --- | --- |
| ![A parked car and clapboard houses beneath the storm](docs/media/neighborhood.jpg) | ![The tornado and its dust trail beyond the town, seen from above](docs/media/aerial.jpg) |

## Play and explore

Open the live demo or double-click [`docs/index.html`](docs/index.html) from a downloaded copy of the repo. The HTML contains the renderer, geometry, textures, and audio. Use a desktop browser with WebGL 2 and hardware acceleration.

| Control | Action |
| --- | --- |
| `W A S D` | Move |
| Mouse | Look around. Click and drag when pointer lock is unavailable. |
| `Shift` | Sprint |
| `R` | Reset the view |
| `M` | Toggle sound |
| `Esc` | Return to the menu and choose Auto, 1080p, or 4K |

## How it was built

**Model used** — **GPT 6.2 Sol High** (`gpt-6.2-sol`, high reasoning effort).

The original build prompt appears below. Its attached image was a tornado reference supplied during development. The screenshots above show the resulting simulation.

<details>
<summary>Read the original build prompt</summary>

Build a photorealistic, explorable tornado scene in **Three.js** with a **3840 × 2160 render mode**. Deliver a self-contained `index.html` that I can double-click and play in a desktop browser. Bundle Three.js and all assets into the file so it works offline without a server or installation. Choose any authoring tools you need.

**Use the attached image as the primary visual reference for the tornado.** Recreate its broad, almost black cloud base, curved and tapered funnel, and dusty touchdown beyond a row of modest houses. Match the image’s muted gray-green palette, pale sky around the funnel, rough grass in the foreground, and airborne debris at several distances. Open at eye level from the field, with the houses and utility poles establishing the tornado’s scale. Build the scene in 3D so I can leave that opening viewpoint and see it from other angles.

**Make the storm move through the world.** The entire tornado should visibly travel across the landscape while the funnel rotates, bends, and changes width. Its ground contact should move with it, pulling a low dust cloud and spiraling debris along its path. Use layered shading and internal motion to give the funnel depth. Make grass, trees, rain, and loose debris respond to a shared wind field, with stronger gusts as the tornado approaches. Use drifting cloud shadows, rain haze, and brief lightning to reinforce the storm’s size and distance.

**Make the environment worth exploring.** Create a continuous stretch of grassy fields, a wet road, and a small neighborhood with believable proportions, varied materials, puddles, fences, and utility poles. Add first-person mouse look, WASD movement, sprint, basic collision, and a reset to the opening viewpoint. Let me watch the storm from the field, follow it along the road, or move between houses. Keep the controls visible until I enter the scene, then keep the interface minimal.

**Make 4K selectable.** Provide Auto, 1080p, and 4K render options. Use adaptive quality in Auto mode and prioritize the tornado’s silhouette, grounded dust, and smooth camera movement when reducing rendering cost. Keep the selected 4K mode at a true 3840 × 2160 internal render resolution. Show a clear fallback message if the browser cannot initialize WebGL.

**Verify the delivered file.** Open the final `index.html` directly from disk and check that it runs offline, the controls work, the tornado visibly changes location relative to the houses, and the 4K setting changes the actual render resolution. Deliver the working HTML file with a short note listing the controls and the browsers you tested.

</details>

## Build after cloning or forking

The editable modules and bundled assets are in [`src/`](src/). From the repository root, run these commands with Node.js 22 or newer.

```sh
npm ci
npm run build
```

The build writes `docs/index.html`. Double-click it to test locally. To host a fork, open its **Settings → Pages**, choose **Deploy from a branch**, and select `main` and `/docs`. The fork also contains a [local video player](docs/flythrough.html) and the [flythrough MP4](docs/media/wall-cloud-flythrough.mp4).

## Asset credits

Third-party materials, vehicle models, and audio recordings are listed in [`CREDITS.md`](CREDITS.md). The bundled Three.js MIT notice is in the generated HTML.
