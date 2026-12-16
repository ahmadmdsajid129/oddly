import { permanentRedirect } from "next/navigation";
export default function LegacySafetyRedirect() {
  permanentRedirect("/reports");
}
