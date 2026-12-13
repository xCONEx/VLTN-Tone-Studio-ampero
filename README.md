<div align="center">

<img src="assets/htn-banner.png" alt="Mascote do HTN Tone Studio: um cabeçote de amplificador peludo e amarelo" width="100%">

Editor e organizador de presets para a **Hotone Ampero II Stomp**, no computador.<br>
Feito sobre o [VLTN Tone Studio](https://github.com/grzmol/VLTN-Tone-Studio).

<img src="https://img.shields.io/badge/Hotone-Ampero%20II%20Stomp-f2a93b?style=flat-square" alt="Hotone Ampero II Stomp">
<img src="https://img.shields.io/badge/firmware-2.5-555?style=flat-square" alt="Firmware 2.5">
<img src="https://img.shields.io/badge/macOS%20%7C%20Windows-555?style=flat-square" alt="macOS e Windows">
<img src="https://img.shields.io/badge/status-beta-ffd60a?style=flat-square" alt="Beta">
<a href="LICENSE"><img src="https://img.shields.io/badge/license-GPL--3.0-blue?style=flat-square" alt="GPL-3.0"></a>

**[Baixar a versão mais recente](https://github.com/xCONEx/VLTN-Tone-Studio-ampero/releases/latest)**

<br>

<img src="assets/ampero-rig.png" alt="Tela Rig, com os pedais do patch" width="100%">

</div>

> Os nomes e as imagens dos efeitos, inclusive os que vão dentro dos instaladores, são da [Hotone](https://www.hotone.com), criadora da Ampero II e do editor oficial. Este projeto é independente, sem vínculo ou endosso da Hotone.

> **Beta.** Faça backup antes de usar. A gravação foi testada em uma Ampero II Stomp real, em slots vazios e com leitura de volta. Ainda não foram testados: o app no Windows, o afinador com guitarra tocando e o controle pelo celular em um celular de verdade.

As telas abaixo usam a pedaleira simulada.

## O que faz

| Área | Funções |
|---|---|
| **Rig** | Knobs, blocos e cenas ao vivo · volume do patch · medidores de entrada e saída pelo áudio USB · capturas NAM identificadas no patch |
| **Edit chain** | Arraste os pedais para mudar a ordem: a pedal acompanha na hora. **Save** mantém, **Discard** desfaz |
| **Catálogo** | Cada modelo desenhado como um pedal, cabeçote ou caixa, com busca e filtros por tipo |
| **Create tone** | Slash, Worship ambient ou Funk clean, em um slot vazio, com três cenas nos footswitches 1 a 3 |
| **Afinador** | Na tela do app, lendo a guitarra pelo áudio USB, ou o da própria pedal por um botão |
| **Modo palco** | Cenas em botões grandes (teclas 1, 2, 3), setlist inteira para pular de música e relógio |
| **Controle pelo celular** | Cena e música pelo celular na mesma rede: leia o QR code em **Setlist › Phone remote** |
| **Patch settings** | Mover, adicionar e remover blocos · footswitches · quick knobs · expressão · cadeias split/mix, entradas e saídas |
| **Library** | Os 300 patches com cadeia e amp · busca por patch, amp, IR ou NAM · renomear, copiar, mover e trocar |
| **Arquivos** | Exportar e importar `.prst` no formato do editor oficial · backup em ZIP e restauração · instalar pacotes de presets |
| **IR e NAM** | Enviar `.wav` e `.nam` · nomes lidos da pedal e apelidos · mover um IR/NAM e atualizar os patches que o usam |
| **Pedal** | MIDI global e por patch · entradas e saídas, USB áudio, controles, bateria, tela · EQ global em curva |
| **Extras** | Setlist para controladores MIDI · separação de faixas, tom, acordes, letra e cues que trocam o patch no tempo |

### Catálogo

<img src="assets/ampero-catalog.png" alt="Catálogo de drives, com os pedais desenhados em grade" width="100%">

### Criar um timbre

<img src="assets/ampero-tones.png" alt="Create tone: Slash, Worship ambient e Funk clean" width="100%">

### Mudar a ordem da cadeia

<img src="assets/ampero-chain.png" alt="Edit chain: os blocos em linha, para arrastar" width="100%">

### No palco

<img src="assets/ampero-stage.png" alt="Modo palco com o nome do patch, três cenas e a setlist" width="100%">

## Instalar

1. Baixe o arquivo da [versão mais recente](https://github.com/xCONEx/VLTN-Tone-Studio-ampero/releases/latest): `arm64.dmg` para Mac com chip Apple, `x64.dmg` para Mac Intel, `.exe` para Windows.
2. No Mac, arraste o app para **Aplicativos**. Como o app não tem assinatura da Apple, na primeira vez o sistema bloqueia: vá em **Ajustes do Sistema › Privacidade e Segurança** e clique em **Abrir Mesmo Assim**.
3. Feche o editor oficial da Hotone, ligue a pedal no USB e abra o app.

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

Testes: `npm run typecheck && npm test && npm run test:toolkit`.

## Segurança

- Comandos de firmware e de reset de fábrica nunca são enviados.
- Antes de gravar um slot, o app guarda uma cópia e relê o que gravou.
- O controle pelo celular vem desligado, só atende a rede local e pede um PIN. O QR code contém o PIN: não deixe desconhecidos fotografarem a tela.
- A edição fica bloqueada em Scene 4/5, que pode travar a Stomp.

Mais detalhes: [CHANGELOG](CHANGELOG.md) e [próximos passos](docs/PROXIMOS-PASSOS-AMPERO.md).

## Créditos

- **[Hotone](https://www.hotone.com)**: criadora da Ampero II e do editor oficial. "Hotone" e "Ampero" são marcas da Changsha Hotone Audio Co., Ltd., e os nomes e imagens dos efeitos são dela.
- **[VLTN Tone Studio](https://github.com/grzmol/VLTN-Tone-Studio)** por grzmol e colaboradores: a base deste projeto.
- **[ampero2-com-re](https://github.com/dtnprt/ampero2-com-re)** e o [editor web](https://github.com/dtnprt/dtnprt.github.io/tree/main/ampero) de dtnprt (MIT): formatos de preset, IR, NAM, MIDI e ajustes.
- **[ampero-remoto](https://github.com/JuliaNazka/ampero-remoto)** de JuliaNazka (GPL-3.0): primeiro mapeamento do protocolo da Stomp II.
- **[open-bot-avatar](https://github.com/DominikScholz/open-bot-avatar)** de Dominik Scholz (MIT): o mascote.
- **[unslop](https://github.com/heydamir/unslop)** de Damir Sokolovsky (CC BY 4.0): guia do redesenho.

Detalhes em [`app/src/renderer/src/ampero/NOTICE.md`](app/src/renderer/src/ampero/NOTICE.md).

## Licença

VLTN Tone Studio is free software under the [GNU General Public License v3.0](LICENSE). You may use, study, change and share it; a version you distribute must stay under the same license, with its source. The GP-200 effect list comes from [GP200 Studio](https://github.com/kabir0st/gp200-studio) (GPL-3.0), the GP-150 protocol and effect list from [Valeton-GP180-Rev-Eng](https://github.com/majabojarska/Valeton-GP180-Rev-Eng) (GPL-3.0). Tuning a song down or up in the Song screen uses the [Rubber Band Library](https://breakfastquay.com/rubberband/) by Breakfast Quay (GPL v2 or later; the app ships its WebAssembly build, [rubberband-wasm](https://github.com/Daninet/rubberband-wasm)). Other open-source work it builds on is credited in `app/src/renderer/src/gp5/NOTICE.md`, `app/src/renderer/src/gp200/NOTICE.md`, `app/src/renderer/src/gp150/NOTICE.md` and `app/src/renderer/src/song/audio/NOTICE.md` (which includes pdf.js, for PDF charts).

<div align="center">

<sub>Projeto independente, sem vínculo ou endosso da Hotone ou da Valeton.</sub>

</div>
