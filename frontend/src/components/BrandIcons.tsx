import React from "react";

interface IconProps {
  className?: string;
}

export function PulseMark({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 28 28" fill="none" className={className} aria-hidden="true">
      <rect
        x="2"
        y="4"
        width="24"
        height="20"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeOpacity="0.35"
      />
      <path
        d="M4.5 14.5h4.2l2.3-5.8 3.2 10.6 2.5-6.6 1.7 1.8h5.1"
        stroke="var(--accent)"
        strokeWidth="2.1"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ScannerIcon({ className = "h-5 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
      <path
        d="M8.2 8.5h7.6M8.2 15.5h5.2"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeOpacity="0.55"
      />
      <path
        d="M6.5 12h11"
        stroke="var(--accent)"
        strokeWidth="1.9"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function PaperclipPin({ className = "h-8 w-5" }: IconProps) {
  return (
    <svg viewBox="0 0 20 34" fill="none" className={className} aria-hidden="true">
      <path
        d="M6.5 10.5V23.5a3.5 3.5 0 0 0 7 0V7a5.5 5.5 0 0 0-11 0v18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M6.5 10.5V23.5a3.5 3.5 0 0 0 7 0V7"
        stroke="white"
        strokeOpacity="0.28"
        strokeWidth="0.7"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ReceiptIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4 2.5h12v14.8l-2-1.3-2 1.3-2-1.3-2 1.3-2-1.3-2 1.3V2.5Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <path
        d="M7 6.8h6M7 10h6M7 13h3.5"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CodeBracesIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M7.5 4H6a1.5 1.5 0 0 0-1.5 1.5v2.7A1.8 1.8 0 0 1 3 10a1.8 1.8 0 0 1 1.5 1.8v2.7A1.5 1.5 0 0 0 6 16h1.5M12.5 4H14a1.5 1.5 0 0 1 1.5 1.5v2.7A1.8 1.8 0 0 0 17 10a1.8 1.8 0 0 0-1.5 1.8v2.7A1.5 1.5 0 0 1 14 16h-1.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
      <circle cx="10" cy="10" r="1.1" fill="currentColor" />
    </svg>
  );
}

export function DownloadTrayIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 3v9.2M6.5 8.8 10 12.4l3.5-3.6M3.5 14v2a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-2"
        stroke="currentColor"
        strokeWidth="1.55"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ArrowRightIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 10h12M11.2 5.6 15.8 10l-4.6 4.4"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ChevronLeftIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M12.5 5 7.5 10l5 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function ChevronRightIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M7.5 5 12.5 10l-5 5"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function SearchLensIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="8.8" cy="8.8" r="5" stroke="currentColor" strokeWidth="1.55" />
      <path d="M12.7 12.7 16.5 16.5" stroke="currentColor" strokeWidth="1.65" strokeLinecap="square" />
    </svg>
  );
}

export function TrashLineIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.5 5.5h13M7.5 5.5V3.8h5v1.7M5.5 5.5l.8 11h7.4l.8-11M8.5 9v4.5M11.5 9v4.5"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function CloseCrossIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M5 5l10 10M15 5 5 15"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CheckTickIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M4.2 10.4 8.1 14.2 15.8 6"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function KeyVaultIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="6.8" cy="10" r="3.4" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10.2 10h6.6M14.3 10v2.6M16.4 10v1.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
    </svg>
  );
}

export function RefreshArcIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M15.8 8.3A6.2 6.2 0 1 0 16 12M15.8 4.4v3.9h-3.9"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function SunDiskIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <circle cx="10" cy="10" r="3.2" stroke="currentColor" strokeWidth="1.5" />
      <path
        d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M15.3 4.7l-1.4 1.4M6.1 13.9l-1.4 1.4"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function MoonCrescentIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M13.8 12.9A6 6 0 0 1 7.1 6.2a5.8 5.8 0 0 1 .4-2.1 6.4 6.4 0 1 0 8.4 8.4 5.8 5.8 0 0 1-2.1.4Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function GridCardsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="3" y="3.5" width="6" height="6" stroke="currentColor" strokeWidth="1.45" />
      <rect x="11" y="3.5" width="6" height="6" stroke="currentColor" strokeWidth="1.45" />
      <rect x="3" y="11.5" width="6" height="5" stroke="currentColor" strokeWidth="1.45" />
      <rect x="11" y="11.5" width="6" height="5" stroke="currentColor" strokeWidth="1.45" />
    </svg>
  );
}

export function ListRowsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3 5.5h14M3 10h14M3 14.5h10"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="square"
      />
    </svg>
  );
}

export function CopySheetsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <rect x="7" y="6.5" width="9" height="10" stroke="currentColor" strokeWidth="1.45" />
      <path d="M13 6.5V3.8H4v9.7h3" stroke="currentColor" strokeWidth="1.45" strokeLinecap="square" />
    </svg>
  );
}

export function WarningTriIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 3.2 17 16H3L10 3.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="miter"
      />
      <path d="M10 8.2v3.7M10 13.8h.01" stroke="currentColor" strokeWidth="1.7" strokeLinecap="square" />
    </svg>
  );
}

export function ShieldLockIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M10 2.5 16.2 5v4.8c0 3.9-2.6 6.4-6.2 7.7-3.6-1.3-6.2-3.8-6.2-7.7V5L10 2.5Z"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinejoin="miter"
      />
      <path d="M7.6 10.2 9.4 12l3.4-3.7" stroke="var(--status-ok)" strokeWidth="1.65" strokeLinecap="square" />
    </svg>
  );
}

export function ShuffleIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={className} aria-hidden="true">
      <path
        d="M3 6h3.2l7.6 8H17M3 14h3.2l2.6-2.7M11.6 8.3 13.8 6H17M14.7 3.8 17 6l-2.3 2.2M14.7 11.8 17 14l-2.3 2.2"
        stroke="currentColor"
        strokeWidth="1.45"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
    </svg>
  );
}

export function SpinnerRing({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg viewBox="0 0 20 20" fill="none" className={`animate-spin ${className}`} aria-hidden="true">
      <circle cx="10" cy="10" r="7" stroke="currentColor" strokeOpacity="0.2" strokeWidth="2" />
      <path d="M10 3a7 7 0 0 1 7 7" stroke="currentColor" strokeWidth="2" strokeLinecap="square" />
    </svg>
  );
}