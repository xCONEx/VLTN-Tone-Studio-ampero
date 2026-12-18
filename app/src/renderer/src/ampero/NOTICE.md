# Notices

User IR and NAM name tables, and the Scene 4/5 warning, follow dtnprt/ampero2-com-re (MIT).

Hotone Ampero II (Stomp) protocol toolkit, step 1: framing, commands and patch decoding (`lib/protocol.mjs`).

- **JuliaNazka/ampero-remoto** (GPL-3.0) and **JuliaNazka/AmperoStompII-MCP**: frame layout, command ids, patch image offsets and the LZO1X decoder. Reported working on an Ampero II Stomp, firmware 2.4.0. This toolkit's code is a rewrite with its own tests; the facts and the decoder logic come from there.
- **dhrandy/ampero-bridge** (MIT): Ampero Mini protocol notes. A different header (`21 25 7F "MP-2"`), not used here.
- **Not included:** the vendor editor's model and parameter tables (`models.js` of ampero-remoto, generated from Hotone's editor data). Tone Studio does not commit vendor data; a later step must read them from the user's own installation.

Hotone and Ampero are trademarks of their owner. This project is not affiliated with Hotone.

`lib/globals.mjs` (setting addresses and options), `lib/patch.mjs`, `lib/eq.mjs`, `lib/lzo1x.mjs`, `lib/irwav.mjs`, `lib/nam2namb.mjs` and `tests/fixtures/` come from dtnprt's Ampero II web editor and
ampero2-com-re (MIT License, Copyright (c) 2026 dtnprt):

> Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation
> files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy,
> modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the
> Software is furnished to do so, subject to the following conditions: The above copyright notice and this permission notice
> shall be included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY
> OF ANY KIND.

`lzo1x.mjs` implements miniLZO's LZO1X. `nam2namb.mjs` is a port of TONE3000's nam-binary-loader (MIT, Copyright (c) 2026 TONE3000).

## Hotone

Ampero, Hotone and the effect names and pictures made from Hotone's editor are property of Changsha Hotone Audio Co., Ltd. This is an
independent project, not affiliated with or endorsed by Hotone. Hotone's material is not part of the source code: it is generated on
the user's computer from their own installation of the editor.

`controllers.ts` writes projects in the format of Chocolate Studio by Matheus Monteiro and contributors (MIT, github.com/matheus3301/chocolate-studio). No code of it is included.

The mascot (`bot.ts`) is drawn by the `open-bot-avatar` package by Dominik Scholz (MIT, github.com/DominikScholz/open-bot-avatar), with its `fluffy` material.

`QrCode.tsx` uses the `qrcode-generator` package by Kazuhiko Arase (MIT). "QR Code" is a registered trademark of DENSO WAVE.

`lib/stage.mjs` and `tests/fixtures/stage/`: the Stage's patch layout and the "follows scene 1" flags follow geppo1988/hompero-studio (MIT) and jpfaria/hotone-ampero-2 (MIT; real Stage images, licence in `tests/fixtures/stage/LICENSE-jpfaria.txt`). Not included from there: `library.json`, which is Hotone's data.
