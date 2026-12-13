// HTN Tone Studio level reader for Windows (WASAPI, shared mode). Opens the first audio capture device whose name contains the text given
// as the first argument (default "Ampero") with every channel Windows gives for it, and prints the same lines as levels-mac.c:
//   ready <device name> <channels> <sample rate>
//   L <peak ch1> <peak ch2> ...          (linear, 0..1)
//   W <sample> <sample> ...              (only with a channel number as the second argument: the tuner's sound)
// It only reads. It stops when its standard input closes (the app quit) or on an error, which it prints as "error <text>".
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <initguid.h>
#include <mmdeviceapi.h>
#include <audioclient.h>
#include <functiondiscoverykeys_devpkey.h>
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <cwchar>
#include <cwctype>

static const int MAX_CH = 64;

static DWORD WINAPI watchStdin(LPVOID) {
  char b[64];
  DWORD got = 0;
  HANDLE in = GetStdHandle(STD_INPUT_HANDLE);
  while (ReadFile(in, b, sizeof b, &got, nullptr) && got > 0) {
  }
  ExitProcess(0);
  return 0;
}

static bool contains(const wchar_t *hay, const wchar_t *needle) {
  size_t n = wcslen(needle);
  for (const wchar_t *p = hay; *p; p++) {
    size_t i = 0;
    while (i < n && p[i] && towlower(p[i]) == towlower(needle[i])) i++;
    if (i == n) return true;
  }
  return false;
}

static int fail(const char *what, HRESULT hr) {
  printf("error %s (0x%08lx)\n", what, (unsigned long)hr);
  fflush(stdout);
  return 1;
}

int main(int argc, char **argv) {
  wchar_t want[64] = L"Ampero";
  if (argc > 1) MultiByteToWideChar(CP_UTF8, 0, argv[1], -1, want, 64);
  HRESULT hr = CoInitializeEx(nullptr, COINIT_MULTITHREADED);
  if (FAILED(hr)) return fail("COM", hr);
  IMMDeviceEnumerator *en = nullptr;
  hr = CoCreateInstance(__uuidof(MMDeviceEnumerator), nullptr, CLSCTX_ALL, __uuidof(IMMDeviceEnumerator), (void **)&en);
  if (FAILED(hr)) return fail("no audio devices", hr);
  IMMDeviceCollection *list = nullptr;
  en->EnumAudioEndpoints(eCapture, DEVICE_STATE_ACTIVE, &list);
  UINT count = 0;
  if (list) list->GetCount(&count);
  IMMDevice *dev = nullptr;
  char name[256] = "";
  for (UINT i = 0; i < count && !dev; i++) {
    IMMDevice *d = nullptr;
    IPropertyStore *props = nullptr;
    if (FAILED(list->Item(i, &d))) continue;
    if (SUCCEEDED(d->OpenPropertyStore(STGM_READ, &props))) {
      PROPVARIANT v;
      PropVariantInit(&v);
      if (SUCCEEDED(props->GetValue(PKEY_Device_FriendlyName, &v)) && v.vt == VT_LPWSTR && contains(v.pwszVal, want)) {
        dev = d;
        WideCharToMultiByte(CP_UTF8, 0, v.pwszVal, -1, name, sizeof name, nullptr, nullptr);
      }
      PropVariantClear(&v);
      props->Release();
    }
    if (d != dev) d->Release();
  }
  if (!dev) {
    printf("error no audio input named %s\n", argc > 1 ? argv[1] : "Ampero");
    fflush(stdout);
    return 1;
  }
  IAudioClient *client = nullptr;
  hr = dev->Activate(__uuidof(IAudioClient), CLSCTX_ALL, nullptr, (void **)&client);
  if (FAILED(hr)) return fail("could not open the input", hr);
  WAVEFORMATEX *fmt = nullptr;
  hr = client->GetMixFormat(&fmt);
  if (FAILED(hr)) return fail("no input format", hr);
  // Shared mode delivers the mix format: 32-bit float, one value per channel per frame
  bool isFloat = fmt->wFormatTag == WAVE_FORMAT_IEEE_FLOAT ||
                 (fmt->wFormatTag == WAVE_FORMAT_EXTENSIBLE && ((WAVEFORMATEXTENSIBLE *)fmt)->SubFormat == KSDATAFORMAT_SUBTYPE_IEEE_FLOAT);
  if (!isFloat || fmt->wBitsPerSample != 32) return fail("unexpected input format", E_FAIL);
  int channels = fmt->nChannels < MAX_CH ? fmt->nChannels : MAX_CH;
  hr = client->Initialize(AUDCLNT_SHAREMODE_SHARED, 0, 1000000, 0, fmt, nullptr);
  if (FAILED(hr)) return fail("could not start the input", hr);
  IAudioCaptureClient *capture = nullptr;
  hr = client->GetService(__uuidof(IAudioCaptureClient), (void **)&capture);
  if (FAILED(hr) || FAILED(hr = client->Start())) return fail("could not start the input", hr);
  printf("ready %s %d %lu\n", name, channels, (unsigned long)fmt->nSamplesPerSec);
  fflush(stdout);
  CreateThread(nullptr, 0, watchStdin, nullptr, 0, nullptr);
  float peak[MAX_CH] = {0};
  const int waveCh = argc > 2 ? atoi(argv[2]) : -1;
  const UINT32 factor = fmt->nSamplesPerSec > 18000 ? (fmt->nSamplesPerSec + 6000) / 12000 : 1;
  static float wave[8192];
  UINT32 waved = 0, summed = 0;
  float sum = 0;
  for (;;) {
    Sleep(33);
    UINT32 packet = 0;
    while (SUCCEEDED(capture->GetNextPacketSize(&packet)) && packet > 0) {
      BYTE *data = nullptr;
      UINT32 frames = 0;
      DWORD flags = 0;
      if (FAILED(capture->GetBuffer(&data, &frames, &flags, nullptr, nullptr))) break;
      if (!(flags & AUDCLNT_BUFFERFLAGS_SILENT)) {
        const float *s = (const float *)data;
        for (UINT32 f = 0; f < frames; f++)
          for (int c = 0; c < channels; c++) {
            float v = std::fabs(s[f * fmt->nChannels + c]);
            if (v > peak[c]) peak[c] = v;
          }
      }
      if (waveCh >= 0 && waveCh < channels) {
        const float *s = (const float *)data;
        for (UINT32 f = 0; f < frames; f++) {
          sum += (flags & AUDCLNT_BUFFERFLAGS_SILENT) ? 0 : s[f * fmt->nChannels + waveCh];
          if (++summed == factor) {
            if (waved < 8192) wave[waved++] = sum / factor;
            sum = 0;
            summed = 0;
          }
        }
      }
      capture->ReleaseBuffer(frames);
    }
    printf("L");
    for (int c = 0; c < channels; c++) {
      printf(" %.5f", peak[c]);
      peak[c] = 0;
    }
    printf("\n");
    if (waved) {
      printf("W");
      for (UINT32 i = 0; i < waved; i++) printf(" %d", (int)((wave[i] > 1 ? 1 : wave[i] < -1 ? -1 : wave[i]) * 32767));
      printf("\n");
      waved = 0;
    }
    if (fflush(stdout) != 0) return 0;
  }
}
