export const schema = {
  left: "button",
  right: "button",
  up: "button",
  down: "button",
  fire: "button",
  action: "button",
  pause: "button",
  mute: "button",
};

export const starts = {
  left: ["ArrowLeft", "KeyA", "PadLeft"],
  right: ["ArrowRight", "KeyD", "PadRight"],
  up: ["ArrowUp", "KeyW", "PadUp"],
  down: ["ArrowDown", "KeyS", "PadDown"],
  fire: ["Space", "KeyZ", "KeyJ", "PadA"],
  action: ["Space", "Enter", "PadA"],
  pause: ["Escape", "KeyP", "PadStart"],
  mute: ["KeyM"],
};

export const local = true;
