import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Glowing twin plasma laser bolt
    g.color(0.98, 0.02, 200);
    g.roughness(0.1);
    g.metalness(0.0);
    g.emissive(0.86, 0.16, 200, 1.65);
    g.capsule([-0.62, 0, 0], [0.62, 0, 0], 0.13, 10);
  }, surfaces, textures);
}
