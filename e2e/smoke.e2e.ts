import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { adminClient, newTestUser, readTestUser } from "./test-user";

// WCAG 2.1 A and AA rules. Any violation fails the test and is listed in the error.
async function expectNoAxeViolations(page: Page): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  const summary = violations.map((v) => `${v.id} (${v.impact}): ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`);
  expect(summary, `axe violations on ${page.url()}`).toEqual([]);
}

async function open(page: Page, path: string): Promise<void> {
  const response = await page.goto(path);
  expect(response?.status(), `status of ${path}`).toBeLessThan(400);
  await expect(page.locator("h1").first()).toBeVisible();
}

// Training and Activity on Progress are closed at first. A click before the page is live can be lost, so it is tried again.
async function openPart(page: Page, title: "Training" | "Activity"): Promise<void> {
  const part = page.locator("main details", { has: page.getByRole("heading", { level: 2, name: title, exact: true }) });
  await expect(async () => {
    if ((await part.getAttribute("open")) === null) await part.locator("summary").first().click({ timeout: 1000 });
    await expect(part).toHaveAttribute("open", "", { timeout: 1000 });
  }).toPass();
}

// The workout form starts again from the browser's draft once it hydrates, which drops text typed before
// that. Filling until the form's own draft holds the value proves the field is live.
async function fillDuration(page: Page, value: string): Promise<void> {
  const field = page.getByLabel("Duration (minutes)");
  await expect(async () => {
    await field.fill(value);
    await expect
      .poll(() => page.evaluate(() => window.localStorage.getItem("rvfit-workout-drafts")), { timeout: 1000 })
      .toContain(`"duration":"${value}"`);
  }).toPass();
}

// Meal details open only once the form is running in the browser, so the date is filled in a live form.
async function fillMealDate(page: Page, date: string): Promise<void> {
  await expect(async () => {
    await page.getByRole("button", { name: "Change meal details" }).click({ timeout: 1000 });
    await expect(page.getByLabel("Date")).toBeVisible({ timeout: 1000 });
  }).toPass();
  await page.getByLabel("Date").fill(date);
}

// The shared user's current target, as the pages show it ("2,000"). Other tests may have saved a new one.
async function savedTarget(): Promise<string> {
  const { data } = await adminClient()
    .from("calorie_targets")
    .select("target_kcal")
    .eq("user_id", readTestUser().id)
    .order("created_at", { ascending: false })
    .limit(1)
    .single();
  return Number(data!.target_kcal).toLocaleString("en-US");
}

// Where a new workout opens after Save.
const finishUrl = /\/workouts\/log\/[0-9a-f-]{36}\/done$/;

const publicPages = ["/", "/login", "/signup", "/forgot-password", "/start", "/calculate", "/manual", "/privacy", "/terms", "/glossary"];
const signedInPages = ["/dashboard", "/week", "/meals", "/meals/new", "/foods", "/foods/new", "/workouts", "/progress", "/profile", "/profile/target", "/meals/settings", "/workouts/plan", "/account"];

