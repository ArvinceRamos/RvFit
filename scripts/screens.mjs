// Pictures and measurements of the web screens, for design checks. Local only: it makes three throwaway users on
// local Supabase (one with three weeks of data, one new, one that just finished setup) and deletes them at the end. Needs a server on port 3000
// (or set SCREENS_URL). Run: node scripts/screens.mjs <output folder outside the repo> [today-phone,food-desk]
// The phone app instead, with its web preview running (launch config "mobile"):
// SCREENS_APP=1 node scripts/screens.mjs <folder> [today,food]. It uses a tall 390 px window, because the app scrolls inside the page.
// It prints, per screen: height in screens, sideways overflow, main buttons, targets under 44 px, characters per text size.
import { randomBytes, randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import nextEnv from "@next/env";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "@playwright/test";

nextEnv.loadEnvConfig(process.cwd());
const [out, only] = process.argv.slice(2);
if (!out) throw new Error("Usage: node scripts/screens.mjs <output folder> [name,name]");
mkdirSync(out, { recursive: true });
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!["127.0.0.1", "localhost"].includes(new URL(url).hostname)) throw new Error("local only");
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
const admin = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, opt);
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const day = (o) => new Date(Date.parse(today + "T00:00:00Z") + o * 864e5).toISOString().slice(0, 10);
const ok = (r, w) => { if (r.error) throw new Error(w + ": " + r.error.message); return r.data; };
const base = process.env.SCREENS_URL ?? (process.env.SCREENS_APP ? "http://localhost:8081" : "http://localhost:3000");
const app = !!process.env.SCREENS_APP;
const users = [];
let firstWorkout, gainWorkout, lastWorkout, ownFood;
async function mk() {
  const u = { email: `ux-${randomBytes(5).toString("hex")}@rvfit.test`, password: randomBytes(18).toString("base64url") };
  u.id = ok(await admin.auth.admin.createUser({ ...u, email_confirm: true, user_metadata: { display_name: "Sam Lee" } }), "user").user.id; users.push(u); return u;
}
// setupOnly: a target, a training plan and the first weigh-in, and nothing logged yet.
async function seed(u, setupOnly = false) {
  const c = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opt);
  ok(await c.auth.signInWithPassword(u), "login");
  ok(await c.rpc("save_initial_guest_draft", { p_user_id: u.id, p_guest_draft_id: randomUUID(),
    p_profile: { preferred_units: "metric", adult_confirmed_at: new Date().toISOString() },
    p_target: { source: "manual", target_kcal: 2349, goal: null, pace: null, protein_g: 109, carbs_g: 359, fat_g: 53, fiber_g: 33, formula_branch: null, floor_applied: false, config_version: "ux", calculation_inputs: { weight_kg: 68 } },
    p_initial_body_log: { weight_kg: 68 } }), "draft");
  ok(await c.from("user_preferences").insert({ user_id: u.id, experience: "beginner", equipment: "gym", training_days: 3 }), "prefs");
  if (setupOnly) return;
  ok(await admin.from("body_logs").insert([-20,-18,-15,-12,-10,-7,-5,-3,-1].map((o, i) => ({ user_id: u.id, logged_at: new Date(Date.now() + o * 864e5).toISOString(), weight_kg: 69.4 - i * 0.15 }))), "weights");
  const f = ok(await admin.from("foods").select("id,name").in("name", ["Chicken breast, roasted", "Broccoli, cooked", "Oats, dry", "Banana, raw", "Greek yogurt, plain, nonfat", "Egg, whole, hard-boiled", "Salmon, Atlantic, cooked"]), "foods");
  const id = (n) => f.find((x) => x.name.startsWith(n)).id;
  const sets = [[["Oats", 90], ["Banana", 120], ["Greek", 200]], [["Chicken", 180], ["Broccoli", 150], ["Oats", 60]], [["Salmon", 150], ["Broccoli", 150], ["Egg", 100]]];
  ownFood = ok(await c.from("foods").insert([{ name: "Lola's Adobo", kcal_per_100g: 210, protein_g_per_100g: 18, carbs_g_per_100g: 4, fat_g_per_100g: 13.5 }, { name: "Jollibee Chickenjoy", kcal_per_100g: 290, protein_g_per_100g: 17, carbs_g_per_100g: 12, fat_g_per_100g: 19, fiber_g_per_100g: 0.8 }]).select("id"), "own foods")[0].id;
  const meals = []; for (let o = -20; o <= 0; o++) sets.forEach((_, i) => { if (o < 0 || i < 2) meals.push({ id: randomUUID(), user_id: u.id, meal_date: day(o), label: `Meal ${i + 1}`, eaten: !(o === 0 && i === 1) }); }); // Today: one meal eaten, one planned, and the third offered under "Log again".
  ok(await admin.from("meals").insert(meals), "meals");
  ok(await admin.from("meal_items").insert(meals.flatMap((m) => sets[+m.label.slice(5) - 1].map(([n, g]) => ({ meal_id: m.id, food_id: id(n), grams: g })))), "items");
  ok(await admin.from("meal_items").insert(meals.filter((m) => m.meal_date === today && m.label === "Meal 2").map((m) => ({ meal_id: m.id, food_id: ownFood, grams: 150 }))), "own item");
  for (const [n, o] of [-19, -17, -14, -12, -10, -7, -5].entries()) {
    const w = ok(await admin.from("workout_logs").insert({ user_id: u.id, template_key: "full-body-abc.beginner.gym", day_key: "a", performed_on: day(o) }).select("id").single(), "log");
    const done = [["a-squat-1", "barbell-back-squat", 8, 40 + Math.min(n, 3) * 2.5], ["a-horizontal-push-1", "dumbbell-bench-press", 9, 16], ["a-horizontal-pull-1", "seated-cable-row", 10, 42.5]];
    ok(await admin.from("workout_log_sets").insert(done.flatMap(([slot_key, exercise_key, reps, weight_kg]) => [1, 2, 3].map((s) => ({ workout_log_id: w.id, slot_key, exercise_key, set_number: s, reps, weight_kg })))), "sets");
    if (n === 0) firstWorkout = w.id;
    if (n === 3) gainWorkout = w.id;
    lastWorkout = w.id;
  }
}
const measure = () => {
  const vis = (e) => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return r.width > 1 && r.height > 1 && s.visibility !== "hidden" && s.opacity !== "0"; };
  const sizes = {}; const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (w.nextNode()) { const t = w.currentNode.textContent.trim(), p = w.currentNode.parentElement; if (!t || !p || ["SCRIPT", "STYLE"].includes(p.tagName) || !vis(p) || !(p.closest("main") || !document.querySelector("main"))) continue; const k = getComputedStyle(p).fontSize; sizes[k] = (sizes[k] || 0) + t.length; }
  const small = [...document.querySelectorAll("a,button,summary,select,[role=button],[role=link],[role=radio],[role=checkbox],input:not([type=checkbox]):not([type=radio])")].filter(vis).map((e) => ({ t: (e.getAttribute("aria-label") || e.innerText || e.name || e.tagName).trim().slice(0, 30), h: Math.round(e.getBoundingClientRect().height), w: Math.round(e.getBoundingClientRect().width) })).filter((x) => x.h < 44);
  return { screens: +(document.documentElement.scrollHeight / innerHeight).toFixed(2), px: document.documentElement.scrollHeight, overflowX: document.documentElement.scrollWidth > innerWidth, sizes, small: small.length, smallList: [...new Set(small.map((x) => `${x.t} ${x.w}x${x.h}`))].slice(0, 14), primaries: [...document.querySelectorAll("main .btn-primary")].filter(vis).length };
};
const report = {}; const browser = await chromium.launch();
try {
  const [rich, fresh, ready] = await Promise.all([mk(), mk(), mk()]); await Promise.all([seed(rich), seed(ready, true)]);
  const login = async (u) => { const c = await browser.newContext({ baseURL: base, timezoneId: "Asia/Manila" }); const p = await c.newPage(); await p.goto("/login", { waitUntil: "networkidle" }); await p.getByLabel("Email").fill(u.email); await p.getByLabel("Password", { exact: true }).fill(u.password); await p.getByRole("button", { name: "Log in" }).click(); await p.waitForURL(app ? /today/ : /dashboard/, { timeout: 30000 }); const s = await c.storageState(); await c.close(); return s; };
  const richS = await login(rich), freshS = await login(fresh), readyS = await login(ready);
  const D = { width: 1280, height: 800 }, P = { width: 390, height: 844 }, pages = { today: "/dashboard", week: "/week", food: "/meals", history: "/meals?view=past", add: "/meals/new", plan: "/meals/plan", foods: "/foods", "own-new": "/foods/new", "own-edit": `/foods/${ownFood}`, "add-search": "/meals/new", "add-own": "/meals/new", train: "/workouts", log: "/workouts/log/new?day=b", "log-hints": "/workouts/log/new?day=a", "log-edit": `/workouts/log/${lastWorkout}`, finish: `/workouts/log/${gainWorkout}/done`, "finish-first": `/workouts/log/${firstWorkout}/done`, progress: "/progress", me: "/profile", target: "/profile/target" };
  const jobs = [];
  for (const [n, p] of Object.entries(pages)) jobs.push([`${n}-desk`, p, richS, D, "dark"], [`${n}-phone`, p, richS, P, "dark"]);
  jobs.push(["today-light", "/dashboard", richS, D, "light"], ["progress-light", "/progress", richS, D, "light"], ["today-phone-light", "/dashboard", richS, P, "light"], ["food-light", "/meals", richS, D, "light"], ["food-phone-light", "/meals", richS, P, "light"], ["add-light", "/meals/new", richS, D, "light"], ["own-light", "/foods/new", richS, P, "light"], ["add-search-light", "/meals/new", richS, P, "light"], ["foods-light", "/foods", richS, P, "light"], ["train-light", "/workouts", richS, D, "light"], ["train-phone-light", "/workouts", richS, P, "light"], ["log-light", "/workouts/log/new?day=a", richS, D, "light"], ["log-phone-light", "/workouts/log/new?day=a", richS, P, "light"], ["today-wide", "/dashboard", richS, { width: 1920, height: 1080 }, "dark"], ["today-tablet", "/dashboard", richS, { width: 768, height: 1024 }, "dark"], ["progress-phone-light", "/progress", richS, P, "light"], ["progress-tablet", "/progress", richS, { width: 768, height: 1024 }, "dark"], ["progress-open", "/progress", richS, D, "dark"], ["progress-open-phone", "/progress", richS, P, "dark"], ["progress-empty", "/progress", readyS, P, "dark"], ["progress-empty-desk", "/progress", readyS, D, "dark"], ["week-light", "/week", richS, D, "light"], ["week-phone-light", "/week", richS, P, "light"], ["finish-light", `/workouts/log/${gainWorkout}/done`, richS, D, "light"], ["finish-phone-light", `/workouts/log/${gainWorkout}/done`, richS, P, "light"], ["ready-desk", "/dashboard", readyS, D, "dark"], ["ready-phone", "/dashboard", readyS, P, "dark"], ["ready-light", "/dashboard", readyS, P, "light"], ["new-desk", "/dashboard", freshS, D, "dark"], ["new-phone", "/dashboard", freshS, P, "dark"], ["landing-desk", "/", undefined, D, "dark"], ["landing-phone", "/", undefined, P, "dark"], ["start-phone", "/start", undefined, P, "dark"]);
  if (app) {
    const T = { width: 390, height: 2400 }, screens = { today: "/today", food: "/food", train: "/train", progress: "/progress", me: "/me", week: "/week", add: "/meal/new", plan: "/meal/plan", foods: "/foods", "own-new": "/own-food", "own-edit": `/own-food?id=${ownFood}`, "add-search": "/meal/new", "add-own": "/meal/new", "food-settings": "/food-settings", "training-plan": "/training-plan", target: "/target", log: "/workout/new?day=b", "log-hints": "/workout/new?day=a", "log-edit": `/workout/${lastWorkout}`, finish: `/workout/done?id=${gainWorkout}`, "finish-first": `/workout/done?id=${firstWorkout}` };
    jobs.splice(0, jobs.length, ...Object.entries(screens).map(([n, p]) => [n, p, richS, T, "dark"]), ["today-light", "/today", richS, T, "light"], ["food-light", "/food", richS, T, "light"], ["own-light", "/own-food", richS, T, "light"], ["foods-light", "/foods", richS, T, "light"], ["train-light", "/train", richS, T, "light"], ["log-light", "/workout/new?day=a", richS, T, "light"], ["progress-light", "/progress", richS, T, "light"], ["progress-open", "/progress", richS, { width: 390, height: 4200 }, "dark"], ["progress-empty", "/progress", readyS, T, "dark"], ["week-light", "/week", richS, T, "light"], ["finish-light", `/workout/done?id=${gainWorkout}`, richS, P, "light"], ["ready", "/today", readyS, T, "dark"], ["ready-light", "/today", readyS, T, "light"], ["today-fold", "/today", richS, P, "dark"], ["new", "/today", freshS, T, "dark"], ["welcome", "/welcome", undefined, T, "dark"], ["login", "/login", undefined, P, "dark"]);
  }
  if (only) jobs.splice(0, jobs.length, ...jobs.filter(([name]) => only.split(",").includes(name)));
  const run = async () => { for (let j; (j = jobs.shift()); ) { const [n, p, s, v, colorScheme] = j; const c = await browser.newContext({ baseURL: base, timezoneId: "Asia/Manila", storageState: s, viewport: v, colorScheme }); const pg = await c.newPage(); try { await pg.goto(p, { waitUntil: "load", timeout: 30000 }); await pg.waitForTimeout(app ? 4000 : 1300); if (n.startsWith("progress-open")) { for (const name of ["Training", "Activity"]) await (app ? pg.getByRole("button", { name: new RegExp(`^${name}`) }) : pg.locator("main details", { hasText: name }).last().locator("summary").first()).click(); await pg.waitForTimeout(500); } if (n.startsWith("add-search") || n.startsWith("add-own")) { await pg.getByLabel("Add a food").first().fill(n.startsWith("add-own") ? "lumpia" : "adobo"); await pg.waitForTimeout(400); if (n.startsWith("add-own")) { await pg.getByText(/as your own food/).first().click(); await pg.waitForTimeout(500); } } report[n] = await pg.evaluate(measure); await pg.screenshot({ path: `${out}/${n}.png`, fullPage: !n.startsWith("landing") }); } catch (e) { report[n] = { error: e.message.slice(0, 200) }; } await c.close(); } };
  await Promise.all([run(), run(), run(), run()]);
} finally {
  await browser.close();
  for (const u of users) { const { error } = await admin.auth.admin.deleteUser(u.id); console.log("deleted test user:", error ? error.message : "ok"); }
  writeFileSync(out + "/report.json", JSON.stringify(report, null, 1));
}
for (const [n, r] of Object.entries(report)) console.log(n, r.error ?? `${r.screens}scr ${r.px}px ovf=${r.overflowX} prim=${r.primaries} small=${r.small} ${JSON.stringify(r.sizes)}`);
