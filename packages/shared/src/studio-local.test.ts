import { describe, expect, it } from "vitest";
import { compileLocalBlueprint, localBlueprintExample } from "./engine/local-blueprint";
import { projectSchema } from "./engine/schema";
import { validateProject } from "./engine/runtime";

describe("portable local game drafts", () => {
  it("compiles maze, memory, choice and sequence into editable scenes with a verified replay", () => {
    const example = {
      ...localBlueprintExample,
      rounds: [
        ...localBlueprintExample.rounds,
        {
          kind: "choice",
          prompt: "Which object is used for drawing?",
          options: ["Pencil", "Shoes"],
          answer: [0],
          grid: [],
        },
        {
          kind: "sequence",
          prompt: "Pick the numbers in order.",
          options: ["3", "1", "2"],
          answer: [1, 1, 2, 0],
          grid: [],
        },
      ],
    };
    const draft = compileLocalBlueprint(example);
    const imported = JSON.parse(JSON.stringify(draft));
    expect(projectSchema.parse(imported.document).scenes).toHaveLength(4);
    expect(validateProject(imported.document, imported.proofs).errors).toEqual([]);
    expect(draft.document.scenes[0]!.objects[0]!.name).toBe("Tile 1");
  });
  it("rejects blocked mazes and invalid choice references", () => {
    const round = localBlueprintExample.rounds[0]!;
    expect(() =>
      compileLocalBlueprint({
        ...localBlueprintExample,
        rounds: [{ ...round, grid: ["S##", "###", "##T"] }],
      })
    ).toThrow("open route");
    expect(() =>
      compileLocalBlueprint({
        ...localBlueprintExample,
        rounds: [{ ...round, kind: "choice", options: ["Sun", "Moon"], answer: [4] }],
      })
    ).toThrow("valid answer");
  });
});
