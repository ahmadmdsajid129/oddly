import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { perspectiveTap, validateProject, type EngineObject } from "@oddly/shared/engine";
import { studioGames } from "@oddly/shared/studio-games";
import { studioAssets, studioInsert, studioDrawer, studioPanel, studioProject } from "./studio-workspace";

type Mesh = [name: string, mesh: NonNullable<EngineObject["mesh"]>, fill: EngineObject["fill"],
  x: number, y: number, z: number, width: number, height: number, depth: number,
  traits?: { solid?: boolean; hidden?: boolean; switch?: boolean }];
type Room = { name: string; camera: "left" | "right" | "overhead"; paper: EngineObject["fill"];
  clue: string; meshes: Mesh[]; switches?: [string, string][]; danger?: string; ambient?: number; play: string[] };
const right = "Right", up = "Up", forward = "Forward", back = "Back";
const sixRight = Array(6).fill(right) as string[];
const courses: { file: string; name: string; description: string; rooms: Room[] }[] = [
  {
    file: "moon-mail", name: "Moon Mail",
    description: "Take a moon parcel through two paper hangars. The routing desk changes the view just when you learn the floor plan.",
    rooms: [{
      name: "Wrong end of the hangar", camera: "left", paper: "lavender",
      clue: "Deliver the gold parcel to the mint dock. Go Forward to the far lane, then Right, then Up to reach the raised dock.",
      meshes: [
        ["Parcel", "box", "sun", 160, 320, 60, 60, 58, 55],
        ["Dock", "column", "mint", 640, 240, 220, 95, 90, 86],
        ["Scanner wall", "box", "lilac", 325, 270, 61, 85, 240, 109, { solid: true }],
        ["Beacon", "gem", "coral", 697, 115, 205, 54, 84, 59],
        ["Roof duct", "column", "paper", 490, 120, 253, 180, 62, 74],
      ],
      play: [forward, forward, ...sixRight, up],
    }, {
      name: "Roof desk", camera: "overhead", paper: "cream", ambient: 36,
      clue: "Tap the violet switch to open the shutter. Send the parcel Right, Back into the near lane, then Up to the dock.",
      meshes: [
        ["Parcel", "box", "sun", 160, 320, 220, 60, 58, 55],
        ["Dock", "column", "mint", 640, 160, 60, 95, 90, 86],
        ["Shutter", "box", "coral", 402, 245, 150, 66, 390, 290, { solid: true }],
        ["Gate switch", "gem", "violet", 184, 156, 129, 88, 89, 78, { switch: true }],
        ["Route marker", "column", "lilac", 723, 292, 219, 42, 100, 42],
        ["Night clerk", "character", "lilac", 307, 250, 238, 66, 118, 54],
        ["Shift lamp", "lantern", "sun", 105, 192, 150, 40, 54, 40],
        ["Landing light", "lantern", "sun", 734, 153, 105, 38, 64, 42],
      ],
      switches: [["Gate switch", "Shutter"]], play: ["Tap Gate switch", ...sixRight, back, back, up, up],
    }],
  },
  {
    file: "cloud-customs", name: "Cloud Customs",
    description: "Guide a hand-cut cloud past a scanner that keeps sending it back. Look for a route at a different altitude.",
    rooms: [{
      name: "Carry-on cloud", camera: "right", paper: "lilac",
      clue: "Reach the mint skylight. The coral scanner sends low clouds back to the start. Lift Up before crossing.",
      meshes: [
        ["Cloud", "gem", "paper", 160, 320, 140, 64, 62, 60],
        ["Dock", "column", "mint", 640, 160, 140, 94, 100, 90],
        ["Scanner", "box", "coral", 345, 315, 150, 132, 108, 280],
        ["Ceiling beam", "box", "lavender", 474, 60, 151, 200, 55, 74, { solid: true }],
        ["Cloud sculpture", "gem", "sun", 700, 285, 236, 98, 104, 83],
      ],
      danger: "Scanner", play: [right, right, up, up, ...sixRight],
    }],
  },
  {
    file: "switchshift", name: "Switchshift",
    description: "One switch opens a lane and closes the other. Deliver the night shift's little battery to the far booth.",
    rooms: [{
      name: "One switch, two shutters", camera: "left", paper: "cream",
      clue: "Tap the violet switch, go Right through the near aisle, then Forward to the mint booth. Watch the second shutter.",
      meshes: [
        ["Battery", "column", "sun", 160, 320, 60, 64, 75, 54],
        ["Dock", "box", "mint", 640, 320, 220, 96, 85, 86],
        ["Near shutter", "box", "coral", 345, 274, 60, 70, 204, 120, { solid: true }],
        ["Far shutter", "box", "lilac", 345, 274, 220, 70, 204, 120, { solid: true, hidden: true }],
        ["Lane switch", "gem", "violet", 172, 155, 151, 88, 92, 86, { switch: true }],
      ],
      switches: [["Lane switch", "Near shutter"], ["Lane switch", "Far shutter"]],
      play: ["Tap Lane switch", ...sixRight, forward, forward],
    }],
  },
];

