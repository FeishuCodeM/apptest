import { test } from "node:test";
import assert from "node:assert/strict";
import { Game } from "./game";
import { createDemo, updateDemo } from "./demo";
import { defaults, parseSaved } from "./storage";
import * as THREE from "three";
import { fitArenaCamera } from "./camera";

test("portrait resize fits the arena from an edge chase pose without zoom blowout", () => {
  for (const aspect of [390 / 250, 360 / 260]) {
    for (const x of [8.5, 9.5]) {
      const camera = new THREE.PerspectiveCamera(43, aspect, 0.1, 180);
      const target = new THREE.Vector3(x + 2.5, 0.5, 0.5);
      camera.position.set(x - 10, 11.5, 0.5);
      camera.lookAt(target);
      fitArenaCamera(camera);
      assert.ok(
        camera.position.length() < 100,
        "the camera must not zoom past its clipping range",
      );
      camera.updateMatrixWorld();
      for (const bx of [-11, 11])
        for (const by of [-0.5, 1])
          for (const bz of [-11, 11]) {
            const corner = new THREE.Vector3(bx, by, bz).project(camera);
            assert.ok(
              Math.abs(corner.x) <= 0.921 && Math.abs(corner.y) <= 0.921,
              "every board corner must fit inside the portrait frame",
            );
            assert.ok(
              corner.z >= -1 && corner.z <= 1,
              "the board must remain between the clipping planes",
            );
          }
      const fitted = camera.position.clone();
      fitArenaCamera(camera);
      assert.ok(
        camera.position.distanceTo(fitted) < 1e-8,
        "repeated fitting must not keep zooming out",
      );
    }
  }
});

