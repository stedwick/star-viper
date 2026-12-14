import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    g.color(null);
    g.roughness(0.15);
    g.emissive(0.88, 0.15, 88, 1.3);
    g.torus([0, 0, 0], [0, 0, 1], 0.45, 0.075, 22);
  }, surfaces, textures);
}
