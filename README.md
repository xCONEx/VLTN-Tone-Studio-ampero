<div align="center">

# Tone Studio · Hotone Ampero II Stomp

Editor e organizador de presets para a **Hotone Ampero II Stomp**, no computador.<br>
Feito sobre o [VLTN Tone Studio](https://github.com/grzmol/VLTN-Tone-Studio), com o editor das pedais Valeton preservado.

<img src="https://img.shields.io/badge/Hotone-Ampero%20II%20Stomp-f2a93b?style=flat-square" alt="Hotone Ampero II Stomp">
<img src="https://img.shields.io/badge/firmware-2.5-555?style=flat-square" alt="Firmware 2.5">
<img src="https://img.shields.io/badge/status-beta-ffd60a?style=flat-square" alt="Beta">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue?style=flat-square" alt="GPL-3.0"></a>

<br><br>

<img src="assets/ampero-rig.png" alt="Rig da Ampero II Stomp no Tone Studio, com a pedal simulada" width="100%">

</div>

> **Beta.** Quase tudo que grava na pedal ainda é experimental: foi verificado em uma pedal simulada, e o formato `.prst` contra um arquivo real do editor oficial. Faça backup antes de usar.

## O que faz

| Área | Funções |
|---|---|
| **Rig** | Knobs, blocos e cenas ao vivo · troca de modelo com busca, em ícones ou lista · volume do patch · medidores de entrada e saída pelo áudio USB |
| **Patch settings** | Mover, adicionar e remover blocos · footswitches · quick knobs · expressão · cadeias split/mix, entradas e saídas |
| **Library** | Os 300 patches com cadeia e amp · busca por patch, amp, IR ou NAM · renomear, copiar, mover e trocar |
| **Arquivos** | Exportar e importar `.prst` no formato do editor oficial · backup em ZIP e restauração · instalar pacotes de presets religando IR e NAM |
| **IR e NAM** | Enviar `.wav` e `.nam` · nomes lidos da pedal e apelidos · mover um IR/NAM e atualizar todos os patches que o usam |
| **Pedal** | MIDI global e mensagens MIDI por patch · entradas e saídas, USB áudio, controles, bateria, tela · EQ global |
| **Setlist e músicas** | Setlist com modo palco · separação de faixas, tom, acordes, letra e cues MIDI que trocam o patch no tempo |

<div align="center">

<img src="assets/ampero-patch-settings.png" alt="Patch settings: a cadeia de blocos" width="100%">

</div>

### Ainda não faz

Tone Catch (sem protocolo conhecido), atualização de firmware e reset de fábrica (de propósito: use o editor oficial).

## Rodar e compilar

Precisa de Node.js e, para os nomes e imagens dos efeitos, do editor Ampero II da Hotone instalado.

```bash
cd app
npm install
node scripts/ampero-catalog-from-editor.mjs   # gera o catálogo a partir do seu editor da Hotone
npm run dev                                   # abre o app
npm run web                                   # navegador, com ?mock=ampero para a pedal simulada
VLTN_ADHOC_SIGN=1 npm run dist                # gera o instalador
```

Em Mac com chip Apple, instale o arquivo que termina em `arm64.dmg`.

Testes: `npm run typecheck && npm test && npm run test:toolkit`.

## Segurança

- Comandos de firmware e de reset de fábrica nunca são enviados.
- Antes de gravar um slot, o app guarda uma cópia e relê o que gravou.
- A edição fica bloqueada em Scene 4/5, que pode travar a Stomp.

Mais detalhes: [CHANGELOG](CHANGELOG.md) e [próximos passos](docs/PROXIMOS-PASSOS-AMPERO.md).

## Créditos

- **[Hotone](https://www.hotone.com)**: criadora da Ampero II e do editor oficial. "Hotone" e "Ampero" são marcas da Changsha Hotone Audio Co., Ltd., e os nomes e imagens dos efeitos são dela.
- **[VLTN Tone Studio](https://github.com/grzmol/VLTN-Tone-Studio)** por grzmol e colaboradores: a base deste projeto.
- **[ampero2-com-re](https://github.com/dtnprt/ampero2-com-re)** e o [editor web](https://github.com/dtnprt/dtnprt.github.io/tree/main/ampero) de dtnprt (MIT): formatos de preset, IR, NAM, MIDI e ajustes.
- **[ampero-remoto](https://github.com/JuliaNazka/ampero-remoto)** de JuliaNazka (GPL-3.0): primeiro mapeamento do protocolo da Stomp II.
- **[unslop](https://github.com/heydamir/unslop)** de Damir Sokolovsky (CC BY 4.0): guia do redesenho.

Detalhes em [`app/src/renderer/src/ampero/NOTICE.md`](app/src/renderer/src/ampero/NOTICE.md).

## Licença

VLTN Tone Studio is free software under the [GNU General Public License v3.0](LICENSE). You may use, study, change and share it; a version you distribute must stay under the same license, with its source. The GP-200 effect list comes from [GP200 Studio](https://github.com/kabir0st/gp200-studio) (GPL-3.0), the GP-150 protocol and effect list from [Valeton-GP180-Rev-Eng](https://github.com/majabojarska/Valeton-GP180-Rev-Eng) (GPL-3.0). Tuning a song down or up in the Song screen uses the [Rubber Band Library](https://breakfastquay.com/rubberband/) by Breakfast Quay (GPL v2 or later; the app ships its WebAssembly build, [rubberband-wasm](https://github.com/Daninet/rubberband-wasm)). Other open-source work it builds on is credited in `app/src/renderer/src/gp5/NOTICE.md`, `app/src/renderer/src/gp200/NOTICE.md`, `app/src/renderer/src/gp150/NOTICE.md` and `app/src/renderer/src/song/audio/NOTICE.md` (which includes pdf.js, for PDF charts).

<div align="center">

<sub>Projeto independente, sem vínculo ou endosso da Hotone ou da Valeton.</sub>

</div>
