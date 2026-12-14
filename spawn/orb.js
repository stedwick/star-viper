import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // High-contrast crimson enemy plasma orb + golden halo ring
    g.color(0.68, 0.23, 18);
    g.roughness(0.12);
    g.emissive(0.72, 0.24, 18, 1.55);
    g.sphere([0, 0, 0], 0.28, 12);

    g.color(0.92, 0.15, 92);
    g.emissive(0.92, 0.15, 92, 1.35);
    g.torus([0, 0, 0], [0, 0, 1], 0.38, 0.055, 16);
  }, surfaces, textures);
}
