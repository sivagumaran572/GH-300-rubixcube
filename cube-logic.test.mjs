import assert from "node:assert/strict";
import test from "node:test";
import { FACE_DEFINITIONS, parseMove, rotateGridVector } from "./cube-logic.mjs";

const BASIS = [
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 },
];

function createSolvedCube() {
  const cubelets = [];
  for (let x = -1; x <= 1; x += 1) {
    for (let y = -1; y <= 1; y += 1) {
      for (let z = -1; z <= 1; z += 1) {
        cubelets.push({
          position: { x, y, z },
          orientation: BASIS.map((vector) => ({ ...vector })),
        });
      }
    }
  }
  return cubelets;
}

function turnFace(cubelets, move) {
  const { axis, layer, quarterTurns } = parseMove(move);
  for (const cubelet of cubelets) {
    if (cubelet.position[axis] !== layer) continue;
    cubelet.position = rotateGridVector(cubelet.position, axis, quarterTurns);
    cubelet.orientation = cubelet.orientation.map((vector) =>
      rotateGridVector(vector, axis, quarterTurns),
    );
  }
}

for (const face of Object.keys(FACE_DEFINITIONS)) {
  test(`four ${face} quarter-turns restore all cubelet positions and orientations`, () => {
    const original = createSolvedCube();
    const turned = createSolvedCube();

    for (let turn = 0; turn < 4; turn += 1) turnFace(turned, face);

    assert.equal(turned.filter((cubelet) => cubelet.position[parseMove(face).axis] === parseMove(face).layer).length, 9);
    assert.deepEqual(turned, original);
  });
}
