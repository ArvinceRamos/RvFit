import * as activity from "@/lib/activity-service";
import { activitySignInErrors } from "@/lib/activity-service";
import { currentContext, type ActionResult } from "./session";

// The app's side of the activity actions in src/app/dashboard/actions.ts. The checks, database calls
// and messages are in src/lib/activity-service.ts, shared with the website; this adds the signed-in check.

export async function saveSteps(date: string, steps: string): Promise<ActionResult> {
  const context = await currentContext();
  return context ? activity.saveSteps(context, date, steps) : { ok: false, error: activitySignInErrors.steps };
}

// Sleep last night is saved on today's local date, the day the user woke up.
export async function saveSleep(date: string, hours: string, minutes: string): Promise<ActionResult> {
  const context = await currentContext();
  return context ? activity.saveSleep(context, date, hours, minutes) : { ok: false, error: activitySignInErrors.sleep };
}

export async function addActivity(date: string, activityKey: unknown, minutes: string): Promise<ActionResult> {
  const context = await currentContext();
  return context ? activity.addActivity(context, date, activityKey, minutes) : { ok: false, error: activitySignInErrors.add };
}

export async function deleteActivity(activityId: unknown): Promise<ActionResult> {
  const context = await currentContext();
  return context ? activity.deleteActivity(context, activityId) : { ok: false, error: activitySignInErrors.delete };
}
