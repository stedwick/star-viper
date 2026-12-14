import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Armored orange outer torus ring
    g.color(0.74, 0.18, 52);
    g.roughness(0.28);
    g.metalness(0.45);
    g.emissive(0.74, 0.18, 52, 0.45);
    g.torus([0, 0, 0], [0, 0, 1], 0.95, 0.22, 22);

    // Glowing crimson core
    g.color(0.64, 0.22, 18);
    g.roughness(0.15);
    g.emissive(0.66, 0.22, 18, 1.25);
    g.sphere([0, 0, 0], 0.52, 12);

    // 4 glowing golden orbital nodes
    g.color(0.90, 0.15, 92);
    g.emissive(0.90, 0.15, 92, 1.05);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      g.sphere([Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0.12], 0.22, 8);
    }
  }, surfaces, textures);
}
