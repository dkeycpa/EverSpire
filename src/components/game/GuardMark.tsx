export function GuardMark({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 64 70" aria-hidden="true">
    <path d="M32 3C23 10 13 12 5 13v20c0 15 11 26 27 34 16-8 27-19 27-34V13C51 12 41 10 32 3Z" fill="#5bb9ee" fillOpacity=".22" stroke="#d9f7ff" strokeWidth="3"/>
    <path d="M32 9C23 15 13 17 10 17v16c0 12 8 22 22 29 14-7 22-17 22-29V17C51 17 41 15 32 9Z" fill="none" stroke="#82c9f3" />
    <circle cx="23" cy="26" r="5" fill="#d9f7ff"/>
    <circle cx="43" cy="34" r="4" fill="#98ccef"/>
    <path d="M14 47v-7l9-7 8 3 9-11 3 4-11 14-6-1v12z" fill="#d9f7ff"/>
    <path d="m35 47 8-6 7 6-8 10-7-5z" fill="#98ccef"/>
  </svg>;
}
