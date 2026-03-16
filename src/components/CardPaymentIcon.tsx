export function CardPaymentIcon({ className = "w-5 h-5" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
    >
      {/* Card body */}
      <rect x="1" y="4" width="22" height="16" rx="3" ry="3" />
      {/* Magnetic stripe */}
      <line x1="1" y1="9" x2="23" y2="9" />
      {/* Card chip */}
      <rect x="4" y="12" width="4" height="3" rx="0.5" strokeWidth="1.5" />
      {/* Card number dots */}
      <circle cx="15" cy="15" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="17.5" cy="15" r="0.7" fill="currentColor" stroke="none" />
      <circle cx="20" cy="15" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}
