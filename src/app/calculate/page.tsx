import { GuestFlow } from "@/components/guest-flow";
import { SetupFrame } from "@/components/setup-frame";

export default function CalculatePage() {
  return <SetupFrame><GuestFlow screen="calculate" /></SetupFrame>;
}
