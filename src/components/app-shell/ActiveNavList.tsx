"use client";

import { usePathname } from "next/navigation";
import { NavList } from "./NavList";

export function ActiveNavList({ variant }: { variant: "sidebar" | "tabs" }) {
  return <NavList variant={variant} pathname={usePathname()} />;
}
