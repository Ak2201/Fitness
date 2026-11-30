import { ChartLine, Dumbbell, Ellipsis, House, Utensils, type LucideIcon } from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Other path prefixes that should highlight this tab. */
  also?: string[];
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Today", icon: House },
  { href: "/food", label: "Food", icon: Utensils },
  { href: "/workout", label: "Workout", icon: Dumbbell },
  { href: "/progress", label: "Progress", icon: ChartLine },
  { href: "/more", label: "More", icon: Ellipsis, also: ["/plan"] },
];

export function isActive(item: NavItem, pathname: string): boolean {
  return [item.href, ...(item.also ?? [])].some((p) => pathname === p || pathname.startsWith(`${p}/`));
}
