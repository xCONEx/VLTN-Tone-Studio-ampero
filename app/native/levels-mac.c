// HTN Tone Studio level reader for macOS. Opens the first audio input whose name contains the text given as the first argument
// (default "Ampero") with every channel it has, and prints the peak of each channel about 30 times a second:
//   ready <device name> <channels> <sample rate>
//   L <peak ch1> <peak ch2> ...          (linear, 0..1)
// With a channel number (0-based) as the second argument it also prints that channel's sound, for the tuner, averaged down to about 12 kHz:
//   W <sample> <sample> ...              (16-bit integers)
// It only reads. It stops when its standard input closes (the app quit) or on an error, which it prints as "error <text>".
#include <CoreAudio/CoreAudio.h>
#include <math.h>
#include <pthread.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <strings.h>
#include <unistd.h>

#define MAX_CH 64
static float peak[MAX_CH];
static UInt32 channels;
static pthread_mutex_t lock = PTHREAD_MUTEX_INITIALIZER;
#define WAVE_MAX 8192
static int waveCh = -1;
static UInt32 factor = 1, summed, waved;
static float sum, wave[WAVE_MAX];

static OSStatus onInput(AudioObjectID dev, const AudioTimeStamp *now, const AudioBufferList *in, const AudioTimeStamp *inTime, AudioBufferList *out, const AudioTimeStamp *outTime, void *ref) {
  pthread_mutex_lock(&lock);
  UInt32 ch = 0;
  for (UInt32 b = 0; b < in->mNumberBuffers; b++) {
    const AudioBuffer *buf = &in->mBuffers[b];
    const float *s = buf->mData;
    UInt32 n = buf->mNumberChannels, frames = n ? buf->mDataByteSize / (4 * n) : 0;
    for (UInt32 c = 0; c < n && ch + c < MAX_CH; c++)
      for (UInt32 f = 0; f < frames; f++) {
        float v = fabsf(s[f * n + c]);
        if (v > peak[ch + c]) peak[ch + c] = v;
      }
    if (waveCh >= (int)ch && waveCh < (int)(ch + n))
      for (UInt32 f = 0; f < frames; f++) {
        sum += s[f * n + (waveCh - ch)];
        if (++summed == factor) {
          if (waved < WAVE_MAX) wave[waved++] = sum / factor;
          sum = 0;
          summed = 0;
        }
      }
    ch += n;
  }
  pthread_mutex_unlock(&lock);
  return noErr;
}

static UInt32 inputChannels(AudioObjectID dev) {
  AudioObjectPropertyAddress a = {kAudioDevicePropertyStreamConfiguration, kAudioObjectPropertyScopeInput, kAudioObjectPropertyElementMain};
  UInt32 size = 0;
  if (AudioObjectGetPropertyDataSize(dev, &a, 0, NULL, &size) != noErr || !size) return 0;
  AudioBufferList *list = malloc(size);
  UInt32 total = 0;
  if (AudioObjectGetPropertyData(dev, &a, 0, NULL, &size, list) == noErr)
    for (UInt32 i = 0; i < list->mNumberBuffers; i++) total += list->mBuffers[i].mNumberChannels;
  free(list);
  return total;
}

static void *watchStdin(void *arg) {
  char b[64];
  while (read(0, b, sizeof b) > 0) {
  }
  exit(0);
}

int main(int argc, char **argv) {
  const char *want = argc > 1 ? argv[1] : "Ampero";
  AudioObjectPropertyAddress a = {kAudioHardwarePropertyDevices, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain};
  UInt32 size = 0;
  AudioObjectGetPropertyDataSize(kAudioObjectSystemObject, &a, 0, NULL, &size);
  UInt32 count = size / sizeof(AudioObjectID);
  AudioObjectID *ids = malloc(size), found = 0;
  AudioObjectGetPropertyData(kAudioObjectSystemObject, &a, 0, NULL, &size, ids);
  char name[256] = "";
  for (UInt32 i = 0; i < count && !found; i++) {
    CFStringRef s = NULL;
    AudioObjectPropertyAddress n = {kAudioObjectPropertyName, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain};
    UInt32 sz = sizeof s;
    if (AudioObjectGetPropertyData(ids[i], &n, 0, NULL, &sz, &s) == noErr && s) {
      CFStringGetCString(s, name, sizeof name, kCFStringEncodingUTF8);
      CFRelease(s);
      if (strcasestr(name, want) && inputChannels(ids[i]) > 0) found = ids[i];
    }
  }
  free(ids);
  if (!found) {
    printf("error no audio input named %s\n", want);
    return 1;
  }
  channels = inputChannels(found);
  if (channels > MAX_CH) channels = MAX_CH;
  Float64 rate = 0;
  AudioObjectPropertyAddress r = {kAudioDevicePropertyNominalSampleRate, kAudioObjectPropertyScopeGlobal, kAudioObjectPropertyElementMain};
  UInt32 rs = sizeof rate;
  AudioObjectGetPropertyData(found, &r, 0, NULL, &rs, &rate);
  waveCh = argc > 2 ? atoi(argv[2]) : -1;
  factor = rate > 18000 ? (UInt32)(rate / 12000 + 0.5) : 1;
  AudioDeviceIOProcID proc = NULL;
  OSStatus st = AudioDeviceCreateIOProcID(found, onInput, NULL, &proc);
  if (st == noErr) st = AudioDeviceStart(found, proc);
  if (st != noErr) {
    printf("error could not open the input (%d)\n", (int)st);
    return 1;
  }
  printf("ready %s %u %.0f\n", name, channels, rate);
  fflush(stdout);
  pthread_t t;
  pthread_create(&t, NULL, watchStdin, NULL);
  for (;;) {
    usleep(33000);
    pthread_mutex_lock(&lock);
    printf("L");
    for (UInt32 c = 0; c < channels; c++) {
      printf(" %.5f", peak[c]);
      peak[c] = 0;
    }
    printf("\n");
    if (waved) {
      printf("W");
      for (UInt32 i = 0; i < waved; i++) printf(" %d", (int)(fmaxf(-1, fminf(1, wave[i])) * 32767));
      printf("\n");
      waved = 0;
    }
    pthread_mutex_unlock(&lock);
    if (fflush(stdout) != 0) return 0;
  }
}
