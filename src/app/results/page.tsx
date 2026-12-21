import { GuestFlow } from "@/components/guest-flow";
import { SetupFrame } from "@/components/setup-frame";

export default function ResultsPage() {
  return <SetupFrame><GuestFlow screen="results" /></SetupFrame>;
}
