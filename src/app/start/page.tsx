import { GuestFlow } from "@/components/guest-flow";
import { SetupFrame } from "@/components/setup-frame";

export default function StartPage() {
  return <SetupFrame><GuestFlow screen="start" /></SetupFrame>;
}
