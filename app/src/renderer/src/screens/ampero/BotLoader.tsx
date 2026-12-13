// The mascot, alive: it works while the app reads the pedal and waits while there is none. Looks at the pointer.
import { useEffect, useRef } from "react";
import { mountAvatar } from "open-bot-avatar/dom";
import { fluffy } from "open-bot-avatar/materials/fluffy";
import { BOT, BOT_COLOR } from "@/ampero/bot";

export function BotLoader({ busy }: { busy: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const bot = useRef<ReturnType<typeof mountAvatar> | null>(null);
  useEffect(() => {
    try {
      bot.current = mountAvatar(box.current!, { definition: BOT, color: BOT_COLOR, material: fluffy, followPointer: true, label: "" });
    } catch {
      /* no canvas here: the text below says what is happening */
    }
    return () => {
      bot.current?.destroy();
      bot.current = null;
    };
  }, []);
  useEffect(() => {
    bot.current?.update({ state: busy ? "working" : "waiting" });
  }, [busy]);
  return <div ref={box} aria-hidden data-testid="bot-loader" className="size-48" />;
}
