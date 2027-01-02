import type { Page } from "@playwright/test";

export async function studioDrawer(page: Page, drawer: "tools" | "inspector" | "none") {
  for (const name of drawer === "none" ? ["tools", "inspector"] : [drawer]) {
    const toggle = page.getByRole("button", { name: `Toggle ${name}`, exact: true });
    if (await toggle.isVisible() && (await toggle.getAttribute("aria-expanded") === "true") !== (drawer !== "none")) {
      await toggle.click();
    }
  }
}

export async function studioPanel(page: Page, name: string) {
  await studioDrawer(page, "tools");
  await page.getByRole("navigation", { name: "Editor panels" }).getByRole("button", { name, exact: true }).click();
}

export async function studioProject(page: Page, open = true) {
  const select = page.getByRole("button", { name: "Project", exact: true });
  if ((await select.getAttribute("aria-expanded") === "true") !== open) {
    if (open) await select.click();
    else await page.getByRole("button", { name: "Close project setup" }).click();
  }
}
