import { permanentRedirect } from "next/navigation";
export default function LegacyBonusBadgesRedirect() {
  permanentRedirect("/bonus");
}
