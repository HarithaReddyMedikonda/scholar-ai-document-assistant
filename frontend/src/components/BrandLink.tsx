import type { MouseEvent, ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/AuthProvider";

interface Props {
  className: string;
  children: ReactNode;
  onClick?: () => void;
  isWorkspaceActive?: boolean;
  onWorkspaceHome?: () => void;
}

export function getBrandDestination(
  pathname: string,
  isAuthenticated: boolean,
  isWorkspaceActive: boolean,
): string {
  if (pathname === "/") return "/";
  if (pathname.startsWith("/app/")) return "/app";
  if (pathname === "/app") return isWorkspaceActive ? "/app" : "/";
  return isAuthenticated ? "/app" : "/";
}

export default function BrandLink({
  className,
  children,
  onClick,
  isWorkspaceActive = false,
  onWorkspaceHome,
}: Props) {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const isDashboardRoute = pathname === "/app";
  const destination = getBrandDestination(
    pathname,
    user !== null,
    isWorkspaceActive,
  );

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.();
    const isPrimaryClick =
      event.button === 0 &&
      !event.metaKey &&
      !event.ctrlKey &&
      !event.shiftKey &&
      !event.altKey;
    if (isPrimaryClick && isDashboardRoute && isWorkspaceActive) {
      onWorkspaceHome?.();
    }
    if (isPrimaryClick && pathname === destination) {
      window.scrollTo(0, 0);
    }
  }

  return (
    <Link
      className={className}
      to={destination}
      aria-label="Scholar home"
      onClick={handleClick}
    >
      {children}
    </Link>
  );
}
