import { Game, vectors, same, type Direction, type Point } from "./game";

export function createDemo(random = Math.random) {
  const game = new Game(random);
  game.reset();
  game.nextPower = Infinity;
  game.nextGold = Infinity;
  return game;
}

/** Breadth-first grid search avoids the body and follows the nearest food. */
function steer(game: Game): Direction {
  const key = (p: Point) => p.y * 20 + p.x;
  const blocked = new Set(game.snake.slice(0, -1).map(key));
  const visited = new Set([key(game.snake[0])]);
  const queue: { point: Point; first?: Direction }[] = [
    { point: game.snake[0] },
  ];
  let escape: Direction | undefined;
  for (let i = 0; i < queue.length; i++) {
    const { point, first } = queue[i];
    for (const dir of Object.keys(vectors) as Direction[]) {
      const v = vectors[dir];
      const next = { x: point.x + v.x, y: point.y + v.y };
      if (
        next.x < 0 ||
        next.x >= 20 ||
        next.y < 0 ||
        next.y >= 20 ||
        blocked.has(key(next)) ||
        visited.has(key(next))
      )
        continue;
      const heading = first ?? dir;
      escape ??= heading;
      if (same(next, game.food)) return heading;
      visited.add(key(next));
      queue.push({ point: next, first: heading });
    }
  }
  return escape ?? game.dir;
}

export function updateDemo(game: Game, dt: number) {
  if (game.phase === "over") {
    game.reset();
    game.nextPower = Infinity;
    game.nextGold = Infinity;
  }
  if (game.accumulator + dt >= game.interval && !game.queue.length)
    game.turn(steer(game));
  game.update(dt);
}
