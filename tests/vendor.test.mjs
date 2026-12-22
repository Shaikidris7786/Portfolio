import test from 'node:test';
import assert from 'node:assert/strict';

const NAMES = ['WebGLRenderer','Scene','PerspectiveCamera','Group','Mesh','InstancedMesh','Object3D','Color','CylinderGeometry','SphereGeometry','TorusGeometry','CapsuleGeometry','MeshToonMaterial','MeshBasicMaterial','DataTexture','CanvasTexture','RedFormat','NearestFilter','BackSide','SRGBColorSpace','AmbientLight','DirectionalLight'];

test('vendored three exports every name the site uses', async () => {
  const THREE = await import('../vendor/three.min.js');
  for (const n of NAMES) assert.ok(THREE[n] !== undefined, `missing ${n}`);
});
