import type { ReactNode } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/** A hover help bubble. The browser's own title tooltip does not show reliably inside the app, so this one is drawn by the app. */
export function Help({ text, children, side = "top", className = "w-fit" }: { text: string | undefined; children: ReactNode; side?: "top" | "bottom" | "left" | "right"; className?: string }) {
  if (!text) return <>{children}</>;
  return (
    <TooltipProvider delayDuration={250}>
      <Tooltip>
        <TooltipTrigger asChild>
          <div className={className}>{children}</div>
        </TooltipTrigger>
        <TooltipContent side={side} className="max-w-72 whitespace-pre-line">
          {text}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
