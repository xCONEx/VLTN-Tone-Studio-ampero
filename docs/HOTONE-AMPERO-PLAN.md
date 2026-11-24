# Plano: Hotone Ampero no Tone Studio (fork)

Status 2026-11-23. Primeira análise. Nada codado ainda.

## Viável? Sim, com ressalvas

- Tone Studio já fala com 3 famílias de pedal (gp5, gp200, gp150). Cada família = codec + session + simulador + testes. Dá para adicionar família `ampero`.
- Ampero Mini já tem protocolo quase todo mapeado por terceiros: https://github.com/dhrandy/ampero-bridge (MIT, `docs/protocol.md`, `param-map.json`, `models.md`). Só testado no Mini, firmware V2.2.
- Cabeçalho SysEx do Mini: `F0 21 25 7F "MP-2"`, sem checksum. Parente do GP-200 (`F0 21 25 7E "GP-2"`). Mesma fábrica/estilo, então o código gp200 serve de molde.
- Stomp / Stage / Ampero II: cabeçalho diferente (`21 25 4D 50 00 00 <ck>`, com checksum). Não achei documentação pública. Precisa captura USB do editor oficial com o pedal real.

## Por pedal

| Pedal | Protocolo | Risco |
|---|---|---|
| Ampero Mini | conhecido (ampero-bridge) | baixo |
| Ampero / One / MP-80 / MP-100 | não achado | alto, precisa captura |
| Ampero Stomp (1) | não achado | alto, precisa captura |
| Ampero II Stomp / II / II Stage | só tabela MIDI CC oficial (Stage); SysEx não documentado | alto, precisa captura |

Sem o pedal na mão não dá para provar nada. Regra do repo: não afirmar comportamento de hardware que não foi visto.

## Fases

1. **Fase 0 (sem pedal):** perfis `DeviceProfile` novos + driver `ampero` + simulador a partir do ampero-bridge. Testes byte a byte.
2. **Fase 1 (Mini ou pedal que você tem):** conectar, ler/escrever patch, backup, MIDI cues de PC/CC (já funciona com qualquer pedal via MIDI padrão).
3. **Fase 2 (captura):** sniff USB do Hotone Editor ↔ Stomp / Stomp 2 / Ampero 2 para achar header e tabelas de parâmetros.

Atalho que já funciona sem protocolo novo: o player de músicas manda PC/CC por USB/Bluetooth MIDI. Os CCs do Ampero (bloco on/off, patch) servem como perfil de cue "custom".

## Split e notas (o que melhorar)

"Split" = separar stems (Demucs). "Notas" = acordes, notas do baixo, análise. Código em `app/src/renderer/src/song/` e `screens/song/`. Ideias, ainda por validar lendo o código:

- Split: modelo melhor (htdemucs_ft / 6 stems com guitarra e piano), fila em lote, cache, progresso melhor.
- Notas: detecção de acordes mais precisa, tablatura/nota da guitarra, exportar para o formato "song map" (docs/SONG-MAP.md), correção manual mais rápida.

## Licença

Repo é GPL-3.0-only. ampero-bridge é MIT, então dá para usar fatos e vetores de bytes. Manter créditos em `NOTICE.md`.

## Atualização: Ampero II Stomp tem protocolo

Achado: https://github.com/JuliaNazka/ampero-remoto (GPL-3.0, testado em Stomp II firmware 2.4.0) e o servidor Python https://github.com/JuliaNazka/AmperoStompII-MCP. Mesma licença do repo, pode portar.

- Quadro: `F0 21 25 4D 50 00 00 <chk> <op> <Nlo Nhi> <OFFlo OFFhi> <nibbles> F7`. Checksum = soma dos nibbles & 0x7F. Pedaços de 185 bytes.
- Comandos: CURRENT 0x00090000 (selecionar patch), PATCH 0x01000000 (ler, vem comprimido LZO1X), NAMES 0x01080000, SCENE, MODEL, PARAM (float32), ONOFF, FIRMWARE, SAVE 0x05000000.
- Plano: criar `app/src/renderer/src/ampero/lib/` (protocol, session, mock-device, testes) e família `ampero` em `state/driver/`, `DeviceKey` `amperoii-stomp`. Referência: `hotone.js` + `models.js` + `pedals.js` do ampero-remoto.
- Ainda não rodado em pedal real por nós. Escrita fica "experimental" até teste (regra do repo).

## Tentativa: mais acordes (revertida)

Testei adicionar 6, m6, add9, m7b5, dim7, 9 em `chord-templates.ts`. Quebrou testes de acordes que já funcionavam (Cdim, Csus4, A5 viram outros): harmônicos se misturam (dim x m7b5, 7 x 9). Revertido. Para fazer direito precisa áudio real de guitarra para calibrar, não só sintético.

Instalado: `app/node_modules` (npm install). Apague arquivos `._*` do SSD antes de rodar vitest.

## Feito: protocolo Stomp II (passo 1)

`app/src/renderer/src/ampero/lib/protocol.mjs` + `tests/protocol.test.mjs` (15 testes verdes, entram no `npm run test:toolkit`). Cobre: quadros e checksum, remontagem de pedaços, builders (selecionar, cena, parâmetro, modelo, salvar), descompressão LZO1X, leitura do patch (5072 bytes) e da lista de nomes. Trava: comando desconhecido (firmware, reset) é recusado antes de montar.

Falta (passos 2 a 4):
2. Sessão: conectar, ler nomes e patch, selecionar, editar ao vivo, salvar com leitura de volta. Simulador `mock-device.mjs`.
3. Perfil `DeviceKey` (família `ampero`) + driver em `state/driver/`. O app inteiro assume `.prst` em bytes, então precisa de um formato de preset próprio do Stomp II e de uma tela Rig que leia blocos DYN/AMP/CAB/DLY/RVB etc.
4. Tabelas de modelos e parâmetros: ler do editor da Hotone instalado pelo usuário (não commitar).
5. Teste em pedal real antes de liberar escrita.

## Feito: tela Ampero e idioma da letra

- Tela **Ampero** (`screens/ampero/AmperoScreen.tsx`, `ampero/lib/session.mjs`): conecta por WebMIDI, lê firmware, 300 nomes, patch com cenas e cadeia. Só leitura mais selecionar patch. Painel de navegador embutido nega MIDI; usar o app Electron (`npm run dev`) ou Chrome.
- Idioma da letra: `song/performance/language-detect.ts`. Com idioma em "auto", cada janela de voz é checada pelo texto (palavras comuns e acentos de pt, en, es, fr, de, it, nl, af). Janela que discorda da maioria é lida de novo com o idioma da música. 19 testes novos/ajustados; suíte de `song/performance` toda verde (1150).
