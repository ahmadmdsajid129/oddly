import React from "react";

// Drawn on a 28-unit baseline. The spark echoes the gap between the profiles.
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
      <path
        className="fill-mint"
        d="M131 1Q132 -1 133 1Q133.5 4 136.5 4.5Q138 5.5 136.5 6.5Q133.5 7 133 10Q132 12 131 10Q130.5 7 127.5 6.5Q126 5.5 127.5 4.5Q130.5 4 131 1Z"
      />
    </svg>
  );
}
