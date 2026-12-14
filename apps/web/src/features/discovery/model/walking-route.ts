type Point = [number, number];
type Network = { coords: Point[]; edges: [number, number][] };
export type WalkingRoute = { coordinates: Point[]; metres: number };

let network: Promise<Network> | undefined;
export function loadNetwork() {
  return network ??= fetch("/hust-walking-network.json").then(response => {
    if (!response.ok) throw Error("Không tải được mạng đường đi bộ.");
    return response.json() as Promise<Network>;
  }).catch(error => {
    network = undefined;
    throw error;
  });
}

function distance(a: Point, b: Point) {
  return Math.hypot((a[0] - b[0]) * 104_000, (a[1] - b[1]) * 111_200);
}

export function findWalkingRoute({ coords, edges }: Network, origin: Point, destination: Point): WalkingRoute {
  const nearest = (point: Point) => {
    let best = -1;
    let limit = 90;
    coords.forEach((coordinate, i) => {
      const gap = distance(point, coordinate);
      if (gap < limit) { best = i; limit = gap; }
    });
    return best;
  };
  const start = nearest(origin);
  const end = nearest(destination);
  if (start < 0 || end < 0) throw Error("Điểm đi hoặc điểm đến nằm ngoài mạng đường quanh HUST.");
  const neighbours: number[][] = coords.map(() => []);
  for (const [a, b] of edges) {
    neighbours[a].push(b);
    neighbours[b].push(a);
  }
  const cost = new Float64Array(coords.length).fill(Infinity);
  const parent = new Int32Array(coords.length).fill(-1);
  const candidates = new Set([start]);
  cost[start] = 0;
  // A* prioritizes the estimated total distance to the destination.
  while (candidates.size) {
    let current = -1;
    let best = Infinity;
    for (const id of candidates) {
      const score = cost[id] + distance(coords[id], coords[end]);
      if (score < best) { current = id; best = score; }
    }
    if (current === end) {
      const coordinates: Point[] = [];
      for (let node = end; node !== -1; node = parent[node]) coordinates.push(coords[node]);
      return { coordinates: coordinates.reverse(), metres: Math.round(cost[end]) };
    }
    candidates.delete(current);
    for (const next of neighbours[current]) {
      const nextCost = cost[current] + distance(coords[current], coords[next]);
      if (nextCost >= cost[next]) continue;
      cost[next] = nextCost;
      parent[next] = current;
      candidates.add(next);
    }
  }
  throw Error("Không tìm được tuyến đi bộ nối hai điểm trên bản đồ.");
}

export async function previewWalkingRoute(origin: Point, destination: Point) {
  return findWalkingRoute(await loadNetwork(), origin, destination);
}
