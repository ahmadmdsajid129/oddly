import { MAX_INK_POINTS, type InkPoint } from "./schema";

// Keep input small enough to store and replay. The final point can replace the
// latest sample, so even a long pointer gesture retains the release position.
export function sampleInk(points: InkPoint[], point: InkPoint, finishing = false) {
  const last = points.at(-1);
  if (last && Math.hypot(point.x - last.x, point.y - last.y) < (finishing ? 1 : 12)) return;
  if (points.length < MAX_INK_POINTS) points.push(point);
  else if (finishing) points[points.length - 1] = point;
}

export function inkLength(points: readonly InkPoint[]) {
  return points.slice(1).reduce((length, point, index) => {
    const previous = points[index]!;
    return length + Math.ceil(Math.hypot(point.x - previous.x, point.y - previous.y));
  }, 0);
}

export class InkGesture {
  private pointer: number | null = null;
  points: InkPoint[] = [];
  start(pointer: number, point: InkPoint) {
    if (this.pointer !== null) return false;
    this.pointer = pointer;
    this.points = [point];
    return true;
  }
  move(pointer: number, point: InkPoint) {
    if (this.pointer === pointer) sampleInk(this.points, point);
  }
  finish(pointer: number, point: InkPoint) {
    if (this.pointer !== pointer) return [];
    sampleInk(this.points, point, true);
    const path = this.points;
    this.cancel();
    return path;
  }
  cancel() {
    this.pointer = null;
    this.points = [];
  }
}
