// Records what the pedal sends when its footswitches are pressed. Step by step: Enter, press, Enter.
// Part 1 only listens. Part 2 sends the greeting Hotone's editor sends (same bytes as meters.c) and repeats the steps.
// Nothing on the pedal is saved or changed by this program. Run with footswitch.command.
#include <CoreMIDI/CoreMIDI.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <sys/time.h>
#include <time.h>
#include <unistd.h>

static FILE *out_log;
static volatile int count;

static void received(const MIDIPacketList *list, void *ref, void *source) {
  const MIDIPacket *p = &list->packet[0];
  struct timeval t;
  gettimeofday(&t, NULL);
  for (UInt32 i = 0; i < list->numPackets; i++, p = MIDIPacketNext(p)) {
    // Clock and active sensing (one byte, F8 and above) say nothing about a press
    if (p->length == 1 && p->data[0] >= 0xf8) continue;
    flockfile(out_log);
    fprintf(out_log, "%ld.%06d IN MIDI ", (long)t.tv_sec, (int)t.tv_usec);
    for (UInt16 k = 0; k < p->length; k++) fprintf(out_log, "%02x", p->data[k]);
    fprintf(out_log, "\n");
    fflush(out_log);
    funlockfile(out_log);
    count++;
  }
}

static int is_pedal(MIDIEndpointRef e) {
  CFStringRef name = NULL;
  char text[256] = "";
  if (MIDIObjectGetStringProperty(e, kMIDIPropertyDisplayName, &name) == noErr && name) {
    CFStringGetCString(name, text, sizeof text, kCFStringEncodingUTF8);
    CFRelease(name);
  }
  return strcasestr(text, "ampero") != NULL;
}

static void send(MIDIPortRef port, MIDIEndpointRef to, const Byte *bytes, size_t n) {
  Byte buffer[256];
  MIDIPacketList *list = (MIDIPacketList *)buffer;
  MIDIPacketListAdd(list, sizeof buffer, MIDIPacketListInit(list), 0, n, bytes);
  MIDISend(port, to, list);
}

static void enter(void) {
  int c;
  while ((c = getchar()) != '\n')
    if (c == EOF) exit(1);
}

static void mark(const char *text) {
  fprintf(out_log, "%ld MARK %s\n", (long)time(NULL), text);
  fflush(out_log);
}

static void step(const char *part, int n, int total, const char *text) {
  char label[256];
  snprintf(label, sizeof label, "%s | %s", part, text);
  printf("\n[%s %d/%d] %s\n  Aperte Enter, faça a ação, espere 2 segundos e aperte Enter de novo. ", part, n, total, text);
  fflush(stdout);
  enter();
  count = 0;
  mark(label);
  enter();
  printf("  mensagens recebidas: %d\n", count);
}

int main(int argc, char **argv) {
  const char *steps[] = {
      "Nao toque em nada por 10 segundos",
      "Troque de CENA na pedal (controle: deve aparecer mensagem)",
      "FS1: uma pisada curta",          "FS1: pisada dupla rapida",      "FS1: segure 3 segundos e solte",
      "FS2: uma pisada curta",          "FS2: pisada dupla rapida",      "FS2: segure 3 segundos e solte",
      "FS3: uma pisada curta",          "FS3: pisada dupla rapida",      "FS3: segure 3 segundos e solte",
  };
  const int total = sizeof steps / sizeof *steps;
  if (argc < 2 || !(out_log = fopen(argv[1], "w"))) {
    fprintf(stderr, "Não consegui criar o arquivo de gravação.\n");
    return 1;
  }
  MIDIClientRef client;
  MIDIPortRef in, out;
  MIDIClientCreate(CFSTR("ampero-footswitch"), NULL, NULL, &client);
  MIDIInputPortCreate(client, CFSTR("in"), received, NULL, &in);
  MIDIOutputPortCreate(client, CFSTR("out"), &out);
  int sources = 0;
  for (ItemCount i = 0; i < MIDIGetNumberOfSources(); i++)
    if (is_pedal(MIDIGetSource(i))) sources += MIDIPortConnectSource(in, MIDIGetSource(i), NULL) == noErr;
  MIDIEndpointRef destination = 0;
  for (ItemCount i = 0; i < MIDIGetNumberOfDestinations() && !destination; i++)
    if (is_pedal(MIDIGetDestination(i))) destination = MIDIGetDestination(i);
  if (!sources || !destination) {
    fprintf(stderr, "Pedal não encontrada. Conecte por USB, ligue, e feche o editor e o Tone Studio.\n");
    return 1;
  }

  printf("PARTE 1: só escuta.\n");
  for (int i = 0; i < total; i++) step("PARTE1", i + 1, total, steps[i]);

  const Byte hello[] = {0xf0, 0x21, 0x25, 0x4d, 0x50, 0x00, 0x00, 0x0d, 0x11, 0x08, 0x00, 0x00, 0x00, 1, 7, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0xf7};
  const Byte handshake[] = {0xf0, 0x21, 0x25, 0x7f, 0x4d, 0x50, 0x01, 0x2c, 0x11, 0x00, 0x00, 0x38, 0x00, 0x0e, 0x04, 0xf7};
  mark("SAUDACAO enviada");
  send(out, destination, hello, sizeof hello);
  for (int i = 0; i < 5; i++) {
    usleep(200000);
    send(out, destination, handshake, sizeof handshake);
  }
  sleep(1);

  printf("\nPARTE 2: mesmas ações, agora com o app \"conectado\".\n");
  for (int i = 0; i < total; i++) step("PARTE2", i + 1, total, steps[i]);
  fclose(out_log);
  printf("\nFim. Gravado em: %s\n", argv[1]);
  return 0;
}
