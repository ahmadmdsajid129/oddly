import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { validateProject } from "@oddly/shared/engine";
import { studioProject } from "./studio-workspace";

test("generate on the laptop CPU and carry an editable draft into another Studio session", async ({
  page,
  browser,
  isMobile,
}) => {
  test.skip(
    (!process.env.STUDIO_LOCAL_REAL && !process.env.STUDIO_EXPORT_FILE) || isMobile,
    "Requires the local Ollama Studio launcher"
  );
  test.setTimeout(330000);
  const local = "http://127.0.0.1:3138/studio/engine";
  let saved = process.env.STUDIO_EXPORT_FILE;
  if (!saved) {
    await page.goto(local);
    await studioProject(page);
    await page
      .getByRole("textbox", { name: "Describe a game" })
      .fill(
        "Build one short maze called Paper Courier. Guide a paper parcel from S to T around a wall on a three by three grid."
      );
    const generated = page.waitForResponse(
      (r) => r.url().endsWith("/api/studio-local") && r.request().method() === "POST",
      { timeout: 310000 }
    );
    await page.getByRole("button", { name: "Generate with local Ollama" }).click();
    const response = await generated;
    expect(response.ok(), await response.text()).toBe(true);
    await expect(
      page.getByText("Local draft generated and playtested.", { exact: false })
    ).toBeVisible();

    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export", exact: true }).click(),
    ]);
    saved = test.info().outputPath(file.suggestedFilename());
    await file.saveAs(saved);
  }
  const draft = JSON.parse(await readFile(saved, "utf8"));
  expect(validateProject(draft.document, draft.proofs).errors).toEqual([]);
  const title = draft.document.name;

  const context = await browser.newContext();
  try {
    const imported = await context.newPage();
    await imported.goto(process.env.STUDIO_IMPORT_URL || local);
    await studioProject(imported);
    const [picker] = await Promise.all([
      imported.waitForEvent("filechooser"),
      imported.getByRole("button", { name: "Import", exact: true }).click(),
    ]);
    await picker.setFiles(saved);
    await expect(imported.getByRole("textbox", { name: "Game name", exact: true })).toHaveValue(
      title
    );
    await expect(
      imported.getByText("Editable draft imported with verified playtest proof.")
    ).toBeVisible();
    await imported.getByRole("textbox", { name: "Game name", exact: true }).fill(title + " edit");
    await expect(imported.getByRole("textbox", { name: "Game name", exact: true })).toHaveValue(
      title + " edit"
    );
  } finally {
    await context.close();
  }
});
