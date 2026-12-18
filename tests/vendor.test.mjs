import test from 'node:test';
import assert from 'node:assert/strict';

const NAMES = ['Mesh','DoubleSide','WebGLRenderer','Scene','PerspectiveCamera','Group','Color','Fog','BufferGeometry','BufferAttribute','Points','PointsMaterial','LineSegments','LineBasicMaterial','ShaderMaterial','AdditiveBlending','Vector3','MathUtils','CanvasTexture','Sprite','SpriteMaterial'];

test('vendored three exports every name the site uses', async () => {
  const THREE = await import('../vendor/three.min.js');
  for (const n of NAMES) assert.ok(THREE[n] !== undefined, `missing ${n}`);
});
