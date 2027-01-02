import { answerText } from "../pairFeedback";
import { test, expect, type Page } from "@playwright/test";
async function register(p: Page, name: string) {
  await p.getByPlaceholder("Player name").fill(name);
  await p.getByLabel("Password").fill("example-only");
  await p.getByText("Create account", { exact: true }).click();
}
async function round(p: Page, level?: string) {
  const prompts: string[] = [];
  for (let i = 1; i <= 7; i++) {
    await expect(p.getByText("Question " + i + " of 7")).toBeVisible();
    if (level) await expect(p.locator(".roundBar")).toContainText(level);
    prompts.push(await p.locator("article h2").innerText());
    await p.locator(".choice").first().click();
    await p.getByText(i === 7 ? "See result" : "Next question").click();
  }
  return prompts;
}
test("two players can complete one ranked duel", async ({ page, browser }) => {
  await page.goto("/");
  await page.locator("#library").getByText("Our solar system").click();
  await page.getByText("Start ranked duel").click();
  await register(page, "playerone");
  for (const op of [
    "start",
    "join",
    "answer",
    "next",
    "view",
    "ratings",
    "logout",
  ]) {
    const response = await page.request.post("/api/" + op, {
      data: { expectedName: "different-player" },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).error).toContain("Player session changed");
  }
  await expect(
    page.getByRole("heading", { name: "Our solar system" }),
  ).toBeVisible();
  await page.getByRole("button", { name: /^Hard/ }).click();
  await expect(page.locator(".levels [aria-pressed=true]")).toContainText(
    "Hard",
  );
  await expect(page.locator(".deckPanel")).not.toContainText(
    String.fromCharCode(65533),
  );
  await page.getByText("Start ranked duel").click();
  const prompts = await round(page, "Hard");
  const reviewedURL = page.url();
  await expect(page.getByText("Waiting for your rival")).toBeVisible();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  const copyChallenge = page.getByRole("button", {
    name: "Copy challenge link",
  });
  await expect(copyChallenge).toHaveAccessibleDescription(
    /only on this computer/,
  );
  await copyChallenge.click();
  const challenge = page.getByRole("textbox", { name: "Challenge link" });
  await expect(challenge).toBeFocused();
  await expect(challenge).toHaveValue(page.url());
  await expect(challenge).toHaveJSProperty("selectionEnd", page.url().length);
  await challenge.press("ArrowRight");
  await expect(challenge).toHaveJSProperty("selectionStart", page.url().length);
  await copyChallenge.click();
  await expect(challenge).toBeFocused();
  await expect(challenge).toHaveJSProperty("selectionStart", 0);
  await expect(challenge).toHaveJSProperty("selectionEnd", page.url().length);
  await page.getByText("Study flashcards (7)").click();
  await page.getByText("Show answer").click();
  const flash = page.getByRole("region", { name: "Flashcards" });
  const prompt = flash.getByRole("heading");
  const original = await prompt.innerText();
  await flash.getByRole("button", { name: "Hide answer" }).click();
  await expect(prompt).toBeFocused();
  await expect(prompt).toHaveText(original);
  await page.keyboard.press("Space");
  await page.keyboard.press("Space");
  await expect(prompt).toBeFocused();
  await expect(flash.getByText("0 of 7 learned")).toBeVisible();
  await page.keyboard.press("Space");
  await page.getByText("Got it").click();
  await page.route("**/api/view", (route) => route.abort(), { times: 1 });
  await page.getByText("Refresh result").click();
  await expect(page.getByText(/Your review is still here/)).toBeVisible();
  await expect(page.getByText("1 of 7 learned")).toBeVisible();
  const other = await browser.newPage({
    viewport: { width: 375, height: 812 },
  });
  await other.addInitScript(() => {
    Object.defineProperty(navigator, "canShare", {
      configurable: true,
      value: () => true,
    });
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ files, text }: ShareData) => {
        if (text) {
          document.body.dataset.sharedText = text;
          return;
        }
        const bitmap = await createImageBitmap(files![0]);
        document.body.dataset.sharedCard = [
          files![0].type,
          bitmap.width,
          bitmap.height,
        ].join(" ");
        bitmap.close();
      },
    });
  });
  await other.goto(await challenge.inputValue());
  await register(other, "playertwo");
  const accept = other.getByRole("button", { name: "Accept duel" });
  await expect(accept).toHaveAccessibleDescription(/affects Elo/);
  await expect(other.locator(".roundBar")).toContainText("Ranked / Hard");
  let joins = 0;
  await other.route("**/api/join", async (route) => {
    joins++;
    await route.fetch();
    await route.abort();
  });
  await other.route("**/api/view", (route) => route.abort(), { times: 1 });
  await accept.click();
  await expect(other.getByRole("alert")).toContainText(
    "The timer may be running",
  );
  await expect(accept).toBeDisabled();
  await other.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(other.getByText("Question 1 of 7")).toBeVisible();
  expect(joins).toBe(1);
  expect(await round(other, "Hard")).toEqual(prompts);
  await expect(other.getByText(/Elo · .*win streak/)).toBeVisible();
  expect(await other.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await expect(page.getByText(/Elo · .*win streak/)).toBeVisible({
    timeout: 15000,
  });
  await expect(page.getByText(/Results update automatically/)).toHaveCount(0);
  await expect(page.getByText("1 of 7 learned")).toBeVisible();
  await page.reload();
  const home = await (
    await page.request.post("/api/home", { data: {} })
  ).json();
  expect(home.user.games).toBe(1);
  expect(home.subjectRatings).toEqual([
    { deck: "Astronomy", games: 1, rating: home.user.rating },
  ]);
  await page.goto("/");
  await page.reload();
  const playerProfile = page.getByRole("button", {
    name: /Player profile for/,
  });
  await playerProfile.click();
  await page.getByText("Subject ratings (1)").click();
  await expect(page.getByLabel("Sort subject ratings")).toHaveCount(0);
  await expect(page.locator(".subjectStat")).toContainText("Astronomy");
  await page.getByLabel("Quick play subject").selectOption("Physics");
  await expect(page.getByText(/Save or undo your changes/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Open Astronomy deck" }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Undo profile changes" }).click();
  await expect(page.getByLabel("Quick play subject")).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Open Astronomy deck" }),
  ).toBeVisible();
  await expect(page.locator(".subjectStat")).toContainText(
    home.user.rating + " Elo · 1 game",
  );
  await page.keyboard.press("Escape");
  await expect(playerProfile).toBeFocused();
  await page.route("**/api/board", (route) => route.abort(), { times: 1 });
  await playerProfile.click();
  await page.getByText("Subject ratings (1)").click();
  await page.getByRole("button", { name: "Open Astronomy deck" }).click();
  await expect(page.locator(".deckPanel")).toContainText("Our solar system");
  await page.getByRole("button", { name: "Retry standings" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator(".deckRecord")).toContainText(
    /Your record · #[12]/,
  );
  await expect(page.locator('tbody tr[data-self="true"]')).toContainText(
    "playerone (you)",
  );
  await expect(
    page
      .locator("tbody tr")
      .filter({ hasText: "playerone" })
      .locator("td")
      .nth(2),
  ).toHaveText("1");
  const refreshBoard = page.getByRole("button", { name: "Refresh standings" });
  await page.route("**/api/board", (route) => route.abort(), { times: 1 });
  await refreshBoard.click();
  await expect(page.getByText(/Showing the last standings/)).toBeVisible();
  await expect(refreshBoard).toBeFocused();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await refreshBoard.click();
  await expect(refreshBoard).toBeEnabled();
  await expect(page.getByText(/Showing the last standings/)).toHaveCount(0);
  await page.getByRole("button", { name: "Friends and me" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(page.locator(".deckRecord")).toContainText("Your record · #1");
  await page.route("**/api/board", (route) => route.abort(), { times: 1 });
  await refreshBoard.click();
  await expect(page.getByText(/Showing the last standings/)).toBeVisible();
  const recovery = page.waitForResponse("**/api/board");
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect((await recovery).request().postDataJSON().friendsOnly).toBe(true);
  await expect(refreshBoard).toBeEnabled();
  await expect(page.getByText(/Showing the last standings/)).toHaveCount(0);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(refreshBoard).toBeFocused();
  await page.getByRole("button", { name: "All players", exact: true }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  for (const [points, correct, place, expected] of [
    [2, 4, 2, "1 point behind first place"],
    [3, 4, 2, "Level on points"],
    [3, 5, 1, "Tied for first"],
  ] as const) {
    await page.route(
      "**/api/board",
      (route) =>
        route.fulfill({
          json: [
            {
              player: "playertwo",
              wins: 1,
              draws: 0,
              played: 2,
              correct: 5,
              points: 3,
              place: 1,
            },
            {
              player: "playerone",
              wins: points === 3 ? 1 : 0,
              draws: points === 3 ? 0 : 2,
              played: 2,
              correct,
              points,
              place,
            },
          ],
        }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Refresh standings" }).click();
    await expect(page.locator(".deckRecord")).toContainText(expected);
  }
  await other.getByText("Preview result card").click();
  const previewCard = other.getByRole("img", { name: /playerone/i });
  await expect(previewCard).toHaveAccessibleName(/playertwo/i);
  await other.getByLabel("Hide player names on card").check();
  const hideTitle = other.getByLabel("Hide deck title on card");
  await hideTitle.check();
  await expect(other.getByRole("img", { name: /Private deck/ })).toBeVisible();
  await expect(previewCard).toHaveCount(0);
  await other.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await other.getByRole("button", { name: "Copy result text" }).click();
  const copied = await other
    .getByLabel("Result text", { exact: true })
    .inputValue();
  expect(copied).toMatch(/You .*Opponent.*Elo/);
  expect(copied).not.toMatch(/playerone|playertwo/i);
  expect(copied).toContain("Private deck");
  expect(copied).not.toContain("Our solar system");
  await expect(other.getByLabel("Result text", { exact: true })).toBeFocused();
  await expect(
    other.getByRole("img", { name: /You .*Opponent/ }),
  ).toHaveJSProperty("naturalWidth", 1200);
  await other.evaluate(() => {
    const labels: string[] = [];
    const draw = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      labels.push(args[0]);
      document.body.dataset.card = JSON.stringify(labels);
      draw.apply(this, args);
    };
  });
  const download = other.waitForEvent("download");
  await other.getByText("Download result card").click();
  expect((await download).suggestedFilename()).toBe("study-duel.png");
  await other.getByText("Share result card").click();
  await expect(other.locator("body")).toHaveAttribute(
    "data-shared-card",
    "image/png 1200 720",
  );
  await other.evaluate(() =>
    Object.defineProperty(navigator, "canShare", { value: () => false }),
  );
  await other.getByText("Share result card").click();
  await expect(
    other.getByText(/download the card to share it manually/i),
  ).toBeVisible();
  await expect(other.locator("body")).not.toHaveAttribute(
    "data-shared-text",
    /.+/,
  );
  await other.getByRole("button", { name: "Share result text" }).click();
  await expect(other.locator("body")).toHaveAttribute(
    "data-shared-text",
    copied,
  );
  const card = await other.locator("body").getAttribute("data-card");
  expect(card).toContain("You");
  expect(card).toContain("Opponent");
  expect(card).toContain("Private deck");
  expect(card).not.toContain("Our solar system");
  expect(card).not.toMatch(/playerone|playertwo/);
  await other.reload();
  await other.locator(".ratingBreakdown summary").click();
  await expect(other.locator(".ratingBreakdown")).toContainText(
    "Opponent rating · 1000 Elo",
  );
  await expect(other.getByText(/You had equal ratings/)).toBeVisible();
  const privacy = other.getByLabel("Hide player names on card");
  await expect(privacy).toBeChecked();
  await expect(hideTitle).toBeChecked();
  await other.evaluate(() => {
    const original = HTMLCanvasElement.prototype.toDataURL;
    let calls = 0;
    HTMLCanvasElement.prototype.toDataURL = function () {
      if (++calls === 2) HTMLCanvasElement.prototype.toDataURL = original;
      return "data:,";
    };
  });
  await other.getByText("Preview result card").click();
  await expect(other.getByText(/Image preview unavailable/)).toContainText(
    copied,
  );
  await other.getByText("Preview result card").click();
  await other.getByText("Download result card").click();
  await expect(other.getByLabel("Result text", { exact: true })).toHaveValue(
    copied,
  );
  await hideTitle.uncheck();
  await other.getByText("Preview result card").click();
  await expect(
    other.getByRole("img", { name: /You .*Opponent/ }),
  ).toBeVisible();
  await privacy.uncheck();
  await other.reload();
  await expect(privacy).not.toBeChecked();
  const profile = home.user;
  expect(
    home.decks.find((d: { id: string }) => d.id === "Astronomy").players,
  ).toBe(2);
  await page.request.post("/api/logout", { data: {} });
  await page.request.post("/api/auth", {
    data: { name: "playerone", password: "example-only", register: false },
  });
  const restored = await (
    await page.request.post("/api/home", { data: {} })
  ).json();
  expect(restored.user).toEqual(profile);
  await page.getByRole("button", { name: /Rating history/ }).click();
  await expect(page.locator(".rankEntry")).toHaveCount(1);
  await expect(page.locator(".rankEntry")).toContainText("playertwo");
  await expect(page.locator(".rankEntry")).toContainText(
    "Badge earned · First match",
  );
  await expect(page.locator(".rankEntry")).toContainText("First division ·");
  await expect(page.locator(".rankEntry")).toContainText(
    "1000 " + String.fromCharCode(8594) + " " + profile.rating,
  );
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page.route("**/api/ratings", (route) => route.abort(), { times: 2 });
  await page.getByRole("button", { name: /Rating history/ }).click();
  const ratings = page.getByRole("dialog");
  await expect(ratings.getByRole("alert")).toContainText("Could not load");
  await expect(ratings.locator(".rankNumbers")).toHaveCount(0);
  await ratings.getByRole("button", { name: "Retry" }).click();
  await expect(ratings.getByRole("alert")).toContainText("Could not load");
  let ratingReads = 0;
  page.on("request", (request) => {
    if (request.url().endsWith("/api/ratings")) ratingReads++;
  });
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(ratings.locator(".rankEntry time")).toHaveAttribute(
    "datetime",
    /T/,
  );
  await expect(ratings.locator(".rankNumbers")).toContainText("Games");
  expect(ratingReads).toBe(1);
  await ratings.getByText("Monthly seasons").click();
  await expect(
    ratings.getByText(/Next season ·/).locator("time"),
  ).toHaveAttribute("datetime", /-01T00:00:00\.000Z$/);
  await expect(
    ratings.getByRole("progressbar", { name: "Monthly qualification" }),
  ).toHaveAttribute("aria-valuetext", "1 of 3 games");
  await expect(ratings.getByText(/1 game · .*Elo · Peak/)).toBeVisible();
  await expect(ratings.getByLabel("Friends this month")).toContainText(
    "No qualifying scores yet.",
  );
  await expect(ratings.getByLabel("Friends this month")).toContainText(
    "Play 2 more competitive games to qualify.",
  );
  await ratings.getByText("Monthly seasons").click();
  await ratings.getByText(/Career badges/).click();
  await expect(ratings.getByText("First match", { exact: true })).toBeVisible();
  const badgeProgress = ratings.getByRole("progressbar", {
    name: "Progress toward Regular",
  });
  await expect(badgeProgress).toHaveAttribute("value", "1");
  await expect(badgeProgress).toHaveAttribute("max", "10");
  await expect(
    ratings.locator('.division [aria-current="step"]'),
  ).toContainText("You");
  await expect(ratings.getByText("1800+ Elo")).toBeVisible();
  await ratings.getByText("Preview your next duel’s Elo").click();
  await expect(
    ratings.getByText("Win +16 · Draw 0 · Loss -16 Elo"),
  ).toBeVisible();
  await ratings.getByLabel("Example opponent").selectOption("200");
  await expect(
    ratings.getByText("Win +24 · Draw +8 · Loss -8 Elo"),
  ).toBeVisible();
  await ratings.getByLabel("Example opponent").selectOption("-200");
  await expect(
    ratings.getByText("Win +8 · Draw -8 · Loss -24 Elo"),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await page.route("**/api/ratings", async (route) => {
    const response = await route.fetch();
    const report = await response.json();
    report.user.games = 100;
    report.history.unshift(
      {
        ...report.history[0],
        title: "Calculus",
        level: "Hard",
        rivalRating: 1100,
        place: 1,
        entrants: 2,
        duel: 1,
        before: 1195,
        after: 1205,
      },
      {
        ...report.history[0],
        title: "Physics",
        place: 3,
        entrants: 4,
        duel: 0,
        before: 1010,
        after: 1004,
      },
    );
    await route.fulfill({ json: report });
  });
  await page.getByRole("button", { name: /Rating history/ }).click();
  await expect(ratings.getByText("Hard · Opponent · 1100 Elo")).toBeVisible();
  await ratings.getByText(/Career badges/).click();
  await expect(ratings.getByText("All career badges earned!")).toBeVisible();
  await expect(
    ratings.getByRole("progressbar", { name: /Progress toward/ }),
  ).toHaveCount(0);
  await ratings.getByText(/Career badges/).click();
  const formats = ratings.getByLabel("Filter competitive results");
  const subjectFilter = ratings.getByLabel("Filter results by subject");
  await subjectFilter.selectOption("Physics");
  await expect(formats.locator('option[value="Live duels"]')).toHaveText(
    "Live duels (0)",
  );
  await expect(formats.locator('option[value="Knockout"]')).toHaveText(
    "Knockout (1)",
  );
  await expect(ratings.getByRole("status")).toContainText("-6 Elo");
  await formats.selectOption("Live duels");
  await expect(subjectFilter.locator('option[value="Calculus"]')).toHaveText(
    "Calculus (1)",
  );
  await expect(subjectFilter.locator('option[value="Physics"]')).toHaveText(
    "Physics (0)",
  );
  await expect(ratings.getByRole("status")).toContainText(
    "No games match both filters.",
  );
  await ratings.getByRole("button", { name: "Clear history filters" }).click();
  await expect(subjectFilter).toBeFocused();
  await expect(subjectFilter).toHaveValue("");
  await expect(formats).toHaveValue("All formats");
  await formats.selectOption("Knockout");
  await expect(ratings.getByRole("status")).toContainText(
    "Knockout · First place in 0 of 1 · Best #3",
  );
  await expect(ratings.locator(".rankEntry")).toHaveCount(1);
  await expect(ratings.locator(".rankEntry")).not.toContainText("Badge earned");
  await expect(ratings.getByRole("status")).toContainText("-6 Elo");
  await formats.selectOption("Live duels");
  await expect(ratings.getByRole("status")).toContainText("+10 Elo");
  await expect(ratings.getByRole("status")).toContainText(
    "Duels · 1 win · 0 draws · 0 losses",
  );
  await expect(ratings.locator(".rankEntry")).toContainText("Silver → Gold");
  await expect(ratings.locator(".rankEntry")).toContainText(
    "Badge earned · Centurion",
  );
  await formats.selectOption("On-demand duels");
  await expect(ratings.locator(".rankEntry")).toContainText("playertwo");
  await ratings.getByRole("button", { name: "Clear history filters" }).click();
  await expect(formats).toBeFocused();
  await expect(formats).toHaveValue("All formats");
  await expect(ratings.locator(".rankEntry")).toHaveCount(3);
  await ratings
    .getByRole("button", {
      name: /Review duel on Our solar system against playertwo/,
    })
    .click();
  await expect(page).toHaveURL(reviewedURL);
  await expect(page.locator(".roundRecap > ol button")).toHaveCount(7);
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await other.close();
});
test("imports glossary text, edits a question and practices without rating changes", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("New deck").click();
  await register(page, "solo_player");
  await expect(page.getByLabel("Deck title")).toBeVisible();
  await page.getByPlaceholder("Deck title").fill("French numbers");
  await page.locator("input[type=file]").setInputFiles({
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from(
      "Un: one\nDeux: two\nTrois: three\nQuatre: four\nCinq: five\nSix: six\nSept: seven",
    ),
  });
  await page.getByText("Preview questions").click();
  await page
    .locator("fieldset textarea")
    .first()
    .fill("How do you say one in French?");
  await page.getByText("Save deck").click();
  await expect(
    page.locator("#library .tile").filter({ hasText: "French numbers" }),
  ).toBeFocused();
  await page.getByText("French numbers").click();
  await page.getByText("Edit deck").click();
  await expect(page.getByLabel("Question text").first()).toHaveValue(
    "How do you say one in French?",
  );
  const jump = page.getByLabel("Jump to a question or deck actions");
  await jump.selectOption("7");
  await expect(page.getByLabel("Question text").last()).toBeFocused();
  await expect(page.getByLabel("Question text").last()).toBeInViewport();
  await jump.selectOption("actions");
  await expect(
    page.getByRole("heading", { name: "Deck actions" }),
  ).toBeFocused();
  await expect(page.getByText("Save deck")).toBeInViewport();
  await page.getByRole("button", { name: "Back to question list" }).click();
  await expect(jump).toBeFocused();
  await expect(jump).toBeInViewport();
  await page.getByLabel("Deck title").fill("Numbers in French");
  await page.getByText("Add question").click();
  await expect(page.locator("fieldset")).toHaveCount(8);
  await expect(page.getByLabel("Question text").last()).toBeFocused();
  await page.getByText("Save deck").click();
  const lastPrompt = page.getByLabel("Question text").last();
  await expect(lastPrompt).toBeFocused();
  await expect(lastPrompt).toHaveAccessibleDescription(
    "Question text is required.",
  );
  await lastPrompt.fill("  HOW DO   YOU SAY ONE IN FRENCH? ");
  await expect(lastPrompt).toHaveAccessibleDescription(
    "Question text duplicates question 1.",
  );
  await lastPrompt.fill("New question");
  const lastGroup = page.locator("fieldset").last();
  await lastGroup.getByLabel("Choice 1", { exact: true }).fill("Café");
  await expect(
    lastGroup.getByRole("radio", { name: "Mark choice 1 correct" }),
  ).toHaveAccessibleDescription("Café");
  const secondAnswer = lastGroup.getByRole("radio", {
    name: "Mark choice 2 correct",
  });
  await secondAnswer.click();
  await lastGroup.getByLabel("Choice 2", { exact: true }).fill("Tea");
  await expect(
    lastGroup.getByLabel("Choice 2", { exact: true }),
  ).toHaveAccessibleDescription("Correct answer");
  await lastGroup.getByLabel("Choice 1", { exact: true }).click();
  await expect(secondAnswer).toBeChecked();
  await lastGroup.getByLabel("Choice 2", { exact: true }).fill("cafe\u0301 ");
  await page.getByText("Save deck").click();
  await expect(lastGroup.getByLabel("Choice 2", { exact: true })).toBeFocused();
  await expect(page.locator("#deckIssue-7")).toHaveText(
    "Choice 2 duplicates choice 1.",
  );
  await page.getByLabel("Explanation").first().fill("");
  await expect(
    jump.locator("option").filter({ hasText: "Needs attention" }),
  ).toHaveCount(2);
  await jump.selectOption("8");
  await expect(lastGroup.getByLabel("Choice 2", { exact: true })).toBeFocused();
  await page.getByText("2 questions need attention · Go to question 1").click();
  await expect(page.getByLabel("Explanation").first()).toBeFocused();
  await page.getByLabel("Explanation").first().fill("One means un.");
  await page.getByText("Remove", { exact: true }).first().click();
  const undo = page.getByRole("button", { name: "Undo removal" });
  await expect(undo).toBeFocused();
  await page.getByLabel("Question text").last().fill("Unsaved change");
  await undo.click();
  await expect(page.getByLabel("Question text").first()).toBeFocused();
  await expect(page.getByLabel("Question text").first()).toHaveValue(
    "How do you say one in French?",
  );
  await expect(page.getByLabel("Question text").last()).toHaveValue(
    "Unsaved change",
  );
  await page.getByText("Remove", { exact: true }).last().click();
  await page.getByText("Save deck").click();
  await expect(
    page.locator("#library .tile").filter({ hasText: "Numbers in French" }),
  ).toBeFocused();
  await page
    .locator("#library")
    .getByRole("button", { name: "All", exact: true })
    .click();
  await page.locator("#library").getByText("Our solar system").click();
  await page.getByRole("button", { name: /^Hard/ }).click();
  await expect(page.locator(".liveMode.random")).toContainText(
    "Competitive · Knockout · Hard",
  );
  await page.getByRole("button", { name: "Deck library" }).click();
  await page.getByText("Numbers in French").click();
  await page.getByRole("button", { name: "Solo practice" }).click();
  await round(page);
  await expect(page.getByText("Practice complete")).toBeVisible();
  const recap = page.locator(".roundRecap > ol button");
  await expect(recap).toHaveCount(7);
  await recap.first().press("End");
  await expect(recap.last()).toBeFocused();
  await expect(recap.last()).toHaveAttribute("aria-expanded", "true");
  await recap.last().press("Home");
  await expect(recap.first()).toBeFocused();
  const closeDetail = page.getByRole("button", { name: "Close explanation" });
  await closeDetail.press("Escape");
  await expect(recap.first()).toBeFocused();
  await expect(recap.first()).toHaveAttribute("aria-expanded", "false");
  await recap.last().click();
  await closeDetail.click();
  await expect(recap.last()).toBeFocused();
  await expect(closeDetail).toBeHidden();
  await recap.first().click();
  await page.keyboard.press("ArrowRight");
  await expect(recap.nth(1)).toBeFocused();
  await expect(recap.nth(1)).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator("#recapDetail")).toContainText("Correct answer");
  const comparison = page.locator("#recapDetail .reviewChoices");
  await comparison.locator("summary").click();
  await expect(comparison.locator("li")).toHaveCount(4);
  await expect(
    comparison.getByText("Your pick", { exact: true }),
  ).toBeVisible();
  await expect(comparison.getByText("Correct", { exact: true })).toBeVisible();
  await recap.nth(1).press("ArrowRight");
  await expect(comparison.locator("ol")).toBeHidden();
  await recap.nth(2).press("ArrowLeft");
  await recap.nth(1).click();
  const launch = page.getByRole("button", { name: "Study flashcards (7)" });
  await launch.click();
  const panel = page.getByRole("region", { name: "Flashcards" });
  const first = await panel.locator("h3").innerText();
  for (let i = 0; i < 8; i++) {
    await expect(panel.locator("h3")).toBeFocused();
    if (i === 7) await expect(panel.locator("h3")).toHaveText(first);
    await expect(panel.locator(".cardAnswer")).toHaveCount(0);
    await expect(panel.locator(".cardHint ol")).toBeHidden();
    if (i === 0) {
      await panel.getByText("Show choices").click();
      await expect(panel.locator(".cardHint li")).toHaveCount(4);
      await expect(panel.locator(".cardAnswer")).toHaveCount(0);
    }
    if (i === 0) {
      await panel.locator("h3").press("Space");
      await expect(panel.locator(".cardAnswer")).toBeFocused();
      await page.keyboard.press("Shift+2");
      await expect(panel.locator(".cardAnswer")).toBeFocused();
      await page.keyboard.press("1");
      await panel.getByText("Undo last card (1)").click();
      await expect(panel.getByText("Undo last card")).toHaveCount(0);
      await expect(panel.locator("h3")).toHaveText(first);
      await page.keyboard.press("1");
      continue;
    }
    if (i === 1) {
      await page.keyboard.press("Space");
      await expect(panel.locator(".cardAnswer")).toBeFocused();
      await page.keyboard.press("2");
      await expect(panel.getByRole("progressbar")).toHaveAttribute(
        "value",
        "1",
      );
      continue;
    }
    await panel.getByText("Show answer").click();
    await expect(panel.locator(".cardAnswer")).toBeFocused();
    await panel.getByText("Got it", { exact: true }).click();
  }
  await expect(panel.getByText("All 7 cards learned")).toBeFocused();
  await expect(panel.getByText("Undo last card")).toHaveAttribute(
    "aria-keyshortcuts",
    "Control+Z Meta+Z",
  );
  await page.keyboard.press("Control+Shift+z");
  await expect(panel.getByText("All 7 cards learned")).toBeFocused();
  await page.keyboard.press("Control+z");
  await expect(panel.locator("h3")).toHaveText(first);
  await expect(panel.locator(".cardAnswer")).toBeFocused();
  await expect(panel.getByRole("progressbar")).toHaveAttribute("value", "6");
  await expect(panel.getByText("Undo last card (7)")).toBeVisible();
  await page.keyboard.press("Meta+z");
  await expect(panel.getByRole("progressbar")).toHaveAttribute("value", "5");
  await panel.getByText("Redo (2)").click();
  await expect(panel.locator("h3")).toHaveText(first);
  await page.keyboard.press("Control+y");
  await expect(panel.getByText("All 7 cards learned")).toBeFocused();
  await page.keyboard.press("Control+z");
  await page.keyboard.press("Control+z");
  await expect(panel.locator(".cardAnswer")).toBeFocused();
  await panel.getByText("Got it").click();
  await expect(panel.getByText(/Redo/)).toHaveCount(0);
  await expect(panel.locator("h3")).toHaveText(first);
  await panel.getByText("Show answer").click();
  await panel.getByText("Got it").click();
  await expect(panel.getByText("All 7 cards learned")).toBeFocused();
  await panel.getByText("Quiz repeated cards (1)").click();
  const recall = page.getByRole("region", { name: "Answer practice" });
  await expect(recall.locator("h3")).toHaveText("Practice 1 of 1 · " + first);
  await recall.locator(".choice").first().click();
  await recall.getByText("Finish practice").click();
  await recall.getByText("Back to flashcards").click();
  await expect(panel.getByText("All 7 cards learned")).toBeFocused();
  await expect(panel.getByText("Quiz repeated cards (1)")).toBeVisible();
  await panel.getByText("Quiz all studied cards (7)").click();
  await expect(recall.locator("h3")).toContainText("Practice 1 of 7");
  await recall.getByText("Back to results").click();
  await expect(launch).toBeFocused();
  const h = await (await page.request.post("/api/home", { data: {} })).json();
  expect(h.user.games).toBe(0);
  await page.reload();
  await page.getByText("Review answers (7)").click();
  await expect(page.locator(".answer-review")).toHaveCount(7);
  await page.getByLabel("Select question 4").check();
  await page.getByLabel("Select question 2").check();
  await page.reload();
  await expect(page.locator(".studyBookmark")).toHaveCount(2);
  await page.getByText("Review answers (7)").click();
  await expect(page.getByLabel("Select question 2")).toBeChecked();
  await page.getByLabel(/Missed only/).check();
  await page.getByLabel("Selected only (2)").check();
  await expect(page.getByLabel(/Missed only/)).not.toBeChecked();
  await expect(page.locator(".answer-review")).toHaveCount(2);
  await page.getByLabel("Select question 2").press("Space");
  await expect(page.getByLabel("Select question 4")).toBeFocused();
  await page.keyboard.press("Space");
  await expect(page.locator(".answer-review")).toHaveCount(7);
  await expect(page.getByLabel("Select question 4")).toBeFocused();
  await page.keyboard.press("Space");
  await page.getByLabel("Select question 2").check();
  await page.getByLabel("Selected only (2)").check();
  await page.getByText("Go to study options (2)").click();
  await expect(page.getByText("Study selected flashcards (2)")).toBeFocused();
  await page.getByText("Study selected flashcards (2)").click();
  await expect(panel.getByText("0 of 2 learned")).toBeVisible();
  for (const action of ["Study again", "Got it", "Got it"]) {
    await panel.getByText("Show answer").click();
    await panel.getByText(action, { exact: true }).click();
  }
  await expect(panel.getByText("Quiz repeated cards (1)")).toBeVisible();
  await expect(panel.getByText("Quiz all studied cards (2)")).toBeVisible();
  await panel.getByText("Restart flashcards (2)").click();
  await expect(panel.locator("h3")).toBeFocused();
  await expect(panel.getByText("0 of 2 learned")).toBeVisible();
  await expect(panel.getByText(/Undo last card/)).toHaveCount(0);
  for (let i = 0; i < 2; i++) {
    await page.keyboard.press("Space");
    await page.keyboard.press("2");
  }
  await expect(panel.getByText(/Quiz repeated cards/)).toHaveCount(0);
  await panel.getByText("Quiz these cards (2)").click();
  await expect(recall.locator("h3")).toContainText("Practice 1 of 2");
  await recall.getByText("Back to results").click();
  await expect(page.getByLabel("Select question 4")).toBeChecked();
  await page.getByText("Practice selected (2)").click();
  await expect(page.getByText(/Practice 1 of 2/)).toBeVisible();
  await page.getByText("Back to results").click();
  await page.getByText("Clear selection").click();
  const undoClear = page.getByRole("button", { name: "Undo clear (2)" });
  await expect(undoClear).toBeFocused();
  await expect(page.getByLabel(/Selected only/)).toHaveCount(0);
  await expect(page.locator(".answer-review")).toHaveCount(7);
  await expect(page.locator(".studyBookmark")).toHaveCount(0);
  await undoClear.press("Enter");
  await expect(page.getByLabel("Select question 2")).toBeChecked();
  await expect(page.getByLabel("Select question 4")).toBeChecked();
  await expect(page.getByText("Clear selection")).toBeFocused();
  await page.getByText("Clear selection").click();
  await page.reload();
  await expect(undoClear).toHaveCount(0);
  await page.getByText("Review answers (7)").click();
  await expect(page.locator(".studyBookmark")).toHaveCount(0);
  await expect(launch).toBeVisible();
  await page.getByLabel(/Missed only/).check();
  await expect(page.locator(".answer-review")).toHaveCount(
    7 - h.matches[0].score,
  );

  let timedAnswer = "";
  await page.route(
    "**/api/view",
    async (route) => {
      const response = await route.fetch();
      const game = await response.json();
      game.review[0].selected = null;
      Object.assign(game.review[0], {
        prompt: "Find the mismatched pair: Un, Deux, Trois, Quatre.",
        choices: ["Un — two", "Deux — two", "Trois — three", "Quatre — four"],
        answer: "Un — two",
        why: "Un means one. Deux means two.",
      });
      timedAnswer = game.review[0].answer;
      game.review[0].correct = false;
      game.review[1].selected = game.review[1].choices.find(
        (c: string) => c !== game.review[1].answer,
      );
      game.review[1].correct = false;
      game.score = game.review.filter(
        (q: { correct: boolean }) => q.correct,
      ).length;
      await route.fulfill({ json: game });
    },
    { times: 1 },
  );
  await page.reload();
  const originalSize = page.viewportSize()!;
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.getByText(/Use ← and → to move/)).toBeHidden();
  await page.getByRole("button", { name: "Review first miss · Q1" }).click();
  await expect(
    page.getByRole("button", { name: /Review question 1 · Timed out/ }),
  ).toBeFocused();
  await page.setViewportSize(originalSize);
  await page.getByRole("button", { name: "Next missed question · Q2" }).click();
  await expect(
    page.getByRole("button", { name: /Review question 2 · Missed/ }),
  ).toBeFocused();
  await expect(page.locator("#recapDetail")).toContainText("Your answer");
  await page.keyboard.press("Home");
  await page.keyboard.press("b");
  const firstTimed = page.getByRole("button", {
    name: /Review question 1 · Timed out/,
  });
  await expect(firstTimed).toHaveAccessibleDescription("Selected for study");
  await page.keyboard.press("b");
  await expect(firstTimed).toHaveAccessibleDescription("");
  await page.keyboard.press("m");
  await expect(
    page.getByRole("button", { name: /Review question 2 · Missed/ }),
  ).toBeFocused();
  await page.getByRole("button", { name: /Review question 7/ }).click();
  await page
    .getByRole("button", { name: "Next missed question · Q1 · Timed out" })
    .click();
  await expect(page.locator("#recapDetail")).toContainText("Time expired");
  await launch.click();
  await expect(panel.locator(".cardHint li")).toHaveCount(4);
  await expect(panel.locator(".cardHint li").first()).toBeVisible();
  await expect(panel.locator(".cardAnswer")).toHaveCount(0);
  await panel.getByText("Show answer").click();
  await expect(panel.locator(".cardAnswer")).toContainText(
    "Un does not mean “two”",
  );
  await panel.getByText("Back to results").click();
  await page.getByText("Review answers (7)").click();
  await page.getByLabel(/Missed only/).check();
  const missType = page.getByLabel("Show missed questions");
  await missType.selectOption("timeout");
  await expect(page.locator(".answer-review")).toHaveCount(1);
  await page.getByText("Add all timed-out questions to selection").click();
  await expect(page.getByLabel("Select question 1")).toBeChecked();
  await missType.selectOption("wrong");
  await expect(page.getByLabel("Select question 2")).not.toBeChecked();
  await expect(page.getByLabel("Select question 1")).toHaveCount(0);
  await page.getByText("Clear selection").click();
  await page.getByLabel(/Missed only/).uncheck();
  await expect(page.locator(".answer-review")).toHaveCount(7);
  await page.getByText("Review answers (7)").click();
  const timedOut = page.getByRole("button", {
    name: "Retry timed-out questions (1)",
  });
  await timedOut.click();
  await expect(page.getByText(/Practice 1 of 1/)).toBeVisible();
  await expect(
    page.getByText("Untimed practice · No Elo change"),
  ).toBeVisible();
  const meter = recall.getByRole("progressbar");
  const wrongPick = recall
    .locator(".choice")
    .filter({ hasNotText: timedAnswer })
    .first();
  const wrongText = await wrongPick.innerText();
  await wrongPick.click();
  await recall.getByText("Finish practice").click();
  await expect(meter).toHaveAttribute("value", "0");
  const mistakes = recall.getByText("Review this pass’s mistakes (1)");
  await mistakes.click();
  await expect(recall.locator(".answer-review")).toContainText(
    "Your answer · " + wrongText,
  );
  await expect(recall.locator(".answer-review")).toContainText("Un means one.");
  await recall.getByText("Retry remaining (1)").click();
  await expect(mistakes).toHaveCount(0);
  await expect(recall.getByText("Pass 2 · 0 of 1 solved")).toBeVisible();
  await recall.getByRole("button", { name: timedAnswer, exact: true }).click();
  await expect(meter).toHaveAttribute("value", "1");
  await recall.getByText("Finish practice").click();
  await expect(recall.getByText("Pass 2 · 1 of 1 solved")).toBeVisible();
  await page.getByText("Back to results").click();
  await expect(timedOut).toBeFocused();
  await page.getByText("Back to decks").click();
  await page.locator(".tile").filter({ hasText: "Numbers in French" }).click();
  await page.getByText("Question statistics").click();
  await expect(
    page.getByText(/1 correct · .*Difficulty (984|1016)/),
  ).toHaveCount(7);
  const search = page.getByRole("searchbox", { name: "Search questions" });
  await search.fill("ONE IN FRENCH");
  await expect(page.getByText("Showing 1 of 7 questions")).toBeVisible();
  await page.getByLabel("Filter questions").selectOption("new");
  await expect(page.getByText("Showing 0 of 7 questions")).toBeVisible();
  await search.press("Enter");
  await expect(
    page.getByRole("button", { name: "Reset filters" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  await page.getByLabel("Sort questions").selectOption("accuracy");
  await page.route("**/api/questions", (route) => route.abort(), { times: 1 });
  await page.getByText("Refresh statistics").click();
  await expect(page.getByRole("alert")).toContainText("last available results");
  await expect(
    page.getByRole("button", { name: "Edit question 1" }),
  ).toBeDisabled();
  await page.route(
    "**/api/questions",
    async (route) => {
      const data = await (await route.fetch()).json();
      for (const row of data)
        Object.assign(row, { attempts: 1, correct: 1, difficulty: 1000 });
      Object.assign(data[0], { attempts: 0, correct: 0, difficulty: 1000 });
      Object.assign(data[5], { attempts: 10, correct: 5, difficulty: 1200 });
      Object.assign(data[4], { attempts: 4, correct: 0, difficulty: 1250 });
      await route.fulfill({ json: data });
    },
    { times: 1 },
  );
  await page.getByText("Retry statistics").click();
  await expect(page.getByLabel("Sort questions")).toHaveValue("accuracy");
  await expect(page.getByText(/Difficulty 1250/)).toBeVisible();
  await expect(
    page.getByText("9 of 18 answers correct (50%) · 6 questions attempted"),
  ).toBeVisible();
  await page.getByLabel("Filter questions").selectOption("missed");
  await expect(
    page.getByText("5 of 14 answers correct (36%) · 2 questions attempted"),
  ).toBeVisible();
  await page.getByLabel("Filter questions").selectOption("new");
  await expect(
    page.getByText("No answers recorded for these questions."),
  ).toBeVisible();
  await page.getByLabel("Filter questions").selectOption("all");
  const sort = page.getByLabel("Sort questions");
  const editors = page.getByRole("button", { name: /Edit question / });
  await sort.selectOption("accuracy");
  await expect(editors.first()).toHaveText("Edit question 5");
  await expect(editors.last()).toHaveText("Edit question 1");
  await sort.selectOption("difficulty");
  await expect(editors.first()).toHaveText("Edit question 5");
  await sort.selectOption("misses");
  await expect(editors.first()).toHaveText("Edit question 6");
  await search.press("Enter");
  await expect(editors.first()).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(editors.nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(editors.last()).toBeFocused();
  await expect(editors.last()).toHaveAccessibleDescription(/one in French/);
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await expect(page.getByText("Showing 7 of 7 questions")).toBeVisible();
  await page
    .getByRole("button", { name: "Edit question 6", exact: true })
    .click();
  const sixth = page.getByLabel("Question text").nth(5);
  await expect(sixth).toBeFocused();
  await expect(sixth).toBeInViewport();
  await expect(page.getByLabel("Deck title")).toHaveValue("Numbers in French");
});

test("a retry cannot score twice or skip the next question's feedback", async ({
  request,
}) => {
  const post = (op: string, data: object) =>
    request.post("/api/" + op, { data });
  expect(
    (
      await post("auth", {
        name: "retry_player",
        password: "example-only",
        register: true,
      })
    ).ok(),
  ).toBeTruthy();
  const { id } = await (
    await post("start", { deck: "Astronomy", ranked: false })
  ).json();
  const first = await (await post("view", { id })).json();
  expect(first.feedback).toBeUndefined();
  expect(first.answer).toBeUndefined();
  expect(first.review).toBeUndefined();
  const answer = { id, choice: 1, index: 0 };
  const scored = await (await post("answer", answer)).json();
  expect((await post("answer", answer)).status()).toBe(400);
  const next = await (await post("next", { id, index: 0 })).json();
  expect(next.score).toBe(scored.score);
  expect(next.index).toBe(1);
  expect((await post("answer", { ...answer, index: 1 })).ok()).toBeTruthy();
  expect((await post("next", { id, index: 0 })).status()).toBe(400);
  const current = await (await post("view", { id })).json();
  expect(current.index).toBe(1);
  expect(current.feedback).toBeDefined();
});

test("owner can share a deck copy and invalidate the link without affecting copies", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.getByText("New deck").click();
  await register(page, "author123");
  await expect(page.getByLabel("Deck title")).toBeVisible();
  await page.getByLabel("Deck title").fill("Shared glossary");
  await page
    .locator("textarea")
    .fill(
      "A: alpha\nB: beta\nC: charlie\nD: delta\nE: echo\nF: foxtrot\nG: golf",
    );
  await page.getByText("Preview questions").click();
  await page.getByText("Save deck").click();
  await page.getByText("Shared glossary").click();
  await page.getByText("Community publishing").click();
  await expect(page.getByText("Submit for review")).toBeVisible();
  const publishing: string[] = [];
  await page.route(
    "**/api/community",
    async (route) => {
      const { action } = route.request().postDataJSON();
      publishing.push(action);
      if (action === "status") return route.continue();
      await route.fetch();
      await route.abort();
    },
    { times: 4 },
  );
  await page.getByText("Submit for review").click();
  await expect(page.getByText("Awaiting review")).toBeVisible();
  await page.getByText("Withdraw listing").click();
  await expect(page.getByText("Listing checked · Not listed")).toBeVisible();
  expect(publishing).toEqual(["submit", "status", "withdraw", "status"]);
  await expect(page.getByText("Submit for review")).toBeVisible();
  await page.getByText("Share a copy").click();
  let writes = 0;
  await page.route("**/api/share", async (route) => {
    writes++;
    await route.fetch();
    await route.abort();
  });
  await page.route("**/api/home", (route) => route.abort(), { times: 1 });
  await page.getByText("Create deck link").click();
  await expect(page.getByText(/link may still be active/)).toBeVisible();
  await page.getByText("Check sharing status").click();
  await expect(page.getByText("Sharing is active.")).toBeVisible();
  expect(writes).toBe(1);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", { value: undefined }),
  );
  await page.getByText("Copy link", { exact: true }).click();
  await expect(page.getByLabel("Deck link")).toBeFocused();
  const url = await page.getByLabel("Deck link").inputValue();
  const guest = await browser.newPage();
  await guest.goto(url);
  await register(guest, "reader123");
  await guest.getByText("Try a sample before saving").click();
  const sample = guest.getByRole("region", { name: "Deck sample" });
  let sampleCorrect = 0;
  for (let i = 1; i <= 3; i++) {
    await expect(sample.getByRole("heading")).toContainText(
      "Sample " + i + " of 3",
    );
    await expect(sample.getByRole("heading")).toBeFocused();
    await expect(sample.getByRole("heading")).toHaveAccessibleDescription(
      /Choose with A–D or 1–4/,
    );
    if (i === 1) await guest.keyboard.press("a");
    else if (i === 2) await guest.keyboard.press("1");
    else await sample.getByText("Show sample answer").click();
    await expect(sample.getByRole("status")).toContainText("Correct");
    sampleCorrect += await sample
      .locator(".choice.right[aria-pressed=true]")
      .count();
    if (i === 3)
      await expect(sample.getByRole("status")).toContainText(
        "Sample complete · " + sampleCorrect + " of 3 correct · 1 revealed",
      );
    await sample.getByText(i === 3 ? "Retry sample" : "Next sample").click();
  }
  await expect(sample.getByRole("status")).toBeEmpty();
  await expect(sample.getByRole("heading")).toBeFocused();
  await expect(sample.getByRole("heading")).toContainText("Sample 1 of 3");
  await guest.keyboard.press("Escape");
  await expect(sample).toBeHidden();
  await expect(guest.getByText("Try a sample before saving")).toBeFocused();
  const beforeCopy = await (
    await guest.request.post("/api/home", { data: {} })
  ).json();
  expect(
    beforeCopy.decks.some(
      (d: { title: string }) => d.title === "Shared glossary",
    ),
  ).toBe(false);
  expect(beforeCopy.matches).toHaveLength(0);
  await guest.route(
    "**/api/copyShare",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  await guest.getByText("Save a copy").click();
  await expect(
    guest.locator("#library").getByText("Shared glossary"),
  ).toBeVisible();
  const savedTile = guest
    .locator("#library .tile")
    .filter({ hasText: "Shared glossary" });
  await expect(savedTile).toBeFocused();
  await expect(savedTile).toBeInViewport();
  await expect(
    guest.getByRole("button", { name: "My decks", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const token = url.split("/").pop();
  const duplicate = await guest.request.post("/api/copyShare", {
    data: { token, expectedName: "reader123" },
  });
  expect(duplicate.ok()).toBeTruthy();
  await guest.goto(url);
  await guest.reload();
  await expect(guest.getByText(/already have this deck/)).toBeVisible();
  await guest.getByText("Go to library").click();
  await expect(savedTile).toBeFocused();
  await expect(
    guest.locator("#library").getByText("Shared glossary"),
  ).toHaveCount(1);
  const home = await (
    await page.request.post("/api/home", { data: {} })
  ).json();
  const id = home.decks.find(
    (d: { title: string }) => d.title === "Shared glossary",
  ).id;
  const play = async (op: string, data: object) => {
    const response = await page.request.post("/api/" + op, { data });
    expect(response.ok()).toBeTruthy();
    return response.json();
  };
  const practice = await play("start", { deck: id, ranked: false });
  const match = { id: practice.id };
  await play("view", match);
  const timeout = await play("answer", { ...match, index: 0, choice: -1 });
  expect(timeout.score).toBe(0);
  expect(timeout.feedback.correct).toBe(false);
  await play("next", { ...match, index: 0 });
  await play("answer", { ...match, index: 1, choice: 0 });
  const stats = await play("questions", { id });
  expect(
    stats.filter((q: { attempts: number }) => q.attempts === 1),
  ).toHaveLength(1);
  expect(
    stats.filter(
      (q: { attempts: number; difficulty: number }) =>
        q.attempts === 0 && q.difficulty === 1000,
    ),
  ).toHaveLength(6);
  for (const op of ["edit", "share", "revoke", "questions"]) {
    expect(
      (await guest.request.post("/api/" + op, { data: { id } })).status(),
    ).toBe(400);
  }
  await page.route("**/api/revoke", async (route) => {
    writes++;
    await route.fetch();
    await route.abort();
  });
  await page.route("**/api/home", (route) => route.abort(), { times: 1 });
  await page.getByText("Revoke link").click();
  await expect(page.getByText("Check sharing status")).toBeVisible();
  await expect(page.getByLabel("Deck link")).toHaveCount(0);
  await page.evaluate(() => {
    window.dispatchEvent(new Event("online"));
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(page.getByText("No active link.")).toBeVisible();
  await expect(page.getByLabel("Deck link")).toHaveCount(0);
  expect(writes).toBe(2);
  expect(
    (
      await guest.request.post("/api/copyShare", {
        data: { token: url.split("/").pop() },
      })
    ).status(),
  ).toBe(400);
  await guest.reload();
  await guest.getByText("Shared glossary").click();
  await guest.getByText("Edit deck").click();
  await expect(guest.locator("fieldset")).toHaveCount(7);
  const copiedId = (await duplicate.json()).id;
  const link = await (
    await guest.request.post("/api/share", { data: { id: copiedId } })
  ).json();
  await guest.getByLabel("Deck title").fill("Revised glossary");
  await guest.getByText("Save deck", { exact: true }).click();
  await expect(guest.locator("#sharingImpact")).toBeFocused();
  await expect(guest.locator("#sharingImpact")).toContainText(
    "revoke the deck link",
  );
  await expect(guest.getByLabel("Deck title")).toHaveValue("Revised glossary");
  const verify = () =>
    page.request.post("/api/previewShare", { data: { token: link.token } });
  expect((await verify()).ok()).toBeTruthy();
  await guest.getByText("Save deck", { exact: true }).click();
  await expect(
    guest.locator("#library").getByText("Revised glossary"),
  ).toBeVisible();
  expect((await verify()).status()).toBe(400);
  await guest.close();
});
test("local CSV import previews quoted values without Gemini", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("New deck").click();
  let registrations = 0;
  await page.route("**/api/auth", (route) => {
    registrations++;
    return route.continue();
  });
  await page.route("**/api/home", (route) => route.abort(), { times: 1 });
  await register(page, "csv_reader");
  await expect(page.getByRole("alert")).toContainText("Signed in");
  await expect(page.getByLabel("Password")).toHaveCount(0);
  await page.getByRole("button", { name: "Retry loading profile" }).click();
  await expect(page.getByLabel("Deck title")).toBeVisible();
  expect(registrations).toBe(1);
  await expect(page.getByLabel("Deck title")).toBeVisible();
  const preview = page.getByRole("button", { name: "Preview questions" });
  await expect(preview).toBeDisabled();
  const notes = page.getByLabel("Study notes");
  await notes.fill("My original notes");
  await page.getByLabel("Import notes").setInputFiles({
    name: "example.CSV",
    mimeType: "text/csv",
    buffer: Buffer.from(
      [
        "term,definition",
        ..."abcdefg".split("").map((x) => x + ',"sample, ' + x + '"'),
      ].join("\n"),
    ),
  });
  await page.getByText("Preview questions").click();
  await expect(page.getByLabel("Explanation").first()).toHaveValue(
    "a — sample, a",
  );
  await page.getByLabel("Explanation").first().fill("Keep this edit");
  await page.getByText("Edit source").click();
  await expect(page.getByLabel("Import notes")).toBeFocused();
  await expect(preview).toHaveAccessibleDescription(
    /replaces your 7 questions/,
  );
  await page.route("**/api/draft", (route) => route.abort(), { times: 1 });
  await preview.click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.getByText("Back to edited questions").click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByText(/Review each question/)).toBeFocused();
  await expect(page.getByLabel("Explanation").first()).toHaveValue(
    "Keep this edit",
  );
  await page.getByText("Edit source").click();
  await expect(preview).toHaveAccessibleDescription(
    /Local preview.*example.CSV/,
  );
  await expect(notes).toBeDisabled();
  await page.getByRole("button", { name: "Remove file" }).click();
  await expect(page.getByLabel("Import notes")).toBeFocused();
  await expect(notes).toBeEnabled();
  await expect(notes).toHaveValue("My original notes");
  await notes.clear();
  await expect(preview).toBeDisabled();
});

test("untimed practice supports keyboard feedback and ranked games always keep a clock", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#library").getByText("Our solar system").click();
  await page.getByText("Start ranked duel").click();
  await register(page, "keyboard_player");
  await expect(
    page.getByRole("heading", { name: "Our solar system" }),
  ).toBeVisible();
  await page.getByText("Untimed practice").click();
  await expect(page.getByText("Untimed", { exact: true })).toBeVisible();
  await expect(page.getByRole("progressbar")).toHaveCount(0);
  await expect(page.locator("article h2")).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator('p[tabindex="-1"]')).toBeFocused();
  await expect(page.locator(".right")).toContainText("Correct");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect(page.getByText("Question 2 of 7")).toBeVisible();
  await page.keyboard.press("Shift+D");
  await expect(page.locator(".choice").last()).toBeEnabled();
  await page.route("**/api/answer", (route) => route.abort(), { times: 1 });
  await page.keyboard.press("a");
  await expect(page.getByRole("alert")).toContainText("You tried A");
  await expect(page.locator(".choice").first()).toHaveAccessibleDescription(
    "Previous attempt unconfirmed",
  );
  await expect(page.locator(".choice:enabled")).toHaveCount(4);
  await page.locator("article h2").focus();
  // A gateway timeout or truncated reply can leave the question unanswered.
  for (const [key, status, body] of [
    ["B", 504, "Gateway timeout"],
    ["C", 200, "{"],
  ] as const) {
    await page.route(
      "**/api/answer",
      (route) => route.fulfill({ status, body }),
      { times: 1 },
    );
    await page.locator("article h2").focus();
    await page.keyboard.press(key.toLowerCase());
    await expect(page.getByRole("alert")).toContainText("You tried " + key);
    await expect(page.locator(".choice:enabled")).toHaveCount(4);
    await expect(page.locator(".choice[data-unconfirmed=true]")).toHaveCount(1);
  }
  await page.locator("article h2").focus();
  // Drop both replies after the server commits each action.
  for (const action of ["answer", "next"]) {
    await page.route(
      "**/api/" + action,
      async (route) => {
        await route.fetch();
        await route.abort();
      },
      { times: 1 },
    );
  }
  await page.keyboard.press("d");
  await expect(page.locator(".choice").last()).toHaveClass(/wrong|right/);
  await expect(page.locator("#answerKeys")).toHaveCount(0);
  await page.getByText("Next question").click();
  await expect(page.getByText("Question 3 of 7")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
  let writes = 0;
  await page.route("**/api/answer", async (route) => {
    writes++;
    await route.fetch();
    await route.abort();
  });
  await page.route("**/api/view", (route) => route.abort(), { times: 1 });
  await page.locator(".choice").first().press("2");
  await expect(page.getByRole("button", { name: "Check round" })).toBeVisible();
  await expect(page.locator(".choice:enabled")).toHaveCount(0);
  await expect(page.locator("#answerKeys")).toHaveCount(0);
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".choice").nth(1)).toHaveClass(/wrong|right/);
  expect(writes).toBe(1);
  await page.unroute("**/api/answer");
  await expect(page.locator(".choice").nth(1)).toHaveClass(/wrong|right/);
  const originalRound = page.url();
  await page.goto("/");
  const resume = page.getByRole("button", {
    name: /Resume untimed practice · Our solar system.*Feedback 3 of 7/,
  });
  await resume.click();
  await expect(page).toHaveURL(originalRound);
  await expect(page.getByText("Question 3 of 7")).toBeVisible();
  await expect(page.locator(".choice").nth(1)).toHaveClass(/wrong|right/);
  const { id } = await (
    await page.request.post("/api/start", {
      data: { deck: "Calculus", ranked: true, untimed: true, level: "Hard" },
    })
  ).json();
  const game = await (
    await page.request.post("/api/view", { data: { id } })
  ).json();
  expect(game.untimed).toBe(false);
  expect(game.remaining).toBe(15000);

  await page.goto("/");
  await page.goto("/#" + id);
  await page.reload();
  const warning = page.locator(".answerWarning");
  const firstChoice = page.locator(".choice").first();
  await firstChoice.focus();
  await page.route(
    "**/api/view",
    (route) => route.fulfill({ json: { ...game, remaining: 4900 } }),
    { times: 1 },
  );
  await page.evaluate(() => {
    const now = Date.now;
    Date.now = () => now() - 3600000;
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect(warning).toHaveText("Five seconds or less to answer.");
  await expect(firstChoice).toBeFocused();
  // Restoring a cached tab must not extend the countdown or move focus.
  const refreshed = page.waitForResponse("**/api/view");
  await page.evaluate(() =>
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    ),
  );
  await refreshed;
  await expect(firstChoice).toBeFocused();
  await expect(warning).toHaveText("Five seconds or less to answer.");
  // Another tab submitted an answer while the original tab was offline.
  const elsewhere = await page.request.post("/api/answer", {
    data: { id, index: game.index, choice: 0 },
  });
  expect(elsewhere.ok()).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".choice").first()).toHaveClass(/wrong|right/);
  await expect(warning).toBeEmpty();
  await page.goto("/");
  await page
    .getByRole("button", { name: "Resume unfinished rounds (2)" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Recent rounds" }),
  ).toBeFocused();
  const filters = page.locator("summary").filter({ hasText: "Filter rounds" });
  await expect(filters).toContainText("Unfinished");
  await expect(page.getByLabel("Unfinished only (2)")).toBeHidden();
  await filters.click();
  await expect(page.getByLabel("Unfinished only (2)")).toBeChecked();
  await expect(
    page.getByRole("status", { name: "Recent accuracy" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: /Ranked duel · Hard.*Resume feedback · 1\/7/,
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", {
      name: /Untimed practice · Mixed.*Resume feedback · 3\/7/,
    }),
  ).toBeVisible();
  const types = page.getByRole("group", { name: "Recent round type" });
  await types.getByText("Ranked duels").click();
  await expect(page.getByLabel("Unfinished only (1)")).toBeChecked();
  await expect(
    page.getByRole("button", { name: /Untimed practice.*Resume/ }),
  ).toHaveCount(0);
  await expect(page.getByText("Showing 1 of 2 recent rounds")).toBeVisible();
  const roundDeck = page.getByLabel("Filter recent rounds by deck");
  await expect(
    roundDeck.locator('option[value="Our solar system"]'),
  ).toHaveText("Our solar system (0)");
  await roundDeck.selectOption("Our solar system");
  await expect(page.getByLabel("Unfinished only (0)")).toBeChecked();
  await filters.click();
  await expect(filters).toContainText(
    "Unfinished · Ranked duels · Our solar system",
  );
  await expect(roundDeck).toBeHidden();
  const showAllRounds = page.getByRole("button", {
    name: "Show all recent rounds",
  });
  await showAllRounds.click();
  await expect(
    page.getByRole("heading", { name: "Recent rounds" }),
  ).toBeFocused();
  await expect(showAllRounds).toHaveCount(0);
  await expect(filters).toHaveText("Filter rounds");
  await filters.click();
  await types.getByText("Ranked duels").click();
  await roundDeck.selectOption("Our solar system");
  await expect(page.getByText(/No rounds match these filters/)).toBeVisible();
  await page.getByRole("button", { name: "Clear history filters" }).click();
  await expect(roundDeck).toBeFocused();
  await expect(roundDeck).toHaveValue("");
  await expect(page.getByLabel("Unfinished only (2)")).not.toBeChecked();
  const difficultyPicker = page.getByLabel(
    "Filter recent rounds by difficulty",
  );
  await difficultyPicker.selectOption("Hard");
  await expect(page.getByLabel("Unfinished only (1)")).not.toBeChecked();
  await expect(types.getByRole("button")).toHaveText([
    "All rounds (1)",
    "Ranked duels (1)",
    "Practice (0)",
  ]);
  await expect(page.getByText("Showing 1 of 2 recent rounds")).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Untimed practice.*Resume/ }),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Clear history filters" }).click();
  await expect(difficultyPicker).toBeFocused();
  await expect(difficultyPicker).toHaveValue("");
  const clearRounds = page.getByRole("button", {
    name: "Clear history filters",
  });
  await types.getByText("Practice").click();
  await clearRounds.click();
  await expect(types.getByText("All rounds")).toBeFocused();
  const unfinishedToggle = page.getByLabel("Unfinished only (2)");
  await unfinishedToggle.check();
  await clearRounds.click();
  await expect(unfinishedToggle).toBeFocused();
  await expect(unfinishedToggle).not.toBeChecked();
  await expect(clearRounds).toBeHidden();
  await types.getByText("Practice").click();
  await expect(
    page.getByRole("button", { name: /Ranked duel.*Resume/ }),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Resume unfinished rounds (2)" })
    .click();
  await expect(types.getByText("All rounds")).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.route(
    "**/api/home",
    async (route) => {
      const response = await route.fetch();
      const home = await response.json();
      for (const round of home.matches) round.progress = 7;
      await route.fulfill({ response, json: home });
    },
    { times: 1 },
  );
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(unfinishedToggle).toHaveCount(0);
  await expect(
    page.getByRole("status", { name: "Recent accuracy" }),
  ).toBeVisible();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(unfinishedToggle).not.toBeChecked();
  await expect(filters).toHaveText("Filter rounds");
  await page.getByRole("button", { name: /Untimed practice.*Resume/ }).click();
  await expect(page.getByText("Question 3 of 7")).toBeVisible();
  await expect(page.locator(".choice").nth(1)).toHaveClass(/wrong|right/);
});

test("temporary favorites merge with saved changes from another tab", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator('#library [data-deck="Physics"]').click();
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    let attempts = 0;
    Storage.prototype.setItem = function (key, value) {
      if (key === "studyDuel.favoriteSubjects") {
        if (++attempts === 2) Storage.prototype.setItem = save;
        throw new DOMException("Storage unavailable", "QuotaExceededError");
      }
      save.call(this, key, value);
    };
  });
  await page.getByRole("button", { name: "Favorite on this browser" }).click();
  await expect(page.getByText(/Favorites are temporary/)).toBeVisible();
  const retrySave = page.getByRole("button", {
    name: "Retry saving favorites",
  });
  await retrySave.click();
  await expect(page.getByText(/Still unable to save/)).toBeVisible();
  await expect(retrySave).toBeFocused();
  const other = await page.context().newPage();
  await other.goto("/");
  await other.locator('#library [data-deck="Biology"]').click();
  await other.getByRole("button", { name: "Favorite on this browser" }).click();
  await page.getByRole("button", { name: "Deck library" }).click();
  await expect(page.locator("#library .tile small svg")).toHaveCount(2);
  await expect(
    other.getByRole("button", { name: "Favorite on this browser" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.locator('#library [data-deck="Physics"]').click();
  await expect(page.getByText(/Still unable to save/)).toBeVisible();
  await page.getByRole("button", { name: "Retry saving favorites" }).click();
  await expect(page.getByText(/Favorites are temporary/)).toHaveCount(0);
  await expect(
    page.getByText("Favorites saved on this browser."),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Favorite on this browser" }),
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Favorite on this browser" }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(page.locator("#library .tile small svg")).toHaveCount(2);
  await page.locator('#library [data-deck="Chemistry"]').click();
  await page.getByRole("button", { name: "Favorite on this browser" }).click();
  await page.reload();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.locator("#library .tile")).toHaveCount(3);
  await other.close();
});

test("mobile course filters and distinct popularity", async ({
  page,
  request,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await expect(page.getByText("Featured decks")).toBeVisible();
  const featuredTiles = page.locator(".shelf .tile.featured");
  await featuredTiles.first().press("ArrowDown");
  await expect(featuredTiles.nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(featuredTiles.last()).toBeFocused();
  await page.keyboard.press("Escape");
  const deckSearch = page.getByRole("searchbox");
  await expect(deckSearch).toBeFocused();
  await deckSearch.fill("Physics");
  await deckSearch.press("Escape");
  await expect(deckSearch).toHaveValue("");
  await expect(deckSearch).toBeFocused();
  await deckSearch.press("Escape");
  await expect(
    page.getByRole("button", { name: /Daily warm-up/ }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Math", exact: true }).click();
  await expect(page.locator("#library .tile")).toHaveCount(3);
  const tiles = page.locator("#library .tile");
  await tiles.first().press("ArrowDown");
  await expect(tiles.nth(1)).toBeFocused();
  await page.keyboard.press("End");
  await expect(tiles.last()).toBeFocused();
  await page.keyboard.press("Home");
  await expect(tiles.first()).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.getByRole("link", { name: "Browse all" }).click();
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(tiles.last()).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("ArrowDown");
  await expect(tiles.first()).toBeFocused();
  await page.keyboard.press("Escape");
  await page.keyboard.press("Enter");
  await page.keyboard.press("ArrowDown");
  await expect(tiles.nth(3)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tiles.nth(4)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(tiles.nth(1)).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await page.setViewportSize({ width: 375, height: 800 });
  await page.getByRole("button", { name: "Math", exact: true }).click();
  await page.getByRole("searchbox").fill("derivatives");
  await page.getByRole("button", { name: "Business", exact: true }).click();
  await expect(page.locator(".libraryMatches")).toContainText(
    "No matches in Business",
  );
  await page.getByRole("searchbox").press("Enter");
  await expect(
    page.getByRole("button", { name: "Show 1 match" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("derivatives");
  await expect(page.locator("#library .tile")).toHaveCount(1);
  await page.getByRole("button", { name: "Math", exact: true }).click();
  await page.getByRole("searchbox").fill("Intro to Stats 101");
  await expect(page.locator("#library .tile")).toContainText("Statistics");
  await page.getByRole("searchbox").fill("stats");
  await expect(page.locator("#library .tile")).toContainText("Statistics");
  await page.getByRole("searchbox").press("Enter");
  await expect(page.locator("#library .tile")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("searchbox")).toBeFocused();
  await expect(page.getByRole("searchbox")).toHaveValue("stats");
  await page.getByRole("searchbox").fill("calc deriv");
  await expect(page.locator("#library .tile")).toHaveCount(1);
  await page.getByRole("searchbox").fill("deriv");
  await expect(page.locator("#library .tile")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    375,
  );
  await page.locator("#library .tile").click();
  await page.getByRole("button", { name: "Deck library" }).click();
  await expect(page.getByRole("searchbox")).toHaveValue("deriv");
  await expect(
    page.getByRole("button", { name: "Math", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#library .tile")).toBeFocused();
  await expect(page.locator("#library .tile")).toBeInViewport();
  await page.locator("#library .tile").click();
  const favorite = page.getByRole("button", {
    name: "Favorite on this browser",
  });
  const otherTab = await page.context().newPage();
  await otherTab.goto("/");
  await expect(otherTab.locator("#library")).toBeVisible();
  await favorite.click();
  const duelSubject = otherTab.getByLabel("Duel subject");
  await expect(duelSubject).toHaveValue("Calculus");
  await duelSubject.selectOption("Physics");
  const calculusTiles = otherTab.locator('.tile[data-deck="Calculus"]');
  const otherSort = otherTab.getByLabel("Sort decks");
  await otherSort.selectOption("Favorites first");
  await expect(otherTab.locator("#library .tile").first()).toHaveAttribute(
    "data-deck",
    "Calculus",
  );
  await expect(otherTab.locator("#library .tile")).toHaveCount(19);
  await expect(calculusTiles).toHaveCount(2);
  for (const tile of await calculusTiles.all()) {
    await expect(tile).toHaveAccessibleDescription("Favorite on this browser");
    await expect(tile.locator("small svg")).toBeVisible();
  }
  await otherTab
    .getByRole("button", { name: "Favorites", exact: true })
    .click();
  await expect(otherTab.locator("#library .tile")).toHaveCount(1);
  await expect(favorite).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  await expect(page.locator("#library .tile")).toHaveCount(1);
  await expect(page.locator("#library .tile")).toContainText("Calculus");
  await page.locator("#library .tile").click();
  await favorite.click();
  await expect(
    otherTab.getByRole("button", { name: "All", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(calculusTiles.locator("small svg")).toHaveCount(0);
  await expect(duelSubject).toHaveValue("Physics");
  await expect(otherSort).toHaveValue("Default order");
  await expect(
    otherSort.locator("option").filter({ hasText: "Favorites first" }),
  ).toHaveCount(0);
  await otherTab.close();
  await page.getByRole("button", { name: "Deck library" }).click();
  await expect(
    page.getByRole("button", { name: "All", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  async function post(op: string, data: object) {
    const res = await request.post("/api/" + op, { data });
    expect(res.ok()).toBeTruthy();
    return res.json();
  }
  await post("auth", {
    name: "repeat_student",
    password: "example-only",
    register: true,
  });
  const inactive = await post("start", { deck: "Biology", ranked: false });
  await post("view", { id: inactive.id });
  for (let index = 0; index < 7; index++) {
    await post("answer", { id: inactive.id, index, choice: -1 });
    await post("next", { id: inactive.id, index });
  }
  const afterTimeouts = await post("home", {});
  expect(
    afterTimeouts.decks.find((d: { id: string }) => d.id === "Biology").players,
  ).toBe(0);
  const prompts = new Set<string>();
  for (let attempt = 0; attempt < 3; attempt++) {
    const { id } = await post("start", { deck: "Biology", ranked: false });
    let current = await post("view", { id });
    for (let index = 0; index < 7; index++) {
      prompts.add(current.prompt);
      await post("answer", { id, index, choice: 0 });
      current = await post("next", { id, index });
    }
  }
  expect(prompts.size).toBe(21);
  const home = await post("home", {});
  expect(
    home.decks.find((d: { id: string }) => d.id === "Biology").players,
  ).toBe(1);
  await page.reload();
  const sort = page.getByLabel("Sort decks");
  const biology = page.locator('#library .tile[data-deck="Biology"]');
  await expect(biology).toContainText("1 player total");
  await biology.click();
  await expect(page.locator(".deckBanner")).toContainText("1 player total");
  await page.getByRole("button", { name: "Deck library" }).click();
  await sort.selectOption({ label: "Most players" });
  const firstDeck = page.locator("#library .tile").first();
  await expect(firstDeck).toContainText(/player/);
  await sort.selectOption({ label: "Subject A–Z" });
  await page.getByRole("button", { name: "Math", exact: true }).click();
  await expect(firstDeck).toContainText("Calculus");
  await firstDeck.click();
  await page.getByRole("button", { name: "Deck library" }).click();
  await expect(sort).toHaveValue("Subject A–Z");
  await expect(firstDeck).toBeFocused();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});

test("live knockout joins by link, synchronizes and restores locked answers", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.locator("#library").getByText("Our solar system").click();
  await page.getByText("Live Knockout").click();
  test.setTimeout(65000);
  await register(page, "knighthost");
  async function participants() {
    const response = await page.request.post("/api/home", { data: {} });
    return (await response.json()).decks.find(
      (deck: { title: string }) => deck.title === "Our solar system",
    ).players;
  }
  const libraryTab = await page.context().newPage();
  await libraryTab.goto("/");
  const deckSearch = libraryTab.getByRole("searchbox", {
    name: "Search decks",
  });
  await deckSearch.fill("derivatives");
  await expect(libraryTab.locator(".resumeKnockout")).toHaveCount(0);
  const before = await participants();
  await expect(page.locator(".liveMode.create")).toHaveAccessibleDescription(
    /Mixed.*timeouts.*Competitive.*affects Elo/,
  );
  await page.getByText("Live Knockout", { exact: false }).first().click();
  await expect(page.getByText("Start knockout")).toBeDisabled();
  const guest = await browser.newPage({
    viewport: { width: 375, height: 800 },
  });
  const lobbyUrl = page.url();
  await libraryTab.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(libraryTab.locator(".resumeKnockout")).toHaveAttribute(
    "href",
    "/" + new URL(lobbyUrl).search,
  );
  await expect(deckSearch).toHaveValue("derivatives");
  await libraryTab.close();
  await page.evaluate(() => {
    history.replaceState(null, "", location.href + "&source=demo#extra");
    Object.defineProperty(navigator, "clipboard", { value: undefined });
  });
  const copyLocal = page.getByRole("button", { name: "Copy invite link" });
  await expect(copyLocal).toHaveAccessibleDescription(
    /another browser on this PC/,
  );
  await copyLocal.click();
  const localLink = page.getByLabel("Local lobby link");
  await expect(localLink).toBeFocused();
  await expect(localLink).toHaveValue(lobbyUrl);
  await expect(localLink).toHaveJSProperty("selectionEnd", lobbyUrl.length);
  await guest.goto(await localLink.inputValue());
  await register(guest, "knightguest");
  const joinKnockout = guest.getByText("Join knockout");
  await expect(joinKnockout).toBeVisible();
  const recoveryActions: string[] = [];
  guest.on("request", (req) => {
    if (req.url().endsWith("/api/arena"))
      recoveryActions.push(req.postDataJSON().action);
  });
  const restoredView = guest.waitForResponse("**/api/arena", { timeout: 4000 });
  await guest.evaluate(() => {
    window.dispatchEvent(
      new PageTransitionEvent("pageshow", { persisted: true }),
    );
  });
  await restoredView;
  expect(recoveryActions).toEqual(["view"]);
  await joinKnockout.click();
  await guest.getByText("Ready to play").click();
  expect(await participants()).toBe(before);
  await page.getByText("Start knockout").click();
  await expect(guest.locator(".choice")).toHaveCount(4);
  expect(await guest.locator(".knock h3").first().innerText()).toEqual(
    await page.locator(".knock h3").first().innerText(),
  );
  expect(
    await guest.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  await expect(guest.locator(".knockQuestion")).toBeFocused();
  await expect(guest.getByText(/Your live rank/)).toHaveCount(0);
  await guest.getByText("Return home", { exact: true }).click();
  await expect(
    guest.getByRole("link", { name: "Return home anyway" }),
  ).toHaveAccessibleDescription(
    /clock keeps running.*still counts toward your Elo/,
  );
  await guest.getByRole("button", { name: "Stay in game" }).click();
  await expect(guest.locator(".knockQuestion")).toBeFocused();
  await guest.keyboard.press("Shift+B");
  await expect(guest.locator(".choice").first()).toBeEnabled();
  let attempts = 0;
  await guest.route("**/api/arena", async (route) => {
    if (route.request().postDataJSON()?.action !== "answer")
      return route.continue();
    if (++attempts === 2) await route.fetch();
    await route.abort();
  });
  await guest.keyboard.press("1");
  await expect(guest.locator(".reconnectState")).toContainText(
    "Tried A · Awaiting confirmation",
  );
  await expect(
    guest.getByText(/Answer not confirmed. You tried A/),
  ).toBeVisible();
  const previousAttempt = guest.locator('.choice[data-unconfirmed="true"]');
  await expect(previousAttempt).toHaveAccessibleDescription(
    "Previous attempt unconfirmed",
  );
  await expect(previousAttempt).toHaveAttribute("aria-pressed", "false");
  await expect(previousAttempt.locator("b")).toHaveText("A");
  await expect(guest.locator(".knockQuestion")).toBeFocused();
  expect(attempts).toBe(1);
  await guest.keyboard.press("1");
  await expect(guest.getByText("Answer locked · A")).toBeVisible();
  await expect(guest.getByText(/Answer not confirmed/)).toHaveCount(0);
  await expect(previousAttempt).toHaveCount(0);
  expect(attempts).toBe(2);
  await guest.unroute("**/api/arena");
  await guest.route(
    "**/api/arena",
    (route) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"phase":',
      }),
    { times: 1 },
  );
  await guest.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(guest.getByText(/Reconnecting/)).toBeVisible();
  await expect(guest.getByText("Answer locked · A")).toBeVisible();
  await expect(guest.locator(".choice").first()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(guest.getByText("Answer locked · A")).toBeVisible();
  await expect(guest.locator("#liveKeys")).toHaveCount(0);
  await guest.goto("/");
  await expect(guest.locator(".resumeKnockout")).toContainText(
    "Mixed · Competitive · Elo at stake · In progress",
  );
  await guest.getByRole("link", { name: /Resume Knockout/ }).click();
  await expect(guest.locator(".choice").first()).toBeDisabled();
  await expect(guest.getByText("Answer locked · A")).toBeVisible();
  await page.locator(".choice").first().press("d");
  await expect(page.locator(".choice").last()).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(guest.locator("[data-correct=true]")).toHaveCount(1);
  await expect(guest.locator(".liveStrip").last()).toContainText("Next in");
  let reviewPolls = 0;
  let trackingReview = true;
  guest.on("request", (req) => {
    if (
      trackingReview &&
      req.url().endsWith("/api/arena") &&
      req.postDataJSON()?.action === "view"
    )
      reviewPolls++;
  });
  await expect(guest.locator(".knockoutUpdate")).toContainText(
    "2 of 2 still in",
  );
  await expect(guest.locator(".knockoutUpdate")).toContainText(
    /Q1 . [01] of 2 correct/,
  );
  const letter = await guest.locator("[data-correct=true] b").innerText();
  for (const [player, choice] of [
    [guest, "A"],
    [page, "D"],
  ] as const) {
    const place =
      letter === choice
        ? "#1"
        : ["A", "D"].includes(letter)
          ? "#2"
          : "Tied for #1";
    await expect(player.locator(".knockoutUpdate")).toContainText(
      "Your live rank · " + place + " of 2",
    );
    await expect(
      player.locator(".liveRow[data-self=true] .livePlace"),
    ).toHaveText(place.startsWith("#") ? "Rank " + place : place);
    await expect(player.locator(".liveRow .livePlace")).toHaveCount(2);
  }
  const solution = await guest
    .locator("[data-correct=true] .choiceText")
    .innerText();
  await expect(guest.locator(".liveFeedback")).toContainText(
    answerText(await guest.locator("#livePrompt").innerText(), solution),
  );
  await expect(guest.locator(".liveFeedback")).toContainText(
    /Correct!|You chose A/,
  );
  await expect(guest.locator(".liveFeedback")).toBeInViewport();
  for (const player of [page, guest]) {
    const correct = await player
      .locator('.choice[aria-pressed="true"][data-correct="true"]')
      .count();
    if (!correct) {
      const chosen = await player
        .locator('[data-wrong="true"] .choiceText')
        .innerText();
      await expect(player.locator(".liveFeedback")).toContainText(
        "You chose " + (player === guest ? "A" : "D") + " · " + chosen,
      );
    }
    await expect(player.locator(".roundImpact")).toHaveText(
      correct ? "+1 point" : "Life lost · 2 lives left",
    );
  }
  await expect(guest.locator(".choice[aria-keyshortcuts]")).toHaveCount(0);
  await expect(guest.locator(".choice:enabled")).toHaveCount(4, {
    timeout: 8000,
  });
  trackingReview = false;
  expect(reviewPolls).toBeLessThanOrEqual(2);
  let lastLifeSeen = false;
  let eliminationSeen = false;
  for (let i = 1; i <= 7; i++) {
    await expect(
      page.locator(".liveResult, .knock .choice:enabled").first(),
    ).toBeVisible({ timeout: 8000 });
    if (await page.locator(".liveResult").count()) break;
    await expect(guest.locator(".choice").first()).toBeEnabled();
    for (const participant of [page, guest]) {
      const lastLife = (
        await participant.locator(".liveStrip").last().innerText()
      ).includes("1 life");
      if (lastLife) lastLifeSeen = true;
      await expect(
        participant.locator(".knockQuestion"),
      ).toHaveAccessibleDescription(
        lastLife ? /Last life.*timeout knocks you out/ : /[23] lives left/,
      );
    }
    await Promise.all([
      page.locator(".choice").first().click(),
      guest.locator(".choice").last().click(),
    ]);
    await expect(page.locator("[data-correct=true]")).toHaveCount(1);
    if (
      (await page.locator(".knockoutUpdate").innerText()).includes("Out on Q")
    )
      eliminationSeen = true;
  }
  expect(lastLifeSeen).toBe(true);
  expect(eliminationSeen).toBe(true);
  await expect(guest.locator(".liveResult")).toContainText("Elo");
  await expect(guest.locator(".standingRules")).toContainText(
    "Correct answers break ties",
  );
  await expect(guest.locator(".finishState")).toHaveCount(2);
  const survivors = await guest
    .locator(".finishState")
    .filter({ hasNotText: "Out on Q" })
    .count();
  await expect(guest.locator(".standingRules strong")).toContainText(
    survivors ? "One player remained" : "No players survived",
  );
  await expect(guest.locator(".finishState").last()).toContainText(
    /Out on Q[3-7]/,
  );
  const focusLink = guest.getByRole("button", {
    name: /Lowest group accuracy/,
  });
  await focusLink.click();
  await expect(guest.locator("#recapDetail")).toContainText(
    /Group . [01] of 2 correct/,
  );
  await expect(guest.locator(".roundRecap ol button:focus")).toHaveCount(1);
  const resultFile = guest.waitForEvent("download");
  await guest.getByRole("button", { name: "Download result card" }).click();
  const png = await resultFile;
  expect(png.suggestedFilename()).toBe("study-duel.png");
  expect(await png.failure()).toBeNull();
  await guest.locator(".ratingBreakdown summary").click();
  await expect(guest.locator(".ratingBreakdown")).toContainText(
    /Win streak after this game · [01]/,
  );
  await expect(guest.locator(".relativeFinish")).toContainText(
    /1 ahead · 0 tied with you · 0 behind|0 ahead · 1 tied with you · 0 behind|0 ahead · 0 tied with you · 1 behind/,
  );
  await guest.getByText(/Review answers/).click();
  await expect(guest.locator(".answer-review").first()).toBeVisible();
  await expect(guest.locator(".answer-review").first()).toContainText(
    /Group . [01] of 2 correct/,
  );
  const response = await guest.request.post("/api/ratings", { data: {} });
  expect((await response.json()).history).toMatchObject([
    { entrants: 2, place: expect.any(Number) },
  ]);
  expect(await participants()).toBe(before + 2);
  const resultURL = guest.url();
  await guest.goto("/");
  await guest.getByRole("button", { name: /Rating history/ }).click();
  await expect(guest.locator(".rankEntry")).toContainText(
    /(Mixed|Easy|Medium|Hard) · Opponent average · 1000 Elo/,
  );
  await guest.getByRole("link", { name: "Review Knockout" }).click();
  await expect(guest).toHaveURL(resultURL);
  const answers = await guest.request.post("/api/arena", {
    data: { action: "view", code: new URL(resultURL).searchParams.get("room") },
  });
  const review = (await answers.json()).review as {
    prompt: string;
    why: string;
    choices: string[];
    answer: string;
    correct: boolean;
  }[];
  const missed = review.filter((item) => !item.correct);
  await expect(guest.locator(".roundRecap li")).toHaveCount(review.length);
  await expect(
    guest.locator('.roundRecap li[data-result="Correct"]'),
  ).toHaveCount(review.length - missed.length);
  const quickReview = guest.getByRole("button", { name: /Review question 1/ });
  await quickReview.click();
  await expect(guest.locator("#recapDetail")).toContainText(review[0].prompt);
  await expect(guest.locator("#recapDetail")).toContainText(
    answerText(review[0].prompt, review[0].answer),
  );
  await expect(guest.locator("#recapDetail")).toContainText(review[0].why);
  await guest.getByText("Add to study selection").click();
  await expect(quickReview).toHaveAccessibleDescription("Selected for study");
  await expect(quickReview.locator(".studyBookmark")).toBeVisible();
  await guest.getByText("Study selected flashcards (1)").click();
  await expect(guest.locator(".roundRecap")).toHaveCount(0);
  await expect(guest.locator(".flashStudy h3")).toHaveText(review[0].prompt);
  await guest.getByText("Back to results").click();
  await expect(quickReview).toHaveAttribute("aria-expanded", "false");
  await quickReview.click();
  await guest.getByText("Remove from study selection").click();
  await quickReview.press("Enter");
  await expect(quickReview).toHaveAttribute("aria-expanded", "false");
  await expect(quickReview.locator(".studyBookmark")).toHaveCount(0);
  if (missed.length) {
    await guest.getByText("Review answers (" + review.length + ")").click();
    await guest.getByText("Add all missed questions to selection").click();
    await expect(guest.locator(".studyBookmark")).toHaveCount(missed.length);
    await guest.getByText("Clear selection").click();
    await guest.getByText("Review answers (" + review.length + ")").click();
    await expect(guest.locator(".studyBookmark")).toHaveCount(0);
  }
  const batch = missed.length ? missed : review;
  await guest.locator(".retryStart").click();
  const panel = guest.locator(".retryPanel");
  const options = panel.locator(".choice");
  const order = await options.allTextContents();
  expect(order).not.toEqual(batch[0].choices);
  expect([...order].sort()).toEqual([...batch[0].choices].sort());
  await expect(options.first()).toHaveAccessibleDescription("Press A or 1");
  const wrongIndex = order[0] === batch[0].answer ? 1 : 0;
  await guest.keyboard.press(String(wrongIndex + 1));
  await expect(panel.locator(".choice[aria-keyshortcuts]")).toHaveCount(0);
  await expect(options.nth(wrongIndex)).toHaveAccessibleDescription(
    "Your answer was incorrect",
  );
  await expect(panel.getByRole("status")).toContainText(
    "You chose " + "AB"[wrongIndex] + " · " + order[wrongIndex],
  );
  await expect(panel.locator('[data-wrong="true"]')).toHaveCount(1);
  await expect(panel.locator('[data-correct="true"]')).toHaveText(
    batch[0].answer,
  );
  await expect(panel.locator(".primary")).toBeFocused();
  await expect(guest.locator(".retryPanel .choice").last()).toBeDisabled();
  await expect(guest.locator(".retryPanel [role=status]")).toContainText(
    "Correct",
  );
  for (const item of batch.slice(1)) {
    await panel.getByText("Next practice question").click();
    await panel.getByRole("button", { name: item.answer, exact: true }).click();
  }
  await panel.getByText("Finish practice").click();
  await panel.getByText("Retry remaining (1)").click();
  expect(await options.allTextContents()).not.toEqual(order);
  await panel
    .getByRole("button", { name: batch[0].answer, exact: true })
    .click();
  await panel.getByText("Finish practice").click();
  await expect(panel).toContainText("All questions answered correctly");
  await guest.getByText("Back to results").click();
  await expect(guest.locator(".retryStart")).toBeFocused();
  const afterPractice = await guest.request.post("/api/ratings", { data: {} });
  expect((await afterPractice.json()).history).toEqual(
    (await response.json()).history,
  );
  await expect(guest.locator(".liveResult")).toContainText("Elo");
  await guest.getByText(/Review answers/).click();
  await expect(guest.locator(".answer-review").first()).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Host rematch" }),
  ).toHaveAccessibleDescription(
    /Elo at stake.*Our solar system.*Mixed.*Knockout/,
  );
  await page.getByRole("button", { name: "Host rematch" }).click();
  await expect(page.getByText("Start knockout")).toBeDisabled();
  // Simulate losing the reply after the server accepts the guest.
  await guest.route("**/api/arena", async (route) => {
    if (route.request().postDataJSON()?.action !== "rematch")
      return route.continue();
    await route.fetch();
    await route.abort();
  });
  await guest.getByRole("button", { name: "Join rematch" }).click();
  await expect(guest.getByRole("alert")).toContainText("confirm the rematch");
  await expect(guest.locator(".answer-review").first()).toBeVisible();
  await expect(guest.locator(".liveResult")).toContainText("Elo");
  await guest.unroute("**/api/arena");
  await expect(
    guest.getByRole("button", { name: "Retry rematch" }),
  ).toBeEnabled();
  const resumeLive = guest.getByRole("link", {
    name: "Resume current live game",
  });
  await expect(resumeLive).toHaveAttribute(
    "href",
    "/" + new URL(page.url()).search,
  );
  await expect(guest.getByRole("alert")).toContainText("Resume it below");
  // A second tab may already have joined a different room.
  await guest.route(
    "**/api/arena",
    (route) =>
      route.fulfill({
        status: 400,
        json: { error: "Finish or leave your other live room first." },
      }),
    { times: 1 },
  );
  await guest.getByRole("button", { name: "Retry rematch" }).click();
  await expect(guest.getByRole("alert")).toContainText(
    /other live room.*Resume it below/,
  );
  await expect(resumeLive).toHaveAttribute(
    "href",
    "/" + new URL(page.url()).search,
  );
  await resumeLive.click();
  await guest.getByText("Ready to play").click();
  await expect(page.getByText("Start knockout")).toBeEnabled();
  expect(guest.url()).toEqual(page.url());
  expect(guest.url()).not.toEqual(resultURL);
  const leaveHost = page.getByRole("button", { name: "Leave lobby" });
  await expect(leaveHost).toHaveAccessibleDescription(
    /knightguest becomes the host/,
  );
  let exits = 0;
  await page.route("**/api/arena", async (route) => {
    if (route.request().postDataJSON()?.action !== "leave")
      return route.continue();
    if (++exits === 2) await route.fetch();
    await route.abort();
  });
  await leaveHost.click();
  await expect(page.getByRole("alert")).toContainText("still in this lobby");
  expect(exits).toBe(1);
  await leaveHost.click();
  await expect(page.locator("#library")).toBeVisible();
  expect(exits).toBe(2);
  await expect(guest.getByRole("alert")).toContainText("now the host");
  await expect(guest.getByRole("alert")).toContainText(
    "pending friend invites were cleared",
  );
  await guest.getByRole("button", { name: "Go to invitations" }).click();
  await expect(
    guest.getByRole("heading", { name: "Invite players" }),
  ).toBeFocused();
  await expect(guest.getByText("Start knockout")).toBeDisabled();
  let lastExits = 0;
  await guest.route("**/api/arena", async (route) => {
    if (route.request().postDataJSON()?.action !== "leave")
      return route.continue();
    lastExits++;
    await route.fetch();
    await route.abort();
  });
  await guest.getByText("Leave lobby").click();
  await expect(guest.locator("#library")).toBeVisible();
  expect(lastExits).toBe(1);
  await guest.close();
});

test("phone game code, join link and reconnect are isolated from desktop APIs", async ({
  page,
  browser,
}) => {
  await page.goto("/");
  await page.locator("#library").getByText("Our solar system").click();
  await page.getByText("Live Knockout").click();
  await register(page, "phonehost");
  await page.getByText("Live Knockout", { exact: false }).first().click();
  let activations = 0;
  await page.route("**/api/enablePhones", async (route) => {
    if (route.request().postDataJSON().lookupOnly) return route.continue();
    activations++;
    await route.fetch();
    await route.abort();
  });
  await page.getByText("Enable phone joining").click();
  await expect(page.getByText("Invitation recovered.")).toBeVisible();
  expect(activations).toBe(1);
  await page.unroute("**/api/enablePhones");
  await expect(page.locator(".phoneInvite output")).toHaveText(/^\d{6}$/);
  const pin = await page.locator(".phoneInvite output").innerText();
  let failLookup = true;
  await page.route("**/api/enablePhones", (route) => {
    const body = route.request().postDataJSON();
    if (!body.lookupOnly) activations++;
    if (body.lookupOnly && !body.online && failLookup) return route.abort();
    return route.continue();
  });
  await page.reload();
  const retryCheck = page.getByRole("button", {
    name: "Retry phone invitation check",
  });
  await expect(retryCheck).toBeVisible();
  await expect(page.getByText("Enable phone joining")).toHaveCount(0);
  failLookup = false;
  await retryCheck.click();
  await expect(page.locator(".phoneInvite output")).toHaveText(pin);
  expect(activations).toBe(1);
  await page.unroute("**/api/enablePhones");
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await page.getByText("Copy join address").click();
  const fallback = page.getByLabel("Invitation text");
  await expect(fallback).toHaveValue("http://127.0.0.1:5300/join");
  await page.getByRole("button", { name: "Copy game code" }).click();
  await expect(fallback).toHaveValue(pin);
  await expect(fallback).toHaveJSProperty("selectionEnd", 6);
  await page.getByText("Copy address and code").click();
  await expect(fallback).toBeFocused();
  const invitation = await fallback.inputValue();
  expect(invitation).toContain("Game code: " + pin);
  expect(invitation).toContain("Join on the same Wi-Fi");
  expect(invitation).toContain("Elo at stake");
  await expect(fallback).toHaveJSProperty("selectionEnd", invitation.length);
  await page.getByText("Show large code").click();
  const dialog = page.getByRole("dialog", { name: "Join Study Duel" });
  await expect(dialog).toContainText(pin);
  await expect(dialog).toContainText("Competitive Knockout");
  const projectedStart = dialog.getByRole("button", { name: "Start knockout" });
  await expect(projectedStart).toBeDisabled();
  await expect(dialog.getByRole("status")).toContainText("1 / 16 joined");
  const url = "http://127.0.0.1:5300/join";
  const phoneContext = await browser.newContext({
    viewport: { width: 360, height: 740 },
  });
  const phone = await phoneContext.newPage();
  await phone.goto(url + "?pin=123456&pin=654321");
  await expect(phone.getByRole("alert")).toContainText("different game codes");
  await expect(phone.getByLabel("Game code")).toHaveValue("");
  let profileReads = 0;
  await phone.route("**/api/phone", (route) => {
    if (
      route.request().postDataJSON().action === "profile" &&
      ++profileReads === 1
    )
      return route.fulfill({ status: 429, json: { error: "Slow down" } });
    return route.continue();
  });
  await phone.goto(url);
  await expect(phone.getByRole("alert")).toContainText("Try again in a minute");
  await phone.getByLabel("Game code").fill("001234");
  await phone.getByLabel("Game code").press("Enter");
  await expect(phone.getByText("Retry profile")).toBeFocused();
  expect(profileReads).toBe(1);
  await phone.getByLabel("Game code").fill("001");
  await phone.evaluate(() => window.dispatchEvent(new Event("online")));
  await phone.getByText("Retry profile").click();
  await expect(phone.getByLabel("Nickname")).toBeVisible();
  await expect(phone.getByLabel("Game code")).toBeFocused();
  expect(profileReads).toBe(2);
  await expect(phone.getByLabel("Game code")).toHaveValue("001");
  await phone.unroute("**/api/phone");
  expect(
    (
      await phone.request.post("http://127.0.0.1:5300/api/home", { data: {} })
    ).status(),
  ).toBe(404);
  const input = phone.getByLabel("Game code");
  await expect(input).toHaveAccessibleDescription("3 digits left");
  await input.press("Escape");
  await expect(input).toHaveValue("");
  await expect(input).toBeFocused();
  await input.fill("00123");
  await expect(input).toHaveAccessibleDescription("1 digit left");
  await input.fill(pin);
  await input.press("Enter");
  await expect(phone.getByLabel("Nickname")).toBeFocused();
  await expect(phone.locator("#codeProgress")).toBeEmpty();
  async function pasteCode(value: string) {
    await input.evaluate((el, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      );
    }, value);
  }
  await pasteCode(url);
  await expect(input).toHaveValue("");
  await expect(phone.getByRole("alert")).toContainText("six-digit");
  await input.focus();
  await pasteCode("００１");
  await expect(input).toHaveAccessibleDescription("3 digits left");
  await pasteCode("٢٣٤");
  await expect(input).toHaveValue("001234");
  await input.evaluate((el: HTMLInputElement) => el.setSelectionRange(2, 4));
  await pasteCode("98");
  await expect(input).toHaveValue("009834");
  await expect(input).toHaveJSProperty("selectionStart", 4);
  await expect(input).toHaveJSProperty("selectionEnd", 4);
  await input.press("Backspace");
  await expect(input).toHaveValue("00934");
  await pasteCode("８");
  await expect(input).toHaveValue("009834");
  await input.fill("1234567");
  await expect(input).toHaveValue("");
  await pasteCode("Friend code: A12345B678");
  await expect(phone.getByRole("alert")).toContainText("friend code");
  await pasteCode("Study Duel class code: １２３４５６‑ABCDEF");
  await expect(input).toHaveValue("");
  await expect(input).toHaveAccessibleDescription(/class code/);
  await pasteCode(url + "?pin=123456 Game code: 654321");
  await expect(input).toHaveValue("");
  await expect(phone.getByRole("alert")).toContainText("different game codes");
  await expect(input).toHaveAccessibleDescription(/different game codes/);
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await pasteCode("Game code: ٠٠١‑٢٣٤");
  await expect(input).not.toHaveAttribute("aria-invalid", "true");
  await expect(input).toHaveValue("001234");
  await pasteCode("Game code: 001-234");
  await expect(input).toHaveValue("001234");
  await pasteCode(pin.slice(0, 3) + "-" + pin.slice(3));
  await expect(input).toHaveValue(pin);
  await pasteCode(url + "?pin=001%20234&pin=999999");
  await expect(input).toHaveValue("");
  await pasteCode(url + "?pin=" + pin.slice(0, 3) + "%20" + pin.slice(3));
  await expect(input).toHaveValue(pin);
  await pasteCode(url + "?pin=" + pin);
  await expect(input).toHaveValue(pin);
  const randomName = phone.getByRole("button", { name: "Random nickname" });
  await randomName.click();
  const generated = await phone.getByLabel("Nickname").inputValue();
  expect(generated).toMatch(/^[A-Za-z]{3,6}\d{4}$/);
  await phone.keyboard.type("MyName");
  await expect(phone.getByLabel("Nickname")).toHaveValue("MyName");
  await phone.getByLabel("Nickname").fill(generated);
  await randomName.click();
  await expect(phone.getByLabel("Nickname")).not.toHaveValue(generated);
  await expect(phone.getByLabel("Nickname")).toBeFocused();
  await expect(input).toHaveValue(pin);
  await phone.getByLabel("Nickname").fill("!");
  await expect(phone.getByLabel("Nickname")).toHaveJSProperty(
    "willValidate",
    true,
  );
  expect(
    await phone
      .getByLabel("Nickname")
      .evaluate((el) => (el as HTMLInputElement).checkValidity()),
  ).toBe(false);
  const nickname = phone.getByLabel("Nickname");
  await expect(nickname).toHaveAccessibleDescription(/Remove spaces/);
  await nickname.fill("  Sky Blue! ");
  await nickname.press("Enter");
  await expect(
    phone.getByRole("button", { name: "Use Sky_Blue", exact: true }),
  ).toBeFocused();
  await expect(nickname).toHaveValue("  Sky Blue! ");
  await phone.keyboard.press("Enter");
  await expect(nickname).toHaveValue("Sky_Blue");
  await expect(nickname).toHaveAttribute("enterkeyhint", "go");
  await expect(nickname).toBeFocused();
  await expect(nickname).toHaveAttribute("aria-invalid", "false");
  await nickname.fill("LongNickname123");
  await expect(nickname).toHaveValue("LongNickname123");
  await expect(
    phone.getByRole("button", { name: "Use LongNickname12", exact: true }),
  ).toBeVisible();
  await expect(nickname).toHaveAccessibleDescription(
    /Remove 1 more character /,
  );
  await expect(nickname).toHaveAttribute("aria-invalid", "true");
  await nickname.fill("S");
  await expect(nickname).toHaveAccessibleDescription(/Add at least one/);
  await phone.getByLabel("Game code").fill("000000");
  await nickname.fill("Sky");
  await expect(nickname).toHaveAttribute("aria-invalid", "false");
  await phone.getByText("Join game").click();
  await expect(phone.getByRole("alert")).toContainText("Check");
  const earlierVisit = await phone.context().newPage();
  await earlierVisit.goto(url);
  await expect(earlierVisit.getByLabel("Nickname")).toBeVisible();
  await earlierVisit.getByLabel("Game code").fill("001");
  await phone.getByLabel("Game code").fill(pin);
  let joinAttempts = 0;
  await phone.route("**/api/phone", async (route) => {
    const { action } = route.request().postDataJSON();
    if (action === "enter") {
      joinAttempts++;
      const response = await route.fetch();
      return route.fulfill({ response, status: 504, json: {} });
    }
    if (action === "resume") return route.abort();
    return route.continue();
  });
  await nickname.evaluate((input) => {
    const form = (input as HTMLInputElement).form!;
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(
    phone.getByRole("button", { name: "Resume game" }),
  ).toBeEnabled();
  await expect(
    phone.getByText("Game server temporarily unavailable."),
  ).toHaveCount(0);
  expect(joinAttempts).toBe(1);
  await phone.unroute("**/api/phone");
  await phone.getByRole("button", { name: "Resume game" }).click();
  await phone.getByText("Ready to play").click();
  await earlierVisit.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(earlierVisit.getByText(/Playing as Sky/)).toBeVisible();
  await expect(earlierVisit.getByLabel("Nickname")).toHaveCount(0);
  await expect(earlierVisit.getByLabel("Game code")).toHaveValue("001");
  await expect(earlierVisit.locator(".resumeKnockout")).toHaveAttribute(
    "href",
    "/join?pin=" + pin,
  );
  await earlierVisit.close();
  await expect(phone.getByText("Ready · Cancel")).toBeVisible();
  await expect(dialog.getByRole("status")).toContainText(
    "2 / 16 joined · Everyone ready",
  );
  const readySegments = dialog.locator('.projectReadiness [data-ready="true"]');
  await expect(readySegments).toHaveCount(2);
  const projectedPlayers = dialog.getByRole("list", { name: "Lobby players" });
  await expect(projectedPlayers).toHaveCount(0);
  await dialog.getByText("Hide join details").click();
  await expect(dialog.getByRole("img")).toHaveCount(0);
  await expect(dialog).not.toContainText(pin);
  await expect(dialog).not.toContainText(url);
  await expect(dialog.getByRole("status")).toContainText("Everyone ready");
  await expect(dialog.getByRole("status")).not.toContainText("Ready to play");
  await expect(dialog.getByRole("timer")).toHaveText(/Lobby closes in \d+ min/);
  await dialog.getByText("Show player names").click();
  await expect(projectedPlayers.getByRole("listitem")).toHaveCount(2);
  await expect(projectedPlayers.getByRole("listitem").last()).toContainText(
    /Sky#.*Ready/,
  );
  await dialog.getByText("Waiting only (0)").click();
  await expect(projectedPlayers.getByRole("listitem")).toHaveCount(0);
  await expect(
    dialog.getByText("No players waiting to confirm."),
  ).toBeVisible();
  const cancellation: string[] = [];
  await phone.route("**/api/phone", async (route) => {
    const { action } = route.request().postDataJSON();
    if (action === "unready" || (action === "view" && cancellation.length))
      cancellation.push(action);
    if (action === "unready" && cancellation.length === 1) return route.abort();
    return route.continue();
  });
  await phone.getByText("Ready · Cancel").click();
  await expect(phone.getByText("Ready to play")).toBeVisible();
  expect(cancellation.slice(0, 2)).toEqual(["unready", "unready"]);
  await phone.unroute("**/api/phone");
  await expect(projectedPlayers.getByRole("listitem")).toHaveCount(1);
  await expect(readySegments).toHaveCount(1);
  await expect(dialog.getByRole("status")).toContainText("1 ready · 1 waiting");
  await expect(dialog.getByRole("status")).toContainText("Tap “Ready to play”");
  await expect(
    dialog.getByRole("button", { name: /^Start / }),
  ).toHaveAccessibleDescription(/Ready to play/);
  await expect(projectedPlayers.getByRole("listitem")).toContainText(
    /Sky#.*Waiting/,
  );
  await dialog.getByText("Show all players").click();
  await expect(projectedPlayers.getByRole("listitem")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await page.getByRole("button", { name: /^Remove Sky#/ }).click();
  await page.getByRole("button", { name: "Confirm removal" }).click();
  await expect(phone.getByRole("alert")).toContainText(
    "no longer in this lobby",
  );
  await phone.getByRole("button", { name: "Join knockout" }).click();
  await expect(phone.getByRole("alert")).toHaveCount(0);
  await phone.getByText("Ready to play").click();
  await expect(phone.getByText("Ready · Cancel")).toBeVisible();
  await expect(phone.locator(".liveRow[data-self=true]")).toContainText("Sky#");
  // Simulate a phone locking while a lobby is open.
  await phone.evaluate(() => {
    Object.defineProperty(document, "hidden", {
      configurable: true,
      value: true,
    });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  let polls = 0;
  phone.on("request", (req) => {
    if (
      req.url().endsWith("/api/phone") &&
      req.postDataJSON()?.action === "view"
    )
      polls++;
  });
  await phone.waitForTimeout(1200);
  expect(polls).toBe(0);
  await phone.evaluate(() => {
    Reflect.deleteProperty(document, "hidden");
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await expect.poll(() => polls).toBeGreaterThan(0);
  const readyOffset = () =>
    phone
      .locator(".launch")
      .evaluate((el) => el.getBoundingClientRect().top + window.scrollY);
  const beforeJoin = await readyOffset();
  const second = await browser.newPage();
  const directLink = invitation
    .split("\n")
    .find((line) => line.startsWith(url));
  expect(directLink).toBe(url + "?pin=" + pin);
  await second.goto(directLink!);
  await expect(second.getByLabel("Game code")).toHaveValue(pin);
  await second.getByLabel("Nickname").fill("Alex");
  await second.getByText("Join game").click();
  const launchGame = page.getByRole("button", {
    name: "Start knockout",
    exact: true,
  });
  await expect(launchGame).toHaveAccessibleDescription(
    /2 of 3 ready.*Waiting for Alex#.*to confirm/,
  );
  await expect(launchGame).toBeDisabled();
  await expect(phone.locator("#waitingPlayers")).toHaveCount(0);
  await second.getByText("Ready to play").click();
  await expect(launchGame).toHaveAccessibleDescription("Everyone is ready");
  await expect(page.locator("#waitingPlayers")).toHaveCount(0);
  await expect(phone.locator(".liveRow")).toHaveCount(3);
  await expect(phone.locator(".readyLine")).toContainText("Everyone is ready");
  expect(await readyOffset()).toBeCloseTo(beforeJoin, 0);
  await page.getByText("Show large code").click();
  await expect(projectedStart).toBeEnabled();
  await expect(dialog.getByRole("img")).toBeVisible();
  await expect(dialog).toContainText(pin);
  await expect(projectedPlayers).toHaveCount(0);
  await projectedStart.click();
  await expect(dialog).toBeHidden();
  const lastPrompt = await phone.locator("#livePrompt").innerText();
  const lockedText = await phone.locator(".choiceText").first().innerText();
  await phone.locator(".choice").first().click();
  await expect(phone.getByText(/Answer locked/)).toBeVisible();
  await expect(phone.locator(".answerProgress")).toContainText(
    "1 of 3 answered",
  );
  let gatewayFailure = true;
  await phone.route("**/api/phone", (route) => {
    if (gatewayFailure && route.request().postDataJSON()?.action === "view") {
      gatewayFailure = false;
      return route.fulfill({
        status: 408,
        json: { error: "Request timed out" },
      });
    }
    return route.continue();
  });
  await expect(phone.getByText(/Reconnecting/)).toBeVisible();
  await expect(phone.getByText(/Answer locked/)).toBeVisible();
  await phone.unroute("**/api/phone");
  await phone.context().setOffline(true);
  await expect(phone.getByText(/Reconnecting/)).toBeVisible();
  await expect(phone.locator(".choice")).toHaveCount(0);
  const lastUpdate = phone.locator(".reconnectState");
  await expect(lastUpdate).toContainText("Question 1 of 7");
  await expect(lastUpdate).toContainText(lastPrompt);
  await expect(lastUpdate).toContainText(lockedText);
  await expect(lastUpdate).not.toContainText("Correct answer");
  await expect(lastUpdate).toContainText("Answer confirmed · A");
  await expect(lastUpdate).toContainText("0 correct · 3 lives");
  await expect(lastUpdate.getByRole("timer")).toContainText(
    /Estimated answer time left/,
  );
  await phone.context().setOffline(false);
  await expect(lastUpdate).toHaveCount(0);
  await expect(phone.getByText(/Answer locked/)).toBeVisible();
  await phone.route("**/api/phone", (route) =>
    route.request().postDataJSON()?.action === "profile"
      ? route.abort()
      : route.continue(),
  );
  await phone.goto(url);
  await phone.getByLabel("Game code").fill(pin);
  await expect(phone.getByText("Retry profile")).toBeVisible();
  await expect(phone.getByLabel("Nickname")).toHaveCount(0);
  await phone.unroute("**/api/phone");
  await expect(phone.getByRole("alert")).toContainText(
    "Retrying automatically",
  );
  await expect(phone.getByText(/Playing as Sky#/)).toBeVisible();
  await expect(phone.getByLabel("Game code")).toHaveValue(pin);
  await expect(phone.getByLabel("Nickname")).toHaveCount(0);
  await expect(
    phone.getByRole("link", { name: /Resume Knockout/ }),
  ).toBeVisible();
  const resumeRequest = phone.waitForRequest(
    (req) =>
      req.url().endsWith("/api/phone") &&
      ["enter", "resume"].includes(req.postDataJSON().action),
  );
  await phone.getByRole("button", { name: "Resume game" }).click();
  expect((await resumeRequest).postDataJSON().action).toBe("resume");
  await expect(phone.getByText(/Answer locked/)).toBeVisible();
  let resumes = 0;
  let joins = 0;
  await phone.route("**/api/phone", (route) => {
    const action = route.request().postDataJSON()?.action;
    if (action === "enter") joins++;
    if (action === "resume" && ++resumes === 1) return route.abort();
    return route.continue();
  });
  await phone.reload();
  await expect(phone.getByText(/Answer locked/)).toBeVisible();
  expect(resumes).toBe(2);
  expect(joins).toBe(0);
  await phone.unroute("**/api/phone");
  expect(
    await phone.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await second.locator(".choice").last().click();
  await expect(phone.locator(".answerProgress")).toContainText(
    "2 of 3 answered",
  );
  await page.locator(".choice").first().click();
  await expect(phone.locator(".answerProgress")).toHaveCount(0);
  await expect(phone.locator("[data-correct=true]")).toHaveCount(1);
  await phoneContext.close();
  await second.close();
});

test("casual live duel invites a friend and online mode isolates the game server", async ({
  page,
  browser,
}) => {
  const guest = await browser.newPage();
  for (const [p, name] of [
    [page, "duelcreator"],
    [guest, "duelbuddy"],
  ] as const) {
    await p.goto("/");
    await p.locator("#library").getByText("Our solar system").click();
    await p.getByText("Live Knockout").click();
    await register(p, name);
  }
  await expect(page.locator(".deckBanner")).toBeInViewport();
  await expect(page.locator(".liveSetup")).toBeInViewport();
  await expect(page.locator(".ownPace")).toBeInViewport();
  await page.getByRole("button", { name: "Live duel", exact: true }).click();
  for (const [op, action] of [
    ["arena", "create"],
    ["friends", "list"],
  ]) {
    const stale = await page.request.post("/api/" + op, {
      data: { action, expectedName: "different-player" },
    });
    expect(stale.status()).toBe(400);
    expect((await stale.json()).error).toContain("Player session changed");
  }
  const liveSetup = page.locator(".liveSetup");
  const eloPreview = liveSetup.getByText("Preview your next duel’s Elo");
  await eloPreview.click();
  await expect(
    liveSetup.getByText("Win +16 · Draw 0 · Loss -16 Elo"),
  ).toBeVisible();
  const projections = liveSetup.getByLabel(
    "Show projected ratings and divisions",
  );
  await projections.check();
  await expect(
    liveSetup.getByText("Win · 1016 Elo (+16) · Silver"),
  ).toBeVisible();
  await expect(
    liveSetup.getByText("Loss · 984 Elo (-16) · Bronze"),
  ).toBeVisible();
  await projections.uncheck();
  await liveSetup.getByLabel("Example opponent").selectOption("-200");
  await expect(
    liveSetup.getByText("Win +8 · Draw -8 · Loss -24 Elo"),
  ).toBeVisible();
  await page.getByRole("button", { name: "Casual", exact: true }).click();
  await expect(eloPreview).toHaveCount(0);
  await expect(page.locator(".liveMode.random")).toContainText(
    "Casual · Duel · Mixed",
  );
  await expect(page.locator(".liveMode.random")).toHaveAccessibleDescription(
    /Our solar system.*Mixed.*15s per question.*Casual.*Elo stays the same/,
  );
  let creations = 0;
  await page.route("**/api/arena", async (route) => {
    if (route.request().postDataJSON()?.action !== "create")
      return route.continue();
    creations++;
    await route.fetch();
    await route.abort();
  });
  await page.route("**/api/home", (route) => route.abort(), { times: 1 });
  await page.getByText("Host live duel").click();
  await expect(page.getByRole("alert")).toContainText(
    "Couldn’t confirm your lobby",
  );
  await expect(page.locator(".liveMode")).toHaveCount(0);
  const checkLobby = page.getByRole("button", { name: "Check existing lobby" });
  await expect(checkLobby).toHaveAccessibleDescription(/won’t create a lobby/);
  await page.getByRole("button", { name: "Deck library" }).click();
  await expect(checkLobby).toBeVisible();
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.getByRole("link", { name: /Resume duel/ })).toBeFocused();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(checkLobby).toHaveCount(0);
  expect(creations).toBe(1);
  await page.unroute("**/api/arena");
  await page.keyboard.press("Enter");
  await page.getByText("Enable online joining").click();
  await expect(page.locator(".phoneInvite output")).toHaveText(/^\d{6}$/);
  const pin = await page.locator(".phoneInvite output").innerText();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text: string) => {
          document.body.dataset.invite = text;
        },
      },
    }),
  );
  await page.getByText("Copy address and code", { exact: true }).click();
  await expect(page.getByText("Invitation copied")).toBeVisible();
  const message = await page.locator("body").getAttribute("data-invite");
  expect(message).toContain("Casual duel");
  expect(message).toContain("1 vs 1 · 15 seconds per question");
  expect(message).not.toContain("Random battle");
  expect(message).toContain("No Elo change");
  expect(message).toContain("http://127.0.0.1:5301/join");
  expect(message).toContain("Game code: " + pin);
  const online = await browser.newPage();
  const directInvite = message!
    .split("\n")
    .find((line) => line.startsWith("http://"));
  expect(directInvite).toBe("http://127.0.0.1:5301/join?pin=" + pin);
  await online.goto(directInvite!);
  await expect(online.getByLabel("Game code")).toHaveValue(pin);
  await expect(online.locator(".lobbyPreview")).toContainText(
    "Casual · No Elo change",
  );
  await expect(online.locator(".lobbyPreview")).toContainText("1 of 2 players");
  await expect(online.getByText("Join game")).toHaveAccessibleDescription(
    /Lobby closes at.*No Elo change.*15 seconds per question.*seven questions/,
  );
  const extra = await browser.newPage();
  let firstVisitResumes = 0;
  extra.on("request", (request) => {
    if (
      request.url().endsWith("/api/phone") &&
      request.postDataJSON()?.action === "resume"
    )
      firstVisitResumes++;
  });
  await extra.goto("http://127.0.0.1:5301/join?pin=" + pin);
  await extra.getByLabel("Nickname").fill("Lake");
  expect(firstVisitResumes).toBe(0);
  await extra.getByText("Join game").click();
  await expect(extra.getByText("Leave lobby")).toBeVisible();
  await online.getByLabel("Nickname").fill("River");
  await online.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(
    online.getByRole("button", { name: "Lobby full" }),
  ).toBeDisabled();
  await expect(online.getByText(/Checking for openings/)).toBeVisible();
  await online.route("**/api/phone", (route) =>
    route.request().postDataJSON().action === "preview"
      ? route.abort()
      : route.continue(),
  );
  await online.getByText("Check for a spot").click();
  await expect(online.getByText(/Showing the last known lobby/)).toBeVisible();
  await expect(
    online.getByRole("button", { name: "Lobby full" }),
  ).toBeDisabled();
  await online.unroute("**/api/phone");
  await expect(online.getByText("Retry lobby check")).toBeFocused();
  await online.getByText("Retry lobby check").click();
  await expect(online.getByText(/Checking for openings/)).toBeVisible();
  await expect(
    online.getByRole("button", { name: "Lobby full" }),
  ).toBeDisabled();
  await expect(online.getByText("Check for a spot")).toBeFocused();
  await extra.getByText("Leave lobby").click();
  await expect(extra.getByText(/Playing as Lake/)).toBeVisible();
  await extra.close();
  await online.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(online.getByLabel("Nickname")).toHaveValue("River");
  await expect(online.locator(".lobbyPreview")).toContainText(
    "1 of 2 players · 1 spot left",
  );
  await expect(online.getByText("Join game")).toHaveAccessibleDescription(
    /A spot opened/,
  );
  await expect(online.getByText("Join game")).toBeFocused();
  await online.getByText("Clear code").click();
  await expect(online.locator(".lobbyPreview")).toHaveCount(0);
  await online.route(
    "**/api/phone",
    (route) =>
      route.fulfill({
        status: 400,
        json: { error: "Check the six-digit code. This game may have closed." },
      }),
    { times: 1 },
  );
  const codeField = online.getByLabel("Game code");
  await codeField.fill("654321");
  await expect(codeField).toHaveAccessibleDescription(
    /Check the six-digit code/,
  );
  await codeField.fill("65432");
  await expect(online.locator("#codeNotice")).toHaveCount(0);
  await expect(online.getByLabel("Nickname")).toHaveValue("River");
  expect(
    (
      await online.request.post("http://127.0.0.1:5301/api/auth", { data: {} })
    ).status(),
  ).toBe(404);
  await online.close();
  let closures = 0;
  await page.route("**/api/enablePhones", async (route) => {
    if (!route.request().postDataJSON()?.disable) return route.continue();
    if (++closures === 2) await route.fetch();
    await route.abort();
  });
  await page.getByText("Close online invitation").click();
  await expect(page.getByText(/invitation is still open/)).toBeVisible();
  await expect(page.locator(".phoneInvite output")).toHaveText(pin);
  await page.getByText("Close online invitation").click();
  await expect(page.getByText("Invitation closed.")).toBeVisible();
  expect(closures).toBe(2);
  await page.unroute("**/api/enablePhones");
  const profile = await guest.request.post("/api/friends", {
    data: { action: "list" },
  });
  await page.locator(".friendsPanel summary").click();
  const ownCode = await page.locator(".friendBody p strong").innerText();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await page.getByRole("button", { name: "Copy friend code" }).click();
  expect(await page.evaluate(() => window.getSelection()?.toString())).toBe(
    ownCode,
  );
  const friendCode = (await profile.json()).code;
  const field = page.getByLabel("Friend code", { exact: true });
  const addFriend = page.getByRole("button", { name: "Add friend" });
  await field.fill("123456");
  await expect(field).toHaveAccessibleDescription(/Game codes/);
  await field.fill("Class code: １２３４５６‑ABCDEF");
  await expect(field).toHaveAccessibleDescription(/class code/);
  await expect(addFriend).toBeDisabled();
  await field.fill(friendCode + "B");
  await expect(field).toHaveAttribute("aria-invalid", "true");
  await expect(addFriend).toBeDisabled();
  await field.fill(await page.locator(".friendBody p strong").innerText());
  await expect(field).toHaveAccessibleDescription(/your code/);
  await expect(addFriend).toBeDisabled();
  await field.fill(
    "Study Duel · Friend code： " +
      friendCode.slice(0, 5) +
      "‑" +
      friendCode.slice(5),
  );
  await expect(field).toHaveValue(friendCode);
  await expect(addFriend).toBeEnabled();
  await field.fill(
    " " +
      friendCode.slice(0, 5).toLowerCase() +
      "-" +
      friendCode.slice(5) +
      " ",
  );
  await expect(field).toHaveValue(friendCode);
  await field.press("Enter");
  await expect(page.getByText("Friend request sent")).toBeVisible();
  const pendingFriend = page.getByRole("group", {
    name: "duelbuddy",
    exact: true,
  });
  await expect(pendingFriend).toBeFocused();
  await pendingFriend
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await expect(page.getByText("Request canceled")).toBeVisible();
  await expect(field).toBeFocused();
  await field.fill(friendCode);
  await field.press("Enter");
  await expect(pendingFriend).toBeFocused();
  await guest.goto("/");
  await guest.setViewportSize({ width: 360, height: 780 });
  await guest.evaluate(() =>
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => {
        document.body.dataset.shared = text;
      },
    }),
  );
  await guest.locator(".friendsPanel summary").click();
  await guest.getByRole("button", { name: "Share friend code" }).click();
  await expect(guest.locator("body")).toHaveAttribute(
    "data-shared",
    "Study Duel friend code: " + friendCode,
  );
  await expect(guest.getByLabel("Friend code", { exact: true })).toBeVisible();
  expect(
    await guest.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await guest.keyboard.press("Escape");
  await expect(guest.getByLabel("Friend code", { exact: true })).toBeHidden();
  await guest.locator(".friendsPanel summary").click();
  const incomingField = guest.getByLabel("Friend code", { exact: true });
  await incomingField.fill(ownCode);
  await incomingField.press("Enter");
  await expect(
    guest.getByText(/duelcreator already sent you a request/),
  ).toBeVisible();
  await expect(
    guest.getByRole("group", { name: "duelcreator", exact: true }),
  ).toBeFocused();
  await guest.getByRole("button", { name: "Accept" }).click();
  await expect(
    guest.getByRole("group", { name: "duelcreator", exact: true }),
  ).toBeFocused();
  const friend = page.getByRole("group", { name: "duelbuddy", exact: true });
  const search = page.getByRole("searchbox", { name: "Search friends" });
  await search.fill("no-such-friend");
  await expect(page.getByText("No matching friends.")).toBeVisible();
  await expect(friend).toHaveCount(0);
  await search.press("Enter");
  await expect(search).toBeFocused();
  await search.press("Escape");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(friend).toBeVisible();
  await search.press("ArrowDown");
  await expect(friend).toBeFocused();
  await page.keyboard.press("Escape");
  await search.fill("BUDDY");
  await expect(page.getByText("1 matching player.")).toBeAttached();
  await search.press("Enter");
  await expect(friend).toBeFocused();
  const inviteButton = friend.getByRole("button", {
    name: "Invite",
    exact: true,
  });
  await expect(inviteButton).toBeEnabled();
  await page.keyboard.press("Tab");
  await expect(inviteButton).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("BUDDY");
  await expect(friend).toBeVisible();
  await page.getByRole("button", { name: "Clear search" }).click();
  await expect(search).toHaveValue("");
  await expect(search).toBeFocused();
  const confirmation = page.waitForEvent("dialog");
  const removing = friend
    .getByRole("button", { name: "Remove", exact: true })
    .click();
  const dialog = await confirmation;
  expect(dialog.message()).toContain("duelbuddy");
  await dialog.dismiss();
  await removing;
  await expect(page.locator(".friendsPanel summary")).toHaveAccessibleName(
    /1 spot left/,
  );
  let sentInvites = 0;
  let listUnavailable = true;
  await page.route("**/api/friends", async (route) => {
    if (route.request().postDataJSON().action !== "invite") {
      if (sentInvites && listUnavailable)
        return route.fulfill({ status: 503, json: { error: "Unavailable" } });
      return route.continue();
    }
    sentInvites++;
    await route.fetch();
    await route.fulfill({ status: 504, json: { error: "Gateway timeout" } });
  });
  await page.getByRole("button", { name: "Invite", exact: true }).click();
  await expect(page.getByText(/Friends unavailable/)).toBeVisible();
  listUnavailable = false;
  await page.getByRole("button", { name: "Refresh friends" }).click();
  await expect(page.getByText(/Friends unavailable/)).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Withdraw invite" }),
  ).toBeVisible();
  await expect(page.locator(".friendsPanel summary")).toHaveAccessibleName(
    /1 pending invite/,
  );
  await search.fill("missing");
  await page.getByRole("button", { name: "Pending invites (1)" }).click();
  await expect(search).toHaveValue("");
  await expect(
    friend.getByRole("button", { name: "Withdraw invite" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Show all friends" }),
  ).toHaveAttribute("aria-pressed", "true");
  expect(sentInvites).toBe(1);
  await expect(page.getByText(/Check the updated list/)).toBeVisible();
  await page.unroute("**/api/friends");
  const inviteLink = guest.getByRole("link", { name: /Casual duel/ });
  // Allow a full five-second polling interval plus request latency.
  await expect(inviteLink.getByRole("timer")).toContainText(
    /Lobby closes in [0-9]+m [0-9]+s/,
    { timeout: 10000 },
  );
  await expect(inviteLink).toContainText("1 spot left · Closes at");
  await expect(inviteLink).toContainText("Casual duel · No Elo change");
  await friend.getByRole("button", { name: "Withdraw invite" }).press("Enter");
  await expect(friend).toBeFocused();
  await guest.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(inviteLink).toHaveCount(0, { timeout: 12000 });
  await friend
    .getByRole("button", { name: "Invite", exact: true })
    .press("Enter");
  await expect(friend).toBeFocused();
  await guest.evaluate(() => window.dispatchEvent(new Event("online")));
  await inviteLink.click();
  await expect(guest.getByText("Join duel")).toBeVisible();
  await expect(guest.locator(".inviteHub").getByRole("timer")).toContainText(
    "Lobby closes in",
  );
  await expect(guest.getByText("Join duel")).toHaveAccessibleDescription(
    /1 of 2 players.*Lobby closes at.*No Elo change/,
  );
  await guest.route(
    "**/api/arena",
    (route) =>
      route.fulfill({
        status: 400,
        json: { error: "Room full or already started." },
      }),
    { times: 1 },
  );
  await guest.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(guest.getByRole("alert")).toContainText(
    "Room full or already started.",
  );
  await expect(guest.getByText("Join duel")).toHaveCount(0);
  await guest.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(guest.getByText("Join duel")).toBeVisible();
  await expect(guest.getByText("Leave lobby")).toHaveCount(0);
  await expect(guest.getByText("Ready to play")).toHaveCount(0);
  await guest.route(
    "**/api/home",
    (route) =>
      route.fulfill({
        json: { user: { name: "duelbuddy" }, room: { code: "A123456789" } },
      }),
    { times: 1 },
  );
  let joinRequests = 0;
  await guest.route("**/api/arena", (route) => {
    if (route.request().postDataJSON().action !== "join")
      return route.continue();
    joinRequests++;
    return route.fulfill({ status: 400, json: { error: "Lobby expired." } });
  });
  await guest.getByText("Join duel").click();
  await expect(guest.getByRole("alert")).toContainText("Lobby expired.");
  const otherRoom = guest.getByRole("link", {
    name: "Resume current live game",
  });
  await expect(otherRoom).toHaveAttribute("href", "/?room=A123456789");
  await expect(guest.getByText("Join duel")).toHaveCount(0);
  await guest.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(guest.getByText("Join duel")).toBeVisible();
  await expect(otherRoom).toHaveCount(0);
  expect(joinRequests).toBe(1);
  await guest.unroute("**/api/arena");
  await guest.getByText("Join duel").click();
  await expect(guest.getByText("Ready to play")).toBeVisible();
  await expect(page.locator(".friendsPanel summary")).toHaveAccessibleName(
    /Lobby full/,
  );
  await expect(friend).toContainText("In lobby");
  await expect(
    page.getByRole("button", { name: "Show all friends" }),
  ).toHaveCount(0);
  const removeGuest = page.getByRole("button", { name: "Remove duelbuddy" });
  await removeGuest.click();
  const removal = page.getByRole("dialog", { name: /Remove duelbuddy/ });
  await expect(removal.getByText("Cancel")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(removeGuest).toBeFocused();
  await removeGuest.click();
  await expect(removal).toBeVisible();
  await expect(page.getByText(/You can invite friends again/)).toBeVisible();
  await guest.route("**/api/arena", (route) =>
    route.request().postDataJSON().action === "ready"
      ? route.fulfill({ status: 400, json: { error: "Unable to mark ready." } })
      : route.continue(),
  );
  await guest.getByText("Ready to play").click();
  await expect(guest.getByRole("alert")).toContainText("Unable to mark ready.");
  await guest.waitForResponse(
    (response) =>
      response.url().endsWith("/api/arena") &&
      response.request().postDataJSON().action === "view",
  );
  await guest.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(guest.getByRole("alert")).toHaveCount(0);
  await guest.unroute("**/api/arena");
  await guest.route(
    "**/api/arena",
    (route) => route.fulfill({ status: 502, body: "Bad Gateway" }),
    { times: 1 },
  );
  await expect(guest.getByText(/Reconnecting to the lobby/)).toBeVisible();
  const lobbySnapshot = guest.locator(".reconnectState");
  await expect(lobbySnapshot).toContainText(
    "Casual · No Elo change · 2 of 2 joined",
  );
  await expect(lobbySnapshot.getByRole("timer")).toContainText(
    "Estimated lobby time left",
  );
  await expect(guest.getByText("Ready to play")).toBeVisible();
  await expect(lobbySnapshot).toHaveCount(0);
  await guest.route("**/api/arena", (route) =>
    route.fulfill({ status: 400, json: { error: "Lobby expired." } }),
  );
  await expect(guest.getByRole("alert")).toContainText("Lobby expired.");
  await expect(guest.getByText("Ready to play")).toHaveCount(0);
  await expect(guest.getByText("Leave lobby")).toHaveCount(0);
  await expect(guest.getByRole("link", { name: "Return home" })).toBeVisible();
  await guest.unroute("**/api/arena");
  await guest.getByRole("button", { name: "Retry", exact: true }).click();
  await guest.getByText("Ready to play").click();
  await expect(guest.getByText("Ready · Cancel")).toHaveAccessibleDescription(
    /visible to stay ready/,
  );
  await expect(removal).toBeHidden();
  await expect(removeGuest).toHaveCount(0);
  const reset = await guest.request.post("/api/arena", {
    data: {
      action: "unready",
      code: new URL(guest.url()).searchParams.get("room"),
    },
  });
  expect(reset.ok()).toBeTruthy();
  await expect(guest.getByText("Ready to play")).toHaveAccessibleDescription(
    /Confirm again/,
  );
  await expect(page.getByText("Start duel")).toBeDisabled();
  await guest.getByText("Ready to play").click();
  await page.getByText("Start duel").click();
  await expect(guest.locator(".choice")).toHaveCount(4);
  await expect(guest.locator(".duelUpdate")).toHaveText(
    "Tied 0–0 · 7 questions left",
  );
  await expect(guest.locator(".liveRow[data-self=true] .sr-only")).toHaveText(
    "0 points, answering",
  );
  await guest.getByText("Return home", { exact: true }).click();
  await expect(
    guest.getByRole("link", { name: "Return home anyway" }),
  ).toHaveAccessibleDescription(/casual game won’t change your Elo/);
  await guest.getByRole("button", { name: "Stay in game" }).click();
  const clock = guest.getByRole("progressbar", {
    name: "Answer time remaining",
  });
  await guest.route("**/api/arena", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    await route.continue().catch(() => {});
  });
  const initial = Number(await clock.getAttribute("value"));
  await expect
    .poll(async () => Number(await clock.getAttribute("value")), {
      timeout: 1800,
    })
    .toBeLessThan(initial - 600);
  await expect(clock).toHaveAttribute("aria-valuetext", /seconds remaining/);
  await guest.unroute("**/api/arena");
  await guest.locator(".choice").first().click();
  await expect(
    guest.locator(".liveRow[data-self=true] .sr-only"),
  ).toContainText("answer locked");
  await page.locator(".choice").first().click();
  await expect(page.locator(".duelUpdate")).toContainText("6 questions left");
  await expect(page.locator(".duelUpdate")).toContainText(
    /Q1 . (Opponent scored|No point for opponent)/,
  );
  await expect(page.locator(".roundImpact")).toHaveText(
    /^(No point|\+1 point) · (Tied|You (lead|trail) by 1)$/,
  );
  await guest.close();
});

test("one shared join address routes two different live codes", async ({
  page,
  browser,
}) => {
  const second = await browser.newPage();
  const visitor = await browser.newPage();
  const codes: string[] = [];
  for (const [host, name] of [
    [page, "hostalpha"],
    [second, "hostbeta"],
  ] as const) {
    await host.goto("/");
    await host.locator("#library").getByText("Our solar system").click();
    await host.getByText("Live Knockout").click();
    await register(host, name);
    await host.getByText("Live Knockout").click();
    await host.getByText("Enable online joining").click();
    await expect(host.locator(".joinAddress")).toHaveText(
      "http://127.0.0.1:5301/join",
    );
    const pin = await host.locator(".phoneInvite output").innerText();
    expect(codes).not.toContain(pin);
    codes.push(pin);
    await visitor.goto("http://127.0.0.1:5301/join");
    if (host === second) {
      await visitor.getByRole("button", { name: "Random battle" }).click();
      const stale = await visitor.request.post(
        "http://127.0.0.1:5301/api/phone",
        {
          headers: { Origin: "http://127.0.0.1:5301" },
          data: {
            action: "random",
            expectedName: "another-player",
            deck: "x",
            casual: false,
          },
        },
      );
      expect(stale.status()).toBe(400);
      expect((await stale.json()).error).toContain("Player session changed");
      let searches = 0;
      await visitor.route("**/api/phone", (route) => {
        if (route.request().postDataJSON().action !== "random")
          return route.continue();
        searches++;
        return route.abort();
      });
      await visitor.locator("form.randomSetup").evaluate((node) => {
        const form = node as HTMLFormElement;
        form.requestSubmit();
        form.requestSubmit();
      });
      await expect(
        visitor
          .locator("form")
          .filter({ hasText: "Random battle" })
          .getByRole("alert"),
      ).toContainText("Connection lost");
      expect(searches).toBe(1);
      await expect(
        visitor.getByRole("button", { name: /^Find (casual|competitive)/ }),
      ).toBeEnabled();
      await visitor.unroute("**/api/phone");
      await visitor.getByRole("button", { name: "Competitive" }).click();
      await expect(
        visitor.locator(".randomSetup").getByRole("alert"),
      ).toHaveCount(0);
      await expect(
        visitor.getByRole("button", { name: "Find competitive duel" }),
      ).toHaveAccessibleDescription(/Elo at stake/);
      const estimate = visitor.getByText("Preview your next duel’s Elo");
      await estimate.click();
      await visitor.getByLabel("Example opponent").selectOption("200");
      await expect(
        visitor.getByText("Win +24 · Draw +8 · Loss -8 Elo"),
      ).toBeVisible();
      await visitor.getByRole("button", { name: "Enter code" }).click();
      await visitor.getByRole("button", { name: "Random battle" }).click();
      await expect(
        visitor.getByRole("button", { name: "Find casual duel" }),
      ).toHaveAccessibleDescription(/No Elo change/);
      await expect(estimate).toHaveCount(0);
      await visitor.getByRole("button", { name: "Enter code" }).click();
      await visitor.route("**/api/phone", async (route) => {
        if (route.request().postDataJSON()?.action !== "enter")
          return route.continue();
        await route.fetch();
        await route.abort();
      });
    }
    await visitor.getByLabel("Game code").fill(pin);
    await expect(visitor.locator(".lobbyPreview")).toContainText(
      "Competitive · Elo at stake",
    );
    if (host === page) await visitor.getByLabel("Nickname").fill("River");
    await visitor.getByText("Join game").click();
    await expect(
      visitor.getByText(name, { exact: true }).first(),
    ).toBeVisible();
    await visitor.unroute("**/api/phone");
    await visitor.getByText("Leave lobby").click();
    await expect(visitor.getByText(/Playing as River/)).toBeVisible();
  }
  await page.goto("/");
  await visitor.setViewportSize({ width: 360, height: 760 });
  await visitor.getByRole("button", { name: "Random battle" }).click();
  await visitor.getByRole("button", { name: "Knockout", exact: true }).click();
  await visitor.getByRole("button", { name: "Competitive" }).click();
  await expect(visitor.locator(".battleBrief")).toContainText("Elo at stake");
  await expect(visitor.locator(".battleBrief")).toContainText("Three lives");
  const help = visitor.locator(".matchHelp");
  await help.locator("summary").click();
  await expect(help).toContainText("closest to your Elo");
  await visitor.getByRole("button", { name: "Casual", exact: true }).click();
  await expect(help).toContainText("leave your Elo unchanged");
  await expect(help).not.toContainText("closest to your Elo");
  await visitor
    .getByRole("button", { name: "Competitive", exact: true })
    .click();
  expect(
    await visitor.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  const searchSubjects = visitor.getByRole("searchbox", {
    name: "Search subjects",
  });
  const course = visitor.getByRole("combobox", { name: "Subject" });
  await course.selectOption("Macroeconomics");
  await searchSubjects.fill(" Economics ");
  await expect(course).toHaveValue("Economics");
  await course.selectOption("Macroeconomics");
  await expect(course).toHaveValue("Macroeconomics");
  await searchSubjects.press("Escape");
  await expect(course).toHaveValue("Macroeconomics");
  await searchSubjects.fill("no matching subject 999");
  await expect(
    visitor.getByRole("button", { name: "Find competitive Knockout" }),
  ).toBeDisabled();
  await searchSubjects.fill("A&P");
  await expect(
    visitor.locator('select[name="deck"] option:checked'),
  ).toContainText("Anatomy");
  const clearSubjects = visitor.getByRole("button", {
    name: "Clear subject search",
  });
  await clearSubjects.click();
  await expect(searchSubjects).toBeFocused();
  await expect(searchSubjects).toHaveValue("");
  await expect(
    visitor.locator('select[name="deck"] option:checked'),
  ).toContainText("Anatomy");
  await searchSubjects.fill("CALC101");
  await searchSubjects.fill("");
  await expect(
    visitor.locator('select[name="deck"] option:checked'),
  ).toContainText(/calculus/i);
  await searchSubjects.fill("A&P");
  await searchSubjects.press("Escape");
  await expect(searchSubjects).toHaveValue("");
  await expect(searchSubjects).toBeFocused();
  await expect(visitor.locator(".battleBrief")).toContainText("Anatomy");
  await searchSubjects.fill("CALC101");
  await searchSubjects.press("Enter");
  await expect(
    visitor.getByRole("combobox", { name: "Subject" }),
  ).toBeFocused();
  await expect(
    visitor.locator('select[name="deck"] option:checked'),
  ).toContainText(/calculus/i);
  await searchSubjects.fill("");
  await expect(
    visitor.locator('select[name="deck"] option:checked'),
  ).toContainText(/calculus/i);
  const [subject] = await visitor
    .getByRole("combobox", { name: "Subject" })
    .selectOption({ index: 1 });
  const star = visitor.getByRole("button", {
    name: "Favorite on this browser",
  });
  await star.click();
  await visitor.getByRole("button", { name: "Favorites only (1)" }).click();
  await expect(visitor.locator('select[name="deck"] option')).toHaveCount(1);
  await searchSubjects.fill("missing subject");
  await expect(visitor.getByText(/No matching favorites/)).toBeVisible();
  await searchSubjects.press("Enter");
  await expect(clearSubjects).toBeFocused();
  await searchSubjects.fill(subject === "Physics" ? "CALC101" : "Physics");
  await expect(
    visitor.getByText(/Show all subjects to see 1 match/),
  ).toBeVisible();
  await searchSubjects.press("Enter");
  await expect(
    visitor.getByRole("button", { name: "Show all subjects" }),
  ).toBeFocused();
  await clearSubjects.click();
  await visitor.getByRole("button", { name: "Show all subjects" }).click();
  await expect(visitor.locator('select[name="deck"] option')).not.toHaveCount(
    1,
  );
  await expect(
    visitor.locator('select[name="deck"] option').first(),
  ).toHaveAttribute("value", subject);
  const secondSubject = subject === "Physics" ? "Calculus" : "Physics";
  await course.selectOption(secondSubject);
  await star.click();
  await visitor.getByRole("button", { name: "Favorites only (2)" }).click();
  await star.click();
  await expect(course).toHaveValue(secondSubject);
  await expect(star).toHaveAttribute("aria-pressed", "false");
  await expect(visitor.getByText(/Favorites filter cleared/)).toBeVisible();
  await course.selectOption(subject);
  await expect(visitor.getByText(/Favorites filter cleared/)).toHaveCount(0);
  await expect(visitor.getByRole("combobox", { name: "Subject" })).toHaveValue(
    subject,
  );
  await visitor
    .getByRole("combobox", { name: "Difficulty" })
    .selectOption("Hard");
  await expect(
    visitor.getByRole("button", { name: "Find competitive Knockout" }),
  ).toHaveAccessibleDescription(/Hard.*Competitive.*Elo at stake/);
  await visitor.addInitScript(() =>
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async ({ text }: ShareData) => {
        document.body.dataset.invite = text;
      },
    }),
  );
  await visitor
    .getByRole("button", { name: "Find competitive Knockout" })
    .click();
  const hostCode = visitor.locator(".mobileHostCode output");
  await expect(hostCode).toHaveText(/^\d{6}$/);
  await visitor.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await visitor.getByText("Copy address and code").click();
  const message = await visitor.getByLabel("Invitation text").inputValue();
  expect(message).toContain("Competitive Knockout");
  expect(message).toContain(
    "Random battle · Other players may join through matchmaking.",
  );
  expect(message).toContain("Three lives. A miss or timeout costs a life.");
  await visitor.getByRole("button", { name: "Share game invitation" }).click();
  expect(await visitor.locator("body").getAttribute("data-invite")).toBe(
    message,
  );
  await expect(visitor.getByLabel("Invitation text")).toHaveCount(0);
  await visitor.evaluate(() =>
    Object.defineProperty(navigator, "share", {
      configurable: true,
      value: async () => {
        throw new DOMException("Blocked", "NotAllowedError");
      },
    }),
  );
  await visitor.getByRole("button", { name: "Share game invitation" }).click();
  await expect(visitor.getByLabel("Invitation text")).toHaveValue(message);
  expect(message).toContain("Game code: " + (await hostCode.innerText()));
  expect(
    await visitor.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  const pauses: string[] = [];
  await visitor.route("**/api/phone", async (route) => {
    const action = route.request().postDataJSON()?.action;
    if (action === "pauseSearch" || (action === "view" && pauses.length))
      pauses.push(action);
    if (action === "pauseSearch" && pauses.length === 1) return route.abort();
    return route.continue();
  });
  await visitor.getByText("Pause random search").click();
  await expect(visitor.getByText(/Search pause unconfirmed/)).toBeVisible();
  await expect(visitor.getByText("Resume random search")).toBeVisible();
  expect(pauses.slice(0, 2)).toEqual(["pauseSearch", "pauseSearch"]);
  const resumes: string[] = [];
  await visitor.route("**/api/phone", async (route) => {
    const action = route.request().postDataJSON()?.action;
    if (action === "resumeSearch") {
      resumes.push(action);
      return route.abort();
    }
    if (resumes.length) resumes.push(action);
    return route.continue();
  });
  await visitor.getByText("Resume random search").click();
  await expect(
    visitor.getByText(/Checking whether random search resumed/),
  ).toBeVisible();
  await expect(visitor.getByText(/Search is still paused/)).toBeVisible();
  expect(resumes.slice(0, 2)).toEqual(["resumeSearch", "view"]);
  await visitor.unroute("**/api/phone");
  const guest = await browser.newPage();
  await guest.goto("http://127.0.0.1:5301/join");
  await guest.getByLabel("Game code").fill(message);
  await expect(guest.locator(".lobbyPreview")).toContainText(
    "Competitive · Elo at stake",
  );
  await expect(guest.locator(".lobbyPreview")).toContainText("Knockout · Hard");
  await expect(guest.getByText("Join game")).toHaveAccessibleDescription(
    /Elo at stake.*Random battle.*matchmaking.*15 seconds per question.*Three lives.*timeout/,
  );
  await expect(guest.locator(".lobbyPreview")).toContainText(
    "matchmaking paused",
  );
  await expect(guest.locator("#joinDetails").getByRole("timer")).toContainText(
    "Lobby closes in",
  );
  await guest.getByLabel("Nickname").fill("Oak");
  await guest.getByText("Join game").click();
  await expect(visitor.locator(".lobbyActivity")).toContainText(
    /Oak#.+ joined/,
  );
  await expect(visitor.locator(".liveRow").last()).toContainText("Oak#");
  await expect(guest.locator(".mobileHostCode")).toHaveCount(0);
  await expect(guest.getByText(/Random search paused/)).toBeVisible();
  await expect(guest.getByText(/Lobby closes in/)).toBeVisible();
  let shortened = false;
  let resumePoll!: () => void;
  const delayedPoll = new Promise<void>((resolve) => {
    resumePoll = resolve;
  });
  await guest.route("**/api/phone", async (route) => {
    if (route.request().postDataJSON()?.action !== "view")
      return route.continue();
    if (shortened) {
      await delayedPoll;
      return route.continue();
    }
    shortened = true;
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), remaining: 1800 },
    });
  });
  await expect(guest.locator(".lobbyExpiry")).toHaveAttribute(
    "data-urgent",
    "true",
  );
  await expect(guest.locator(".lobbyExpiry")).toContainText(
    "Checking lobby status",
  );
  const readyButton = guest.getByRole("button", { name: "Ready to play" });
  await expect(readyButton).toBeDisabled();
  resumePoll();
  await expect(readyButton).toBeEnabled({ timeout: 8000 });
  await guest.unroute("**/api/phone");
  await expect(guest.getByText("Resume random search")).toHaveCount(0);
  await guest.getByText("Leave lobby").click();
  await expect(guest.getByText(/Playing as Oak/)).toBeVisible();
  await expect(visitor.locator(".lobbyActivity")).toContainText(/Oak#.+ left/);
  await guest.close();
  await visitor.getByText("Leave lobby").click();
  await expect(visitor.getByText(/Playing as River/)).toBeVisible();
  await visitor.getByRole("button", { name: "Random battle" }).click();
  await expect(visitor.getByRole("combobox", { name: "Subject" })).toHaveValue(
    subject,
  );
  await expect(
    visitor.getByRole("combobox", { name: "Difficulty" }),
  ).toHaveValue("Hard");
  await expect(
    visitor.getByRole("button", { name: "Knockout", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(visitor.locator(".battleBrief")).toContainText(
    "Casual · No Elo change",
  );
  await expect(star).toHaveAttribute("aria-pressed", "true");
  await star.click();
  await expect(visitor.getByRole("combobox", { name: "Subject" })).toHaveValue(
    subject,
  );
  await expect(star).toHaveAttribute("aria-pressed", "false");
  let searches = 0;
  let checks = 0;
  await visitor.route("**/api/phone", async (route) => {
    if (route.request().postDataJSON()?.action === "profile" && checks++ === 0)
      return route.abort();
    if (route.request().postDataJSON()?.action !== "random")
      return route.continue();
    searches++;
    await route.fetch();
    await route.abort();
  });
  await visitor
    .getByRole("button", { name: /^Find (casual|competitive)/ })
    .click();
  await expect(
    visitor.getByRole("button", { name: "Check existing lobby" }),
  ).toHaveAccessibleDescription(/won’t start another search/);
  await expect(visitor.getByRole("combobox", { name: "Subject" })).toBeHidden();
  await visitor.evaluate(() => {
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("online"));
  });
  const recovered = visitor.getByRole("link", { name: /Resume Knockout/ });
  await expect(recovered).toBeVisible();
  await expect(recovered).toContainText(
    "Hard · Casual · No Elo change · Waiting in lobby",
  );
  expect(searches).toBe(1);
  expect(checks).toBe(2);
  await visitor.unroute("**/api/phone");
  await recovered.click();
  await expect(visitor.locator(".mobileHostCode output")).toHaveText(/^\d{6}$/);
  await visitor.getByText("Leave lobby").click();
  await expect(visitor.getByText(/Playing as River/)).toBeVisible();
  await page.getByText("Stop hosting").click();
  await expect(page.locator(".hostingBar")).toHaveCount(0);
  await visitor.close();
  await second.close();
});

test("mobile competitive history totals changes and distinguishes repeat games", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  let inLobby = true;
  let dismissed = false;
  await page.route("**/api/phone", (route) => {
    if (route.request().postDataJSON().operation === "dismiss")
      dismissed = true;
    return route.fulfill({
      json:
        route.request().postDataJSON().action === "profile"
          ? {
              name: "Tester",
              resume: inLobby ? "123456" : undefined,
              rating: 1004,
              games: 18,
              streak: 0,
              decks: [],
              history: [
                {
                  title: "Algebra",
                  duel: 1,
                  before: 992,
                  after: 1004,
                  finished: 1700000600000,
                  level: "Hard",
                  rivalRating: 1330,
                  reviewPin: "234567",
                  place: 1,
                  entrants: 2,
                  tied: 1,
                },
                {
                  title: "Chemistry",
                  duel: 0,
                  place: 1,
                  entrants: 4,
                  tied: 1,
                  before: 1000,
                  after: 992,
                  finished: 1700000000000,
                  level: "Mixed",
                  rivalRating: 1090,
                },
              ],
            }
          : {
              people: [
                { name: "Jordan", accepted: 0, incoming: 1 },
                { name: "Amira", accepted: 1, incoming: 0 },
                { name: "Mira", accepted: 1, incoming: 0 },
                { name: "Miles", accepted: 1, incoming: 1 },
              ],
              sent: [],
              invites: dismissed
                ? []
                : [
                    {
                      sender: "Sam",
                      title: "Algebra",
                      level: "Easy",
                      room: "654321",
                      matchmaking: "paused",
                      duel: 1,
                      casual: 1,
                    },
                  ],
              code: "TESTPLAYER",
            },
    });
  });
  await page.route("**/join", async (route) =>
    route.fulfill({ response: await page.request.get("/") }),
  );
  await page.goto("/join");
  const summary = page.locator(".friendsPanel summary");
  await expect(summary).toHaveAccessibleName(
    "Friends · 1 friend request, 1 game invitation",
  );
  await expect(summary.getByRole("status")).toHaveText(
    "1 friend request, 1 game invitation",
  );
  await page.getByLabel("Game code").fill("Friend code: AB123-456CD");
  await page.getByRole("button", { name: "Use code in Friends" }).click();
  const transferred = page.getByLabel("Friend code", { exact: true });
  await expect(transferred).toBeFocused();
  await expect(transferred).toHaveValue("AB123456CD");
  const friendsSearch = page.getByRole("searchbox", { name: "Search friends" });
  await friendsSearch.fill(" MIRA ");
  await friendsSearch.press("Enter");
  await expect(
    page.getByRole("group", { name: "Mira", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await friendsSearch.fill("mi");
  const lastMatch = page.getByRole("group", { name: "Amira", exact: true });
  await friendsSearch.press("ArrowUp");
  await expect(lastMatch).toBeFocused();
  await page.keyboard.press("Home");
  await expect(page.getByRole("group", { name: "Miles" })).toBeFocused();
  await page.keyboard.press("End");
  await expect(lastMatch).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(friendsSearch).toBeFocused();
  await friendsSearch.press("Enter");
  const miles = page.getByRole("group", { name: "Miles" });
  await expect(miles).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("group", { name: "Mira", exact: true }),
  ).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(miles).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(friendsSearch).toBeFocused();
  await expect(page.getByRole("button", { name: "Add friend" })).toBeEnabled();
  await expect(
    page.getByRole("button", { name: "Accept", exact: true }),
  ).toHaveAccessibleDescription("Jordan");
  await expect(page.getByText(/Leave your current lobby/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Dismiss invitation from Sam" }),
  ).toHaveAccessibleDescription(
    "Algebra · Easy · Casual duel · No Elo change · Random search paused",
  );
  await expect(page.getByText("Random search paused")).toBeVisible();
  await expect(page.getByRole("link", { name: /Casual duel/ })).toHaveCount(0);
  await expect(page.locator('a[href="/join?pin=123456"]')).toBeVisible();
  const history = page.locator(".phoneRatings");
  await history.getByText("Recent competitive games").click();
  const career = history.getByLabel("Competitive career");
  await expect(career.locator("dd")).toHaveText(["18", "0"]);
  await expect(history.locator(":scope > summary")).toContainText("+4 Elo");
  await expect(history.getByRole("status")).toContainText(
    "Duels · 0 wins · 1 draw · 0 losses",
  );
  await expect(history.getByRole("status")).toContainText(
    "Knockout · First place in 1 of 1 (1 shared)",
  );
  await expect(history.locator("li")).toContainText([
    "Hard · Opponent · 1330 Elo",
    "Mixed · Opponent average · 1090 Elo",
  ]);
  await expect(history.getByRole("link")).toHaveCount(1);
  await expect(
    history.getByRole("link", { name: /Review Algebra duel/ }),
  ).toHaveAttribute("href", "/join?pin=234567");
  await expect(history.locator("li")).toContainText([
    "Duel tied for #1 of 2",
    "Knockout",
  ]);
  await expect(history.locator("time").first()).toHaveAttribute(
    "datetime",
    new Date(1700000600000).toISOString(),
  );
  for (const [name, delta] of [
    ["Duels", "+12 Elo"],
    ["Knockout", "-8 Elo"],
  ]) {
    await history.getByRole("button", { name }).click();
    await expect(history.locator("li")).toHaveCount(1);
    await expect(history.getByRole("status")).toContainText(delta);
    if (name === "Knockout")
      await expect(history.getByRole("status")).not.toContainText("Duels ·");
    await expect(career.locator("dd")).toHaveText(["18", "0"]);
    await expect(history.locator(":scope > summary")).toContainText("+4 Elo");
  }
  await history.getByRole("button", { name: "Clear history filters" }).click();
  await expect(history.getByRole("button", { name: "All" })).toBeFocused();
  await expect(
    history.getByRole("button", { name: "Clear history filters" }),
  ).toBeHidden();
  await expect(history.locator("li")).toHaveCount(2);
  await history
    .getByLabel("Filter results by subject")
    .selectOption("Chemistry");
  await expect(history.locator("li")).toHaveCount(1);
  await expect(history.getByRole("status")).toContainText("-8 Elo");
  await expect(
    history
      .getByRole("group", { name: "Filter recent games" })
      .getByRole("button"),
  ).toHaveText(["All (1)", "Duels (0)", "Knockout (1)"]);
  await expect(history.locator(":scope > summary")).toContainText("+4 Elo");
  await history.getByRole("button", { name: "Duels" }).click();
  await expect(history.locator('option[value="Chemistry"]')).toHaveText(
    "Chemistry (0)",
  );
  await expect(history.locator('option[value="Algebra"]')).toHaveText(
    "Algebra (1)",
  );
  await expect(history.getByRole("status")).toContainText(
    "No games match both filters.",
  );
  await history.getByRole("button", { name: "Clear history filters" }).click();
  await expect(history.getByLabel("Filter results by subject")).toBeFocused();
  await expect(history.locator("li")).toHaveCount(2);
  await history
    .getByLabel("Filter results by subject")
    .selectOption("Chemistry");
  await page.getByLabel("Game code").fill("001");
  inLobby = false;
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".resumeKnockout")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Random battle", exact: true })
    .click();
  await page.getByRole("searchbox", { name: "Search subjects" }).focus();
  inLobby = true;
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".resumeKnockout")).toBeFocused();
  inLobby = false;
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  await expect(page.locator(".resumeKnockout")).toHaveCount(0);
  await expect(page.getByLabel("Game code")).toBeFocused();
  await expect(page.getByLabel("Game code")).toHaveValue("001");
  await expect(page.getByRole("link", { name: /Casual duel/ })).toBeVisible();
  await page
    .getByRole("button", { name: "Dismiss invitation from Sam" })
    .click();
  await expect(friendsSearch).toBeFocused();
  await expect(summary).toHaveAccessibleName("Friends \u00b7 1 friend request");
  await expect(page.getByLabel("Game code")).toHaveValue("001");
  await transferred.fill("001-234");
  await expect(transferred).toHaveValue("001234");
  async function pasteInFriends(value: string) {
    await transferred.evaluate((element, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      element.dispatchEvent(
        new ClipboardEvent("paste", {
          clipboardData,
          bubbles: true,
          cancelable: true,
        }),
      );
    }, value);
  }
  await pasteInFriends("/join?pin=999999 Game code: 001234");
  await expect(transferred).toHaveValue("");
  await expect(page.getByText(/Ask the host which one/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Use as game code" }),
  ).toHaveCount(0);
  await pasteInFriends(
    "Study Duel · Biology\n/join?pin=001234\nGame code: 001234",
  );
  await expect(transferred).toHaveValue("001234");
  await transferred.press("Enter");
  await expect(
    page.getByRole("button", { name: "Use as game code" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByLabel("Game code")).toHaveValue("001234");
  await expect(page.getByLabel("Game code")).toBeFocused();
  await expect(transferred).toBeHidden();
  await expect(history.getByLabel("Filter results by subject")).toHaveValue(
    "Chemistry",
  );
  expect(await history.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(
    true,
  );
});

test("startup recovers in place after a network failure", async ({ page }) => {
  await page.route("**/api/home", (route) => route.abort(), { times: 2 });
  await page.goto("/");
  await page.getByRole("button", { name: "Retry connection" }).click();
  await expect(page.getByRole("alert")).toContainText("Check your connection");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(
    page.getByRole("searchbox", { name: "Search decks" }),
  ).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("a signed-in player can use a code without creating a guest", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.route("**/join", async (route) =>
    route.fulfill({ response: await page.request.get("/") }),
  );
  const writes: string[] = [];
  await page.route("**/api/phone", (route) => {
    const { action, code } = route.request().postDataJSON();
    if (action === "preview")
      return route.fulfill({
        json: {
          title: "Algebra",
          account: "studyplayer",
          capacity: 2,
          occupancy: 1,
          duel: true,
          level: "Hard",
          casual: code === "123456",
        },
      });
    if (action === "profile") return route.fulfill({ json: {} });
    writes.push(action);
    if (action === "joinAccount") return route.abort();
    return route.fulfill({ json: { room: "TEST1234" } });
  });
  await page.goto("/join");
  await page.getByLabel("Game code").fill("654321");
  const join = page.getByRole("button", { name: "Join as studyplayer" });
  await expect(join).toHaveAccessibleDescription(
    /Elo at stake.*signed-in account/,
  );
  await expect(
    page.getByRole("button", { name: "Join as guest" }),
  ).toBeVisible();
  const guestChoice = page.getByRole("button", { name: "Join as guest" });
  await expect(guestChoice).toHaveAccessibleDescription(
    /Only your guest Elo is at stake/,
  );
  await page.getByLabel("Game code").fill("123456");
  await expect(join).toHaveAccessibleDescription(
    /No Elo change.*Elo unchanged/,
  );
  await expect(guestChoice).toHaveAccessibleDescription(
    /Neither rating changes/,
  );
  await page.getByLabel("Game code").press("Enter");
  await expect(join).toBeFocused();
  expect(writes).toEqual([]);
  await join.press("Enter");
  await expect(page).toHaveURL(/room=TEST1234/);
  expect(writes).toEqual(["joinAccount", "resumeAccount"]);
});

test("a lost account join and recovery response restore the active room without a second join", async ({
  page,
}) => {
  await page.route("**/join", async (route) =>
    route.fulfill({ response: await page.request.get("/") }),
  );
  let joins = 0;
  await page.route("**/api/phone", (route) => {
    const { action } = route.request().postDataJSON();
    if (action === "profile") return route.fulfill({ json: {} });
    if (action === "preview")
      return route.fulfill({
        json: {
          account: "student",
          title: "Calculus",
          capacity: 2,
          occupancy: joins ? 2 : 1,
          duel: true,
          level: "Easy",
          active: !!joins,
          accountRoom: joins ? "ROOM123" : undefined,
        },
      });
    if (action === "joinAccount") joins++;
    return route.abort();
  });
  await page.goto("/join");
  await page.getByLabel("Game code").fill("456789");
  await page.getByRole("button", { name: "Join as student" }).click();
  const resume = page.getByRole("link", { name: "Resume as student" });
  await expect(resume).toBeFocused();
  await expect(resume).toHaveAttribute("href", "/?room=ROOM123");
  await expect(resume).toHaveAccessibleDescription(/Game in progress/);
  await expect(page.getByRole("alert")).toHaveCount(0);
  await expect(page.getByLabel("Nickname")).toHaveCount(0);
  expect(joins).toBe(1);
});

test("active guest membership restores resume even with an older profile", async ({
  page,
}) => {
  await page.route("**/join", async (route) =>
    route.fulfill({ response: await page.request.get("/") }),
  );
  const actions: string[] = [];
  await page.route("**/api/phone", (route) => {
    const { action } = route.request().postDataJSON();
    if (action === "profile")
      return route.fulfill({ json: { name: "Guest#123", rating: 1000 } });
    if (action === "friends")
      return route.fulfill({ json: { people: [], invites: [], sent: [] } });
    if (action === "preview")
      return route.fulfill({
        json: {
          guestMember: "Guest#123",
          account: "another",
          title: "Calculus",
          active: true,
          casual: true,
          duel: true,
          occupancy: 2,
          capacity: 2,
        },
      });
    actions.push(action);
    return route.abort();
  });
  await page.goto("/join");
  await page.getByLabel("Game code").fill("456789");
  const resume = page.getByRole("button", { name: "Resume game" });
  await expect(resume).toBeEnabled();
  await expect(resume).toHaveAccessibleDescription(/Game in progress.*Casual/);
  await expect(page.getByText("Join as another")).toHaveCount(0);
  await resume.click();
  await expect.poll(() => actions.length).toBeGreaterThan(0);
  expect(actions[0]).toBe("resume");
  expect(actions).not.toContain("enter");
});
test("mobile quick play needs no account for the daily round and keeps friend duels casual", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  const daily = page.getByRole("button", { name: /Daily warm-up/ });
  await expect(daily).toBeInViewport();
  await expect(
    page.getByRole("button", { name: "Play a friend" }),
  ).toBeInViewport();
  const subject = page.getByLabel("Duel subject");
  await expect(subject).toHaveAccessibleDescription(
    /No rating change · Sign in first/,
  );
  const totalSubjects = await subject.locator("option").count();
  await subject.selectOption("Physics");
  const more = page.getByRole("button", {
    name: "Ranked, Knockout & practice",
  });
  await more.click();
  await page.getByRole("button", { name: /Favorite on this browser/ }).click();
  const backToQuick = page.getByRole("button", { name: "Back to Quick play" });
  await backToQuick.click();
  await expect(subject.locator("optgroup").first()).toHaveAttribute(
    "label",
    "Favorites",
  );
  await expect(
    subject.locator("optgroup").first().locator("option"),
  ).toHaveAttribute("value", "Physics");
  await expect(subject.locator("option")).toHaveCount(totalSubjects);
  await expect(more).toBeFocused();
  await expect(subject).toHaveValue("Physics");
  await page.reload();
  await expect(subject).toHaveValue("Physics");
  await more.click();
  await page.getByRole("button", { name: /Favorite on this browser/ }).click();
  await backToQuick.click();
  await expect(subject).toHaveValue("Physics");
  await expect(more).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Find a rival" }),
  ).toHaveAccessibleDescription(
    /casual Physics duel.*7 mixed-difficulty questions.*Sign in first/,
  );
  await expect(
    page.getByText(/Live duel · 7 questions · 15s each/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Play a friend", exact: true }),
  ).toHaveAccessibleDescription(
    /Host a casual Physics duel.*7 mixed-difficulty questions/,
  );
  await page.getByRole("button", { name: "Find a rival" }).click();
  await page.getByText("Back to play").click();
  await expect(
    page.getByRole("button", { name: "Find a rival" }),
  ).toBeFocused();
  await expect(subject).toHaveValue("Physics");
  await daily.click();
  const panel = page.getByRole("region", { name: "Answer practice" });
  await expect(panel.getByRole("heading")).toHaveAccessibleDescription(
    /press Enter/,
  );
  for (let i = 1; i <= 7; i++) {
    await expect(panel.getByRole("heading")).toContainText(
      "Practice " + i + " of 7",
    );
    if (i === 1) {
      await panel.getByRole("heading").press("ArrowDown");
      await expect(panel.locator(".choice").first()).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(panel.locator("#practiceKeys")).toHaveCount(0);
    } else await panel.locator(".choice").first().click();
    await panel
      .getByText(i === 7 ? "Finish practice" : "Next practice question")
      .click();
  }
  await expect(panel.getByRole("heading")).toContainText("Practice complete");
  const subjects = panel.getByLabel("Explore a warm-up subject");
  await expect(subjects.locator("option")).toHaveCount(8);
  await panel.getByText("Back to play").click();
  await expect(daily).toBeFocused();
  await expect(subject).toHaveValue("Physics");
  await page.getByLabel("Duel subject").selectOption("Chemistry");
  await expect(
    page.getByRole("button", { name: "Play a friend" }),
  ).toHaveAccessibleDescription(/Host a casual Chemistry duel/);
  await page.getByRole("button", { name: "Play a friend" }).click();
  await register(page, "quickstudy");
  const confirmation = page.getByRole("heading", {
    name: "Chemistry · Casual duel",
  });
  await expect(confirmation).toBeFocused();
  await expect(confirmation).toHaveAccessibleDescription(/six-digit game code/);
  await page.keyboard.press("Tab");
  await expect(page.getByText("Create friend lobby")).toBeFocused();
  const launch = page.waitForRequest(
    (r) =>
      r.url().endsWith("/api/arena") && r.postDataJSON().action === "create",
  );
  await page.getByText("Create friend lobby").click();
  expect((await launch).postDataJSON()).toMatchObject({
    deck: "Chemistry",
    duel: true,
    casual: true,
    level: "Mixed",
  });
  await expect(page).toHaveURL(/room=/);
});

for (const existing of [true, false]) {
  test(
    "Quick play resumes a lobby " +
      (existing ? "at login" : "opened in another tab") +
      " and stays on home when it closes",
    async ({ page }) => {
      await page.goto("/");
      await page.getByLabel("Duel subject").selectOption("Astronomy");
      await page.getByRole("button", { name: "Find a rival" }).click();
      let active = existing;
      await page.route("**/api/home", async (route) => {
        const response = await route.fetch();
        const home = await response.json();
        if (active)
          home.room = {
            code: "123456",
            duel: true,
            casual: true,
            title: "Biology",
            level: "Easy",
            active: true,
          };
        await route.fulfill({ response, json: home });
      });
      await register(page, existing ? "quickresume" : "quickresumeother");
      if (!existing) {
        await expect(
          page.getByRole("heading", { name: "Astronomy · Casual duel" }),
        ).toBeFocused();
        active = true;
        await page.evaluate(() =>
          document.dispatchEvent(new Event("visibilitychange")),
        );
      }
      await expect(
        page.getByRole("link", { name: /Resume duel/ }),
      ).toBeFocused();
      active = false;
      await page.evaluate(() =>
        document.dispatchEvent(new Event("visibilitychange")),
      );
      await expect(page.getByLabel("Duel subject")).toHaveValue("Astronomy");
      await expect(
        page.getByRole("heading", { name: "Astronomy · Casual duel" }),
      ).toHaveCount(0);
    },
  );
}

test("backing out after sign-in keeps the quick duel subject without starting matchmaking", async ({
  page,
}) => {
  await page.goto("/");
  const subject = page.getByLabel("Duel subject");
  const rival = page.getByRole("button", { name: "Find a rival" });
  const searches: string[] = [];
  page.on("request", (request) => {
    if (
      request.url().endsWith("/api/arena") &&
      request.postDataJSON().action === "random"
    )
      searches.push(request.url());
  });
  await subject.selectOption("Astronomy");
  await rival.click();
  await register(page, "quickreturn");
  await expect(
    page.getByRole("heading", { name: "Astronomy · Casual duel" }),
  ).toHaveAccessibleDescription(/another player studying Astronomy/);
  await page.getByText("Back to play").click();
  await expect(rival).toBeFocused();
  await expect(subject).toHaveValue("Astronomy");
  await expect(rival).toHaveAccessibleDescription(
    /15 seconds each\. No rating change\.$/,
  );
  expect(searches).toHaveLength(0);
  await page.reload();
  await expect(subject).toHaveValue("Biology");
});

test("profile saves a preferred subject and avatar without adding a setup step", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Create an account").click();
  await register(page, "profiletester1234567");
  const chip = page.getByRole("button", { name: /Player profile for/ });
  await chip.click();
  const dialog = page.getByRole("dialog", { name: "profiletester1234567" });
  const subject = dialog.getByLabel("Quick play subject");
  await dialog.getByText("Subject ratings", { exact: true }).click();
  await expect(dialog.getByText(/Finish a competitive game/)).toBeVisible();
  const starterDeck = dialog.getByRole("button", { name: "Open Biology deck" });
  await expect(starterDeck).toBeVisible();
  await expect(subject).toHaveAccessibleDescription(
    /Current default · Biology/,
  );
  await dialog.getByRole("radio", { name: "Knight" }).press("ArrowRight");
  await expect(starterDeck).toBeHidden();
  await expect(dialog.getByRole("radio", { name: "Rocket" })).toBeChecked();
  await dialog.getByLabel("Quick play subject").selectOption("Physics");
  await expect(subject).toHaveAccessibleDescription(
    /Your default on every device/,
  );
  await page.route(
    "**/api/preferences",
    (route) =>
      route.fulfill({ status: 400, json: { error: "Please try again" } }),
    { times: 1 },
  );
  await dialog.getByText("Save profile").click();
  await expect(dialog.getByRole("alert")).toContainText("Please try again");
  let saves = 0;
  await page.route("**/api/preferences", async (route) => {
    saves++;
    if (saves === 2) await route.fetch();
    await route.abort();
  });
  await dialog.getByText("Save profile").click();
  await expect(dialog.getByRole("alert")).toContainText(
    "Couldn’t confirm your changes",
  );
  await expect(dialog.getByLabel("Quick play subject")).toHaveValue("Physics");
  await expect(dialog.getByRole("radio", { name: "Rocket" })).toBeChecked();
  await dialog.getByText("Save profile").click();
  await expect(chip).toBeFocused();
  expect(saves).toBe(2);
  await expect(page.getByLabel("Duel subject")).toHaveValue("Physics");
  await expect(page.getByLabel("Duel subject")).toHaveAccessibleDescription(
    "Casual · No rating change",
  );
  await page.route("**/api/home", async (route) => {
    const home = await (await route.fetch()).json();
    await route.fulfill({
      json: {
        ...home,
        subjectRatings: [
          { deck: "Physics", rating: 1100, games: 12 },
          { deck: "Calculus", rating: 1030, games: 5 },
          { deck: "Statistics", rating: 990, games: 7 },
          { deck: "Chemistry", rating: 1030, games: 23 },
        ],
      },
    });
  });
  await page.reload();
  await expect(chip.locator("i")).toHaveAttribute("data-avatar", "Rocket");
  await expect(page.getByLabel("Duel subject")).toHaveValue("Physics");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
  await chip.click();
  await dialog.getByText("Subject ratings (4)").click();
  await expect(subject).toHaveAccessibleDescription(
    /1100 subject Elo · 12 games/,
  );
  const sortRatings = dialog.getByLabel("Sort subject ratings");
  const topSubject = dialog.locator(".subjectStat").first();
  await expect(topSubject).toContainText("Physics");
  await sortRatings.selectOption("Lowest Elo");
  await expect(topSubject).toContainText("Statistics");
  await sortRatings.selectOption("Most played");
  await expect(topSubject).toContainText("Chemistry");
  await sortRatings.selectOption("Subject A–Z");
  await expect(topSubject).toContainText("Calculus");
  await subject.selectOption("Biology");
  await expect(subject).not.toHaveAccessibleDescription(/subject Elo/);
  await dialog.getByLabel("Quick play subject").selectOption("Chemistry");
  await expect(subject).toHaveAccessibleDescription(
    /1030 subject Elo · 23 games/,
  );
  await page.keyboard.press("Escape");
  await expect(page.getByLabel("Duel subject")).toHaveValue("Physics");
  await chip.click();
  await dialog.getByText("Sign out").click();
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
});

test("an expired daily pick never carries into the new challenge", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Create an account").click();
  await register(page, "midnightplayer");
  await page.getByRole("button", { name: /Daily warm-up/ }).click();
  await page.route(
    "**/api/challenge",
    async (route) => {
      const response = await route.fetch();
      const state = await response.json();
      await route.fulfill({ response, json: { ...state, day: state.day - 1 } });
    },
    { times: 1 },
  );
  await page.getByText(/Daily challenge · Friends leaderboard/).click();
  await page.getByText("Start challenge").click();
  const challenge = page.getByRole("region", { name: "Daily challenge" });
  await challenge.locator(".choice").first().click();
  await expect(challenge.getByRole("status")).toContainText(
    "A new daily challenge is ready",
  );
  await challenge.getByText("Start challenge").click();
  await expect(challenge.getByText("Question 1 of 7")).toBeFocused();
  await expect(challenge.getByRole("status")).toHaveCount(0);
  const view = await page.request.post("/api/challenge", {
    data: { action: "view", expectedName: "midnightplayer" },
  });
  const { day } = await view.json();
  const saved = await page.request.post("/api/challenge", {
    data: {
      action: "answer",
      expectedName: "midnightplayer",
      day,
      index: 0,
      choice: 1,
    },
  });
  expect((await saved.json()).index).toBe(1);
  const sync = page.waitForRequest("**/api/challenge");
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );
  expect((await sync).postDataJSON().action).toBe("view");
  await expect(challenge.getByText("Question 2 of 7")).toBeFocused();
  await expect(challenge.getByRole("status")).toContainText("Progress synced");
});

test("signed-in daily challenge recovers a lost answer and keeps Elo unchanged", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Create an account").click();
  await register(page, "dailyplayer");
  const dailyState = page.waitForResponse("**/api/challenge");
  await page.getByRole("button", { name: /Daily warm-up/ }).click();
  await page.getByText(/Daily challenge · Friends leaderboard/).click();
  const reset = new Date(
    ((await (await dailyState).json()).day + 1) * 86400000,
  ).toISOString();
  await expect(
    page.locator('[aria-label="Daily challenge"] time'),
  ).toHaveAttribute("datetime", reset);
  await page.getByText("Start challenge").click();
  const challenge = page.getByRole("region", { name: "Daily challenge" });
  await expect(challenge.getByText("Question 1 of 7")).toBeVisible();
  const topic =
    (await challenge.locator("#challengePrompt small").textContent()) ?? "";
  expect(topic.length).toBeGreaterThan(0);
  await page.route(
    "**/api/challenge",
    async (route) => {
      await route.fetch();
      await route.abort();
    },
    { times: 1 },
  );
  const heading = challenge.getByRole("heading", { level: 2 });
  await expect(heading).toBeFocused();
  await expect(heading).toHaveAccessibleDescription(/Choose with A–D or 1–4/);
  await expect(challenge.locator(".choice").first()).toHaveAttribute(
    "aria-keyshortcuts",
    "A 1",
  );
  const actions: string[] = [];
  page.on("request", (request) => {
    if (request.url().endsWith("/api/challenge"))
      actions.push(request.postDataJSON().action);
  });
  await heading.press("ArrowDown");
  await expect(challenge.locator(".choice").first()).toBeFocused();
  await page.keyboard.press("ArrowUp");
  await expect(challenge.locator(".choice").last()).toBeFocused();
  await challenge.getByText("Back to play").press("a");
  await expect(heading).toHaveText("Question 1 of 7");
  expect(actions).toEqual([]);
  await heading.focus();
  await page.keyboard.press("a");
  await expect(heading).toHaveText("Question 2 of 7");
  expect(actions).toEqual(["answer", "view"]);
  const savedAnswers = challenge.getByRole("progressbar", {
    name: "Daily answers saved",
  });
  for (let n = 2; n <= 7; n++) {
    await expect(challenge.getByText("Question " + n + " of 7")).toBeVisible();
    await expect(savedAnswers).toHaveAttribute("aria-valuenow", String(n - 1));
    await expect(savedAnswers.locator('[data-filled="true"]')).toHaveCount(
      n - 1,
    );
    await expect(heading).toBeFocused();
    if (n === 2) {
      await challenge.getByText("Back to play").click();
      await page.getByRole("button", { name: /Daily warm-up/ }).click();
      await page.getByText(/Daily challenge · Friends leaderboard/).click();
      await expect(heading).toHaveText("Question 2 of 7");
      await expect(heading).toBeFocused();
      // A background progress read must not consume the simulated lost write.
      await page.evaluate(() => {
        const original = window.fetch;
        window.fetch = (url, options) => {
          if (
            String(url).endsWith("/api/challenge") &&
            JSON.parse(String(options?.body)).action === "answer"
          ) {
            window.fetch = original;
            return Promise.reject(new TypeError("Offline"));
          }
          return original(url, options);
        };
      });
      const beforeDrop = actions.length;
      await page.keyboard.press("1");
      await expect(challenge.getByText(/Choose again/)).toBeVisible();
      expect(actions.slice(beforeDrop)).toEqual(["view"]);
      await expect(savedAnswers).toHaveAttribute(
        "aria-valuetext",
        "1 of 7 saved",
      );
      await expect(heading).toHaveText("Question 2 of 7");
      await expect(heading).toBeFocused();
      await page.route("**/api/challenge", (route) => route.abort(), {
        times: 2,
      });
      await page.keyboard.press("1");
      await expect(challenge.getByText("Sync progress")).toBeFocused();
      const beforeReconnect = actions.length;
      await page.evaluate(() => {
        window.dispatchEvent(new Event("online"));
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await expect(heading).toBeFocused();
      await expect(heading).toHaveText("Question 2 of 7");
      expect(actions.slice(beforeReconnect)).toEqual(["view"]);
      await page.route("**/api/challenge", (route) => route.abort(), {
        times: 2,
      });
      await page.keyboard.press("1");
      await expect(challenge.getByText("Sync progress")).toBeFocused();
      await page.keyboard.press("Enter");
      await expect(heading).toBeFocused();
      await page.keyboard.press("1");
    } else await challenge.locator(".choice").first().click();
  }
  await expect(challenge.getByText("#1 · You")).toBeVisible();
  await expect(challenge.getByText(/Day 1 complete/)).toBeVisible();
  await expect(challenge.locator("time")).toHaveAttribute("datetime", reset);
  await expect(challenge.getByText(/Friends appear when/)).toBeVisible();
  await challenge.getByRole("button", { name: "Refresh standings" }).click();
  await expect(challenge.getByRole("status")).toHaveText(
    "Standings refreshed. You’re #1 today.",
  );
  await expect(heading).toBeFocused();
  await challenge.getByText("Review answers").click();
  await expect(challenge.locator("details strong")).toHaveCount(7);
  await expect(challenge.locator("details strong").first()).toContainText(
    topic,
  );
  const score = await heading.innerText();
  const misses = 7 - Number(score[0]);
  await expect(challenge.getByText(/^Correct answer ·/)).toHaveCount(7);
  if (misses > 0 && misses < 7)
    await challenge.getByLabel(/Missed only/).check();
  await expect(challenge.locator("details strong")).toHaveCount(misses || 7);
  const practice = challenge.getByRole("button", {
    name: misses
      ? "Practice missed questions (" + misses + ")"
      : "Practice all seven",
  });
  let writes = 0;
  page.on("request", (request) => {
    if (
      request.url().endsWith("/api/challenge") &&
      request.postDataJSON().action === "answer"
    )
      writes++;
  });
  await practice.click();
  const retry = page.getByRole("region", { name: "Answer practice" });
  await expect(retry.getByRole("heading")).toContainText(
    "Practice 1 of " + (misses || 7),
  );
  await retry.locator(".choice").first().click();
  await retry.getByText("Back to results").click();
  await expect(practice).toBeFocused();
  await expect(challenge.locator("details strong").first()).toBeVisible();
  await expect(challenge.locator("details strong")).toHaveCount(misses || 7);
  const cardsButton = challenge.getByText(
    "Study flashcards (" + (misses || 7) + ")",
  );
  await cardsButton.click();
  const cards = page.getByRole("region", { name: "Flashcards" });
  await expect(
    cards.getByText("0 of " + (misses || 7) + " learned"),
  ).toBeVisible();
  await cards.getByText("Show answer").click();
  await cards.getByText("Back to results").click();
  await expect(cardsButton).toBeFocused();
  await expect(challenge.locator("details strong")).toHaveCount(misses || 7);
  await challenge.getByRole("button", { name: "Close answer review" }).click();
  await expect(challenge.getByText("Review answers")).toBeFocused();
  await expect(challenge.getByText("Review answers")).toBeInViewport();
  await expect(cardsButton).toBeHidden();
  await page.keyboard.press("Enter");
  await expect(cardsButton).toBeVisible();
  await expect(heading).toHaveText(score);
  await challenge.getByText("Back to play").click();
  await page.getByRole("button", { name: /Daily warm-up/ }).click();
  await page.getByText(/Daily challenge · Friends leaderboard/).click();
  await expect(heading).toHaveText(score);
  await challenge.getByText("Review answers").click();
  await challenge
    .getByRole("button", { name: "Open " + topic + " deck", exact: true })
    .click();
  await expect(page.locator(".deckBanner small")).toHaveText(topic);
  await expect(
    page.getByRole("button", { name: "Untimed practice" }),
  ).toBeVisible();
  expect(writes).toBe(0);
  expect(
    (await (await page.request.post("/api/home", { data: {} })).json()).user
      .games,
  ).toBe(0);
});
test("private classes open a shared subject from Friends on mobile", async ({
  page,
  browser,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Create an account").click();
  await register(page, "classowner");
  await expect(page.locator(".compactFriends")).toBeVisible();
  const saved = await page.request.post("/api/save", {
    data: {
      title: "Private physics",
      cards: Array.from({ length: 7 }, (_, i) => ({
        prompt: "Example " + i,
        choices: ["A", "B", "C", "D"],
        answer: 0,
        why: "Explanation",
      })),
    },
  });
  expect(saved.ok()).toBeTruthy();
  await page.reload();
  await page.locator(".compactFriends > summary").click();
  await page.getByRole("button", { name: /Private classes/ }).click();
  await page.getByLabel("New class subject").selectOption("Physics");
  await page.getByText("Create class", { exact: true }).click();
  await expect(
    page.getByText(/Created Physics. Copy the class code/),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy Physics class code" }),
  ).toBeFocused();
  await expect(page.locator(".classGroup b")).toHaveText(/^[A-F0-9]{12}$/);
  let code = await page.locator(".classGroup b").innerText();
  await page.getByText("Manage class deck").click();
  await page
    .getByLabel("Deck for Physics")
    .selectOption({ label: "Private physics" });
  await page.getByText("Pin deck", { exact: true }).click();
  const pinnedLink = page.getByRole("link", { name: /Preview class deck/ });
  await expect(pinnedLink).toBeFocused();
  const access = (await pinnedLink.getAttribute("href"))!.split("/").pop();
  await page.evaluate(() =>
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: undefined,
    }),
  );
  await page.getByRole("button", { name: "Copy Physics class code" }).click();
  const manual = page.getByLabel("Physics class code to copy");
  await expect(manual).toBeFocused();
  await expect(manual).toHaveValue(code);
  await manual.press("ArrowRight");
  await page.getByRole("button", { name: "Copy Physics class code" }).click();
  await expect(manual).toBeFocused();
  await expect(manual).toHaveJSProperty("selectionStart", 0);
  await expect(manual).toHaveJSProperty("selectionEnd", code.length);
  const entry = page.getByLabel("Class code", { exact: true });
  await entry.fill("ABG");
  await expect(entry).toHaveAttribute("aria-invalid", "true");
  await expect(entry).toHaveAccessibleDescription(/A–F and 0–9/);
  await entry.fill("AB-12");
  await expect(entry).toHaveAttribute("aria-invalid", "false");
  await expect(entry).toHaveAccessibleDescription("4 of 12 characters");
  await entry.fill("001234");
  await expect(entry).toHaveAccessibleDescription(/game code/);
  await expect(page.getByRole("button", { name: "Check code" })).toBeDisabled();
  await entry.fill("Study Duel friend code: ００１２３‑ABCDF");
  await expect(entry).toHaveAccessibleDescription(/Friend codes/);
  await entry.press("Enter");
  await expect(
    page.getByRole("button", { name: "Use as friend code", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Use as friend code", exact: true })
    .click();
  const transferred = page.getByLabel("Friend code", { exact: true });
  await expect(transferred).toBeFocused();
  await expect(transferred).toHaveValue("00123ABCDF");
  await expect(entry).toHaveValue("");
  await entry.fill(
    "Study Duel class code: " +
      code.slice(0, 6).toLowerCase() +
      "–" +
      code.slice(6),
  );
  await expect(entry).toHaveValue(code);
  await expect(entry).toHaveAccessibleDescription(
    /preview the class before joining/,
  );
  await expect(page.getByRole("button", { name: "Check code" })).toBeEnabled();
  await page.getByRole("button", { name: "Check code" }).click();
  await expect(
    page.getByText(/Physics · Organized by classowner/),
  ).toContainText("already in this class");
  await expect(page.getByRole("button", { name: "Join class" })).toHaveCount(0);
  const refreshClasses = page.getByRole("button", { name: "Refresh classes" });
  await refreshClasses.click();
  await expect(page.getByText("Classes refreshed.")).toBeVisible();
  await expect(refreshClasses).toBeFocused();
  await expect(entry).toHaveValue(code);
  await expect(page.getByRole("button", { name: "Go to class" })).toBeVisible();
  await page.getByText("Clear code", { exact: true }).click();
  await expect(entry).toBeFocused();
  await entry.fill(code);
  await entry.press("Enter");
  await page.getByRole("button", { name: "Go to class" }).click();
  await expect(page.getByText("Open Physics deck")).toBeFocused();
  await expect(entry).toHaveValue("");
  await expect(page.getByRole("button", { name: "Go to class" })).toHaveCount(
    0,
  );
  await entry.fill(code);
  await page.getByText("Classmates (1)").click();
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("Replace code", { exact: true }).click();
  await expect(page.getByText(/New Physics class code ready/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Copy Physics class code" }),
  ).toBeFocused();
  await expect(manual).toHaveCount(0);
  await expect(entry).toHaveValue("");
  await expect(page.locator(".classGroup b")).not.toHaveText(code);
  code = await page.locator(".classGroup b").innerText();
  const student = await browser.newPage({
    viewport: { width: 360, height: 740 },
  });
  await student.goto("/");
  await student.getByRole("button", { name: "Sign in" }).click();
  await student.getByText("Create an account").click();
  await register(student, "classstudent");
  await student.locator(".compactFriends > summary").click();
  const friendField = student.getByLabel("Friend code", { exact: true });
  await friendField.fill("Class code: " + code);
  await friendField.press("Enter");
  await expect(
    student.getByRole("button", { name: "Use as class code" }),
  ).toBeFocused();
  await student.getByRole("button", { name: "Use as class code" }).click();
  await expect(friendField).toHaveValue("");
  const preview = () =>
    student.request.post("/api/previewShare", { data: { token: access } });
  expect((await preview()).status()).toBe(400);
  const studentEntry = student.getByLabel("Class code", { exact: true });
  await expect(studentEntry).toBeFocused();
  await expect(studentEntry).toHaveValue(code);
  await expect(student.getByRole("button", { name: "Join class" })).toHaveCount(
    0,
  );
  await student.route("**/api/classes", (route) => route.abort(), { times: 1 });
  await studentEntry.press("Enter");
  await expect(student.locator(".classGroups [role=alert]")).toBeVisible();
  await expect(studentEntry).toBeFocused();
  await expect(studentEntry).toHaveValue(code);
  await studentEntry.press("Enter");
  await expect(
    student.getByText(/Physics · Organized by classowner/),
  ).toBeFocused();
  await student.keyboard.press("Tab");
  await expect(
    student.getByRole("button", { name: "Join class" }),
  ).toBeFocused();
  await student.keyboard.press("Enter");
  await expect(student.getByText("Open Physics deck")).toBeFocused();
  await expect(
    student.getByText("Joined Physics organized by classowner."),
  ).toBeVisible();
  await expect(student.getByText("Classmates (2)")).toBeVisible();
  await refreshClasses.click();
  await expect(page.getByText("Classmates (2)")).toBeVisible();
  await student.getByText("Classmates (2)").click();
  const physicsGroup = student.getByRole("group", {
    name: "Physics organized by classowner",
  });
  await expect(physicsGroup.getByText("classstudent (you)")).toBeVisible();
  const leave = student.getByRole("button", { name: "Leave class" });
  await expect(leave).toHaveAccessibleDescription(
    "Physics organized by classowner",
  );
  let confirmation = "";
  student.once("dialog", async (dialog) => {
    confirmation = dialog.message();
    await dialog.dismiss();
  });
  await leave.click();
  expect(confirmation).toContain("Physics organized by classowner");
  await expect(leave).toBeVisible();
  student.once("dialog", (dialog) => dialog.accept());
  await leave.click();
  await expect(
    student.getByText("You left Physics organized by classowner."),
  ).toBeVisible();
  await expect(studentEntry).toBeFocused();
  expect((await preview()).status()).toBe(400);
  await studentEntry.fill(code);
  await studentEntry.press("Enter");
  await student.getByRole("button", { name: "Join class" }).click();
  await student.getByRole("link", { name: /Preview class deck/ }).click();
  await expect(
    student.getByRole("heading", { name: "Private physics" }),
  ).toBeVisible();
  const authorHome = await (
    await page.request.post("/api/home", { data: {} })
  ).json();
  const deckId = authorHome.decks.find(
    (d: { title: string }) => d.title === "Private physics",
  ).id;
  const editor = await (
    await page.request.post("/api/edit", { data: { id: deckId } })
  ).json();
  expect(editor.pins).toEqual(["Physics"]);
  expect(
    (await page.request.post("/api/update", { data: editor })).ok(),
  ).toBeTruthy();
  expect((await preview()).ok()).toBeTruthy();
  expect(
    (
      await page.request.post("/api/update", {
        data: { ...editor, title: "Changed", pins: [] },
      })
    ).status(),
  ).toBe(400);
  expect((await preview()).ok()).toBeTruthy();
  await page.getByText("Unpin deck").click();
  await expect(page.getByText(/Deck unpinned. Classmates/)).toBeVisible();
  await expect(pinnedLink).toHaveCount(0);
  await expect(page.getByLabel("Deck for Physics")).toBeFocused();
  expect((await preview()).status()).toBe(400);
  expect(
    (
      await student.request.post("/api/copyShare", { data: { token: access } })
    ).status(),
  ).toBe(400);
  await student.close();
  await page.getByText("Open Physics deck").click();
  await expect(page.locator(".deckBanner")).toContainText("Physics");
  await page.getByRole("button", { name: "Deck library" }).click();
  const classDeck = page.locator('#library [data-deck="Physics"]');
  await expect(classDeck).toBeFocused();
  await expect(classDeck).toBeInViewport();
});

test("community search keeps results through a failed page and focuses the first new deck", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByText("Create an account").click();
  await register(page, "browsestudent");
  let tries = 0;
  let release!: () => void;
  const slow = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/community", async (route) => {
    const { query, before } = route.request().postDataJSON();
    if (query === "slow") await slow;
    if (before && ++tries === 1) return route.abort();
    return route.fulfill({
      json: {
        decks:
          query === "cells"
            ? [
                {
                  revision: before ? "two" : "one",
                  title: before ? "Cells two" : "Cells one",
                  count: 7,
                },
              ]
            : [],
        next: query === "cells" && !before ? 10 : undefined,
      },
    });
  });
  await page.getByText("Community decks", { exact: true }).click();
  await expect(page.getByText("No reviewed decks yet.")).toBeVisible();
  const search = page.getByLabel("Search community decks");
  await search.fill("slow");
  await search.press("Enter");
  await expect(page.getByText("Checking library…")).toBeVisible();
  await search.fill("cells");
  await search.press("Enter");
  await expect(page.getByRole("link", { name: /Cells one/ })).toBeVisible();
  const stale = page.waitForResponse(
    (response) =>
      response.url().endsWith("/api/community") &&
      response.request().postDataJSON().query === "slow",
  );
  release();
  await (await stale).finished();
  await page.getByText("Show more decks").click();
  await expect(page.getByText("Retry loading decks")).toBeVisible();
  await expect(page.getByRole("link", { name: /Cells one/ })).toBeVisible();
  await expect(search).toHaveValue("cells");
  await search.fill("physics");
  await expect(page.getByText("Retry loading decks")).toHaveCount(0);
  await expect(page.getByText("Refresh decks")).toHaveCount(0);
  await expect(page.getByText("Show more decks")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Cells one/ })).toBeVisible();
  await search.fill("cells");
  await page.getByText("Retry loading decks").click();
  await expect(page.getByRole("link", { name: /Cells two/ })).toBeFocused();
  const backToSearch = page.getByRole("button", {
    name: "Back to deck search",
  });
  await backToSearch.click();
  await expect(search).toBeFocused();
  await expect(search).toBeInViewport();
  await expect(search).toHaveValue("cells");
  await search.press("ArrowUp");
  await page.keyboard.press("Escape");
  await expect(search).toBeFocused();
  const firstDeck = page.getByRole("link", { name: /Cells one/ });
  const lastDeck = page.getByRole("link", { name: /Cells two/ });
  await search.press("ArrowUp");
  await expect(lastDeck).toBeFocused();
  await lastDeck.press("Home");
  await expect(firstDeck).toBeFocused();
  await firstDeck.press("End");
  await expect(lastDeck).toBeFocused();
  await lastDeck.press("ArrowUp");
  await firstDeck.press("ArrowUp");
  await expect(search).toBeFocused();
  await search.press("ArrowDown");
  await expect(firstDeck).toBeFocused();
  const summary = page.getByText("Community decks", { exact: true });
  await summary.click();
  await expect(search).toBeHidden();
  await summary.click();
  await expect(page.getByRole("link", { name: /Cells two/ })).toBeVisible();
  await expect(search).toHaveValue("cells");
  await search.clear();
  await expect(page.getByText("No reviewed decks yet.")).toBeVisible();
  await expect(firstDeck).toBeHidden();
  await expect(search).toBeFocused();
  await search.fill("cells");
  await search.press("Enter");
  await expect(firstDeck).toBeVisible();
  await search.press("Escape");
  await expect(search).toBeFocused();
  await expect(search).toHaveValue("");
  await expect(page.getByText("No reviewed decks yet.")).toBeVisible();
  await expect(backToSearch).toBeHidden();
  await search.press("Escape");
  await expect(search).toBeHidden();
  await expect(summary).toBeFocused();
});

test("beginners can back out of account setup without losing deck choices or starting a creation flow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto("/");
  const create = page.getByText("New deck", { exact: true });
  await create.click();
  await expect(page.getByPlaceholder("Player name")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(create).toBeFocused();
  const personal = page.getByRole("button", { name: "My decks", exact: true });
  await personal.click();
  await page.getByLabel("Sort decks").selectOption("Subject A–Z");
  const createPersonal = page.getByRole("button", {
    name: "Create a deck",
    exact: true,
  });
  await createPersonal.click();
  await page.getByText("Back to play").click();
  await expect(createPersonal).toBeFocused();
  await expect(personal).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByLabel("Sort decks")).toHaveValue("Subject A–Z");
  await page.getByText("Clear filters", { exact: true }).click();
  await page.locator("#library").getByText("Our solar system").click();
  const hard = page.getByRole("button", { name: /^Hard/ });
  await hard.click();
  await page
    .locator(".liveHeading")
    .getByRole("button", { name: "Practice" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Play on your schedule" }),
  ).toBeFocused();
  await expect(
    page.getByRole("button", { name: "Untimed practice" }),
  ).toBeInViewport();
  await expect(hard).toHaveAttribute("aria-pressed", "true");
  for (const mode of ["Solo practice", "Untimed practice", "Random battle"]) {
    const button = page.getByRole("button", { name: new RegExp("^" + mode) });
    await button.click();
    await expect(page.locator(".playerForm p")).toContainText(mode);
    await expect(page.locator(".playerForm p")).toContainText(
      "Astronomy · Hard",
    );
    await page.getByText("Back to play").click();
    await expect(button).toBeFocused();
    await expect(hard).toHaveAttribute("aria-pressed", "true");
  }
  await page.getByText("Deck library", { exact: true }).click();
  const login = page.getByRole("button", { name: "Sign in", exact: true });
  const search = page.getByRole("searchbox", { name: "Search decks" });
  await search.fill("derivatives");
  await login.click();
  await page.getByText("Back to play").click();
  await expect(login).toBeFocused();
  await expect(search).toHaveValue("derivatives");
  await page.getByRole("button", { name: /Daily warm-up/ }).click();
  await page.getByText("Back to play").click();
  await expect(search).toHaveValue("derivatives");
  await page.locator("#quickMore").click();
  await page.getByText("Back to Quick play").click();
  await expect(search).toHaveValue("derivatives");
  await login.click();
  const loginName = page.getByLabel("Player name", { exact: true });
  await loginName.fill("sky");
  await loginName.press("Enter");
  const loginPassword = page.getByLabel("Password", { exact: true });
  await expect(loginPassword).toBeFocused();
  await loginPassword.fill("short");
  await expect(loginPassword).toHaveAccessibleDescription(
    "Use at least 8 characters.",
  );
  await loginPassword.clear();
  await page.getByText("Create an account").click();
  const playerName = page.getByLabel("Player name", { exact: true });
  await playerName.fill("a b");
  await expect(playerName).toHaveAccessibleDescription(/Spaces/);
  await playerName.fill(" Sky Blüé! ");
  await playerName.press("Enter");
  await expect(
    page.getByRole("button", { name: "Use Sky_Blue", exact: true }),
  ).toBeFocused();
  await expect(playerName).toHaveValue(" Sky Blüé! ");
  await page.keyboard.press("Enter");
  await expect(playerName).toHaveValue("Sky_Blue");
  await expect(playerName).toBeFocused();
  await expect(playerName).toHaveAttribute("aria-invalid", "false");
  await page.keyboard.type("ab");
  await expect(playerName).toHaveValue("ab");
  await expect(playerName).toHaveAccessibleDescription(
    "Add one more character.",
  );
  await playerName.fill("ab_");
  await expect(playerName).toHaveAttribute("aria-invalid", "false");
  const password = page.getByLabel("Password", { exact: true });
  await password.fill("short");
  await expect(password).toHaveAccessibleDescription(
    "Use at least 8 characters.",
  );
  await password.evaluate((field) =>
    field.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, modifierCapsLock: true }),
    ),
  );
  await expect(password).toHaveAccessibleDescription(/Caps Lock is on/);
  await password.blur();
  await expect(password).toHaveAccessibleDescription(
    "Use at least 8 characters.",
  );
  await password.fill("synthetic-only");
  await expect(password).not.toHaveAttribute("aria-invalid", "true");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(password).toHaveAttribute("type", "text");
  await password.press("Escape");
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toBeFocused();
  await page.getByRole("button", { name: "Show password" }).click();
  await page.getByRole("button", { name: "Hide password" }).click();
  await expect(password).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show password" }).click();
  await page.keyboard.press("Shift+Tab");
  await expect(password).toBeFocused();
  await expect(password).toHaveAttribute("type", "text");
  await page.keyboard.press("Shift+Tab");
  await expect(playerName).toBeFocused();
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("synthetic-only");
  for (const event of ["blur", "pagehide"]) {
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(password).toHaveAttribute("type", "text");
    await page.evaluate((type) => window.dispatchEvent(new Event(type)), event);
    await expect(password).toHaveAttribute("type", "password");
    await expect(password).toHaveValue("synthetic-only");
  }
  await page.getByRole("button", { name: "Show password" }).click();
  await page.getByText("Already playing? Sign in").click();
  await expect(password).toHaveAttribute("type", "password");
  await expect(password).toHaveValue("synthetic-only");
  await page.getByText("Create an account").click();
  await register(page, "cancelnewdeck");
  await expect(page.getByLabel("Duel subject")).toBeVisible();
  await expect(page.getByLabel("Deck title")).toHaveCount(0);
});

test("practice again starts seven more questions at the same difficulty without Elo", async ({
  page,
}) => {
  await page.goto("/");
  await page.locator("#library").getByText("Our solar system").click();
  await page.getByText("Untimed practice").click();
  await register(page, "practicerepeat");
  const resumePractice = page.getByRole("button", {
    name: "Untimed practice",
    exact: true,
  });
  await expect(resumePractice).toBeFocused();
  await expect(resumePractice).toBeInViewport();
  await page.getByRole("button", { name: /^Hard/ }).click();
  await expect(
    page.getByRole("button", { name: "Solo practice", exact: true }),
  ).toHaveAccessibleDescription(
    "Hard · 15 seconds per question · No rating change",
  );
  await expect(
    page.getByRole("button", { name: "Untimed practice", exact: true }),
  ).toContainText("Hard · Take your time");
  await page.getByText("Untimed practice").click();
  const previous = await round(page, "Hard");
  const url = page.url();
  await page.getByRole("button", { name: "Practice again · Untimed" }).click();
  await expect(page.getByText("Untimed", { exact: true })).toBeVisible();
  expect(page.url()).not.toBe(url);
  const next = await round(page, "Hard");
  expect(next.some((prompt) => previous.includes(prompt))).toBe(false);
  await expect(page.getByText("Practice complete")).toBeVisible();
  await page.goto("/");
  const recent = (
    await (await page.request.post("/api/home", { data: {} })).json()
  ).matches;
  const score = recent[0].score + recent[1].score;
  await expect(
    page.getByRole("status", { name: "Recent accuracy" }),
  ).toHaveText(
    Math.round((100 * score) / 14) +
      "% accuracy · " +
      score +
      " of 14 correct across 2 completed rounds",
  );
  expect(
    (await (await page.request.post("/api/home", { data: {} })).json()).user
      .games,
  ).toBe(0);
});

test("a guest can explore any subject from the completed warm-up", async ({
  page,
}) => {
  await page.goto("/");
  const warmup = page.waitForResponse("**/api/warmup");
  await page.getByRole("button", { name: /Daily warm-up/ }).click();
  const panel = page.getByRole("region", { name: "Answer practice" });
  const cards: {
    subject: string;
    answer: string;
    choices: string[];
    prompt: string;
    why: string;
  }[] = await (await warmup).json();
  for (let i = 0; i < 7; i++) {
    const card = cards[i];
    await expect(panel.getByRole("heading")).toContainText(card.subject);
    if (i === 2) {
      await panel.getByText("Show answer and retry later").click();
      await expect(panel.getByRole("status")).toContainText("Saved for retry");
      await expect(panel.getByRole("status")).toContainText(card.why);
    } else {
      const pick =
        i === 5
          ? card.choices.find((choice) => choice !== card.answer)!
          : card.answer;
      await panel.getByRole("button", { name: pick, exact: true }).click();
    }
    await panel
      .getByText(i === 6 ? "Finish practice" : "Next practice question")
      .click();
  }
  const picker = panel.getByLabel("Explore a warm-up subject");
  const remaining = picker.locator(
    'optgroup[label="Still to practice"] option',
  );
  await expect(remaining).toHaveText([cards[2].subject, cards[5].subject]);
  await panel.getByText(/Review this pass’s mistakes/).click();
  await expect(panel.getByText("Answer revealed")).toBeVisible();
  await expect(
    panel.getByRole("button", { name: "Open " + cards[2].subject + " deck" }),
  ).toBeVisible();
  await expect(panel).not.toContainText("Time expired");
  await panel.getByText("Retry remaining (2)").click();
  await panel
    .getByRole("button", { name: cards[2].answer, exact: true })
    .click();
  await panel.getByText("Next practice question").click();
  await panel
    .getByRole("button", {
      name: cards[5].choices.find((c) => c !== cards[5].answer)!,
      exact: true,
    })
    .click();
  await panel.getByText("Finish practice").click();
  await expect(remaining).toHaveText([cards[5].subject]);
  await expect(panel).toContainText(
    "First pass · 5 of 7 correct. 1 of 2 solved on retries.",
  );
  const solved = panel
    .locator("details")
    .filter({ hasText: "Review solved questions (6)" });
  await expect(solved.locator(".answer-review").first()).toBeHidden();
  await solved.locator("summary").first().click();
  await expect(solved).toContainText(cards[2].prompt);
  await expect(solved).toContainText(cards[2].why);
  await expect(solved.getByText("Solved on retry")).toHaveCount(1);
  await expect(
    solved.locator(".answer-review").filter({ hasText: "Solved on retry" }),
  ).toContainText(cards[2].prompt);
  await expect(
    solved.getByRole("button", { name: "Open " + cards[2].subject + " deck" }),
  ).toBeVisible();
  await expect(solved).not.toContainText(cards[5].prompt);
  await expect(picker.locator('optgroup[label="Solved"] option')).toHaveCount(
    6,
  );
  await panel.getByText(/Review this pass’s mistakes/).click();
  await panel
    .getByRole("button", { name: "Open " + cards[5].subject + " deck" })
    .click();
  await expect(page.locator(".deckBanner small")).toHaveText(cards[5].subject);
  await expect(
    page.getByRole("button", { name: "Untimed practice" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Deck library" }).click();
  await expect(page.locator("#library .tile:focus small")).toHaveText(
    cards[5].subject,
  );
});