async function createMesh(page: Page, [name, mesh, fill, x, y, z, width, height, depth, traits]: Mesh) {
  await studioInsert(page, `+ ${mesh}`);
  await studioDrawer(page, "inspector");
  await page.getByLabel("Object name", { exact: true }).fill(name);
  await page.getByLabel("Object label", { exact: true }).fill(name);
  await page.getByLabel("Fill", { exact: true }).selectOption(fill);
  for (const [label, value] of [["x", x], ["y", y], ["Depth position (Z)", z], ["width", width], ["height", height], ["Object depth", depth]] as const) {
    await page.getByLabel(label, { exact: true }).fill(String(value));
  }
  if (traits?.solid) await page.getByRole("checkbox", { name: "solid", exact: true }).check();
  if (traits?.hidden) await page.getByRole("checkbox", { name: "visible", exact: true }).uncheck();
  if (!traits?.switch) await page.getByRole("checkbox", { name: "interactive", exact: true }).uncheck();
}

async function authorRoom(page: Page, room: Room, level: number) {
  await studioDrawer(page, "tools");
  await page.getByLabel("Scene name", { exact: true }).fill(room.name);
  await studioAssets(page);
  await page.getByLabel("Scene instructions").fill(room.clue);
  await page.getByLabel("Level number (0 for unnumbered)").fill(String(level));
  await page.getByLabel("Canvas paper").selectOption(room.paper);
  await studioPanel(page, "Physics");
  await page.getByRole("button", { name: "Use 3D stage" }).click();
  await page.getByLabel("Stage camera").selectOption(room.camera);
  await studioAssets(page, false);
  for (const mesh of room.meshes) await createMesh(page, mesh);
  if (room.ambient !== undefined) {
    await studioAssets(page);
    await page.getByText("Backdrops, lighting and audio", { exact: true }).click();
    await page.getByLabel("Ambient light (%)").fill(String(room.ambient));
    await page.getByText("Backdrops, lighting and audio", { exact: true }).click();
    await studioAssets(page, false);
  }
}

