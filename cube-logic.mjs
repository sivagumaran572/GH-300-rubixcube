export const FACE_DEFINITIONS = {
  R: { axis: "x", layer: 1, clockwise: -1 },
  L: { axis: "x", layer: -1, clockwise: 1 },
  U: { axis: "y", layer: 1, clockwise: -1 },
  D: { axis: "y", layer: -1, clockwise: 1 },
  F: { axis: "z", layer: 1, clockwise: -1 },
  B: { axis: "z", layer: -1, clockwise: 1 },
};

// Clockwise is defined as viewed from outside the named face.
export function parseMove(move) {
  if (!/^[RLUDFB](?:'|2)?$/.test(move)) {
    throw new Error(`Unknown face move: ${move}`);
  }
  const definition = FACE_DEFINITIONS[move[0]];
  const turns = move.endsWith("2") ? 2 : 1;
  const direction = move.endsWith("'") ? -1 : 1;
  const quarterTurns = definition.clockwise * turns * direction;
  return {
    ...definition,
    quarterTurns,
    angle: quarterTurns * Math.PI / 2,
  };
}

// Rotate integer grid coordinates by exact quarter turns to avoid accumulated drift.
export function rotateGridVector(vector, axis, quarterTurns) {
  let result = { ...vector };
  const turns = ((quarterTurns % 4) + 4) % 4;
  for (let turn = 0; turn < turns; turn += 1) {
    const { x, y, z } = result;
    if (axis === "x") result = { x, y: -z, z: y };
    else if (axis === "y") result = { x: z, y, z: -x };
    else if (axis === "z") result = { x: -y, y: x, z };
    else throw new Error(`Unknown rotation axis: ${axis}`);
  }
  return result;
}
