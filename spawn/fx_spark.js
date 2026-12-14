import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    g.color(null);
    g.roughness(0.18);
    g.emissive(0.90, 0.16, 58, 1.35);
    g.box([-0.14, -0.14, -0.14], [0.14, 0.14, 0.14], 0.03);
  }, surfaces, textures);
}
