export const paths: Record<string, string> = {
  bag: 'M5 8h14l2 13H3L5 8Z M8 10V6a4 4 0 0 1 8 0v4',
  cart: 'M2 3h3l2.5 12h11L21 7H6 M9 20a1 1 0 1 0 0 .01 M17 20a1 1 0 1 0 0 .01',
  search: 'm21 21-4.4-4.4 M19 11a8 8 0 1 1-16 0 8 8 0 0 1 16 0Z',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  heart: 'M20.8 4.6a5.2 5.2 0 0 0-7.4 0L12 6l-1.4-1.4a5.2 5.2 0 0 0-7.4 7.4L12 21l8.8-9a5.2 5.2 0 0 0 0-7.4Z',
  user: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  arrow: 'M3 12h17m-6-6 6 6-6 6',
  truck: 'M1 5h14v12H1z M15 9h4l4 4v4h-8 M7 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm14 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  home: 'm3 10 9-7 9 7v10h-6v-6H9v6H3z',
  chat: 'M21 11.5a8.4 8.4 0 0 1-9 8.5 10 10 0 0 1-3.5-.6L3 21l1.5-4.5A8 8 0 0 1 3 11.5 8.5 8.5 0 0 1 12 3a8.5 8.5 0 0 1 9 8.5Z M8 11h8',
  star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'm6 6 12 12M18 6 6 18',
  filter: 'M4 7h16M4 17h16 M8 4v6m8 4v6',
  menu: 'M3 6h18M3 12h18M3 18h18',
  box: 'm3 7 9-4 9 4v10l-9 4-9-4V7Zm0 0 9 4 9-4m-9 4v10',
  chart: 'M3 3v18h18M7 16l4-5 4 2 5-7',
  card: 'M2 5h20v14H2zM2 10h20m-16 5h4',
  shield: 'm12 2 8 4v6c0 5-8 10-8 10S4 17 4 12V6z m-3 10 2 2 4-5',
  bell: 'M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9 M13.7 21a2 2 0 0 1-3.4 0',
  tag: 'M2 4v7l10 10 9-9L11 2H4z M7 7h.01',
  camera: 'M4 8h3l2-3h6l2 3h3v12H4z M15.5 13.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  video: 'M3 6h12v12H3z M15 10l6-3v10l-6-3',
  image: 'M4 4h16v16H4z m0 13 5-5 4 4 3-3 4 4 M15.5 9a1 1 0 1 0 0-.01',
  trash: 'M4 7h16 M9 7V4h6v3 M6 7l1 13h10l1-13 M10 11v5 M14 11v5',
  flame: 'M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 3 1Z',
}
export function Icon({ name, size = 22, fill = false }: { name: string; size?: number; fill?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      <path d={paths[name] || paths.box} />
    </svg>
  )
}
