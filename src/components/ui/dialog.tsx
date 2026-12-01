"use client";

import type { ReactNode } from "react";
import { Sheet } from "./sheet";

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
  icon?: ReactNode;
}

/** Compact, non-expandable sheet: bottom sheet on phones, centred modal on larger screens. */
export function Dialog({ open, onClose, title, description, children, className, icon }: DialogProps) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      description={description}
      icon={icon}
      expandable={false}
      size="sm"
      className={className}
      bodyClassName="pt-2"
    >
      {children}
    </Sheet>
  );
}
