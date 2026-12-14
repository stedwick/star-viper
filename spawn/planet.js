import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Ringed prism gas giant
    g.color(0.62, 0.14, 305);
    g.roughness(0.62);
    g.metalness(0.05);
    g.emissive(0.55, 0.14, 305, 0.22);
    g.sphere([0, 0, 0], 5.6, 28);

    // Tilted cyan planetary ring
    g.color(0.76, 0.15, 200);
    g.roughness(0.35);
    g.emissive(0.76, 0.15, 200, 0.52);
    g.torus([0, 0, 0], [0.22, 0.92, 0.32], 9.2, 0.85, 40);

    // Orbiting warm golden moon
    g.color(0.84, 0.14, 75);
    g.emissive(0.82, 0.15, 62, 0.35);
    g.sphere([-9.2, 4.4, 2.4], 1.35, 16);
  }, surfaces, textures);
}
