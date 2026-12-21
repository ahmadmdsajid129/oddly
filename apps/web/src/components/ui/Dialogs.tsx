"use client";

import React, { useEffect, useState } from "react";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { m } from "framer-motion";
import { Button } from "./Button";
import { DeskSketch } from "./DeskSketch";
import { X } from "lucide-react";
import { modalVariants, sheetVariants } from "@/lib/motion";

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  children: React.ReactNode;
  showCloseButton?: boolean;
  placement?: "drawer";
  deskArt?: React.ComponentProps<typeof DeskSketch>["kind"];
}

export function ResponsiveDialog({
  open,
  onOpenChange,
  title,
  description,
  children,
  showCloseButton = true,
  deskArt,
  placement,
}: DialogProps) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const checkMobile = () => {
      setIsMobile(window.innerWidth < 640);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const header = deskArt ? (
    <div className="flex items-center gap-2.5 border-b-2 border-dashed border-ink pb-3 mb-3">
      <DeskSketch kind={deskArt} className="size-10 -rotate-6" />
      {title && (
        <DialogPrimitive.Title className="min-w-0 flex-1 font-display text-xl sm:text-2xl font-extrabold text-ink">
          {title}
        </DialogPrimitive.Title>
      )}
      {showCloseButton && (
        <DialogPrimitive.Close asChild>
          <button
            type="button"
            aria-label="Close"
            className="shrink-0 size-11 grid place-items-center bg-paper border-[2.5px] border-ink rounded-m shadow-sticker sticker-press"
          >
            <X size={19} />
          </button>
        </DialogPrimitive.Close>
      )}
    </div>
  ) : (
    <div className="flex items-center justify-between mb-4">
      {title && (
        <DialogPrimitive.Title className="font-display text-display-m font-bold text-ink">
          {title}
        </DialogPrimitive.Title>
      )}
      {showCloseButton && (
        <Button variant="close" onClick={() => onOpenChange(false)} className="ml-auto" />
      )}
    </div>
  );

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      {open && (
        <DialogPrimitive.Portal>
          {/* Backdrop Overlay - Section 7: Backdrop ink at 40% (only translucent color allowed) */}
          <DialogPrimitive.Overlay asChild>
            <m.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.24 }}
              className="fixed inset-0 z-40 bg-ink/40"
            />
          </DialogPrimitive.Overlay>

          <div className={"fixed inset-0 z-50 flex items-end justify-center pointer-events-none " + (placement === "drawer" ? "sm:items-stretch sm:justify-end sm:p-3" : "sm:items-center sm:p-4")}>
            <DialogPrimitive.Content
              asChild
              {...(!description ? { "aria-describedby": undefined } : {})}
            >
              <m.div
                variants={isMobile ? sheetVariants : modalVariants}
                initial="hidden"
                animate="visible"
                className={
                  "pointer-events-auto w-full max-h-[92dvh] overflow-y-auto overscroll-contain rounded-t-l sm:rounded-l sm:max-w-md sm:max-h-[calc(100dvh-32px)] border-t-[2.5px] border-x-[2.5px] sm:border-[2.5px] border-ink shadow-sticker focus:outline-none " +
                  (placement === "drawer" ? " sm:max-w-lg " : " ") +
                  (deskArt
                    ? "bg-cream px-4 pt-3 pb-[calc(16px+env(safe-area-inset-bottom))] sm:p-5"
                    : "bg-paper p-6")
                }
              >
                {/* Grab Handle - 40 x 5 ink */}
                <div
                  onClick={deskArt ? undefined : () => onOpenChange(false)}
                  className={
                    deskArt
                      ? "w-full flex sm:hidden justify-center pb-3"
                      : "w-full flex sm:hidden justify-center pb-4 cursor-pointer"
                  }
                  aria-hidden={deskArt ? true : undefined}
                >
                  <div className="w-10 h-[5px] rounded-pill bg-ink" />
                </div>

                {header}

                {description && (
                  <DialogPrimitive.Description className="text-body-s font-body text-muted mb-4">
                    {description}
                  </DialogPrimitive.Description>
                )}

                {children}
              </m.div>
            </DialogPrimitive.Content>
          </div>
        </DialogPrimitive.Portal>
      )}
    </DialogPrimitive.Root>
  );
}
