import { Redirect } from "expo-router";

// Preferences became Food settings and Training plan. Me links to both, so old links open Me (as on the web).
export default function Preferences() {
  return <Redirect href="/me" />;
}
