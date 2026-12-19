import React from "react";

// Drawn on a 28-unit baseline. The mint dot echoes the five picks in the introduction.
export function OmeTwinWordmark({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 157 34" className={className} aria-hidden="true" fill="none">
      <g stroke="currentColor" strokeWidth="5.3" strokeLinecap="round" strokeLinejoin="round">
        <ellipse cx="14" cy="17" rx="11" ry="11.6" />
        <path d="M32 28V12M32 19C32 9 44 9 44 18V28M44 19C44 9 56 9 56 18V28" />
        <path d="M76.5 26C71.5 31 62 29 62 20C62 9 77.5 8.5 77.5 19.5H62" />
        <path d="M80 5.5H101M90.5 5.5V28" />
        <path d="M101 12L106.5 28L113 13.5L119.5 28L125 12" />
        <path d="M132 14V28M140 28V12M140 20C140 9 154 9 154 18V28" />
      </g>
      <circle
        cx="132"
        cy="5"
        r="3.2"
        className="fill-mint"
        stroke="currentColor"
        strokeWidth="1.2"
      />
    </svg>
  );
}