test.describe("guest", () => {
  for (const path of publicPages) {
    test(`${path} loads with no accessibility violations`, async ({ page }) => {
      await open(page, path);
      await expectNoAxeViolations(page);
    });
  }

  test("the web app manifest and its icons are served", async ({ request }) => {
    const response = await request.get("/manifest.webmanifest");
    expect(response.status()).toBe(200);
    const manifest = (await response.json()) as { name: string; display: string; icons: { src: string; sizes: string }[] };
    expect(manifest.name).toBe("RvFit");
    expect(manifest.display).toBe("standalone");
    expect(manifest.icons.map((icon) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    for (const icon of manifest.icons) {
      const image = await request.get(icon.src);
      expect(image.status(), icon.src).toBe(200);
      expect(image.headers()["content-type"]).toBe("image/png");
    }
  });

  test("the health check reaches the database and answers GET and HEAD for an uptime monitor", async ({ request }) => {
    const get = await request.get("/api/health");
    expect(get.status()).toBe(200);
    expect(await get.json()).toEqual({ status: "ok" });
    const head = await request.head("/api/health");
    expect(head.status()).toBe(200);
    expect(await head.text()).toBe("");
  });

  test("the landing FAQ shows the plan line and opens an answer from the keyboard", async ({ page }) => {
    await open(page, "/");
    const faq = page.getByRole("region", { name: "Before you start" });
    await expect(faq.getByText("A starting estimate, not a promise. Review your weight trend over time, then decide whether to edit your target.", { exact: true })).toBeVisible();
    const question = faq.locator("summary", { hasText: "Do I need an account?" });
    const answer = faq.getByText("A free account saves your targets", { exact: false });
    await expect(answer).toBeHidden();
    await question.focus();
    await page.keyboard.press("Enter");
    await expect(answer).toBeVisible();
    await expect(faq.getByRole("link", { name: "Get my starting estimate" })).toBeVisible();
  });

  test("an empty calculator marks every missing field and moves to the first, with nothing assumed", async ({ page }) => {
    await open(page, "/start");
    // A click before the page is live is lost, so try until the links open.
    await expect(async () => {
      await page.getByLabel("I am 18 or older").check({ timeout: 1000 });
      await expect(page.getByRole("link", { name: "Calculate my estimate" })).toBeVisible({ timeout: 1000 });
    }).toPass();
    await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
    await page.getByRole("link", { name: "Calculate my estimate" }).click();
    await expect(page.getByLabel("Age")).toBeVisible();
    await expect(page.locator("input:checked, .choice[aria-pressed=true]")).toHaveCount(0);

    await page.getByRole("button", { name: "See my estimate" }).click();
    for (const message of ["Enter your age.", "Enter your height.", "Enter your current weight.", "Choose Male or Female for the calorie formula.", "Choose an activity level.", "Choose a goal."]) {
      await expect(page.getByText(message, { exact: true })).toBeVisible();
    }
    await expect(page.getByLabel("Age")).toBeFocused();
    await expectNoAxeViolations(page);

    await page.getByLabel("Age").fill("30");
    await expect(page.getByText("Enter your age.")).toHaveCount(0);
    await page.getByLabel("Height (cm)").fill("180");
    await page.getByLabel("Current weight (kg)").fill("80");
    await page.getByRole("button", { name: "male", exact: true }).click();
    await page.getByRole("radio").nth(1).check();
    await page.getByRole("button", { name: /^Lose/ }).click();
    await page.getByRole("button", { name: "See my estimate" }).click();
    await expect(page.getByText("Choose how fast.")).toBeVisible();
    await page.getByRole("group", { name: "How fast?" }).getByRole("button").first().click();
    await page.getByRole("button", { name: "See my estimate" }).click();
    await expect(page).toHaveURL(/\/results/);
    await expect(page.getByRole("link", { name: "Maintenance" })).toHaveAttribute("href", "/glossary#maintenance");
    await page.getByRole("link", { name: "macros" }).click();
    await expect(page).toHaveURL(/\/glossary#macros/);
    await expect(page.locator("#macros")).toBeInViewport();
  });

  test("a signed-in page sends a guest to log in", async ({ page }) => {
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});

// Local Supabase catches every auth email in Mailpit instead of sending it.
const mailpitUrl = process.env.MAILPIT_URL ?? "http://127.0.0.1:54324";

async function confirmationLink(email: string): Promise<string> {
  let link = "";
  await expect
    .poll(async () => {
      const search = await fetch(`${mailpitUrl}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`);
      const { messages } = (await search.json()) as { messages: { ID: string }[] };
      if (!messages.length) return "";
      const message = (await (await fetch(`${mailpitUrl}/api/v1/message/${messages[0].ID}`)).json()) as { Text: string };
      link = message.Text.match(/https?:\/\/\S+\/auth\/v1\/verify\?[^\s)\]]+/)?.[0] ?? "";
      return link;
    }, { message: `confirmation email for ${email}`, timeout: 15_000 })
    .not.toBe("");
  return link;
}

test.describe("sign up", () => {
  test("a new account is confirmed through the emailed link and lands on Today", async ({ page }) => {
    const { email, password } = newTestUser();
    const admin = adminClient();
    try {
      await open(page, "/signup");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByLabel("Confirm password").fill(password);
      await page.getByRole("button", { name: "Create account" }).click();
      await expect(page.getByText(`We sent a confirmation link to ${email}.`)).toBeVisible();

      // The link goes to Supabase, which sends the browser back to /auth/callback with a code.
      await page.goto(await confirmationLink(email));
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(page.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();
    } finally {
      const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const user = data.users.find((candidate) => candidate.email === email);
      if (user) await admin.auth.admin.deleteUser(user.id);
    }
  });
});

test.describe("target setup", () => {
  test("a signed-in user without a target sets one inside the app and saves it", async ({ page }) => {
    const { email, password } = newTestUser();
    const admin = adminClient();
    const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const userId = created.user.id;
    const menu = page.getByRole("navigation", { name: "Main" });
    try {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page).toHaveURL(/\/dashboard/);
      await page.getByRole("link", { name: "Get my estimate" }).click();
      await expect(page).toHaveURL(/\/start/);
      await expect(menu).toBeVisible();
      await expectNoAxeViolations(page);
      await expect(async () => {
        await page.getByLabel("I am 18 or older").check({ timeout: 1000 });
        await expect(page.getByRole("link", { name: "Enter my own target" })).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("link", { name: "Enter my own target" }).click();
      await expect(menu).toBeVisible();
      await page.getByRole("button", { name: "See my target" }).click();
      await expect(page.getByText("Enter a calorie target.")).toBeVisible();
      await expect(page.getByLabel("Calorie target (kcal)")).toBeFocused();
      await page.getByLabel("Calorie target (kcal)").fill("2100");
      await page.getByLabel("Current weight (kg)").fill("80");
      await page.getByRole("button", { name: "See my target" }).click();
      await expect(page).toHaveURL(/\/results/);
      await expect(menu).toBeVisible();
      await page.getByRole("link", { name: "Save to my account" }).click();
      await expect(page.getByText("Your targets are saved to your account.")).toBeVisible();
      const { data: targets } = await admin.from("calorie_targets").select("target_kcal").eq("user_id", userId);
      expect(targets).toEqual([{ target_kcal: 2100 }]);

      // Change target never assumes the goal that an own target does not have.
      await open(page, "/profile/target");
      await expect(async () => {
        await page.getByRole("button", { name: "Calculate from my details" }).click({ timeout: 1000 });
        await expect(page.getByLabel("Age", { exact: true })).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("button", { name: "Recalculate" }).click();
      await expect(page.getByText("Choose a goal.")).toBeVisible();
      await expect(page.getByLabel("Age", { exact: true })).toBeFocused();
      await expectNoAxeViolations(page);
    } finally {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    }
  });
});

test.describe("account deletion", () => {
  test("Delete everything removes the account with its steps, sleep, other activity and own foods", async ({ page }) => {
    const { email, password } = newTestUser();
    const admin = adminClient();
    const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const userId = created.user.id;
    const rowCount = async (table: "daily_activity" | "activity_logs") =>
      (await admin.from(table).select("id", { count: "exact", head: true }).eq("user_id", userId)).count;
    try {
      const today = new Date().toLocaleDateString("en-CA");
      await admin.from("daily_activity").insert({ user_id: userId, on_date: today, steps: 5000, sleep_minutes: 420 });
      await admin.from("activity_logs").insert({ user_id: userId, performed_on: today, activity_key: "cycling", minutes: 20 });
      expect(await rowCount("daily_activity")).toBe(1);
      expect(await rowCount("activity_logs")).toBe(1);
      // An own food that is in a meal, so the food cannot go before the meal.
      const { data: food } = await admin.from("foods").insert({ owner_id: userId, name: "Lumpia", kcal_per_100g: 250, protein_g_per_100g: 9, carbs_g_per_100g: 22, fat_g_per_100g: 14 }).select("id").single();
      const { data: meal } = await admin.from("meals").insert({ user_id: userId, meal_date: today, label: "Meal 1" }).select("id").single();
      expect((await admin.from("meal_items").insert({ meal_id: meal!.id, food_id: food!.id, grams: 100 })).error).toBeNull();

      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      await open(page, "/profile");
      await page.getByRole("button", { name: "Delete my account and data" }).click();
      await expect(page.getByText("steps, sleep, and other activity", { exact: false })).toContainText("your own foods");
      await page.getByRole("button", { name: "Delete everything" }).click();
      await expect(page).toHaveURL(/\?account=deleted/);

      expect((await admin.auth.admin.getUserById(userId)).data.user).toBeNull();
      expect(await rowCount("daily_activity")).toBe(0);
      expect(await rowCount("activity_logs")).toBe(0);
      expect((await admin.from("foods").select("id").eq("owner_id", userId)).data).toEqual([]);
      expect((await admin.from("meal_items").select("id").eq("food_id", food!.id)).data).toEqual([]);
    } finally {
      await admin.auth.admin.deleteUser(userId).catch(() => undefined);
    }
  });
});

test.describe("log out", () => {
  test("Log out works after a log-out in the phone app ended every session", async ({ page }) => {
    const { email, password } = newTestUser();
    const admin = adminClient();
    const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    try {
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page).toHaveURL(/\/dashboard/);
      await page.evaluate(() => window.localStorage.setItem("rvfit-meal-drafts", "{}"));
      // Log out is on Me.
      await open(page, "/profile");

      // The phone app's Log out ends every session of the account (a global sign-out).
      const phone = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "", process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "", {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      expect((await phone.auth.signInWithPassword({ email, password })).error).toBeNull();
      expect((await phone.auth.signOut({ scope: "global" })).error).toBeNull();

      await expect(async () => {
        await page.getByRole("button", { name: "Log out" }).click({ timeout: 1000 });
        await expect(page).toHaveURL(/\/login/, { timeout: 2000 });
      }).toPass();
      expect(await page.evaluate(() => window.localStorage.getItem("rvfit-meal-drafts"))).toBeNull();
      await page.goto("/dashboard");
      await expect(page).toHaveURL(/\/login/);
    } finally {
      await admin.auth.admin.deleteUser(created.user.id).catch(() => undefined);
    }
  });
});

test.describe("settings", () => {
  test("food settings, training plan and target are changed apart, and Me stays short", async ({ page }) => {
    const { email, password } = newTestUser();
    const admin = adminClient();
    const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw error;
    const user_id = created.user.id;
    const saved = async () => (await admin.from("user_preferences").select("allergy_tags, experience, equipment, training_days").eq("user_id", user_id).maybeSingle()).data;
    const avoided = async () => (await admin.from("user_avoided_foods").select("food_id").eq("user_id", user_id)).data ?? [];
    try {
      const phone = (page.viewportSize()?.width ?? 0) < 768;
      if (phone) await page.setViewportSize({ width: 390, height: 844 });
      await page.goto("/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      // Food settings first, for someone who has saved neither. It asks nothing about training.
      await open(page, "/meals");
      await page.getByRole("link", { name: "Food settings" }).click();
      await expect(page).toHaveURL(/\/meals\/settings$/);
      await expect(page.getByRole("heading", { name: "Food settings" })).toBeVisible();
      await expect(page.getByLabel("Experience")).toHaveCount(0);
      await expect(async () => {
        await page.getByLabel("Peanuts", { exact: true }).check({ timeout: 1000 });
        await expect(page.getByLabel("Peanuts", { exact: true })).toBeChecked({ timeout: 1000 });
      }).toPass();
      await page.locator("form details summary").first().click();
      await page.locator("form details li input").first().check();
      await page.getByRole("button", { name: "Save food settings" }).click();
      await expect(page.getByText("Food settings saved.")).toBeVisible();
      expect(await saved()).toEqual({ allergy_tags: ["peanuts"], experience: null, equipment: null, training_days: null });
      expect(await avoided()).toHaveLength(1);

      // No training plan was made up: Train still asks for one, and so does the setup step on Today.
      await open(page, "/dashboard");
      await expect(page.getByText("0 of 4 done")).toBeVisible();
      await open(page, "/workouts");
      await page.getByRole("link", { name: "Set up training plan" }).click();
      await expect(page).toHaveURL(/\/workouts\/plan$/);
      await expect(page.getByText("Not saved yet.", { exact: false })).toBeVisible();
      await expect(page.getByLabel("Peanuts", { exact: true })).toHaveCount(0);
      await expect(async () => {
        await page.getByLabel("Equipment").selectOption("gym", { timeout: 1000 });
        await expect(page.getByText("Needs a pull-up bar", { exact: false })).toHaveCount(0, { timeout: 1000 });
      }).toPass();
      // The first save goes on to Today, which shows the next setup step. A later change stays on the page.
      await page.getByRole("button", { name: "Save training plan" }).click();
      await expect(page).toHaveURL(/\/dashboard$/);
      await expect(page.getByText("1 of 4 done")).toBeVisible();
      expect(await saved()).toEqual({ allergy_tags: ["peanuts"], experience: "beginner", equipment: "gym", training_days: 3 });
      await open(page, "/workouts/plan");
      await expect(async () => {
        await page.getByRole("button", { name: "Save training plan" }).click({ timeout: 1000 });
        await expect(page.getByText("Training plan saved.")).toBeVisible({ timeout: 3000 });
      }).toPass();
      await expect(page).toHaveURL(/\/workouts\/plan$/);
      expect(await avoided()).toHaveLength(1);

      // Then the reverse: changing the allergies keeps the plan.
      await open(page, "/meals/settings");
      await expect(page.getByLabel("Peanuts", { exact: true })).toBeChecked();
      await expect(async () => {
        await page.getByLabel("Soy", { exact: true }).check({ timeout: 1000 });
        await expect(page.getByLabel("Soy", { exact: true })).toBeChecked({ timeout: 1000 });
      }).toPass();
      await page.getByRole("button", { name: "Save food settings" }).click();
      await expect(page.getByText("Food settings saved.")).toBeVisible();
      expect(await saved()).toEqual({ allergy_tags: ["peanuts", "soy"], experience: "beginner", equipment: "gym", training_days: 3 });

      const inserts = await Promise.all([
        admin.from("profiles").upsert({ user_id, preferred_units: "metric", height_cm: 175, age_years: 30, sex_formula_branch: "male", activity_level: "sedentary", adult_confirmed_at: new Date().toISOString() }, { onConflict: "user_id" }),
        admin.from("calorie_targets").insert({
          user_id, guest_draft_id: randomUUID(), source: "calculated", target_kcal: 1777, goal: "lose", pace: "steady", protein_g: 140, carbs_g: 150, fat_g: 60, fiber_g: 28,
          formula_branch: "male", floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 80 },
        }),
        admin.from("body_logs").insert({ user_id, weight_kg: 80 }),
      ]);
      expect(inserts.map((result) => result.error)).toEqual([null, null, null]);

      // An old Preferences link lands on Me: the target, three links, then the account.
      await open(page, "/preferences");
      await expect(page).toHaveURL(/\/profile$/);
      await expect(page.getByText("1,777 kcal", { exact: true })).toBeVisible();
      const links = page.getByRole("navigation", { name: "Settings" }).getByRole("link");
      expect(await links.evaluateAll((all) => all.map((link) => link.getAttribute("href")))).toEqual(["/profile/target", "/workouts/plan", "/meals/settings"]);
      await expect(page.getByRole("button", { name: "Recalculate" })).toHaveCount(0);
      if (phone) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(844 * 1.5);

      // Change target saves, and a target saved while the form is open becomes the start of "Enter my own target".
      await links.first().click();
      await expect(page).toHaveURL(/\/profile\/target$/);
      await expect(async () => {
        await page.getByRole("button", { name: "Recalculate" }).click({ timeout: 1000 });
        await expect(page.getByRole("button", { name: "Save new target" })).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("button", { name: "Save new target" }).click();
      await expect(page.getByText("New target saved.")).toBeVisible();
      const { data: latest } = await admin.from("calorie_targets").select("target_kcal").eq("user_id", user_id).order("created_at", { ascending: false }).limit(1).single();
      expect(latest!.target_kcal).not.toBe(1777);
      await page.getByRole("button", { name: "Enter my own target" }).click();
      await expect(page.getByLabel("Calorie target (kcal)")).toHaveValue(String(latest!.target_kcal));
    } finally {
      await admin.auth.admin.deleteUser(user_id).catch(() => undefined);
    }
  });
});

test.describe("signed in", () => {
  test.beforeEach(async ({ page }) => {
    const user = readTestUser();
    await page.goto("/login");
    await page.getByLabel("Email").fill(user.email);
    await page.getByLabel("Password", { exact: true }).fill(user.password);
    await page.getByRole("button", { name: "Log in" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
  });

  for (const path of signedInPages) {
    test(`${path} loads with no accessibility violations`, async ({ page }) => {
      await open(page, path);
      if (path === "/progress") for (const part of ["Training", "Activity"] as const) await openPart(page, part);
      await expectNoAxeViolations(page);
    });
  }

  // RD-2: on a small phone nothing scrolls sideways, and every control is at least 44 px high. Links inside a sentence
  // are exempt, and so is the day/night switch: its 44 px tap area is drawn outside the pill.
  test("pages fit a 360 px phone with 44 px controls", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 780 });
    for (const path of signedInPages) {
      await open(page, path);
      await expect(page.locator("header")).toHaveCount(1);
      if (path === "/progress") for (const part of ["Training", "Activity"] as const) await openPart(page, part);
      // Compared with 360, not innerWidth: phone Chrome widens its own viewport to fit content that is too wide.
      const found = await page.evaluate(() => ({
        width: document.documentElement.scrollWidth,
        small: [...document.querySelectorAll<HTMLElement>("button:not([role=switch]), select, summary, input:not([type=checkbox], [type=radio]), a[class*=btn-], .segmented > a, footer a")]
          .map((element) => ({ name: element.getAttribute("aria-label") ?? element.textContent, box: element.getBoundingClientRect() }))
          .filter(({ box }) => box.width > 1 && Math.round(box.height) < 44)
          .map(({ name, box }) => `${name} ${Math.round(box.height)}`),
      }));
      expect(found, path).toEqual({ width: 360, small: [] });
    }
  });

  // The logo, the menu and Me share one centre line, and the header lines up with the page on every width.
  test("the header lines up with the page and itself", async ({ page }) => {
    for (const width of [390, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      await open(page, "/profile");
      // While the page streams in, the loading screen's header is still there too.
      await expect(page.locator("header")).toHaveCount(1);
      const box = async (locator: ReturnType<typeof page.locator>) => (await locator.boundingBox())!;
      const logo = await box(page.locator("header img"));
      const title = await box(page.getByRole("heading", { level: 1 }));
      expect(Math.abs(logo.x - title.x), `left edge at ${width}`).toBeLessThanOrEqual(1);
      if (width < 768) continue;
      const card = await box(page.locator("main section").last());
      const links = page.locator("header nav a");
      for (const link of await links.all()) {
        const item = await box(link);
        expect(Math.abs(item.y + item.height / 2 - (logo.y + logo.height / 2)), `centre line at ${width}`).toBeLessThanOrEqual(1);
      }
      const me = await box(links.last());
      expect(Math.abs(me.x + me.width - (card.x + card.width)), `right edge at ${width}`).toBeLessThanOrEqual(1);
    }
  });

  test("signed in, the logo and the site's address open Today, not the landing page", async ({ page }) => {
    await open(page, "/progress");
    await expect(page.locator("header")).toHaveCount(1);
    await page.locator("header").getByRole("link", { name: "RvFit" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    // The glossary has no menu and does not know who is signed in, so its logo goes through the site's address.
    await open(page, "/glossary");
    await page.locator("header").getByRole("link", { name: "RvFit" }).click();
    await expect(page).toHaveURL(/\/dashboard$/);
    await page.goto("/");
    await expect(page).toHaveURL(/\/dashboard$/);
    // The confirmation after deleting an account is on the landing page, so that address still opens.
    await page.goto("/?account=deleted");
    await expect(page).toHaveURL(/\?account=deleted$/);
    await page.context().clearCookies();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe("/");
  });

  test("the food search list is solid and nothing lies over it", async ({ page }) => {
    for (const [path, text] of [["/meals/new", "chicke"], ["/meals/plan", "o"], ["/foods", "chicke"]]) {
      await open(page, path);
      await expect(page.locator("header")).toHaveCount(1);
      // The last one: on Plan meals its list reaches the Preview plan button.
      const search = page.locator("input[role=combobox]").last();
      const list = page.locator("ul[role=listbox]");
      await expect(async () => {
        await search.fill("");
        await search.fill(text);
        await expect(list).toBeVisible({ timeout: 1000 });
      }).toPass();
      const seen = await list.evaluate((element) => {
        element.scrollIntoView({ block: "center" });
        const box = element.getBoundingClientRect();
        const over = new Set<string>();
        for (let y = box.top + 6; y < box.bottom - 6; y += 12) {
          for (let x = box.left + 6; x < box.right - 6; x += 12) {
            const top = document.elementFromPoint(x, y);
            if (top && !element.contains(top)) over.add(`${top.tagName} ${top.textContent?.slice(0, 30)}`);
          }
        }
        return { over: [...over], background: getComputedStyle(element).backgroundColor };
      });
      expect(seen.over, path).toEqual([]);
      // A color with an alpha part is written rgba(…) or with a slash.
      expect(seen.background, path).toMatch(/^rgb\(\d+, \d+, \d+\)$/);
    }
  });

  // App pages have no ribbon at all, even after the auth page started the scene.
  test("an app page renders no ribbon", async ({ page }) => {
    await open(page, "/meals");
    // Longer than the idle wait (up to 2 s) before the scene would start.
    await page.waitForTimeout(2500);
    await expect(page.locator("canvas.ribbon-canvas")).toHaveCount(0);
    await expect(page.locator(".ribbon-static")).toHaveCount(0);
  });

  test("a workout whose reply was lost is saved once when Save is pressed again", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const countWorkouts = async () =>
      (await admin.from("workout_logs").select("id", { count: "exact", head: true }).eq("user_id", user.id)).count ?? 0;
    const before = await countWorkouts();

    await open(page, "/workouts");
    await page.locator('a[href^="/workouts/log/new?day="]').first().click();
    await expect(page.getByRole("button", { name: "Save workout" })).toBeVisible();
    // The Duration field is numeric too, so skip it.
    await page.locator('input[inputmode="numeric"]:not([name="duration"])').first().fill("10");
    const weight = page.locator('input[inputmode="decimal"]').first();
    if (await weight.count()) await weight.fill("20");

    // The first save reaches the server, but its reply is dropped, as on a weak gym signal.
    let dropped = false;
    await page.route("**/workouts/log/new**", async (route) => {
      if (route.request().method() !== "POST" || dropped) return route.continue();
      dropped = true;
      await route.fetch();
      await route.abort("internetdisconnected");
    });
    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page.getByText("Your workout could not be sent.")).toBeVisible();
    expect(await countWorkouts()).toBe(before + 1);

    await page.getByRole("button", { name: "Save workout" }).click();
    await expect(page).toHaveURL(finishUrl);
    expect(await countWorkouts()).toBe(before + 1);
  });

  test("Copy yesterday copies once and marks the copy as not from the planner", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    // The browser runs in Asia/Manila, so the app's today is Manila's.
    const manilaDate = (offsetDays: number) =>
      new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offsetDays * 86_400_000));
    const [yesterday, today] = [manilaDate(-1), manilaDate(0)];
    // Each project (phone, desktop) starts from one meal yesterday and none today.
    await admin.from("meals").delete().eq("user_id", user.id).in("meal_date", [yesterday, today]);
    const { data: food } = await admin.from("foods").select("id").limit(1).single();
    const { data: meal } = await admin.from("meals").insert({ user_id: user.id, meal_date: yesterday, label: "Meal 2" }).select("id").single();
    await admin.from("meal_items").insert({ meal_id: meal!.id, food_id: food!.id, grams: 120 });
    const todayMeals = async () => (await admin.from("meals").select("label, from_plan, eaten").eq("user_id", user.id).eq("meal_date", today)).data;

    await open(page, "/meals");
    await page.getByRole("button", { name: "Copy yesterday" }).click();
    await expect(page.getByText("Copied 1 meal from yesterday.")).toBeVisible();
    expect(await todayMeals()).toEqual([{ label: "Meal 2", from_plan: false, eaten: false }]);

    // After a reload nothing is left to copy, so the button is gone.
    await page.reload();
    await expect(page.locator("h1").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy yesterday" })).toHaveCount(0);
    expect(await todayMeals()).toHaveLength(1);
  });

  test("steps and sleep save on today's date, keep each other, and stay after a reload", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    // The browser runs in Asia/Manila, so the app's today is Manila's.
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    // Each project (phone, desktop) starts with nothing saved today.
    await admin.from("daily_activity").delete().eq("user_id", user.id).eq("on_date", today);
    const savedDay = async () =>
      (await admin.from("daily_activity").select("steps, sleep_minutes").eq("user_id", user.id).eq("on_date", today)).data;

    await open(page, "/progress");
    await openPart(page, "Activity");
    const stepsForm = page.getByRole("form", { name: "Steps today" });
    const sleepForm = page.getByRole("form", { name: "Sleep last night" });
    await stepsForm.getByLabel("Steps today").fill("8500");
    await stepsForm.getByRole("button", { name: "Save" }).click();
    await expect(stepsForm.getByText("Saved.")).toBeVisible();
    expect(await savedDay()).toEqual([{ steps: 8500, sleep_minutes: null }]);

    await sleepForm.getByLabel("Hours").fill("7");
    await sleepForm.getByLabel("Minutes").fill("30");
    await sleepForm.getByRole("button", { name: "Save" }).click();
    await expect(sleepForm.getByText("Saved.")).toBeVisible();
    // Saving sleep kept the steps.
    expect(await savedDay()).toEqual([{ steps: 8500, sleep_minutes: 450 }]);

    // Saving steps again replaces them and keeps the sleep, still in one row.
    await stepsForm.getByLabel("Steps today").fill("9000");
    await stepsForm.getByRole("button", { name: "Save" }).click();
    await expect.poll(savedDay).toEqual([{ steps: 9000, sleep_minutes: 450 }]);

    await page.reload();
    await expect(page.locator("h1").first()).toBeVisible();
    await openPart(page, "Activity");
    await expect(stepsForm.getByLabel("Steps today")).toHaveValue("9000");
    await expect(sleepForm.getByLabel("Hours")).toHaveValue("7");
    await expect(sleepForm.getByLabel("Minutes")).toHaveValue("30");
  });

  test("Burned today shows the estimate, and asks for profile details when they are missing", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const steps = 6000;
    await admin.from("daily_activity").upsert({ user_id: user.id, on_date: today, steps }, { onConflict: "user_id,on_date" });
    // The latest weigh-in, as the app reads it, so the steps part can be checked against the formula.
    const { data: latest } = await admin
      .from("body_logs").select("weight_kg").eq("user_id", user.id).not("weight_kg", "is", null)
      .order("logged_at", { ascending: false }).limit(1).single();
    // steps × kg × 0.0004 (calculationConfig.activity.kcal_per_step_per_kg, a placeholder).
    const stepsKcal = Math.round(steps * Number(latest!.weight_kg) * 0.0004).toLocaleString("en-US");

    const card = page.locator("section", { has: page.getByRole("heading", { name: "Burned today (estimate)" }) });
    const part = (name: string) => card.locator("div.tile", { has: page.getByText(name, { exact: true }) }).locator("dd");

    // The e2e user has a manual target and no height, age or sex.
    await open(page, "/progress");
    await openPart(page, "Activity");
    await expect(part("Resting").getByRole("link", { name: "Add your details in Me" })).toHaveAttribute("href", "/profile/target");
    await expect(part("Steps")).toHaveText(`${stepsKcal} kcal`);
    await expect(card.getByText(/by end of day/)).toHaveCount(0);
    await expect(card.getByText("Burned calories are rough estimates. They do not change your calorie target.")).toBeVisible();

    try {
      await admin.from("profiles").update({ age_years: 30, height_cm: 180, sex_formula_branch: "male" }).eq("user_id", user.id);
      await page.reload();
      await openPart(page, "Activity");
      await expect(part("Resting")).toHaveText(/^[\d,]+ kcal$/);
      await expect(part("Steps")).toHaveText(`${stepsKcal} kcal`);
      await expect(card.locator(".metric")).toHaveText(/^[\d,]+$/);
      await expect(card.getByText(/^About [\d,]+ kcal by end of day$/)).toBeVisible();
    } finally {
      await admin.from("profiles").update({ age_years: null, height_cm: null, sex_formula_branch: null }).eq("user_id", user.id);
    }
  });

  test("a workout keeps its duration, and the edit form shows it, changes it and clears it", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const savedDurations = async () =>
      ((await admin.from("workout_logs").select("id, duration_min, created_at").eq("user_id", user.id).order("created_at", { ascending: false })).data ?? []);
    const before = new Set((await savedDurations()).map((row) => row.id));
    const created = async () => (await savedDurations()).filter((row) => !before.has(row.id));

    try {
      await open(page, "/workouts");
      await page.locator('a[href^="/workouts/log/new?day="]').first().click();
      await expect(page.getByRole("button", { name: "Save workout" })).toBeVisible();
      await fillDuration(page, "40");
      await page.locator('input[inputmode="numeric"]:not([name="duration"])').first().fill("10");
      const weight = page.locator('input[inputmode="decimal"]').first();
      if (await weight.count()) await weight.fill("20");
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page).toHaveURL(finishUrl);
      const [workout] = await created();
      expect(workout.duration_min).toBe(40);

      // Reopen: the saved duration is filled in.
      await open(page, `/workouts/log/${workout.id}`);
      const duration = page.getByLabel("Duration (minutes)");
      await expect(duration).toHaveValue("40");

      // Saving as it is keeps it; a new number replaces it.
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page).toHaveURL(/\/workouts\?saved=updated/);
      expect((await created())[0].duration_min).toBe(40);
      await open(page, `/workouts/log/${workout.id}`);
      await fillDuration(page, "55");
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page).toHaveURL(/\/workouts\?saved=updated/);
      expect((await created())[0].duration_min).toBe(55);

      // A blank field clears it, and a bad number is refused.
      await open(page, `/workouts/log/${workout.id}`);
      await expect(duration).toHaveValue("55");
      await fillDuration(page, "0");
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page.getByText("Duration must be between 1 and 600 minutes.")).toBeVisible();
      expect((await created())[0].duration_min).toBe(55);
      await fillDuration(page, "");
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page).toHaveURL(/\/workouts\?saved=updated/);
      expect((await created())[0].duration_min).toBeNull();
      await open(page, `/workouts/log/${workout.id}`);
      await expect(duration).toHaveValue("");
    } finally {
      for (const row of await created()) await admin.from("workout_logs").delete().eq("id", row.id);
    }
  });

  test("Other activity is added on Progress, counts in Burned today, and is deleted after a Yes", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    await admin.from("activity_logs").delete().eq("user_id", user.id).eq("performed_on", today);
    const savedToday = async () =>
      (await admin.from("activity_logs").select("activity_key, minutes").eq("user_id", user.id).eq("performed_on", today)).data;
    const { data: latest } = await admin
      .from("body_logs").select("weight_kg").eq("user_id", user.id).not("weight_kg", "is", null)
      .order("logged_at", { ascending: false }).limit(1).single();
    // Running: (8.0 − 1) × kg × 0.5 hours (calculationConfig.activity.other_activities, placeholders).
    const runningKcal = Math.round(7 * Number(latest!.weight_kg) * 0.5).toLocaleString("en-US");

    const burned = page.locator("section", { has: page.getByRole("heading", { name: "Burned today (estimate)" }) });
    const tile = burned.locator("div.tile", { has: page.getByText("Other activity", { exact: true }) }).locator("dd");
    const card = page.locator("section", { has: page.getByRole("heading", { name: "Other activity", exact: true }) }).last();
    const form = page.getByRole("form", { name: "Add activity" });
    const list = card.getByRole("list");

    try {
      await open(page, "/progress");
      await openPart(page, "Activity");
      await expect(tile).toHaveText("0 kcal");
      await expect(card.getByText("No activity added today.")).toBeVisible();
      // Walking is not an option: steps count it.
      await expect(form.getByRole("option", { name: "Walking" })).toHaveCount(0);

      // A bad number is refused and nothing is saved.
      await form.getByLabel("Activity", { exact: true }).selectOption({ label: "Running" });
      await form.getByLabel("Minutes", { exact: true }).fill("0");
      await form.getByRole("button", { name: "Add activity" }).click();
      await expect(form.getByText("Minutes must be between 1 and 600 minutes.")).toBeVisible();
      expect(await savedToday()).toEqual([]);

      await form.getByLabel("Minutes", { exact: true }).fill("30");
      await form.getByRole("button", { name: "Add activity" }).click();
      await expect(form.getByText("Saved.")).toBeVisible();
      await expect(list.getByText("Running", { exact: true })).toBeVisible();
      await expect(list.getByText("· 30 min")).toBeVisible();
      await expect(tile).toHaveText(`${runningKcal} kcal`);
      // The page does not scroll sideways.
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(await savedToday()).toEqual([{ activity_key: "running", minutes: 30 }]);

      // No keeps it; Yes deletes it and the tile goes back to zero.
      await card.getByRole("button", { name: "Delete Running" }).click();
      await expect(card.getByText("Delete this activity?")).toBeVisible();
      await card.getByRole("button", { name: "No" }).click();
      await expect(list.getByText("Running", { exact: true })).toBeVisible();
      await card.getByRole("button", { name: "Delete Running" }).click();
      await card.getByRole("button", { name: "Yes" }).click();
      await expect(card.getByText("No activity added today.")).toBeVisible();
      await expect(tile).toHaveText("0 kcal");
      expect(await savedToday()).toEqual([]);
    } finally {
      await admin.from("activity_logs").delete().eq("user_id", user.id).eq("performed_on", today);
    }
  });

  test("Progress shows Steps and Sleep averages only from 3 days with a number, and lists the last 7 days", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    // The browser runs in Asia/Manila, so the app's today is Manila's. Earlier dates are counted back from it.
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const daysAgo = (days: number) => new Date(Date.parse(`${today}T00:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
    const clean = () => admin.from("daily_activity").delete().eq("user_id", user.id).gte("on_date", daysAgo(10));
    const put = (days: number, steps: number | null, sleep_minutes: number | null) =>
      admin.from("daily_activity").upsert({ user_id: user.id, on_date: daysAgo(days), steps, sleep_minutes }, { onConflict: "user_id,on_date" });
    const card = (name: string) => page.locator("section").filter({ has: page.getByRole("heading", { name, exact: true }) });
    const stepsCard = card("Steps");
    const sleepCard = card("Sleep");
    const dayLine = (block: typeof stepsCard, days: number) =>
      block.locator("li").filter({ has: page.locator(`time[datetime="${daysAgo(days)}"]`) });

    await clean();
    try {
      // Nothing saved: no lists of dashes, only the form.
      await open(page, "/progress");
      await openPart(page, "Activity");
      await expect(page.getByRole("form", { name: "Steps today" })).toBeVisible();
      await expect(stepsCard).toHaveCount(0);
      await expect(sleepCard).toHaveCount(0);

      // Today's numbers come from the Steps and sleep form further down.
      const stepsForm = page.getByRole("form", { name: "Steps today" });
      const sleepForm = page.getByRole("form", { name: "Sleep last night" });
      await stepsForm.getByLabel("Steps today").fill("9000");
      await stepsForm.getByRole("button", { name: "Save" }).click();
      await expect(stepsForm.getByText("Saved.")).toBeVisible();
      await sleepForm.getByLabel("Hours").fill("7");
      await sleepForm.getByLabel("Minutes").fill("30");
      await sleepForm.getByRole("button", { name: "Save" }).click();
      await expect(sleepForm.getByText("Saved.")).toBeVisible();

      // One day each is still not enough.
      await open(page, "/progress");
      await openPart(page, "Activity");
      await expect(stepsCard.getByText("Not enough data yet.")).toBeVisible();
      await expect(stepsCard.locator("li")).toHaveCount(7);
      await expect(dayLine(stepsCard, 0)).toContainText("9,000");
      await expect(dayLine(stepsCard, 6)).toContainText("—");
      await expect(dayLine(sleepCard, 0)).toContainText("7 h 30 min");

      // Two earlier days: steps reach 3 days, sleep has 2. A day outside the window is ignored.
      await put(1, 6000, 420);
      await put(2, 3000, null);
      await put(8, 99999, 600);
      await open(page, "/progress");
      await openPart(page, "Activity");
      await expect(stepsCard.locator("p.metric")).toHaveText("6,000");
      await expect(dayLine(stepsCard, 1)).toContainText("6,000");
      await expect(dayLine(stepsCard, 2)).toContainText("3,000");
      await expect(dayLine(stepsCard, 3)).toContainText("—");
      await expect(stepsCard.locator("li")).toHaveCount(7);
      await expect(sleepCard.getByText("Not enough data yet.")).toBeVisible();
      await expect(dayLine(sleepCard, 1)).toContainText("7 h 0 min");

      // A third sleep day gives the sleep average: (450 + 420 + 480) / 3 = 450 minutes.
      await put(3, null, 480);
      await open(page, "/progress");
      await openPart(page, "Activity");
      await expect(sleepCard.locator("p.metric")).toHaveText("7 h 30 min");
      await expect(stepsCard.locator("p.metric")).toHaveText("6,000");
      await expectNoAxeViolations(page);
    } finally {
      await clean();
    }
  });

  test("a meal whose reply was lost is saved once, and planned meals come off what is left", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + 3 * 86_400_000));
    const saved = async () => (await admin.from("meals").select("label").eq("user_id", user.id).eq("meal_date", date)).data;
    await admin.from("meals").delete().eq("user_id", user.id).eq("meal_date", date);
    const target = await savedTarget();
    try {
      await open(page, "/meals/new");
      await fillMealDate(page, date);
      await expect(page.getByRole("heading", { name: "Left for the day" })).toBeVisible();
      await expect(page.getByText(`${target} kcal left`)).toBeVisible();

      await page.getByLabel("Add a food").fill("Rice, white, long-grain, cooked");
      await page.getByRole("option", { name: /^Rice, white, long-grain, cooked/ }).click();
      await page.getByLabel("Amount").fill("200");
      await page.getByRole("combobox", { name: "Meal", exact: true }).selectOption("Meal 2");

      // The first save reaches the server, but its reply is dropped.
      let dropped = false;
      await page.route("**/meals/new**", async (route) => {
        if (route.request().method() !== "POST" || dropped || !route.request().postData()?.includes("foodId")) return route.continue();
        dropped = true;
        await route.fetch();
        await route.abort("internetdisconnected");
      });
      await page.getByRole("button", { name: "Save meal" }).click();
      await expect(page.getByText("Could not reach RvFit")).toBeVisible();
      await expect(page.getByLabel("Amount")).toHaveValue("200");
      expect(await saved()).toEqual([{ label: "Meal 2" }]);

      // The meal is still there after a reload, and saving it again does not add a second one.
      await page.reload();
      await expect(page.getByText("Restored your unsaved meal.")).toBeVisible();
      await expect(page.getByLabel("Amount")).toHaveValue("200");
      await page.getByRole("button", { name: "Save meal" }).click();
      await expect(page.getByText("Meal saved.")).toBeVisible();
      await expect(page).toHaveURL(/\/meals\?saved=meal&view=upcoming/);
      expect(await saved()).toEqual([{ label: "Meal 2" }]);

      // The planned meal (260 kcal) is taken off for the next one, and its label is not offered.
      await open(page, "/meals/new");
      await expect(page.getByText("Restored your unsaved meal.")).toHaveCount(0);
      await fillMealDate(page, date);
      await expect(page.getByText(/^Meal 1 · .+ · Planned$/)).toBeVisible();
      await expect(page.getByRole("heading", { name: "Left after planned meals" })).toBeVisible();
      await expect(page.getByText(`${target} kcal left`)).toHaveCount(0);
    } finally {
      await admin.from("meals").delete().eq("user_id", user.id).eq("meal_date", date);
    }
  });

  test("a food eaten before is logged in three taps, and a suggestion adds itself", async ({ page }) => {
    // Its own account, so the recent foods and the free meal are known.
    const admin = adminClient();
    const { email, password } = newTestUser();
    const { data: created, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    expect(error).toBeNull();
    const userId = created.user!.id;
    const day = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86_400_000));
    try {
      const { data: rice } = await admin.from("foods").select("id").eq("name", "Rice, white, long-grain, cooked").single();
      expect((await admin.from("calorie_targets").insert({
        user_id: userId, guest_draft_id: randomUUID(), source: "manual", target_kcal: 2000, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28,
        floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 75 },
      })).error).toBeNull();
      const { data: meals, error: mealsError } = await admin.from("meals").insert([
        { user_id: userId, meal_date: day(-1), label: "Meal 1", eaten: true },
        { user_id: userId, meal_date: day(0), label: "Meal 1", eaten: true },
      ]).select("id, meal_date");
      expect(mealsError).toBeNull();
      expect((await admin.from("meal_items").insert(meals!.map((meal) => ({ meal_id: meal.id, food_id: rice!.id, grams: 180 })))).error).toBeNull();

      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      // 1: Add food. 2: the recent food, with its last amount. 3: Save. Meal 1 is used, so it is Meal 2.
      await open(page, "/meals");
      await page.getByRole("link", { name: "Add food" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Add food" })).toBeVisible();
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await expect(page.getByText("Meal 2 · Today · Eaten")).toBeVisible();
      await page.getByRole("button", { name: "Add Rice, white, long-grain, cooked, 180 g" }).click();
      await expect(page.getByLabel("Amount")).toHaveValue("180");
      await expectNoAxeViolations(page);
      await page.getByRole("button", { name: "Save meal" }).click();
      await expect(page.getByText("Meal saved.")).toBeVisible();
      const { data: saved } = await admin.from("meals").select("eaten, meal_items(food_id, grams)").eq("user_id", userId).eq("meal_date", day(0)).eq("label", "Meal 2").single();
      expect(saved).toEqual({ eaten: true, meal_items: [{ food_id: rice!.id, grams: 180 }] });

      // A suggestion adds itself with a blank amount, ready to type.
      await page.getByRole("link", { name: "Add food" }).click();
      const show = page.getByRole("button", { name: "Show suggestions" });
      await expect(page.getByRole("heading", { name: "Suggested foods" })).toBeVisible();
      if (await show.isVisible()) await show.click();
      const suggestion = page.locator("aside").getByRole("button", { name: /^Add / }).first();
      const name = (await suggestion.getAttribute("aria-label"))!;
      await suggestion.click();
      await expect(page.getByLabel("Amount")).toBeFocused();
      await expect(page.getByLabel("Amount")).toHaveValue("");
      await expect(page.locator("aside").getByRole("button", { name, exact: true })).toHaveCount(0);

      // Logging out clears the unsaved meal from the browser.
      await expect.poll(() => page.evaluate(() => window.localStorage.getItem("rvfit-meal-drafts"))).not.toBeNull();
      await open(page, "/profile");
      // A click before the page is live does nothing, so it is tried again.
      await expect(async () => {
        await page.getByRole("button", { name: "Log out" }).click({ timeout: 1000 });
        await expect(page).toHaveURL(/\/login/, { timeout: 3000 });
      }).toPass();
      expect(await page.evaluate(() => window.localStorage.getItem("rvfit-meal-drafts"))).toBeNull();
    } finally {
      await admin.auth.admin.deleteUser(userId);
    }
  });

  test("an own food is added from the search, logged, fixed and deleted, and nobody else can use it", async ({ page }) => {
    // Its own account, so its foods and today's meals are known, and a second one that tries to use the food.
    const admin = adminClient();
    const newUser = async () => {
      const user = newTestUser();
      const { data, error } = await admin.auth.admin.createUser({ ...user, email_confirm: true });
      expect(error).toBeNull();
      return { ...user, id: data.user!.id };
    };
    const [owner, other] = await Promise.all([newUser(), newUser()]);
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const ownFoods = async () => (await admin.from("foods").select("id, name, role, diet_tags, kcal_per_100g, fiber_g_per_100g, deleted").eq("owner_id", owner.id).order("name")).data!;
    try {
      expect((await admin.from("calorie_targets").insert({
        user_id: owner.id, guest_draft_id: randomUUID(), source: "manual", target_kcal: 2000, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28,
        floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 75 },
      })).error).toBeNull();
      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(owner.email);
      await page.getByLabel("Password", { exact: true }).fill(owner.password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      // The search finds nothing, and its last option adds the food. The keyboard reaches it too.
      await open(page, "/meals/new");
      const search = page.getByLabel("Add a food");
      const addOwn = page.getByRole("option", { name: "Add “zzlumpia” as your own food" });
      await expect(async () => {
        await search.fill("");
        await search.fill("zzlumpia");
        await expect(addOwn).toBeVisible({ timeout: 1000 });
      }).toPass();
      await expect(page.getByText("No foods match “zzlumpia”.")).toBeVisible();
      await search.press("ArrowDown");
      await search.press("Enter");
      await expect(page.getByLabel("Name")).toHaveValue("Zzlumpia");
      await expect(page.getByText("cannot check your own foods for allergies")).toHaveCount(1);
      await expect(page.locator("main .btn-primary")).toHaveCount(1);

      // Blank numbers are asked for, never saved as 0. Fiber may stay blank.
      await page.getByRole("button", { name: "Save food" }).click();
      await expect(page.getByText("Enter the calories. Use 0 if there is none.")).toBeVisible();
      await expect(page.getByLabel("Calories (kcal)")).toBeFocused();
      await expectNoAxeViolations(page);
      expect(await ownFoods()).toEqual([]);

      // Numbers for a 50 g piece. Calories that do not fit the rest get a hint, and can still be saved.
      await page.getByLabel("Name").fill("Lola's Lumpia");
      await page.getByLabel("Grams these numbers are for").fill("50");
      await page.getByLabel("Calories (kcal)").fill("500");
      await page.getByLabel("Protein (g)").fill("4.5");
      await page.getByLabel("Carbs (g)").fill("11");
      await page.getByLabel("Fat (g)").fill("7");
      await expect(page.getByText("usually about 125 kcal")).toBeVisible();
      await expectNoAxeViolations(page);
      await page.getByLabel("Calories (kcal)").fill("125");
      await expect(page.getByText("usually about")).toHaveCount(0);
      await expect(page.getByText("Per 100 g: 250 kcal")).toBeVisible();
      await page.getByRole("button", { name: "Save food" }).click();

      // It is in the meal, waiting for its amount, like any food.
      await expect(page.getByLabel("Amount")).toBeFocused();
      await page.getByLabel("Amount").fill("200");
      await page.getByRole("button", { name: "Save meal" }).click();
      await expect(page.getByText("Meal saved.")).toBeVisible();
      await expect(page.getByText("Lola's Lumpia", { exact: true })).toBeVisible();
      await expect(page.getByText(/^Meal 1 · 500 kcal/)).toBeVisible();
      const [food] = await ownFoods();
      expect(food).toMatchObject({ name: "Lola's Lumpia", role: "other", diet_tags: [], kcal_per_100g: 250, fiber_g_per_100g: null, deleted: false });

      // Another signed-in user, straight at the API with the food's id.
      const stranger = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
      expect((await stranger.auth.signInWithPassword(other)).error).toBeNull();
      expect((await stranger.from("foods").select("id").eq("id", food.id)).data).toEqual([]);
      const items = [{ food_id: food.id, grams: 100 }];
      expect((await stranger.rpc("save_meal", { p_meal_id: null, p_meal_date: today, p_label: "Meal 1", p_items: items })).error?.code).toBe("42501");
      expect((await stranger.rpc("save_meal_plan", { p_meals: [{ meal_date: today, label: "Meal 1", items }] })).error?.code).toBe("42501");
      expect((await stranger.from("user_avoided_foods").insert({ user_id: other.id, food_id: food.id })).error?.code).toBe("42501");
      await stranger.from("foods").update({ name: "Taken" }).eq("id", food.id);
      await stranger.from("foods").delete().eq("id", food.id);
      expect(await ownFoods()).toEqual([food]);

      // Browse foods lists it first. A fix also corrects the meal that has it.
      await open(page, "/foods");
      await expect(page.locator("main li h2").first()).toHaveText("Lola's Lumpia");
      await page.getByRole("link", { name: "Edit Lola's Lumpia" }).click();
      await expect(page.getByRole("heading", { level: 1, name: "Edit food" })).toBeVisible();
      await expectNoAxeViolations(page);
      await expect(async () => {
        await page.getByLabel("Calories (kcal)").fill("");
        await page.getByLabel("Calories (kcal)").fill("240");
        await page.getByRole("button", { name: "Save food" }).click({ timeout: 1000 });
        await expect(page.getByText("Food saved.")).toBeVisible({ timeout: 3000 });
      }).toPass();
      await open(page, "/meals");
      await expect(page.getByText(/^Meal 1 · 480 kcal/)).toBeVisible();

      // Deleted, it is offered nowhere, but the meal keeps its name and numbers, also when the meal is saved again.
      await open(page, `/foods/${food.id}`);
      await expect(async () => {
        await page.getByRole("button", { name: "Delete", exact: true }).click({ timeout: 1000 });
        await expect(page.getByText("Delete this food?")).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("button", { name: "Yes", exact: true }).click();
      await expect(page.getByText("Food deleted.")).toBeVisible();
      await expect(page.getByRole("link", { name: "Edit Lola's Lumpia" })).toHaveCount(0);
      expect(await ownFoods()).toMatchObject([{ id: food.id, deleted: true }]);
      await page.goto(`/foods/${food.id}`);
      await expect(page.getByRole("heading", { name: "We could not find that page" })).toBeVisible();
      await open(page, "/meals/new");
      await expect(page.getByRole("button", { name: /^Add Lola's Lumpia/ })).toHaveCount(0);
      await open(page, "/meals");
      await expect(page.getByText(/^Meal 1 · 480 kcal/)).toBeVisible();
      await page.getByRole("link", { name: "Edit Meal 1" }).click();
      await expect(page.getByRole("listitem", { name: "Lola's Lumpia" })).toBeVisible();
      await expect(page.getByLabel("Amount")).toHaveValue("200");
      await expect(async () => {
        await page.getByRole("button", { name: "Save meal" }).click({ timeout: 1000 });
        await expect(page.getByText("Meal saved.")).toBeVisible({ timeout: 3000 });
      }).toPass();
      await expect(page.getByText("Lola's Lumpia", { exact: true })).toBeVisible();

      // A food that no meal has is really removed.
      expect((await admin.from("foods").insert({ owner_id: owner.id, name: "Unused", kcal_per_100g: 1, protein_g_per_100g: 0, carbs_g_per_100g: 0, fat_g_per_100g: 0 })).error).toBeNull();
      const unused = (await ownFoods()).find((row) => row.name === "Unused")!;
      await open(page, `/foods/${unused.id}`);
      await expect(async () => {
        await page.getByRole("button", { name: "Delete", exact: true }).click({ timeout: 1000 });
        await expect(page.getByText("Delete this food?")).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("button", { name: "Yes", exact: true }).click();
      await expect(page.getByText("Food deleted.")).toBeVisible();
      expect((await ownFoods()).map((row) => row.name)).toEqual(["Lola's Lumpia"]);
    } finally {
      for (const user of [owner, other]) await admin.auth.admin.deleteUser(user.id);
    }
  });

  test("a usual meal is logged again from Today with one tap, and fiber says at least", async ({ page }) => {
    // Its own account, so its usual meals and today's meals are known.
    const admin = adminClient();
    const { email, password } = newTestUser();
    const { data: created } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const user_id = created.user!.id;
    const day = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86_400_000));
    const todayMeals = async () => (await admin.from("meals").select("label, eaten, meal_items(grams)").eq("user_id", user_id).eq("meal_date", day(0)).order("label")).data;
    try {
      const { data: foods } = await admin.from("foods").select("id, name").in("name", ["Oats, dry", "Tempeh", "Milk, whole"]);
      const id = (name: string) => foods!.find((food) => food.name === name)!.id as string;
      const saves = await Promise.all([
        admin.from("calorie_targets").insert({
          user_id, guest_draft_id: randomUUID(), source: "manual", target_kcal: 2000, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28,
          floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 75 },
        }),
        // Milk is in the other usual meal, so that one is never offered.
        admin.from("user_preferences").insert({ user_id, experience: "beginner", equipment: "gym", training_days: 3, allergy_tags: ["dairy"] }),
      ]);
      expect(saves.map((save) => save.error)).toEqual([null, null]);
      const { data: meals, error } = await admin.from("meals").insert([-3, -1].flatMap((offset) => [
        { user_id, meal_date: day(offset), label: "Meal 1", eaten: true },
        { user_id, meal_date: day(offset), label: "Meal 2", eaten: true },
      ])).select("id, meal_date, label");
      expect(error).toBeNull();
      expect((await admin.from("meal_items").insert(meals!.flatMap((meal) => (meal.label === "Meal 1" ? ["Oats, dry", "Tempeh"] : ["Milk, whole"]).map((name) => ({
        meal_id: meal.id, food_id: id(name), grams: meal.meal_date === day(-1) ? 100 : 50,
      }))))).error).toBeNull();

      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      const again = page.getByRole("button", { name: /^Log .+ again, / });
      await expect(again).toHaveCount(1);
      await expect(again).toHaveAccessibleName(/^Log (Oats, tempeh|Tempeh, oats) again, /);
      expect((await again.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await expect(page.getByRole("link", { name: "Start workout" })).toHaveAttribute("href", /\/workouts\/log\/new\?day=/);
      await expectNoAxeViolations(page);
      // A click before the page is live does nothing, so it is tried again. The copy has the latest amounts and is ticked.
      await expect(async () => {
        if (await again.count()) await again.click({ timeout: 1000 });
        await expect(page.getByText("Logged as Meal 1.")).toBeVisible({ timeout: 3000 });
      }).toPass();
      await expect(page.getByRole("checkbox", { name: "Ate Meal 1" })).toBeChecked();
      await expect(again).toHaveCount(0);
      expect(await todayMeals()).toEqual([{ label: "Meal 1", eaten: true, meal_items: [{ grams: 100 }, { grams: 100 }] }]);

      // Tempeh has no fiber in USDA's data; 100 g of oats has 10 g or more.
      await open(page, "/meals");
      await expect(page.getByText(/^at least 1\d g of 28 g$/)).toBeVisible();
      await expectNoAxeViolations(page);

      // Add food shows totals only once there is a food, and on a computer its right column stays clear of the header.
      await open(page, "/meals/new");
      await expect(page.getByRole("heading", { name: "Suggested foods" })).toBeVisible();
      await expect(page.getByRole("heading", { name: "Meal totals" })).toHaveCount(0);
      await expect(async () => {
        await page.getByRole("button", { name: "Add Tempeh, 100 g" }).click({ timeout: 1000 });
        await expect(page.getByRole("heading", { name: "Meal totals" })).toBeVisible({ timeout: 1000 });
      }).toPass();
      if ((page.viewportSize()?.width ?? 0) >= 1024) {
        // Where it sticks, not where it is: at the end of the page it scrolls away with the form.
        const stuck = await page.locator("aside").evaluate((element) => ({ position: getComputedStyle(element).position, top: parseFloat(getComputedStyle(element).top) }));
        expect(stuck.position).toBe("sticky");
        expect(stuck.top).toBeGreaterThanOrEqual((await page.locator("header").boundingBox())!.height);
      }
    } finally {
      await admin.auth.admin.deleteUser(user_id);
    }
  });

  test("Train opens only the next workout, and the log keeps Save on screen and lets a set be removed", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    // Other tests log workouts for this user too, so only this test's own one is deleted.
    const logs = async () => (await admin.from("workout_logs").select("id").eq("user_id", user.id)).data ?? [];
    const before = new Set((await logs()).map((row) => row.id));
    try {
      await open(page, "/workouts");
      // One main button at most: none on a rest day, when the workout can wait.
      expect(await page.locator("main .btn-primary").count()).toBeLessThanOrEqual(1);
      const links = page.locator('a[href^="/workouts/log/new?day="]');
      await expect(links.filter({ visible: true })).toHaveCount(1);
      const folded = page.locator("main details", { has: page.locator('a[href^="/workouts/log/new?day="]') });
      expect(await folded.count()).toBeGreaterThan(0);
      await folded.first().locator("summary").first().click();
      await expect(links.filter({ visible: true })).toHaveCount(2);
      await expectNoAxeViolations(page);

      await links.first().click();
      const save = page.getByRole("button", { name: "Save workout" });
      await expect(save).toBeInViewport({ ratio: 1 });
      await fillDuration(page, "30");
      const exercise = page.locator("form section").first();
      const reps = exercise.getByRole("textbox", { name: /^Set \d+ (reps|seconds)$/ });
      const planned = await reps.count();
      for (let index = 0; index < planned; index++) await reps.nth(index).fill(String(10 + index));
      const weights = exercise.getByRole("textbox", { name: /^Set \d+ weight/ });
      for (let index = 0; index < (await weights.count()); index++) await weights.nth(index).fill("20");

      // Removing the first set keeps the others in order.
      await exercise.getByRole("button", { name: "Remove set 1", exact: true }).click();
      await expect(reps).toHaveCount(planned - 1);
      await expect(reps.first()).toHaveValue("11");
      await expectNoAxeViolations(page);

      // Down to one set, there is nothing left to remove.
      for (let left = planned - 1; left > 1; left--) await exercise.getByRole("button", { name: "Remove set 2", exact: true }).click();
      await expect(exercise.getByRole("button", { name: /^Remove set/ })).toHaveCount(0);

      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
      await expect(save).toBeInViewport({ ratio: 1 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await save.click();
      await expect(page).toHaveURL(finishUrl);
      const created = (await logs()).find((row) => !before.has(row.id));
      const { data: sets } = await admin.from("workout_log_sets").select("reps, seconds").eq("workout_log_id", created!.id);
      expect(sets).toHaveLength(1);
      expect(sets![0].reps ?? sets![0].seconds).toBe(11);
    } finally {
      for (const row of await logs()) if (!before.has(row.id)) await admin.from("workout_logs").delete().eq("id", row.id);
    }
  });

  test("Progress lists strength after two logs, and a stuck lift gets one tip until it gains", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const day = (offset: number) => new Date(Date.parse(`${today}T00:00:00Z`) + offset * 86_400_000).toISOString().slice(0, 10);
    // An exercise no other test logs. Other tests log workouts for this user too, so only this test's own are deleted.
    const squat = "barbell-back-squat";
    const logs = async () => (await admin.from("workout_logs").select("id").eq("user_id", user.id)).data ?? [];
    const before = new Set((await logs()).map((row) => row.id));
    const logSquat = async (offset: number) => {
      const { data, error } = await admin
        .from("workout_logs")
        .insert({ user_id: user.id, template_key: "full-body-abc.beginner.gym", day_key: "a", performed_on: day(offset) })
        .select("id")
        .single();
      expect(error).toBeNull();
      const sets = [1, 2, 3].map((set_number) => ({ workout_log_id: data!.id, slot_key: "a-squat-1", exercise_key: squat, set_number, reps: 8, weight_kg: 40 }));
      expect((await admin.from("workout_log_sets").insert(sets)).error).toBeNull();
    };
    const row = page.getByRole("listitem").filter({ has: page.getByRole("heading", { name: "Barbell back squat" }) });
    const form = page.locator("form section").first();
    const tip = form.getByText("No gain in your last 3 sessions.");
    const openSquat = async () => {
      await open(page, "/workouts/log/new?day=a");
      // The form starts again once it is live, so the choice is made until it stays.
      await expect(async () => {
        if (!(await form.getByRole("heading", { name: "Barbell back squat" }).isVisible())) {
          await form.getByRole("button", { name: /^Swap / }).click({ timeout: 1000 });
          await form.getByRole("button", { name: "Barbell back squat (gym)" }).click({ timeout: 1000 });
        }
        await expect(form.getByText(/^Last time: \w+ \d+, \d+: /)).toBeVisible({ timeout: 2000 });
      }).toPass();
    };
    try {
      await logSquat(-12);
      await open(page, "/progress");
      await openPart(page, "Training");
      await expect(row).toContainText("Nothing to compare yet");
      await logSquat(-9);
      await open(page, "/progress");
      await openPart(page, "Training");
      await expect(row).toContainText("No change");
      await expect(row).toContainText("8 × 40 kg");

      // Two sessions after the first bring no gain yet: too early for a tip.
      await logSquat(-6);
      await openSquat();
      await expect(tip).toHaveCount(0);

      // The third one brings the tip, once, and never next to the other suggestion.
      await logSquat(-3);
      await openSquat();
      await expect(tip).toHaveCount(1);
      await expect(form.getByText("You reached the top of the range")).toHaveCount(0);
      await expectNoAxeViolations(page);

      // One more rep on the first set is a gain.
      for (const [index, reps] of [9, 8, 8].entries()) {
        await form.getByRole("textbox", { name: `Set ${index + 1} reps` }).fill(String(reps));
        await form.getByRole("textbox", { name: `Set ${index + 1} weight (kg)` }).fill("40");
      }
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page).toHaveURL(finishUrl);
      await open(page, "/progress");
      await openPart(page, "Training");
      await expect(row).toContainText("+1 rep");
      await expect(row).toContainText("9 × 40 kg");
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      await expectNoAxeViolations(page);

      // The next workout no longer shows the tip.
      await openSquat();
      await page.getByLabel("Date").fill(day(1));
      await expect(form.getByText(/^Last time: .*9 × 40 kg/)).toBeVisible();
      await expect(tip).toHaveCount(0);
    } finally {
      for (const saved of await logs()) if (!before.has(saved.id)) await admin.from("workout_logs").delete().eq("id", saved.id);
    }
  });

  test("last time's grey numbers are saved only when typed or copied, and a workout is deleted from Edit", async ({ page }) => {
    // Its own account, so last time and the list of workouts are known.
    const admin = adminClient();
    const { email, password } = newTestUser();
    const { data: created } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const user_id = created.user!.id;
    const day = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86_400_000));
    const saved = async () =>
      ((await admin.from("workout_logs").select("workout_log_sets(exercise_key, reps, weight_kg)").eq("user_id", user_id).eq("performed_on", day(0)).order("created_at")).data ?? [])
        .map((row) => row.workout_log_sets.map((set) => `${set.exercise_key} ${set.reps} x ${set.weight_kg}`));
    const press = page.getByRole("region", { name: "Leg press" });
    const reps = (set: number) => press.getByRole("textbox", { name: `Set ${set} reps` });
    const weight = (set: number) => press.getByRole("textbox", { name: new RegExp(`^Set ${set} weight`) });
    const tick = (set: number) => press.getByRole("checkbox", { name: `Set ${set} done` });
    const save = page.getByRole("button", { name: "Save workout" });
    try {
      const setup = await Promise.all([
        admin.from("calorie_targets").insert({
          user_id, guest_draft_id: randomUUID(), source: "manual", target_kcal: 2000, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28,
          floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 75 },
        }),
        admin.from("user_preferences").insert({ user_id, experience: "beginner", equipment: "gym", training_days: 3 }),
      ]);
      expect(setup.map((result) => result.error)).toEqual([null, null]);
      const { data: earlier } = await admin.from("workout_logs").insert({ user_id, template_key: "full-body-abc.beginner.gym", day_key: "a", performed_on: day(-3) }).select("id").single();
      expect((await admin.from("workout_log_sets").insert([1, 2, 3].map((set_number) => ({
        workout_log_id: earlier!.id, slot_key: "a-squat-1", exercise_key: "leg-press", set_number, reps: 8, weight_kg: 100,
      })))).error).toBeNull();

      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      // Last time's numbers are hints in empty boxes, and follow the kg/lb switch.
      await open(page, "/workouts/log/new?day=a");
      await expect(press.getByRole("heading", { name: "Leg press" })).toBeVisible();
      await expect(reps(1)).toHaveAttribute("placeholder", "8");
      await expect(weight(1)).toHaveAttribute("placeholder", "100");
      await page.getByRole("button", { name: "lb", exact: true }).click();
      await expect(weight(3)).toHaveAttribute("placeholder", "220.5");
      await page.getByRole("button", { name: "kg", exact: true }).click();
      await expect(weight(3)).toHaveAttribute("placeholder", "100");
      for (const set of [1, 2, 3]) for (const box of [reps(set), weight(set)]) await expect(box).toHaveValue("");

      // Hints alone are nothing to save.
      await save.click();
      await expect(page.getByText("Enter at least one set.")).toBeVisible();
      expect(await saved()).toEqual([]);

      // An empty set cannot be ticked: the form asks for the reps, and copies nothing.
      await tick(2).click();
      await expect(tick(2)).not.toBeChecked();
      await expect(reps(2)).toBeFocused();
      await expect(reps(2)).toHaveValue("");
      await expect(press.getByText("Type your reps first, then tick the set.")).toBeVisible();
      await reps(1).fill("10");
      await weight(1).fill("90");
      await tick(1).click();
      await expect(tick(1)).toBeChecked();
      await expect(press.getByText("Type your reps first")).toHaveCount(0);
      await expectNoAxeViolations(page);

      // The tick survives a reload. A draft from before ticks existed still opens, with its numbers.
      const draft = () => page.evaluate(() => window.localStorage.getItem("rvfit-workout-drafts"));
      await expect.poll(draft).toContain('"done":true');
      await page.reload();
      await expect(page.getByText("Restored your unsaved workout.")).toBeVisible();
      await expect(tick(1)).toBeChecked();
      const old = (await draft())!.replaceAll(',"done":true', "");
      expect(old).not.toContain("done");
      await page.goto("/workouts");
      await page.evaluate((text) => window.localStorage.setItem("rvfit-workout-drafts", text), old);
      await open(page, "/workouts/log/new?day=a");
      await expect(reps(1)).toHaveValue("10");
      await expect(tick(1)).not.toBeChecked();
      await expect(reps(2)).toHaveAttribute("placeholder", "8");

      // Only the typed set is saved, ticked or not.
      await save.click();
      await expect(page).toHaveURL(finishUrl);
      expect(await saved()).toEqual([["leg-press 10 x 90"]]);

      // Use last time fills the boxes for real.
      await open(page, "/workouts/log/new?day=a");
      await expect(async () => {
        await press.getByRole("button", { name: "Use last time for Leg press" }).click({ timeout: 1000 });
        await expect(reps(3)).toHaveValue("8", { timeout: 1000 });
      }).toPass();
      await expect(tick(1)).not.toBeChecked();
      await save.click();
      await expect(page).toHaveURL(finishUrl);
      expect((await saved())[1]).toEqual(["leg-press 8 x 100", "leg-press 8 x 100", "leg-press 8 x 100"]);

      // Train lists each workout's best set, with no Delete. On a computer the list is beside the plan.
      await open(page, "/workouts");
      const recent = page.locator("section", { has: page.getByRole("heading", { name: "Recent workouts" }) });
      await expect(recent.getByRole("listitem")).toHaveCount(3);
      await expect(recent.getByText("Best set: Leg press, 10 × 90 kg")).toBeVisible();
      await expect(recent.getByText("Best set: Leg press, 8 × 100 kg")).toHaveCount(2);
      await expect(page.getByRole("button", { name: /Delete/ })).toHaveCount(0);
      if ((page.viewportSize()?.width ?? 0) >= 1024) {
        const plan = (await page.locator("section", { has: page.getByRole("link", { name: /^(Log this workout|Train today instead)$/ }) }).first().boundingBox())!;
        expect((await recent.boundingBox())!.x).toBeGreaterThanOrEqual(plan.x + plan.width);
      }
      await expectNoAxeViolations(page);

      // Delete is on the workout's own page and asks first.
      await recent.getByRole("link", { name: /^Edit Full body A, / }).first().click();
      await expect(page.getByRole("heading", { name: "Edit Full body A" })).toBeVisible();
      await expect(tick(1)).toBeChecked();
      const yes = page.getByRole("button", { name: "Yes", exact: true });
      await expect(async () => {
        await page.getByRole("button", { name: "Delete", exact: true }).click({ timeout: 1000 });
        await expect(yes).toBeVisible({ timeout: 1000 });
      }).toPass();
      await page.getByRole("button", { name: "No", exact: true }).click();
      expect(await saved()).toHaveLength(2);
      await page.getByRole("button", { name: "Delete", exact: true }).click();
      await yes.click();
      await expect(page.getByText("Workout deleted.")).toBeVisible();
      await expect(page).toHaveURL(/\/workouts\?saved=deleted/);
      await expect(recent.getByRole("listitem")).toHaveCount(2);
      expect(await saved()).toHaveLength(1);
    } finally {
      await admin.auth.admin.deleteUser(user_id);
    }
  });

  test("everyday foods are found, a near miss shows the closest foods, and the planner offers staples", async ({ page }) => {
    await open(page, "/meals/new");
    const search = page.getByLabel("Add a food");
    const options = page.getByRole("option");
    for (const [text, food] of [["milk", "Milk, whole"], ["sugar", "Sugar, white"], ["cheese", "Cheese, cheddar"], ["bread", "Bread, white"], ["white rice", "Rice, white, long-grain, cooked"], ["chiken", "Chicken breast, roasted"]]) {
      // Typing before the form is live is lost, so it is tried again.
      await expect(async () => {
        await search.fill("");
        await search.fill(text);
        await expect(options.filter({ hasText: food })).toHaveCount(1, { timeout: 1000 });
      }).toPass();
    }
    await expect(page.getByText("Closest foods")).toBeVisible();
    await options.first().click();
    await expect(page.getByRole("heading", { name: "In this meal" })).toBeVisible();

    await open(page, "/meals/plan");
    await expect(page.getByText("Quick picks:")).toHaveCount(3);
    await page.getByRole("button", { name: "+ Olive oil" }).click();
    await expect(page.getByRole("button", { name: "Remove Olive oil" })).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("no form stays on Saving when the connection drops", async ({ page }) => {
    const message = page.getByText("Could not reach RvFit");
    // Every save is stopped before it leaves the browser.
    const offline = () => page.route("**/*", (route) => (route.request().method() === "POST" ? route.abort("internetdisconnected") : route.continue()));
    const press = async (name: string) => {
      await page.getByRole("button", { name, exact: true }).click();
      await expect(message).toBeVisible();
      await expect(page.getByRole("button", { name, exact: true })).toBeEnabled();
    };

    await open(page, "/progress");
    await offline();
    await page.getByLabel(/^Weight \(kg\)/).fill("76");
    await press("Save weigh-in");
    await expect(page.getByLabel(/^Weight \(kg\)/)).toHaveValue("76");

    await open(page, "/meals/settings");
    await press("Save food settings");
    await open(page, "/workouts/plan");
    await press("Save training plan");

    await open(page, "/profile");
    await page.getByLabel("Name (optional)").fill("Sam");
    await press("Save name");
    await open(page, "/profile/target");
    await page.getByRole("button", { name: "Recalculate" }).click();
    await press("Save new target");
    await open(page, "/profile");
    await page.getByRole("button", { name: "Delete my account and data" }).click();
    await press("Delete everything");

    await open(page, "/workouts");
    const choice = page.locator('li:has(button[aria-expanded="true"]) ul button').first();
    // A click before the page is live does nothing, so it is tried again.
    await expect(async () => {
      if (!(await choice.isVisible())) await page.getByRole("button", { name: /^Swap / }).first().click({ timeout: 1000 });
      await expect(choice).toBeVisible({ timeout: 1000 });
    }).toPass();
    await choice.click();
    await expect(message).toBeVisible();
    await expect(choice).toBeEnabled();
  });

  test("the calorie target is the same on every page and every day", async ({ page }) => {
    // The test user trains 3 days a week, which used to change the target by weekday.
    const target = await savedTarget();
    const admin = adminClient();
    // Before the first meal Today shows "Your plan is ready" instead of what is left, so one meal is saved for today.
    const { data: meal, error } = await admin.from("meals").insert({
      user_id: readTestUser().id, meal_date: new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date()), label: "Target test", eaten: false,
    }).select("id").single();
    expect(error).toBeNull();
    try {
      await open(page, "/dashboard");
      await expect(page.getByText(`of ${target} eaten`, { exact: true })).toBeVisible();
    } finally {
      await admin.from("meals").delete().eq("id", meal!.id);
    }
    await open(page, "/meals");
    await expect(page.getByText(`of ${target} kcal`, { exact: true })).toBeVisible();
    await open(page, "/progress");
    await expect(page.getByText(`${target} kcal`, { exact: true })).toBeVisible();
    await open(page, "/profile");
    await expect(page.getByText(`${target} kcal`, { exact: true })).toBeVisible();
  });

  test("Today is short, has one main button, and a tap on the row ticks a meal", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const { data: food } = await admin.from("foods").select("id").limit(1).single();
    // A normal day: three meals, one eaten. Labels are free text, so these never clash with other tests.
    const { data: meals, error } = await admin.from("meals").insert([
      { user_id: user.id, meal_date: today, label: "Today test 1", eaten: true },
      { user_id: user.id, meal_date: today, label: "Today test 2", eaten: false },
      { user_id: user.id, meal_date: today, label: "Today test 3", eaten: false },
    ]).select("id, label");
    expect(error).toBeNull();
    try {
      const { error: itemsError } = await admin.from("meal_items").insert(meals!.map((meal) => ({ meal_id: meal.id, food_id: food!.id, grams: 100 })));
      expect(itemsError).toBeNull();
      const phone = (page.viewportSize()?.width ?? 0) < 768;
      if (phone) await page.setViewportSize({ width: 390, height: 844 });
      await open(page, "/dashboard");
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await expect(page.getByRole("link", { name: "Add food" })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("link", { name: "This week" })).toHaveAttribute("href", "/week");
      if (phone) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThanOrEqual(844 * 1.5);

      // The meal's name is part of the tap target, not only the box.
      const box = page.getByRole("checkbox", { name: "Ate Today test 2" });
      await page.getByText("Today test 2", { exact: true }).click();
      await expect(box).toBeChecked();
      const id = meals!.find((meal) => meal.label === "Today test 2")!.id;
      await expect.poll(async () => (await admin.from("meals").select("eaten").eq("id", id).single()).data?.eaten).toBe(true);
    } finally {
      await admin.from("meals").delete().in("id", (meals ?? []).map((meal) => meal.id));
    }
  });

  test("Food has one main button, Plan meals sits under Upcoming, and meal rows are easy to tap", async ({ page }) => {
    const user = readTestUser();
    const admin = adminClient();
    const day = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86_400_000));
    const { data: food } = await admin.from("foods").select("id, name").limit(1).single();
    const shortName = (food!.name as string).split(",")[0];
    const { data: meals, error } = await admin.from("meals").insert([
      { user_id: user.id, meal_date: day(0), label: "Food test today", eaten: false },
      { user_id: user.id, meal_date: day(1), label: "Food test tomorrow", eaten: false },
      { user_id: user.id, meal_date: day(-1), label: "Food test yesterday", eaten: true },
    ]).select("id, label");
    expect(error).toBeNull();
    const row = (label: string) => page.locator("details li", { has: page.getByRole("checkbox", { name: `Ate ${label}` }) });
    try {
      expect((await admin.from("meal_items").insert(meals!.map((meal) => ({ meal_id: meal.id, food_id: food!.id, grams: 100 })))).error).toBeNull();

      await open(page, "/meals");
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await expect(page.getByRole("link", { name: "Add food" })).toHaveAttribute("href", "/meals/new");
      await expect(page.getByRole("link", { name: "Plan meals" })).toHaveCount(0);
      const today = row("Food test today");
      for (const target of [today.locator("label"), today.getByRole("link", { name: "Edit Food test today" }), today.getByRole("button", { name: "Delete" })]) {
        const box = await target.boundingBox();
        expect(box!.height).toBeGreaterThanOrEqual(44);
        expect(box!.width).toBeGreaterThanOrEqual(44);
      }
      await today.getByText("Food test today", { exact: true }).click();
      await expect(today.getByRole("checkbox")).toBeChecked();
      const id = meals!.find((meal) => meal.label === "Food test today")!.id;
      await expect.poll(async () => (await admin.from("meals").select("eaten").eq("id", id).single()).data?.eaten).toBe(true);

      await page.getByRole("link", { name: "Upcoming" }).click();
      await expect(page.getByRole("link", { name: "Plan meals" })).toHaveAttribute("href", "/meals/plan");
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await page.locator("summary").first().click();
      await expect(row("Food test tomorrow").getByRole("checkbox")).toBeDisabled();
      await expectNoAxeViolations(page);

      await page.getByRole("link", { name: "History" }).click();
      await expect(page.getByRole("link", { name: "History" })).toHaveAttribute("aria-current", "page");
      await page.locator("summary").first().click();
      // The meal is named after its food; the label is under it.
      await expect(row("Food test yesterday").getByText(shortName, { exact: true })).toBeVisible();
      const copy = row("Food test yesterday").getByRole("button", { name: "Log again today" });
      expect((await copy.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    } finally {
      await admin.from("meals").delete().in("id", (meals ?? []).map((meal) => meal.id));
    }
  });

  test("a plateau is one question on Today: Not now hides it, Yes saves the target", async ({ page }) => {
    // Its own account, because it needs a goal, an older target and three flat weeks.
    const admin = adminClient();
    const { email, password } = newTestUser();
    const { data: created } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const user_id = created.user!.id;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    const daysAgo = (days: number) => new Date(Date.now() - days * 86_400_000).toISOString();
    const targets = async () => (await admin.from("calorie_targets").select("target_kcal").eq("user_id", user_id).order("created_at", { ascending: false })).data ?? [];
    try {
      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      // A first visit shows only the setup steps, with one button.
      await expect(page.getByRole("heading", { name: "Get set up" })).toBeVisible();
      await expect(page.locator("main section")).toHaveCount(1);
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await expect(page.getByRole("link", { name: "Add food" })).toHaveCount(0);

      const saves = await Promise.all([
        admin.from("profiles").upsert({ user_id, preferred_units: "metric", height_cm: 175, age_years: 30, sex_formula_branch: "male", adult_confirmed_at: daysAgo(60) }, { onConflict: "user_id" }),
        admin.from("user_preferences").insert({ user_id, experience: "beginner", equipment: "gym", training_days: 3 }),
        admin.from("calorie_targets").insert({
          user_id, guest_draft_id: randomUUID(), source: "calculated", target_kcal: 2100, goal: "lose", pace: "steady", protein_g: 140, carbs_g: 220, fat_g: 70, fiber_g: 29,
          formula_branch: "male", floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 80 },
        }),
        admin.from("body_logs").insert(Array.from({ length: 21 }, (_, day) => ({ user_id, logged_at: daysAgo(day + 0.5), weight_kg: 80 + (day % 2) * 0.1 }))),
        admin.from("meals").insert(Array.from({ length: 12 }, (_, day) => ({
          user_id, label: "Lunch", eaten: true, meal_date: new Date(Date.parse(`${today}T00:00:00Z`) - (day + 1) * 86_400_000).toISOString().slice(0, 10),
        }))),
      ]);
      expect(saves.map((save) => save.error)).toEqual(saves.map(() => null));
      // The database stamps a new target with the current time, so it is made older afterwards.
      expect((await admin.from("calorie_targets").update({ created_at: daysAgo(50) }).eq("user_id", user_id)).error).toBeNull();

      await open(page, "/dashboard");
      const card = page.getByRole("region", { name: "Next step" });
      await expect(page.getByRole("heading", { name: "Your plan is ready" })).toHaveCount(0);
      await expect(card.getByText("Your weight has been steady for 3 weeks. Want to try 1,900 kcal?", { exact: true })).toBeVisible();
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await expectNoAxeViolations(page);
      await card.getByRole("button", { name: "Not now" }).click();
      await expect(card).toHaveCount(0);
      await page.reload();
      await expect(page.getByRole("heading", { name: "Meals" })).toBeVisible();
      await expect(card).toHaveCount(0);
      expect(await targets()).toHaveLength(1);

      // Progress answers first: the same plateau in one sentence, with the chart, before any scrolling.
      if ((page.viewportSize()?.width ?? 0) < 768) await page.setViewportSize({ width: 390, height: 844 });
      await open(page, "/progress");
      const answer = page.getByRole("region", { name: "Is it working?" });
      await expect(answer.getByText("Your weight is not going down as planned.", { exact: true })).toBeInViewport({ ratio: 1 });
      await expect(page.getByRole("img", { name: /^Weight in kg, 21 weigh-ins/ })).toBeInViewport({ ratio: 1 });
      // Short, one main button, and chart words of at least 12 px that stay clear of the line.
      await expect(page.locator("header")).toHaveCount(1);
      await expect(page.locator("main .btn-primary:visible")).toHaveCount(1);
      if ((page.viewportSize()?.width ?? 0) < 768) expect(await page.evaluate(() => document.documentElement.scrollHeight)).toBeLessThan(844 * 3);
      const chart = page.getByRole("img", { name: /^Weight in kg, 21 weigh-ins/ });
      const words = await chart.evaluate((box) => {
        const line = box.querySelector("polyline")!.getBoundingClientRect();
        const spans = [...box.querySelectorAll("span")].filter((span) => span.textContent);
        return { sizes: spans.map((span) => parseFloat(getComputedStyle(span).fontSize)), gap: (() => {
          const range = document.createRange();
          range.selectNodeContents(spans.at(-1)!);
          return range.getBoundingClientRect().left - line.right;
        })(), last: spans.at(-1)!.textContent };
      });
      expect(words.last).toMatch(/^80\.\d kg$/);
      expect(Math.min(...words.sizes)).toBeGreaterThanOrEqual(12);
      expect(words.gap).toBeGreaterThan(4);
      // The check-in link stays on the page and goes to the card.
      await answer.getByRole("link", { name: "See your check-in" }).click();
      await expect(page).toHaveURL(/\/progress#check-in$/);
      await expect(page.getByRole("heading", { name: "Target check-in" })).toBeInViewport({ ratio: 1 });
      // Measurements and history start folded.
      await expect(page.getByLabel("Waist (cm)")).toBeHidden();
      await page.getByText("Body measurements (optional)").click();
      await expect(page.getByLabel("Waist (cm)")).toBeVisible();
      await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
      await page.getByRole("heading", { name: "History" }).click();
      await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(20);
      await expectNoAxeViolations(page);
      await open(page, "/dashboard");

      // It comes back once the choice on this device is gone. Offline, Yes says so and changes nothing.
      await page.evaluate(() => window.localStorage.removeItem("rvfit-not-now"));
      await page.reload();
      await page.context().setOffline(true);
      await card.getByRole("button", { name: "Yes" }).click();
      await expect(card.getByRole("alert")).toBeVisible();
      await page.context().setOffline(false);
      expect(await targets()).toHaveLength(1);
      await card.getByRole("button", { name: "Yes" }).click();
      await expect(card.getByText("New target saved: 1,900 kcal a day.")).toBeVisible();
      await expect(page.getByText("of 1,900 eaten", { exact: true })).toBeVisible();
      expect((await targets()).map((row) => Number(row.target_kcal))).toEqual([1900, 2100]);
    } finally {
      await page.context().setOffline(false);
      await admin.auth.admin.deleteUser(user_id);
    }
  });

  test("setup ends with the plan until the first meal, and Week is seven rows with today marked", async ({ page }) => {
    // Its own account, because the shared one has meals and workouts from other tests.
    const admin = adminClient();
    const { email, password } = newTestUser();
    const { data: created } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const user_id = created.user!.id;
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
    try {
      const saves = await Promise.all([
        admin.from("calorie_targets").insert({
          user_id, guest_draft_id: randomUUID(), source: "manual", target_kcal: 2150, protein_g: 120, carbs_g: 260, fat_g: 70, fiber_g: 30,
          floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 75 },
        }),
        admin.from("user_preferences").insert({ user_id, experience: "beginner", equipment: "gym", training_days: 3 }),
      ]);
      expect(saves.map((save) => save.error)).toEqual([null, null]);
      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      const ready = page.getByRole("region", { name: "Your plan is ready" });
      await expect(ready.getByText("2,150", { exact: true })).toBeVisible();
      await expect(ready.getByText("Full body A", { exact: true })).toBeVisible();
      await expect(ready.getByRole("link", { name: "Start workout" })).toHaveAttribute("href", "/workouts/log/new?day=a");
      await expect(ready.getByRole("link", { name: "Add your first meal" })).toHaveAttribute("href", "/meals/new");
      await expect(ready.getByRole("link", { name: "Or plan a full day of meals" })).toHaveAttribute("href", "/meals/plan");
      await expect(page.locator("main .btn-primary")).toHaveCount(1);
      await expectNoAxeViolations(page);

      const { data: food } = await admin.from("foods").select("id").limit(1).single();
      const { data: meal } = await admin.from("meals").insert({ user_id, meal_date: today, label: "Meal 1", eaten: true }).select("id").single();
      expect((await admin.from("meal_items").insert({ meal_id: meal!.id, food_id: food!.id, grams: 100 })).error).toBeNull();
      await page.reload();
      await expect(page.getByText("of 2,150 eaten", { exact: true })).toBeVisible();
      await expect(ready).toHaveCount(0);

      await open(page, "/week");
      const rows = page.locator("main ul.card > li");
      await expect(rows).toHaveCount(7);
      const marked = page.locator('main li[aria-current="date"]');
      await expect(marked).toHaveCount(1);
      await expect(marked.getByText("Today", { exact: true })).toBeVisible();
      await expect(marked.getByText(/ of 2,150 kcal$/)).toBeVisible();
      for (const height of await rows.evaluateAll((all) => all.map((row) => row.getBoundingClientRect().height))) expect(height).toBeLessThanOrEqual(120);
      await expectNoAxeViolations(page);
    } finally {
      await admin.auth.admin.deleteUser(user_id);
    }
  });

  test("a tick says what it did, a saved workout ends on the finish screen, and the week strip shows both", async ({ page }) => {
    // Its own account, so the week and last time are known.
    const admin = adminClient();
    const { email, password } = newTestUser();
    const { data: created } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
    const user_id = created.user!.id;
    const day = (offset: number) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date(Date.now() + offset * 86_400_000));
    const weekday = new Intl.DateTimeFormat("en", { timeZone: "Asia/Manila", weekday: "long" }).format(new Date());
    const strip = page.getByRole("list", { name: "This week" });
    const weekLink = page.getByRole("link", { name: "This week" });
    const box = (exercise: string, name: string | RegExp) => page.getByRole("region", { name: exercise }).getByRole("textbox", { name });
    try {
      const setup = await Promise.all([
        admin.from("calorie_targets").insert({
          user_id, guest_draft_id: randomUUID(), source: "manual", target_kcal: 2000, protein_g: 120, carbs_g: 230, fat_g: 67, fiber_g: 28,
          floor_applied: false, config_version: "e2e", calculation_inputs: { weight_kg: 75 },
        }),
        admin.from("user_preferences").insert({ user_id, experience: "beginner", equipment: "gym", training_days: 3 }),
      ]);
      expect(setup.map((result) => result.error)).toEqual([null, null]);
      // Last week: one workout. Today: two planned meals of 32 g protein.
      const { data: earlier } = await admin.from("workout_logs").insert({ user_id, template_key: "full-body-abc.beginner.gym", day_key: "a", performed_on: day(-7) }).select("id").single();
      expect((await admin.from("workout_log_sets").insert([
        { slot_key: "a-squat-1", exercise_key: "leg-press", reps: 8, weight_kg: 100 },
        { slot_key: "a-horizontal-push-1", exercise_key: "dumbbell-bench-press", reps: 10, weight_kg: 16 },
      ].map((set) => ({ workout_log_id: earlier!.id, set_number: 1, ...set })))).error).toBeNull();
      const { data: food } = await admin.from("foods").select("id, protein_g_per_100g").eq("name", "Chicken breast, roasted").single();
      const { data: meals } = await admin.from("meals").insert(["Meal 1", "Meal 2"].map((label) => ({ user_id, meal_date: day(0), label, eaten: false }))).select("id");
      const grams = Math.round((32 / Number(food!.protein_g_per_100g)) * 1000) / 10;
      expect((await admin.from("meal_items").insert(meals!.map((meal) => ({ meal_id: meal.id, food_id: food!.id, grams })))).error).toBeNull();

      await page.context().clearCookies();
      await open(page, "/login");
      await page.getByLabel("Email").fill(email);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Log in", exact: true }).click();
      await expect(page).toHaveURL(/\/dashboard/);

      // Seven days, today marked, and nothing counted yet: no zeros. Planned meals are not logged.
      await expect(strip.getByRole("listitem")).toHaveCount(7);
      await expect(strip.locator('[aria-current="date"]')).toContainText(`${weekday}, today: nothing logged yet`);
      await expect(weekLink).toHaveText("This week");
      await expect(weekLink).toHaveAttribute("href", "/week");
      // The recap is for Monday, until something is logged.
      const recap = page.getByText("1 workout.", { exact: true });
      await expect(recap).toHaveCount(weekday === "Monday" ? 1 : 0);

      // The tick answers in the row, and once for a screen reader. The next tick takes the old answer away.
      const heard = page.getByRole("status").filter({ hasText: "protein" });
      await page.getByRole("checkbox", { name: "Ate Meal 1" }).click();
      await expect(heard).toHaveText("+32 g protein, 88 g to go");
      await expect(page.locator("label").getByText("+32 g protein, 88 g to go")).toBeVisible();
      await expect(strip.locator('[aria-current="date"]')).toContainText(`${weekday}, today: food logged`);
      await expect(weekLink).toHaveText("This week1 day logged");
      await expect(recap).toHaveCount(0);
      await expectNoAxeViolations(page);
      await page.getByRole("checkbox", { name: "Ate Meal 2" }).click();
      await expect(heard).toHaveText(["+32 g protein, 56 g to go"]);
      // Taking a tick back says nothing about it.
      await page.getByRole("checkbox", { name: "Ate Meal 2" }).click();
      await expect(heard).toHaveCount(0);

      // One exercise heavier, one with fewer reps.
      await open(page, "/workouts/log/new?day=a");
      await fillDuration(page, "45");
      await box("Leg press", "Set 1 reps").fill("8");
      await box("Leg press", /^Set 1 weight/).fill("110");
      await box("Leg press", "Set 2 reps").fill("8");
      await box("Leg press", /^Set 2 weight/).fill("110");
      await box("Dumbbell bench press", "Set 1 reps").fill("6");
      await box("Dumbbell bench press", /^Set 1 weight/).fill("16");
      await page.getByRole("button", { name: "Save workout" }).click();
      await expect(page).toHaveURL(finishUrl);
      await expect(page).toHaveTitle("Workout done · RvFit");
      const main = page.locator("main");
      await expect(main.getByRole("heading", { level: 1, name: "Workout done." })).toBeVisible();
      await expect(main).toContainText("3 sets");
      await expect(main).toContainText("2 exercises · 45 min");
      await expect(main).toContainText("of 3 workouts this week");
      await expect(main.locator(".set-mark")).toHaveCount(3);
      const gains = main.locator("section", { has: page.getByRole("heading", { name: "Up since last time" }) });
      await expect(gains.getByRole("listitem")).toHaveText(["Leg press +10 kgNow 8 × 110 kg, last time 8 × 100 kg"]);
      // What went down is not mentioned.
      await expect(main).not.toContainText("Dumbbell bench press");
      await expect(main.locator(".btn-primary")).toHaveCount(1);
      await expectNoAxeViolations(page);

      // Still with reduced motion, and no sideways scroll on a small phone.
      const moves = () => main.locator(".set-mark").first().evaluate((mark) => getComputedStyle(mark).animationName);
      expect(await moves()).toBe("set-done");
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(await moves()).toBe("none");
      const size = page.viewportSize()!;
      await page.setViewportSize({ width: 360, height: 780 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
      await page.setViewportSize(size);

      await main.getByRole("link", { name: "Back to Today" }).click();
      await expect(page).toHaveURL(/\/dashboard/);
      await expect(strip.locator('[aria-current="date"]')).toContainText(`${weekday}, today: food logged, workout done`);
      await expect(weekLink).toContainText("1 of 3 workouts");

      // A workout that is not there, or belongs to someone else, shows nothing.
      await open(page, `/workouts/log/${randomUUID()}/done`);
      await expect(page.getByText("This workout could not be loaded.")).toBeVisible();
    } finally {
      await admin.auth.admin.deleteUser(user_id);
    }
  });

  test("a weigh-in saves and log out ends the session", async ({ page }) => {
    await open(page, "/progress");
    await page.getByLabel(/^Weight \(kg\)/).fill("74.5");
    await page.getByRole("button", { name: "Save weigh-in" }).click();
    await expect(page.getByText("Weigh-in saved.")).toBeVisible();
    await expect(page.getByText("74.5", { exact: false }).first()).toBeVisible();

    await open(page, "/profile");
    // A click before the page is live does nothing, so it is tried again.
    await expect(async () => {
      await page.getByRole("button", { name: "Log out" }).click({ timeout: 1000 });
      await expect(page).toHaveURL(/\/login/, { timeout: 3000 });
    }).toPass();
    await page.goto("/dashboard");
    await expect(page).toHaveURL(/\/login/);
  });
});
