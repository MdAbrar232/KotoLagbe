const shapes = {
  cafe: <path d="M4 8h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4V8Zm12 1h2a2.5 2.5 0 0 1 0 5h-2M3 21h17M8 5V3m4 2V3" />,
  restaurant: <path d="M4 3v5a3 3 0 0 0 6 0V3M7 3v18M18 3c-2 1-4 4-4 8v2h4m0-10v18" />,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.2" /><rect x="14" y="3" width="7" height="7" rx="1.2" /><rect x="3" y="14" width="7" height="7" rx="1.2" /><rect x="14" y="14" width="7" height="7" rx="1.2" /></>,
  compass: <><circle cx="12" cy="12" r="9" /><path d="m16 8-2.6 5.4L8 16l2.6-5.4L16 8Z" /></>,
  route: <><circle cx="5.5" cy="6" r="2.5" /><circle cx="18.5" cy="18" r="2.5" /><path d="M8 6h7.5a3 3 0 0 1 0 6h-7a3 3 0 0 0 0 6H16" /></>,
  pin: <><path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 0 1 14 0Z" /><circle cx="12" cy="10" r="2.2" /></>,
  flag: <><path d="M5 21V4m0 1c4-3 7 3 13 0v10c-6 3-9-3-13 0" /></>,
  heart: <path d="M20.4 5.6a4.9 4.9 0 0 0-6.9 0L12 7.1l-1.5-1.5a4.9 4.9 0 0 0-6.9 6.9l1.5 1.5L12 21l6.9-7 1.5-1.5a4.9 4.9 0 0 0 0-6.9Z" />,
  user: <><circle cx="12" cy="8" r="3.3" /><path d="M5 20v-1a7 7 0 0 1 14 0v1" /></>,
  staff: <><path d="m12 3 8 3v5.4c0 4.2-3.4 7.5-8 9.6-4.6-2.1-8-5.4-8-9.6V6l8-3Z" /><path d="m8.8 11.7 2 2L15.5 9" /></>,
  search: <><circle cx="10.5" cy="10.5" r="6.6" /><path d="m15.5 15.5 4.7 4.7" /></>,
  arrow: <><path d="M4 12h15m-6-6 6 6-6 6" /></>,
  sort: <><path d="M8 4v16m-3-3 3 3 3-3M16 20V4m-3 3 3-3 3 3" /></>,
  filter: <><path d="M3 7h5m5 0h8M3 17h10m5 0h3" /><circle cx="10.5" cy="7" r="2.5" /><circle cx="15.5" cy="17" r="2.5" /></>,
  chevron: <path d="m7 10 5 5 5-5" />,
  star: <path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1 6.2L12 17.3l-5.6 2.9 1-6.2L3 9.6l6.2-.9L12 3Z" />,
  book: <><path d="M3 5h5a5 5 0 0 1 4 2 5 5 0 0 1 4-2h5v14h-5a5 5 0 0 0-4 2 5 5 0 0 0-4-2H3V5Z" /><path d="M12 7v14" /></>,
  photo: <><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.2" /><path d="m21 15-5-5L6 20" /></>,
  tag: <><path d="M3 4h8l10 10-7 7L3 10V4Z" /><circle cx="7.5" cy="7.7" r="1" /></>,
  chat: <path d="M20 14a3 3 0 0 1-3 3H9l-6 4V6a3 3 0 0 1 3-3h11a3 3 0 0 1 3 3v8Z" />,
};

export default function Icon({ name, className = "" }) {
  return (
    <svg className={`icon ${className}`} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"
      strokeLinejoin="round" aria-hidden="true" focusable="false">
      {shapes[name]}
    </svg>
  );
}
