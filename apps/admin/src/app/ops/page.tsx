import { permanentRedirect } from "next/navigation";
export default function LegacyOpsRedirect() {
  permanentRedirect("/matching");
}
