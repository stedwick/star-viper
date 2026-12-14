import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // 3 concentric glowing Warp Gate rings
    g.roughness(0.18);
    g.metalness(0.15);

    g.color(0.78, 0.16, 200);
    g.emissive(0.78, 0.16, 200, 1.25);
    g.torus([0, 0, 0], [0.92, 0, 0.39], 4.3, 0.22, 32);

    g.color(0.72, 0.18, 305);
    g.emissive(0.72, 0.18, 305, 1.25);
    g.torus([0, 0, 0], [0.92, 0, 0.39], 3.55, 0.19, 30);

    g.color(0.90, 0.15, 92);
    g.emissive(0.90, 0.15, 92, 1.3);
    g.torus([0, 0, 0], [0.92, 0, 0.39], 2.8, 0.16, 28);

    // Luminous blue portal core
    g.color(0.74, 0.17, 258);
    g.emissive(0.74, 0.18, 258, 0.95);
    g.sphere([0, 0, 0], [0.35, 2.35, 2.35], 20);
  }, surfaces, textures);
}