for (const course of courses) {
  test(`Studio authors and exports ${course.name} from a blank project`, async ({ page, isMobile }) => {
    test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
    test.skip(isMobile && course.file !== "moon-mail", "The first course covers touch authoring");
    test.setTimeout(180_000);
    if (isMobile) await page.setViewportSize({ width: 360, height: 840 });
    await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, (route) => route.fulfill({ json: { projects: [], today: "2027-01-02" } }));
    await page.goto(process.env.STUDIO_TEST_URL! + "/studio/engine");
    await studioProject(page);
    await page.getByLabel("Game name", { exact: true }).fill(course.name);
    await page.getByLabel("Game mode").selectOption("duo");
    await page.getByText("Project settings", { exact: true }).click();
    await page.getByLabel("Game description").fill(course.description);
    await page.getByLabel("Allow solo practice").check();
    await page.getByLabel("Offer this board as a Workshop Race").check();
    await page.getByLabel("Time budget (ticks)").fill("1100");
    await studioProject(page, false);
    for (const [index, room] of course.rooms.entries()) {
      if (index) {
        await studioDrawer(page, "tools");
        await page.getByRole("button", { name: "+ Scene", exact: true }).click();
      }
      await authorRoom(page, room, index + 1);
    }
    async function selectRoom(index: number) {
      await studioDrawer(page, "tools");
      await page.getByRole("button", { name: `${index ? "○" : "▶"} ${course.rooms[index]!.name}`, exact: true }).click();
    }
    for (const [index, room] of course.rooms.entries()) {
      await selectRoom(index);
      await studioPanel(page, "Physics");
      await page.getByLabel("Mechanic actor").selectOption({ label: room.meshes[0]![0] });
      await page.getByLabel("Step distance").fill("80");
      await page.getByRole("button", { name: "Add six-way movement" }).click();
      if (room.danger) {
        await page.getByLabel("Mechanic target").selectOption({ label: room.danger });
        await page.getByLabel("When objects overlap").selectOption("retry");
        await page.getByRole("button", { name: "Link overlap" }).click();
      }
      await page.getByLabel("Mechanic target").selectOption({ label: "Dock" });
      await page.getByLabel("When objects overlap").selectOption(index + 1 < course.rooms.length ?
        { label: `Go to ${course.rooms[index + 1]!.name}` } : "finish");
      await page.getByRole("button", { name: "Link overlap" }).click();
      for (const [actor, target] of room.switches ?? []) {
        await page.getByLabel("Mechanic actor").selectOption({ label: actor });
        await page.getByLabel("Mechanic target").selectOption({ label: target });
        await page.getByRole("button", { name: "Link tap switch" }).click();
      }
    }
    await selectRoom(0);
    await studioDrawer(page, "none");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const role of ["0", "1"]) {
      await page.getByLabel("Playtest role").selectOption(role);
      await page.getByRole("button", { name: "Start paused" }).click();
      for (const room of course.rooms) {
        for (const action of room.play) {
          await page.getByRole("button", { name: action, exact: true }).click();
          await page.getByRole("button", { name: "Step tick", exact: true }).click();
        }
      }
      await expect(page.getByText("Win · Score 100 · Stamp 1")).toBeVisible();
      await page.getByRole("button", { name: "Record winning proof" }).click();
      await page.getByRole("button", { name: "Edit scene", exact: true }).click();
    }
    await studioProject(page);
    const download = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export", exact: true }).click();
    const exportFile = await download;
    const data = JSON.parse(await readFile((await exportFile.path())!, "utf8"));
    expect(validateProject(data.document, data.proofs).errors).toEqual([]);
    if (process.env.STAGE_EXPORT_DIR && !isMobile) {
      await exportFile.saveAs(join(process.env.STAGE_EXPORT_DIR, course.file + ".json"));
    }
  });
}

