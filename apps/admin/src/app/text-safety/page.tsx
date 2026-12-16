import { permanentRedirect } from "next/navigation";
export default function LegacyTextSafetyRedirect() {
  permanentRedirect("/moderation");
}
