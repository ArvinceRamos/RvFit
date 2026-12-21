import { GuestFlow } from "@/components/guest-flow";
import { SetupFrame } from "@/components/setup-frame";

export default function ManualPage() {
  return <SetupFrame><GuestFlow screen="manual" /></SetupFrame>;
}
