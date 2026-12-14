import { build, material } from "lib/mesh";
export { attributes } from "lib/mesh";

export const schema = "bool";
export const surfaces = {};
export const textures = {};
export const shader = material(surfaces, textures);

export function mesh(m) {
  build(m, (g) => {
    // Sleek metallic white-blue Vic Viper fuselage
    g.color(0.88, 0.04, 255);
    g.roughness(0.26);
    g.metalness(0.48);
    g.emissive(0.70, 0.12, 255, 0.14);
    g.extrude(
      [[-1.15, -0.22], [0.25, -0.34], [1.38, -0.06], [1.38, 0.06], [0.35, 0.34], [-0.55, 0.36], [-1.18, 0.18]],
      0.52,
      0.06,
    );

    // Swept delta wings (top & bottom in Z)
    g.save();
    g.translate(-0.08, 0.04, 0.28);
    g.rotate(Math.PI / 2 - 0.24, 0, 0);
    g.extrude([[-0.85, 0], [0.35, 0], [-0.55, 1.32], [-1.05, 1.12]], 0.1, 0.02);
    g.restore();

    g.save();
    g.translate(-0.08, -0.04, -0.28);
    g.rotate(-Math.PI / 2 + 0.24, 0, 0);
    g.extrude([[-0.85, 0], [0.35, 0], [-0.55, 1.32], [-1.05, 1.12]], 0.1, 0.02);
    g.restore();

    // Classic Vic Viper twin cyan laser prongs & engine nacelles
    g.color(0.78, 0.15, 200);
    g.roughness(0.22);
    g.metalness(0.35);
    g.emissive(0.78, 0.16, 200, 0.72);
    g.box([0.24, 0.11, 0.14], [1.40, 0.25, 0.30], 0.02);
    g.box([0.24, -0.25, -0.30], [1.40, -0.11, -0.14], 0.02);
    g.cylinder([-1.34, 0.16, 0.16], [-0.94, 0.16, 0.16], 0.21, 0.16, 12);
    g.cylinder([-1.34, -0.16, -0.16], [-0.94, -0.16, -0.16], 0.21, 0.16, 12);

    // Bold orange dorsal & ventral fins
    g.color(0.76, 0.18, 48);
    g.roughness(0.28);
    g.metalness(0.22);
    g.emissive(0.76, 0.18, 48, 0.55);
    g.extrude([[-0.98, 0.18], [-0.22, 0.22], [-0.85, 0.88], [-1.18, 0.78]], 0.09, 0.02);
    g.extrude([[-0.98, -0.15], [-0.22, -0.18], [-0.85, -0.68], [-1.18, -0.60]], 0.09, 0.02);

    // Glowing yellow cockpit canopy
    g.color(0.88, 0.14, 92);
    g.roughness(0.12);
    g.metalness(0.15);
    g.emissive(0.88, 0.15, 92, 0.95);
    g.sphere([0.16, 0.25, 0], [0.54, 0.21, 0.24], 16);

    // Twin glowing plasma engine exhaust plumes
    g.color(0.80, 0.18, 48);
    g.emissive(0.82, 0.20, 52, 1.35);
    g.cylinder([-2.25, 0.16, 0.16], [-1.34, 0.16, 0.16], 0.02, 0.19, 10);
    g.cylinder([-2.25, -0.16, -0.16], [-1.34, -0.16, -0.16], 0.02, 0.19, 10);
    g.color(0.95, 0.14, 92);
    g.emissive(0.95, 0.14, 92, 1.6);
    g.cylinder([-1.85, 0.16, 0.16], [-1.34, 0.16, 0.16], 0.01, 0.10, 8);
    g.cylinder([-1.85, -0.16, -0.16], [-1.34, -0.16, -0.16], 0.01, 0.10, 8);
  }, surfaces, textures);
}
