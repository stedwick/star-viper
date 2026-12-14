import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Sleek magenta arrowhead interceptor hull
    g.color(0.70, 0.18, 305);
    g.roughness(0.28);
    g.metalness(0.35);
    g.emissive(0.70, 0.18, 305, 0.55);
    g.extrude([[-0.95, 0], [0.42, 0.56], [0.88, 0.22], [0.55, 0], [0.88, -0.22], [0.42, -0.56]], 0.24, 0.05);

    // Crimson spine cone
    g.color(0.66, 0.21, 18);
    g.emissive(0.66, 0.21, 18, 0.65);
    g.cylinder([-0.55, 0, 0], [0.62, 0, 0], 0.04, 0.28, 6);

    // Glowing yellow sensor eye
    g.color(0.92, 0.14, 92);
    g.emissive(0.92, 0.15, 92, 1.4);
    g.sphere([-0.32, 0, 0.14], 0.20, 10);
  }, surfaces, textures);
}
