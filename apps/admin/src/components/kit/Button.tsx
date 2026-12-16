"use client";

import React from "react";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-mint text-bg font-semibold hover:brightness-105 border border-mint/40",
  secondary:
    "bg-s2 text-tx hover:bg-s3 border border-line hover:border-line-strong",
  ghost:
    "bg-transparent text-tx2 hover:text-tx hover:bg-s2 border border-transparent",
  danger:
    "bg-coral/15 text-danger-tx hover:bg-coral/25 border border-coral/40",
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: "min-h-[44px] md:min-h-[32px] px-3 text-xs rounded-[8px]",
  md: "min-h-[44px] md:min-h-[36px] px-4 text-sm rounded-control",
  lg: "min-h-[44px] px-5 text-sm rounded-control",
};

export function Button({
  variant = "secondary",
  size = "md",
  isLoading = false,
  disabled,
  className = "",
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      type="button"
      disabled={disabled || isLoading}
      className={`inline-flex items-center justify-center gap-2 font-sans font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...props}
    >
      {isLoading && (
        <span
          className="w-3.5 h-3.5 rounded-full border-2 border-current border-t-transparent animate-spin"
          aria-hidden="true"
        />
      )}
      {children}
    </button>
  );
}