test("food grows the snake, scores and chains combos, capped at x4", () => {
  const g = new Game(() => 0.4);
  g.reset();
  for (let i = 0; i < 4; i++) g.step();
  assert.equal(g.score, 10);
  assert.equal(g.snake.length, 6);
  for (let i = 0; i < 3; i++) g.step();
  assert.equal(g.score, 30);
  assert.equal(g.combo, 2);
  g.food = { x: 14, y: 10 };
  g.step();
  g.food = { x: 15, y: 10 };
  g.step();
  g.food = { x: 16, y: 10 };
  g.step();
  assert.equal(g.combo, 4);
});
test("input queue rejects reversal against the last buffered direction", () => {
  const g = new Game();
  g.reset();
  g.turn("left");
  assert.equal(g.queue.length, 0);
  g.turn("up");
  g.turn("down");
  g.turn("left");
  g.step();
  assert.equal(g.dir, "up");
  g.step();
  assert.equal(g.dir, "left");
  assert.equal(g.phase, "playing");
});
test("classic wall collision ends game; restart resets every transient", () => {
  const g = new Game();
  g.reset();
  g.snake = [
    { x: 19, y: 3 },
    { x: 18, y: 3 },
  ];
  g.step();
  assert.equal(g.phase, "over");
  assert.equal(g.endReason, "wall");
  g.effects.shield = 3;
  g.pickups.push({ x: 2, y: 2, kind: "gold", expires: 20 });
  g.boost = true;
  g.reset();
  assert.equal(g.phase, "playing");
  assert.equal(g.score, 0);
  assert.equal(g.endReason, null);
  assert.equal(g.elapsed, 0);
  assert.equal(g.combo, 1);
  assert.equal(g.effects.shield, 0);
  assert.equal(g.pickups.length, 0);
  assert.equal(g.boost, false);
  assert.equal(g.snake.length, 5);
});
test("portal mode wraps and still checks self collisions at the destination", () => {
  const g = new Game();
  g.reset();
  g.mode = "portal";
  g.snake = [
    { x: 19, y: 3 },
    { x: 18, y: 3 },
  ];
  g.step();
  assert.deepEqual(g.snake[0], { x: 0, y: 3 });
  assert.equal(g.phase, "playing");
  g.snake = [
    { x: 19, y: 3 },
    { x: 0, y: 3 },
    { x: 0, y: 4 },
    { x: 1, y: 4 },
  ];
  g.step();
  assert.equal(g.phase, "over");
});
test("moving into vacated tail is legal, self collision is fatal", () => {
  const g = new Game();
  g.reset();
  g.snake = [
    { x: 4, y: 4 },
    { x: 4, y: 5 },
    { x: 5, y: 5 },
    { x: 5, y: 4 },
  ];
  g.food = { x: 12, y: 12 };
  g.step();
  assert.equal(g.phase, "playing");
  g.snake = [
    { x: 4, y: 4 },
    { x: 5, y: 4 },
    { x: 6, y: 4 },
    { x: 6, y: 5 },
  ];
  g.step();
  assert.equal(g.phase, "over");
  assert.equal(g.endReason, "self");
});
test("pause freezes movement, survival time, powers and spawn timers", () => {
  const g = new Game();
  g.reset();
  g.effects.slow = 5;
  g.togglePause();
  const before = JSON.stringify(g);
  g.update(100);
  assert.equal(JSON.stringify(g), before);
  g.togglePause();
  g.update(0.1);
  assert.equal(g.elapsed, 0.1);
  assert.equal(g.effects.slow, 4.9);
});
test("shield absorbs once; slow, magnet, gold and expiry apply", () => {
  const g = new Game(() => 0.2);
  g.reset();
  g.snake = [
    { x: 19, y: 3 },
    { x: 18, y: 3 },
  ];
  g.effects.shield = 10;
  g.step();
  assert.equal(g.phase, "playing");
  assert.equal(g.effects.shield, 0);
  assert.equal(g.snake[0].x, 0);
  g.reset();
  g.pickups = [{ x: 7, y: 10, kind: "slow", expires: 15 }];
  const normal = g.interval;
  g.step();
  assert.equal(g.effects.slow, 8);
  assert.ok(g.interval > normal);
  g.pickups = [{ x: 8, y: 10, kind: "magnet", expires: 15 }];
  g.step();
  assert.equal(g.effects.magnet, 8);
  g.step();
  assert.equal(g.score, 10);
  g.food = { x: 18, y: 18 };
  g.pickups = [{ x: 10, y: 10, kind: "gold", expires: 15 }];
  g.step();
  assert.equal(g.score, 110);
  g.effects.magnet = 0;
  g.update(0.01);
  g.elapsed = 20;
  g.update(0.01);
  assert.ok(g.pickups.every((p) => p.expires > g.elapsed));
});
test("power spawns are periodic, rotate through all three, avoid occupied cells", () => {
  const g = new Game(() => 0.3);
  g.reset();
  g.snake = [{ x: 8, y: 8 }];
  g.accumulator = -1000;
  g.update(8);
  assert.equal(g.pickups[0].kind, "shield");
  g.update(9);
  assert.ok(g.pickups.some((p) => p.kind === "slow"));
  g.update(9);
  assert.ok(g.pickups.some((p) => p.kind === "magnet"));
  assert.ok(
    g.pickups.every((p) => !g.snake.some((s) => s.x === p.x && s.y === p.y)),
  );
});
test("boost consumes bounded fuel and releases to normal speed", () => {
  const g = new Game();
  g.reset();
  const normal = g.interval;
  g.boost = true;
  assert.ok(g.interval < normal);
  g.update(0.1);
  assert.ok(g.fuel < 100);
  g.boost = false;
  assert.equal(g.interval, normal);
  g.update(0.1);
  assert.ok(g.fuel <= 100);
});
test("food at a portal destination is collected and grows the snake", () => {
  const g = new Game();
  g.reset();
  g.mode = "portal";
  g.snake = [
    { x: 19, y: 4 },
    { x: 18, y: 4 },
  ];
  g.food = { x: 0, y: 4 };
  g.step();
  assert.equal(g.score, 10);
  assert.equal(g.snake.length, 3);
});
test("shielded self-hit preserves the last successful heading for escape", () => {
  const g = new Game();
  g.reset();
  g.snake = [
    { x: 2, y: 2 },
    { x: 2, y: 3 },
    { x: 1, y: 3 },
    { x: 1, y: 2 },
    { x: 1, y: 1 },
    { x: 2, y: 1 },
    { x: 2, y: 0 },
  ];
  g.dir = "up";
  g.effects.shield = 10;
  g.turn("left");
  g.turn("up");
  g.step();
  assert.equal(g.effects.shield, 0);
  assert.equal(g.queue.length, 0);
  assert.deepEqual(g.snake[0], { x: 2, y: 2 });
  g.turn("right");
  g.step();
  assert.equal(g.phase, "playing");
  assert.deepEqual(g.snake[0], { x: 3, y: 2 });
});
test("depleted boost cannot recharge until the player releases it", () => {
  const g = new Game();
  g.reset();
  g.mode = "portal";
  g.food = { x: 18, y: 18 };
  g.boost = true;
  for (let i = 0; i < 80; i++) g.update(0.05);
  assert.equal(g.fuel, 0);
  for (let i = 0; i < 40; i++) {
    g.update(0.05);
    assert.equal(g.turbo, false);
    assert.equal(g.fuel, 0);
  }
  g.boost = false;
  g.update(0.5);
  assert.ok(g.fuel > 1);
  g.boost = true;
  assert.equal(g.turbo, true);
});
test("title demo steers on-grid, eats real food, and grows independently", () => {
  const demo = createDemo(() => 0.4);
  for (let i = 0; i < 1000 && demo.eaten < 3; i++) {
    updateDemo(demo, 0.05);
    assert.equal(demo.phase, "playing");
    assert.ok(
      demo.snake.every(
        (p) =>
          Number.isInteger(p.x) &&
          p.x >= 0 &&
          p.x < 20 &&
          Number.isInteger(p.y) &&
          p.y >= 0 &&
          p.y < 20,
      ),
    );
  }
  assert.equal(demo.eaten, 3);
  assert.equal(demo.snake.length, 8);
  assert.ok(demo.score >= 30);
  assert.equal(demo.pickups.length, 0);
});
test("malformed history entries cannot discard a valid personal best", () => {
  const valid = {
    score: 30,
    length: 7,
    combo: 2,
    duration: 5,
    date: "2026/12/10",
  };
  const saved = parseSaved(
    JSON.stringify({
      best: 120,
      runs: [null, { score: 10 }, valid, { score: 5, duration: 1 }],
    }),
  );
  assert.equal(saved.best, 120);
  assert.deepEqual(saved.runs, [valid]);
  assert.equal(parseSaved("null"), defaults);
  assert.equal(parseSaved("{"), defaults);
  assert.deepEqual(parseSaved(JSON.stringify({ best: 50 })), {
    ...defaults,
    best: 50,
  });
});
