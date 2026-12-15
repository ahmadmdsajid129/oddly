"use client";

import React, { forwardRef } from "react";
import { X as CloseIcon } from "lucide-react";
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";
import { feedback } from "@/lib/feedback";

function cn(...inputs: (string | undefined | null | false)[]) {
  return twMerge(clsx(inputs));
}

export type ButtonVariant =
  | "primary"
  | "secondary"
  | "tertiary"
  | "danger"
  | "destructive"
  | "success"
  | "ghost"
  | "icon"
  | "close";

export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      disabled,
      leftIcon,
      rightIcon,
      children,
      onClick,
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isDisabled) {
        e.preventDefault();
        return;
      }
      feedback.triggerHaptic("select");
      feedback.playSound("tick");
      onClick?.(e);
    };

    const baseStyles =
      "relative inline-flex flex-row items-center justify-center font-display font-bold select-none cursor-pointer outline-none transition-all duration-[140ms] ease-[cubic-bezier(0.22,1,0.36,1)] disabled:pointer-events-none disabled:bg-lavender disabled:text-muted disabled:border-ink/10 disabled:shadow-none min-h-[44px] w-auto whitespace-nowrap shrink-0";

    const sizeStyles: Record<ButtonSize, string> = {
      sm: "min-h-[44px] px-4 py-1.5 text-xs rounded-[14px] gap-1.5",
      md: "min-h-[44px] px-5 py-2.5 text-sm rounded-[14px] gap-2",
      lg: "min-h-[52px] px-6 py-3 text-base rounded-[20px] gap-2.5",
    };

    const variantStyles: Record<ButtonVariant, string> = {
      primary:
        "bg-violet text-paper border-0 shadow-[5px_5px_0_var(--plate-b,#3DDBB0)] hover:shadow-[7px_7px_0_var(--plate-b,#3DDBB0)] hover:-translate-x-[1px] hover:-translate-y-[1px] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none",
      secondary:
        "bg-paper text-ink border-[1.5px] border-ink/15 shadow-[0_16px_32px_-20px_rgba(20,18,58,0.24)] hover:bg-cream active:scale-[0.98]",
      tertiary:
        "bg-transparent text-violet border-none shadow-none hover:underline focus:underline min-h-[44px] px-2",
      ghost:
        "bg-transparent text-violet border-none shadow-none hover:underline focus:underline min-h-[44px] px-2",
      danger:
        "bg-error text-paper border-0 shadow-[0_16px_32px_-18px_rgba(217,45,75,0.4)] active:scale-[0.98]",
      destructive:
        "bg-error text-paper border-0 shadow-[0_16px_32px_-18px_rgba(217,45,75,0.4)] active:scale-[0.98]",
      success:
        "bg-mint text-ink border-0 shadow-[5px_5px_0_var(--plate-a,#6C4CF1)] active:translate-x-[4px] active:translate-y-[4px] active:shadow-none",
      icon:
        "p-0 min-w-[44px] min-h-[44px] rounded-[14px] bg-paper text-ink border-[1.5px] border-ink/15 shadow-[0_12px_24px_-16px_rgba(20,18,58,0.22)] active:scale-[0.97]",
      close:
        "p-0 min-w-[44px] min-h-[44px] rounded-pill bg-paper text-ink border-[1.5px] border-ink/15 shadow-[0_12px_24px_-16px_rgba(20,18,58,0.22)] group",
    };

    if (variant === "close") {
      return (
        <button
          ref={ref}
          type="button"
          aria-label="Close"
          className={cn(baseStyles, variantStyles.close, className)}
          onClick={handleClick}
          disabled={isDisabled}
          {...props}
        >
          <CloseIcon className="w-5 h-5 transition-transform duration-200 group-hover:rotate-90" />
        </button>
      );
    }

    return (
      <button
        ref={ref}
        className={cn(baseStyles, sizeStyles[size], variantStyles[variant], className)}
        onClick={handleClick}
        disabled={isDisabled}
        aria-busy={isLoading ? "true" : undefined}
        {...props}
      >
        {isLoading ? (
          <span className="inline-flex flex-row items-center justify-center gap-1.5 py-1 whitespace-nowrap" aria-hidden="true">
            <span className="w-2 h-2 rounded-full bg-current animate-bounce [animation-delay:-0.3s]" />
            <span className="w-2 h-2 rounded-full bg-current animate-bounce [animation-delay:-0.15s]" />
            <span className="w-2 h-2 rounded-full bg-current animate-bounce" />
          </span>
        ) : (
          <span className="inline-flex flex-row items-center justify-center gap-1.5 sm:gap-2 whitespace-nowrap [&>svg]:shrink-0 [&>svg]:inline-block [&>span]:inline-flex [&>span]:items-center">
            {leftIcon && <span className="shrink-0 inline-flex items-center justify-center">{leftIcon}</span>}
            {children}
            {rightIcon && <span className="shrink-0 inline-flex items-center justify-center">{rightIcon}</span>}
          </span>
        )}
      </button>
    );
  }
);

Button.displayName = "Button";