for (const [index, course] of courses.entries()) {
  test(`Workshop plays ${course.name} on the perspective stage`, async ({ page, isMobile }) => {
    if (isMobile) await page.setViewportSize({ width: 320, height: 800 });
    await page.addInitScript(() => {
      localStorage.setItem("oddly_adult_confirmed", "true");
      localStorage.setItem("oddly-play-store", JSON.stringify({ state: { adultConfirmed: true }, version: 0 }));
    });
    const { id, document } = studioGames[index]!;
    await page.route(`**/v1/engine/games/${id}`, (route) => route.fulfill({ json: { id, revision: id, document } }));
    await page.goto("/games/workshop/" + id);
    await page.getByRole("button", { name: "Play solo", exact: true }).click();
    for (const [level, location] of course.rooms.entries()) {
      await expect(page.getByText(`Level ${level + 1} · ${location.name}`, { exact: true })).toBeVisible();
      const canvas = page.getByRole("img", { name: "Playable puzzle canvas" });
      for (const action of location.play) {
        if (!action.startsWith("Tap ")) await page.getByRole("button", { name: action, exact: true }).click();
        else {
          const scene = document.scenes[level]!;
          const object = scene.objects.find(({ name }) => name === action.slice(4))!;
          const point = perspectiveTap(object, scene.camera!);
          await canvas.scrollIntoViewIfNeeded();
          const box = (await canvas.boundingBox())!;
          const x = box.x + point.x * box.width / 800, y = box.y + point.y * box.height / 500;
          if (isMobile) await page.touchscreen.tap(x, y);
          else await page.mouse.click(x, y);
        }
        // One movement impulse per simulation tick.
        await page.waitForTimeout(60);
      }
    }
    await expect(page.getByText("Practice score 100/100")).toBeVisible();
    expect(await page.evaluate(() => window.document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test("Studio imports a painted backdrop, a silent clip and a sound cue", async ({ page, isMobile }) => {
  test.skip(!process.env.STUDIO_TEST_URL, "Start local Mission Control");
  test.setTimeout(90_000);
  if (isMobile) await page.setViewportSize({ width: 360, height: 840 });
  await page.route(/\/v1\/admin\/studio\/engine(?:[/?]|$)/, (route) => route.fulfill({ json: { projects: [], today: "2027-01-02" } }));
  await page.goto(process.env.STUDIO_TEST_URL! + "/studio/engine");
  await authorRoom(page, { name: "Media check", camera: "left", paper: "cream", clue: "Reach the dock.",
    meshes: [["Walker", "character", "lilac", 180, 250, 100, 60, 100, 50],
      ["Dock", "lantern", "mint", 260, 250, 100, 65, 60, 60]], ambient: 30, play: [] }, 1);
  await studioAssets(page);
  await page.getByText("Backdrops, lighting and audio", { exact: true }).click();
  const upload = page.getByLabel("Upload media");
  const painted = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 24; canvas.height = 24;
    const ctx = canvas.getContext("2d")!;
    ctx.fillRect(2, 2, 18, 18);
    return canvas.toDataURL().split(",")[1]!;
  });
  await upload.setInputFiles({ name: "cut-paper.png", mimeType: "image/png", buffer: Buffer.from(painted, "base64") });
  await page.getByLabel("Scene backdrop").selectOption({ label: "cut-paper.png" });
  const recorded = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 32; canvas.height = 32;
    const ctx = canvas.getContext("2d")!;
    const stream = canvas.captureStream(10);
    const clip = new MediaRecorder(stream, { mimeType: "video/webm" });
    const chunks: Blob[] = [];
    return new Promise<number[]>((resolve) => {
      clip.ondataavailable = ({ data }) => chunks.push(data);
      clip.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        resolve(Array.from(new Uint8Array(await new Blob(chunks).arrayBuffer())));
      };
      clip.start();
      const frame = setInterval(() => { ctx.fillRect(0, 0, 32, 32); }, 75);
      setTimeout(() => { clearInterval(frame); clip.stop(); }, 350);
    });
  });
  await upload.setInputFiles({ name: "paper-loop.webm", mimeType: "video/webm", buffer: Buffer.from(recorded) });
  await page.getByLabel("Scene backdrop").selectOption({ label: "paper-loop.webm" });
  const wav = Buffer.alloc(44 + 800);
  wav.write("RIFF"); wav.writeUInt32LE(wav.length - 8, 4); wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32);
  wav.writeUInt16LE(8, 34); wav.write("data", 36); wav.writeUInt32LE(800, 40); wav.fill(128, 44);
  await upload.setInputFiles({ name: "footstep.wav", mimeType: "audio/wav", buffer: wav });
  await expect(page.getByText("Added footstep.wav to the asset workshop.")).toBeVisible();
  await studioPanel(page, "Physics");
  await page.getByLabel("Mechanic actor").selectOption({ label: "Walker" });
  await page.getByLabel("Movement cue").selectOption({ label: "footstep.wav" });
  await page.getByRole("button", { name: "Add six-way movement" }).click();
  await page.getByLabel("Mechanic target").selectOption({ label: "Dock" });
  await page.getByLabel("Overlap cue").selectOption("chime");
  await page.getByRole("button", { name: "Link overlap" }).click();
  await studioDrawer(page, "none");
  await page.getByRole("button", { name: "Start paused" }).click();
  await page.getByRole("button", { name: "Right", exact: true }).click();
  await page.getByRole("button", { name: "Step tick" }).click();
  await expect(page.getByText("Win · Score 100 · Stamp 1")).toBeVisible();
  await page.getByRole("button", { name: "Record winning proof" }).click();
  await studioProject(page);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export", exact: true }).click();
  const data = JSON.parse(await readFile((await (await download).path())!, "utf8"));
  expect(data.document.assets.map(({ kind }: { kind: string }) => kind)).toEqual(["image", "video", "audio"]);
  expect(data.document.scenes[0].objects[1].lamp.radius).toBe(125);
  expect(data.document.scenes[0].rules.some((rule: { actions: { sound?: string }[] }) =>
    rule.actions.some(({ sound }) => sound?.startsWith("asset:")))).toBe(true);
  expect(validateProject(data.document, data.proofs).errors).toEqual([]);
});
