import { notFound } from "next/navigation";
import DevUiGallery from "@/app/dev/ui/DevUiGalleryClient";

export const dynamic = "force-dynamic";

export default function DesignKitPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }
  return <DevUiGallery />;
}
