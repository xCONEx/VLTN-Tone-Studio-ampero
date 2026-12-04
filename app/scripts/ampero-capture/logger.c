// A CoreMIDI recorder, injected into a COPY of Hotone's editor (see capture.sh). It writes every MIDI byte the editor sends and receives
// to the file named by AMPERO_CAPTURE_LOG and passes everything on unchanged. It sends nothing of its own.
//
// One line per packet: <seconds> <OUT|IN> <MIDI|UMP> <hex>
#include <CoreMIDI/CoreMIDI.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <sys/time.h>

static FILE *out;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;

__attribute__((constructor)) static void start(void) {
  const char *path = getenv("AMPERO_CAPTURE_LOG");
  if (path) out = fopen(path, "a");
  fprintf(stderr, "[capture] %s\n", out ? "recording" : "no log file, not recording");
}

static double now(void) {
  struct timeval t;
  gettimeofday(&t, NULL);
  return t.tv_sec + t.tv_usec / 1e6;
}

static void record(const char *dir, const char *kind, const unsigned char *bytes, size_t n) {
  if (!out) return;
  pthread_mutex_lock(&lock);
  fprintf(out, "%.6f %s %s ", now(), dir, kind);
  for (size_t i = 0; i < n; i++) fprintf(out, "%02x", bytes[i]);
  fputc('\n', out);
  fflush(out);
  pthread_mutex_unlock(&lock);
}

static void packets(const char *dir, const MIDIPacketList *list) {
  const MIDIPacket *p = &list->packet[0];
  for (UInt32 i = 0; i < list->numPackets; i++, p = MIDIPacketNext(p)) record(dir, "MIDI", p->data, p->length);
}

/** Universal MIDI packets, written as their 32-bit words, high byte first */
static void events(const char *dir, const MIDIEventList *list) {
  const MIDIEventPacket *p = &list->packet[0];
  for (UInt32 i = 0; i < list->numPackets; i++, p = MIDIEventPacketNext(p)) {
    unsigned char b[64 * 4];
    UInt32 words = p->wordCount > 64 ? 64 : p->wordCount;
    for (UInt32 w = 0; w < words; w++)
      for (int k = 0; k < 4; k++) b[w * 4 + k] = (unsigned char)(p->words[w] >> (24 - 8 * k));
    record(dir, "UMP", b, words * 4);
  }
}

static OSStatus mySend(MIDIPortRef port, MIDIEndpointRef dest, const MIDIPacketList *list) {
  packets("OUT", list);
  return MIDISend(port, dest, list);
}

static OSStatus mySendEventList(MIDIPortRef port, MIDIEndpointRef dest, const MIDIEventList *list) {
  events("OUT", list);
  return MIDISendEventList(port, dest, list);
}

typedef struct {
  MIDIReadProc proc;
  void *ref;
} Wrapped;

static void readProc(const MIDIPacketList *list, void *ref, void *source) {
  Wrapped *w = ref;
  packets("IN", list);
  w->proc(list, w->ref, source);
}

static OSStatus myInputPortCreate(MIDIClientRef client, CFStringRef name, MIDIReadProc proc, void *ref, MIDIPortRef *port) {
  Wrapped *w = malloc(sizeof *w); // lives as long as the port, which is as long as the editor
  w->proc = proc;
  w->ref = ref;
  return MIDIInputPortCreate(client, name, readProc, w, port);
}

static OSStatus myInputPortCreateWithProtocol(MIDIClientRef client, CFStringRef name, MIDIProtocolID protocol, MIDIPortRef *port, MIDIReceiveBlock block) {
  MIDIReceiveBlock theirs = Block_copy(block);
  return MIDIInputPortCreateWithProtocol(client, name, protocol, port, ^(const MIDIEventList *list, void *source) {
    events("IN", list);
    theirs(list, source);
  });
}

#define INTERPOSE(mine, theirs) \
  __attribute__((used)) static struct { const void *a, *b; } pair_##theirs __attribute__((section("__DATA,__interpose"))) = {(const void *)&mine, (const void *)&theirs};
INTERPOSE(mySend, MIDISend)
INTERPOSE(mySendEventList, MIDISendEventList)
INTERPOSE(myInputPortCreate, MIDIInputPortCreate)
INTERPOSE(myInputPortCreateWithProtocol, MIDIInputPortCreateWithProtocol)
