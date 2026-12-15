# SUI Surfers

Lofi the Yeti surfs the Sui river. Each level starts on water and freezes into ice before the finish gate. The next level is faster. Crash once and you are shaken for 5 seconds; crash again in that time and you wipe out. Your score is everything you collect until then.

## Controls

| Action | Phone | Computer |
| --- | --- | --- |
| Change lane | Swipe left or right | ← → or A D |
| Jump (twice for a double jump) | Swipe up | ↑ or W or Space |
| Duck | Swipe down | ↓ or S |
| Pause | ⏸ button | P or Esc |

## Files

- `index.html`: the page (title, pause and game-over screens, HUD).
- `game.js`: the game (an ES module). Tuning values are at the top.
- `surf.css`: styles for this page only.
- `assets/`: the SUI coin and the Lofi picture for the title screen. Lofi on the board is the 3D model from `/js/lofi3d.js` (mesh in `/games/moon/assets`), shared with Road to 100B.
- `vendor/three.min.js`: a small build of [three.js](https://threejs.org) r187 with only the parts the game uses.

Scores go to the leaderboard through `MG_AUTH.submitScore('surf', score, ms)`. Guests can play freely. Their last score is kept and saved if they log in within an hour.

## Rebuilding vendor/three.min.js

Only needed if `game.js` starts using another three.js class.

```sh
mkdir tb && cd tb
npm init -y && npm i three@0.187.0 esbuild
echo "export { BoxGeometry,BufferAttribute,BufferGeometry,CanvasTexture,Color,ConeGeometry,CylinderGeometry,DirectionalLight,Fog,Group,HemisphereLight,IcosahedronGeometry,InstancedMesh,MathUtils,Matrix4,Mesh,MeshBasicMaterial,MeshStandardMaterial,OctahedronGeometry,PerspectiveCamera,PlaneGeometry,Points,PointsMaterial,RepeatWrapping,SRGBColorSpace,Scene,SphereGeometry,Sprite,SpriteMaterial,TextureLoader,Vector3,WebGLRenderer } from 'three';" > entry.js
npx esbuild entry.js --bundle --format=esm --minify --outfile=three.min.js
```

Add the new class name to `entry.js`, then copy `three.min.js` to `games/surf/vendor/`.
