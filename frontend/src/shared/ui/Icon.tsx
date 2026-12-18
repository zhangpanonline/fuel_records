/** 图标集 — 统一线性 SVG，避免 emoji 在不同平台渲染不一致。 */
import type { ReactNode, SVGProps } from 'react'

export type IconName =
  | 'wallet'
  | 'fuel'
  | 'document'
  | 'grid'
  | 'eth'
  | 'chart'
  | 'car'
  | 'tag'
  | 'spark'
  | 'backup'
  | 'more'
  | 'edit'

const paths: Record<IconName, ReactNode> = {
  wallet: <><rect x="3" y="6" width="18" height="14" rx="2" /><path d="M3 10h18M16 14h2" /></>,
  fuel: <><path d="M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16M3 21h14M7 8h6" /><path d="M15 9l3 3v6a2 2 0 0 0 4 0v-7l-3-3" /></>,
  document: <><path d="M6 2h8l4 4v16H6z" /><path d="M14 2v4h4M9 12h6M9 16h6" /></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
  eth: <><path d="M12 2L5.8 12.1L12 15.8L18.2 12.1z" fill="currentColor" stroke="none" /><path d="M12 17.1L5.8 13.4L12 22L18.2 13.4z" fill="currentColor" stroke="none" /></>,
  chart: <><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></>,
  car: <><path d="M5 17h14M4 17v-5l2-5h12l2 5v5M4 12h16" /><circle cx="7.5" cy="17.5" r="1.5" /><circle cx="16.5" cy="17.5" r="1.5" /></>,
  tag: <><path d="M20 12l-8 8-9-9V3h8z" /><circle cx="7.5" cy="7.5" r="1.2" /></>,
  spark: <><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8z" /></>,
  backup: <><path d="M4 8V5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v3M4 8h16v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /><path d="M12 11v6M9 14h6" /></>,
  more: <><circle cx="5" cy="12" r="1.4" /><circle cx="12" cy="12" r="1.4" /><circle cx="19" cy="12" r="1.4" /></>,
  edit: <><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></>,
}

interface Props extends SVGProps<SVGSVGElement> {
  name: IconName
  size?: number
}

export default function Icon({ name, size = 28, ...rest }: Props) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...rest}
    >
      {paths[name]}
    </svg>
  )
}
