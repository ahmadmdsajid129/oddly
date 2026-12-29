import { dailyLevelSchema, perceptionBoard } from "../daily-games";
import {
  newProject,
  newScene,
  newObject,
  newRule,
  expr,
  literal,
  variable,
  type EngineAction,
  type EngineProject,
} from "./schema";

/** Convert historical daily course artwork/parameters into editable, unranked Workshop practice.
 * Official legacy rules, records and timing stay pinned to their original runtimes.
 */
export function adaptDailyLevel(value: unknown): EngineProject {
  const level = dailyLevelSchema.parse(value),
    p = newProject();
  p.name = level.title.slice(0, 60);
  p.description =
    level.game === "ghost"
      ? "Practice tracing the gaps of an authored Ghost course."
      : "Practice five visual challenges from an authored Perception course.";
  p.maxTicks = 1200;
  p.variables = [{ id: "progress", name: "Completed gates", initial: 0 }];
  const finish: EngineAction = {
    kind: "finish",
    win: true,
    score: literal(100),
    outcome: literal(0),
  };
  if (level.game === "ghost") {
    p.scenes = [];
    const groups = Math.ceil(level.gates.length / 4);
    for (let g = 0; g < groups; g++) {
      const scene = newScene("course" + g),
        gates = level.gates.slice(g * 4, g * 4 + 4);
      scene.name = "Course " + (g + 1);
      scene.instructions = "Tap the openings in order from top to bottom.";
      gates.forEach((gate, i) => {
        const y = 75 + i * 110,
          left = Math.max(0, Math.round((gate.centre - gate.half) * 0.8)),
          right = Math.min(800, Math.round((gate.centre + gate.half) * 0.8)),
          id = "gate" + i;
        const addWall = (name: string, x: number, width: number) => {
          if (width >= 4)
            scene.objects.push({
              ...newObject(name, "rectangle"),
              x,
              y,
              width,
              height: 65,
              fill: "coral",
              interactive: false,
              layer: 0,
            });
        };
        addWall("walll" + i, Math.round(left / 2), left);
        addWall("wallr" + i, Math.round((right + 800) / 2), 800 - right);
        scene.objects.push({
          ...newObject(id, "button"),
          name: "Gap " + (g * 4 + i + 1),
          label: String(g * 4 + i + 1),
          x: Math.round((left + right) / 2),
          y,
          width: Math.max(4, right - left),
          height: 65,
          fill: "mint",
        });
        const advance: EngineAction = {
          kind: "set",
          target: variable("progress"),
          value: expr(literal(g * 4 + i + 1)),
        };
        scene.rules.push({
          ...newRule("next" + i, "tap"),
          target: id,
          conditions: [
            { kind: "compare", left: variable("progress"), op: "eq", right: literal(g * 4 + i) },
          ],
          actions: [
            advance,
            ...(i === gates.length - 1
              ? [
                  g === groups - 1
                    ? finish
                    : ({ kind: "scene", scene: "course" + (g + 1) } as const),
                ]
              : []),
          ],
        });
      });
      p.scenes.push(scene);
    }
    p.entry = "course0";
    return p;
  }
  const board = perceptionBoard(p.seed, level.hard, level);
  const challenges = [
    {
      name: "Balance",
      prompt: `A mass of ${board.mass} sits at ${board.left}. A counter of ${board.counter} balances around 160. Where should the counter go?`,
      answer: board.targets[0]!.join(", "),
      other: [String(board.left), String(160)],
    },
    {
      name: "Fold",
      prompt: "Find the recorded fold position and angle.",
      answer: board.targets[1]!.join(", "),
      other: [
        board.foldX + 20 + ", " + board.foldAngle,
        board.foldX + ", " + (board.foldAngle + 20),
      ],
    },
    {
      name: "Memory",
      prompt: "Remember the symbols before they disappear, then choose the sequence.",
      answer: board.echo.join(" "),
      other: [[...board.echo].reverse().join(" "), board.echo.map((n) => (n + 1) % 4).join(" ")],
    },
    {
      name: "Thread",
      prompt: "Estimate the length of the drawn thread in its original units.",
      answer: String(board.targets[3]![0]),
      other: [String(board.targets[3]![0]! + 45), String(Math.max(1, board.targets[3]![0]! - 45))],
    },
    {
      name: "Shadow",
      prompt: `A shadow starts at (${board.shadow.x}, ${board.shadow.y}) and moves (${board.shadow.dx}, ${board.shadow.dy}). Where does it land?`,
      answer: board.targets[4]!.join(", "),
      other: [
        board.shadow.x + ", " + board.shadow.y,
        board.shadow.x - board.shadow.dx + ", " + (board.shadow.y - board.shadow.dy),
      ],
    },
  ];
  p.scenes = challenges.map((challenge, i) => {
    const scene = newScene("perception" + i);
    scene.name = challenge.name;
    scene.instructions = challenge.prompt;
    const options = [...new Set([challenge.answer, ...challenge.other])];
    const order = options.slice(i % options.length).concat(options.slice(0, i % options.length));
    order.forEach((label, j) => {
      const id = "option" + j;
      scene.objects.push({
        ...newObject(id, "button"),
        name: "Pick " + label,
        label,
        x: 400,
        y: 225 + j * 85,
        width: 380,
        height: 60,
        fill: "lavender",
        visible: i === 2 ? 0 : 1,
      });
      if (label === challenge.answer)
        scene.rules.push({
          ...newRule("answer" + j, "tap"),
          target: id,
          actions: [i === 4 ? finish : { kind: "scene", scene: "perception" + (i + 1) }],
        });
    });
    if (i === 1) {
      scene.objects.push({
        ...newObject("fold", "line"),
        name: "Fold reference",
        x: Math.round(board.foldX * 2.5),
        y: 100,
        width: 4,
        height: 140,
        rotation: board.foldAngle,
        fill: "violet",
        interactive: false,
      });
    }
    if (i === 2) {
      scene.objects.push({
        ...newObject("memory", "text"),
        name: "Memory sequence",
        label: board.echo.join(" "),
        x: 400,
        y: 95,
        width: 500,
        height: 100,
        interactive: false,
      });
      const reveal = Math.ceil((board.echoMs * board.echo.length) / 50);
      scene.timeline.push({
        tick: reveal,
        target: { kind: "property", id: "memory", property: "visible" },
        value: 0,
      });
      for (const option of scene.objects.filter((o) => o.id.startsWith("option"))) {
        option.visible = 0;
        scene.timeline.push({
          tick: reveal,
          target: { kind: "property", id: option.id, property: "visible" },
          value: 1,
        });
      }
    }
    if (i === 3) {
      p.assets.push({
        id: "thread",
        name: "Original thread",
        kind: "path",
        points: board.thread.map(([x, y]) => [Math.round(x * 2.5), Math.round((y * 500) / 155)]),
        closed: false,
      });
      scene.objects.push({
        ...newObject("threadpath", "path"),
        name: "Thread",
        asset: "thread",
        x: 400,
        y: 100,
        width: 480,
        height: 140,
        interactive: false,
      });
    }
    return scene;
  });
  p.entry = "perception0";
  return p;
}
