// Re-exports only what the site uses so esbuild can tree-shake Three.js.
// Regenerate vendor/three.min.js with `npm run vendor`.
export {
  Mesh, DoubleSide,
  WebGLRenderer, Scene, PerspectiveCamera, Group, Color, Fog,
  BufferGeometry, BufferAttribute, Points, PointsMaterial,
  LineSegments, LineBasicMaterial, ShaderMaterial, AdditiveBlending,
  Vector3, MathUtils, CanvasTexture, Sprite, SpriteMaterial,
} from 'three';
