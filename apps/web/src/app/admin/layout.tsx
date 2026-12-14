import type { Metadata } from "next";
import React from "react";

export const metadata: Metadata = {
  title: "Oddly Mission Control",
  robots: {
    index: false,
    follow: false,
    nocache: true,
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}

