import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Metallic armored turret pedestal
    g.color(0.56, 0.13, 265);
    g.roughness(0.35);
    g.metalness(0.48);
    g.emissive(0.56, 0.14, 295, 0.35);
    g.cylinder([0, -0.32, 0], [0, 0.30, 0], 0.78, 0.55, 10);

    // Glowing crimson cannon dome
    g.color(0.64, 0.22, 18);
    g.roughness(0.22);
    g.emissive(0.64, 0.22, 18, 0.95);
    g.sphere([0, 0.28, 0], 0.52, 14);

    // Golden gun barrel pointing left (-X)
    g.color(0.90, 0.15, 92);
    g.emissive(0.90, 0.15, 92, 0.85);
    g.cylinder([-0.98, 0.34, 0], [-0.08, 0.34, 0], 0.14, 0.18, 10);
  }, surfaces, textures);
}
