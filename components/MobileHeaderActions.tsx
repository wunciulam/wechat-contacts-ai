import React, { createContext, useContext } from "react";
import { createPortal } from "react-dom";

export const MobileHeaderActionsContext =
  createContext<HTMLElement | null>(null);

export function MobileHeaderActions({
  children,
}: {
  children: React.ReactNode;
}) {
  const target = useContext(MobileHeaderActionsContext);
  if (!target) return null;
  return createPortal(
    <div className="mobile-header-page-actions">{children}</div>,
    target,
  );
}
