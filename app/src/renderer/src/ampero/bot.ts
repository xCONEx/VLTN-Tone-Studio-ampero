// The app's mascot: an amplifier head with eyes, in the format of Open Bot Avatar (MIT, github.com/DominikScholz/open-bot-avatar).
export const BOT_COLOR = "#f2a93b";

export const BOT = {
  version: 1 as const,
  id: "amp",
  name: "Amp",
  body: { path: "M36 32V24Q36 18 42 18H58Q64 18 64 24V32H78Q88 32 88 42V72Q88 82 78 82H22Q12 82 12 72V42Q12 32 22 32ZM44 26V32H56V26Z" },
  eyes: { x: 50, y: 56, spacing: 18, scale: 1.2 },
};
