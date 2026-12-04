// Listens to what the pedal sends after the greeting Hotone's editor sends, to learn the layout of its level meters. It sends only that
// greeting (a query and the short handshake frame), then records for 20 seconds. Play while it runs.
//   clang -framework CoreMIDI -framework CoreFoundation -o /tmp/ampero-meters scripts/ampero-capture/meters.c && /tmp/ampero-meters > meters.log
//   node scripts/ampero-capture/decode.mjs meters.log
#include <CoreMIDI/CoreMIDI.h>
#include <stdio.h>
#include <string.h>
#include <strings.h>
#include <sys/time.h>
#include <unistd.h>

static void received(const MIDIPacketList *list, void *ref, void *source) {
  const MIDIPacket *p = &list->packet[0];
  struct timeval t;
  gettimeofday(&t, NULL);
  for (UInt32 i = 0; i < list->numPackets; i++, p = MIDIPacketNext(p)) {
    printf("%ld.%06d IN MIDI ", (long)t.tv_sec, (int)t.tv_usec);
    for (UInt16 k = 0; k < p->length; k++) printf("%02x", p->data[k]);
    printf("\n");
  }
  fflush(stdout);
}

static MIDIEndpointRef find(int source) {
  ItemCount n = source ? MIDIGetNumberOfSources() : MIDIGetNumberOfDestinations();
  for (ItemCount i = 0; i < n; i++) {
    MIDIEndpointRef e = source ? MIDIGetSource(i) : MIDIGetDestination(i);
    CFStringRef name = NULL;
    char text[256] = "";
    if (MIDIObjectGetStringProperty(e, kMIDIPropertyDisplayName, &name) == noErr && name) {
      CFStringGetCString(name, text, sizeof text, kCFStringEncodingUTF8);
      CFRelease(name);
    }
    if (strcasestr(text, "ampero")) return e;
  }
  return 0;
}

static void send(MIDIPortRef port, MIDIEndpointRef to, const Byte *bytes, size_t n) {
  Byte buffer[256];
  MIDIPacketList *list = (MIDIPacketList *)buffer;
  MIDIPacketListAdd(list, sizeof buffer, MIDIPacketListInit(list), 0, n, bytes);
  MIDISend(port, to, list);
}

int main(void) {
  MIDIClientRef client;
  MIDIPortRef in, out;
  MIDIClientCreate(CFSTR("ampero-meters"), NULL, NULL, &client);
  MIDIInputPortCreate(client, CFSTR("in"), received, NULL, &in);
  MIDIOutputPortCreate(client, CFSTR("out"), &out);
  MIDIEndpointRef source = find(1), destination = find(0);
  if (!source || !destination) {
    fprintf(stderr, "Ampero not found. Plug it in and close the editor and Tone Studio.\n");
    return 1;
  }
  MIDIPortConnectSource(in, source, NULL);
  const Byte hello[] = {0xf0, 0x21, 0x25, 0x4d, 0x50, 0x00, 0x00, 0x0d, 0x11, 0x08, 0x00, 0x00, 0x00, 1, 7, 0, 0, 0, 0, 0, 5, 0, 0, 0, 0, 0, 0, 0, 0, 0xf7};
  const Byte handshake[] = {0xf0, 0x21, 0x25, 0x7f, 0x4d, 0x50, 0x01, 0x2c, 0x11, 0x00, 0x00, 0x38, 0x00, 0x0e, 0x04, 0xf7};
  send(out, destination, hello, sizeof hello);
  for (int i = 0; i < 5; i++) {
    usleep(200000);
    send(out, destination, handshake, sizeof handshake);
  }
  fprintf(stderr, "Listening for 20 seconds. Play now.\n");
  sleep(20);
  return 0;
}
