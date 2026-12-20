import { expect, test } from "./fixtures";
import { project } from "./sample-data";
import { MAIN_APP_URL } from "./urls";

// Each test looks for something only a working page shows. A render crash
// brings up the "Something went wrong" page, and a blank page has no error.

const EDITORS = [
  { path: "/flow", button: "+ Upload" },
  { path: "/action", button: "Continue to Actions →" },
  { path: "/enhance", button: "Create & run enhance" },
  { path: "/deforum", button: "+ New dream" },
  { path: "/morph", button: "Render" },
];

test.describe("signed in", () => {
  test("home lists a project", async ({ page }) => {
    await page.goto("/");

    await expect(page.getByRole("link", { name: project.name })).toBeVisible();
  });

  for (const { path, button } of EDITORS) {
    test(`${path} shows the editor`, async ({ page }) => {
      await page.goto(path);

      await expect(
        page.getByRole("button", { name: button, exact: true }),
      ).toBeVisible();
    });
  }

  test("a saved project opens in its editor", async ({ page }) => {
    await page.goto(`/${project.editorId}/${project.uuid}`);

    await expect(page.getByLabel("Playlist name")).toHaveValue(project.name);
    await expect(page.getByRole("button", { name: "+ Upload" })).toBeVisible();
  });
});

test.describe("signed out", () => {
  test.use({ signedIn: false });

  test("an editor sends the visitor to sign in", async ({ page, baseURL }) => {
    await page.goto("/flow");

    const returnTo = encodeURIComponent(`${baseURL}/flow`);
    await expect(page).toHaveURL(`${MAIN_APP_URL}/signin?returnTo=${returnTo}`);
  });
});
