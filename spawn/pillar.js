import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Alien strata rock column (origin at corridor rim edge; extends -Y by 10m; flip rotation/scale for ceiling)
    g.color(0.30, 0.05, 265);
    g.roughness(0.55);
    g.metalness(0.28);
    g.emissive(0.32, 0.08, 258, 0.14);
    g.box([-0.72, -10.0, -1.1], [0.72, 0.0, 1.1], 0.05);

    // Glowing neon rim strip (inherits thing color: cyan on ceiling, magenta on floor)
    g.color(null);
    g.roughness(0.22);
    g.metalness(0.12);
    g.emissive(0.75, 0.16, 220, 0.85);
    g.box([-0.72, -0.14, -1.16], [0.72, 0.10, 1.16], 0.03);

    // Glowing crystal spire accent
    g.color(null);
    g.roughness(0.16);
    g.emissive(0.78, 0.18, 200, 0.95);
    g.cylinder([0.1, 0.05, 0.25], [0.22, 0.95, 0.25], 0.26, 0.02, 6);
  }, surfaces, textures);
}
