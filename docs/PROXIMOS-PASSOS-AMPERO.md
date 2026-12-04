# Próximos passos do VLTN Tone Studio Ampero

Estado em 2026-11-24. O que já funciona: Rig, Library, Setlist, Device, Song (acordes em tríades do tom, quebra por seção), busca de modelos, backup antes de salvar, painel de backups com export. Instaladores em `instaladores-ampero/`.

## Recriar o editor oficial: o que falta
Feito: edição ao vivo, biblioteca, .prst, restaurar, IR, NAM, MIDI global e por patch, ajustes globais. Falta (documentado no ampero2-com-re): funções de footswitch/CTRL/expressão/quick knobs, reordenar/adicionar/remover blocos, nomes de cena, volume e tempo, EQ global, split/mix, EXT FS (EXP/CTRL). Fica fora: firmware e reset de fábrica. Sem protocolo: Tone Catch e nuvem.

## Falta testar na pedal real
- **.9:** num patch de teste, uma mudança por vez e conferindo no aparelho: footswitch, quick knob, expressão, mover bloco, remover, adicionar (atenção ao limite de DSP), trocar a cadeia. Depois EQ global e "Move an IR or NAM". Tone Catch: sem protocolo, não será feito.
- **.8:** Install new presets: um pacote de 1 preset que usa um User IR, apontado para outro slot; ouvir e conferir no aparelho.
- Próximo (pedido de usuário): mover um IR/NAM de slot e reapontar todos os presets que o usam (precisa do arquivo original; Sound Clone só troca referência).
- **.7:** Patch volume no Rig; "Meters on" com a pedal em USB (conferir qual par USB é a entrada seca; padrão IN = 3/4, OUT = 1/2, não confirmado).
- Medidores por MIDI (como o editor antigo): formato desconhecido. `scripts/ampero-capture/meters.c` grava 20 s do que a pedal manda após a saudação do editor.
- **.6:** ler Pedal settings e comparar com o aparelho antes de mudar qualquer coisa; mudar canal MIDI e voltar; mensagens MIDI num patch de teste.
- **.5 (04/12):** na ordem: 1) backup de tudo (ZIP); 2) exportar um slot e importar o `.prst` no editor da Hotone; 3) importar um `.prst` num slot vazio; 4) restaurar um backup num slot de teste; 5) um IR num slot livre; 6) um NAM num slot livre (a pedal tem de escolher o "NAM Slot" no aparelho: o catálogo do editor 1.1.2 não tem o módulo NAM).
- Organizar patches (Library: renomear, copiar, mover, trocar). Experimental. Ordem: backup de tudo, renomear num slot de teste, copiar para um vazio, mover, trocar. Confirmar que Save em outro slot grava o patch em edição e que um slot "Empty" lido e salvo libera o slot.
- IRs, NAM e globais: o ampero-remoto e o AmperoStompII-MCP (08/11) não têm esses comandos. Só com captura do editor oficial.
- Tempos novos (03/12), medidos só no simulador (`?mock=ampero`): troca de patch pela via rápida, leitura 200 ms depois da última troca, conexão com pausas curtas. Testar trocas rápidas e uso longo, porque a pedal já travou com carga alta.
- Reconexão com edição não salva, e "Stop reading" durante a varredura.
- Save com backup num slot vazio; busca de modelos; troca de modelo pelo seletor.
- Cues MIDI de uma música tocando para a pedal (perfil "Hotone Ampero II Stomp").
- Uso longo: a pedal já parou de responder MIDI algumas vezes (precisou reiniciar). A leitura foi reduzida (slot a cada 400 ms, patch a cada 1,5 s). Cuidado ao mexer em `state/ampero.ts`.

## Engenharia reversa do editor oficial (maior ganho)
O editor 1.1.2 (Mac) é Flutter com a biblioteca nativa `HTUSBTools.dylib` (exporta `sendMidiMessage`, `scanInDevice`, `namConvertClo`, `namConvertCloData`, `toolStartCompress/Decompress`, `deviceStartUpdate`). Falta decodificar: renomear/copiar/mover/apagar patch, gravar patch inteiro (restaurar backup), IRs, NAM para Sound Clone, footswitches, pedal de expressão, globais, e se a pedal avisa knob/bloco sozinha.

Plano: copiar `/Applications/Ampero II.app` para uma pasta temporária, assinar a cópia de novo (sem hardened runtime), injetar um interposer de CoreMIDI que só registra mensagens, e usar a cópia com a pedal conectada em slots vazios. Nunca tocar na atualização de firmware. O que for decodificado vira código novo; não redistribuir arquivos da Hotone.

## Ideias
- Timbre montado pelo Claude (catálogo + busca + troca ao vivo + salvar em slot vazio).
- Reordenar/adicionar/remover blocos; renomear patch.
- Tone match para Ampero; textos "GP-…" que restam em Settings e Performance.
- Recolocar backup na pedal (aplicar modelos e knobs um a um, ou com o comando de gravar achado na captura).

## Captura do editor oficial (kit pronto em 03/12)
`app/scripts/ampero-capture/`: `sh scripts/ampero-capture/capture.sh` (na pasta `app/`) cria uma cópia do editor em `~/ampero-captura`, grava o MIDI e pede uma nota antes de cada ação. `node scripts/ampero-capture/decode.mjs <log>` agrupa por nota e marca comandos desconhecidos como NEW. Gravador testado com portas virtuais; a cópia do editor ainda não foi usada com a pedal.

Roteiro, um slot vazio por vez: 1) só abrir e esperar conectar; 2) importar um IR; 3) importar o mesmo IR em outro slot (mostra o campo do slot); 4) importar um NAM como Sound Clone; 5) repetir em outro slot; 6) mudar um ajuste global e voltar. Nunca aceitar atualização de firmware.

## dtnprt/ampero2-com-re (MIT, 18/11): o que já está mapeado (`tools/FORMAT.md`)
- Verificado por captura: upload de User IR `0x04000000` (2048 amostras 24 bits a 44,1 kHz, nome, soma 16 bits) e de NAM `0x08000000` (arquivo NAMB; conversor `tools/nam2namb.py`), confirmação `0x06000000`; nomes `0x04000003` / `0x08000003`; globais por endereço; importar preset `0x01000001` (restaurar backup); reordenar blocos `0x01040001`; footswitches, expressão.
- Só tirado do app (não capturado): apagar `0x05000001`, mover `0x05000004`, renomear `0x01010001`.
- Nunca: reset de fábrica `0x05000006`, firmware.
- O byte de checksum das respostas da pedal não segue a regra do envio: não validar.
- Já usado: nomes de IR/NAM e trava de Scene 4/5. A captura própria do editor deixou de ser necessária para IR.

## Regras
- Nunca apagar nem sobrescrever patch sem pedir; testes de escrita só em slot vazio.
- As imagens dos pedais vêm do editor da Hotone: instalador só para uso próprio.
- Regenerar catálogo e imagens: `node scripts/ampero-catalog-from-editor.mjs` (em `app/`).
