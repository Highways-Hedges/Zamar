/* A stand-in for the NDI runtime, for tests only. It has the same C functions and
   structures as the real library (Processing.NDI.Lib.h, NDI 5 and 6) and remembers
   what it was given, so the tests can check Zamar talks to NDI correctly. */
#include <stdint.h>
#include <stdbool.h>
#include <stddef.h>
#include <stdlib.h>
#include <string.h>
#include <stdio.h>

typedef struct {
  const char *p_ndi_name;
  const char *p_groups;
  bool clock_video;
  bool clock_audio;
} NDIlib_send_create_t;

typedef struct {
  int xres, yres;
  uint32_t FourCC;
  int frame_rate_N, frame_rate_D;
  float picture_aspect_ratio;
  int frame_format_type;
  int64_t timecode;
  uint8_t *p_data;
  union { int line_stride_in_bytes; int data_size_in_bytes; };
  const char *p_metadata;
  int64_t timestamp;
} NDIlib_video_frame_v2_t;

typedef struct { char name[256]; int frames; } sender_t;

static int initialized = 0;
static int frames = 0;
static NDIlib_video_frame_v2_t last;
static uint32_t last_sum = 0;
static uint8_t last_first[4];
static char last_name[256];

bool NDIlib_initialize(void) { initialized++; return true; }
void NDIlib_destroy(void) { initialized = 0; }
const char *NDIlib_version(void) { return "NDI SDK FAKE 6.0.0"; }
bool NDIlib_is_supported_CPU(void) { return true; }

void *NDIlib_send_create(const NDIlib_send_create_t *c) {
  sender_t *s = calloc(1, sizeof(sender_t));
  strncpy(s->name, c && c->p_ndi_name ? c->p_ndi_name : "", 255);
  strncpy(last_name, s->name, 255);
  return s;
}
void NDIlib_send_destroy(void *p) { free(p); }
void NDIlib_send_send_video_v2(void *p, const NDIlib_video_frame_v2_t *f) {
  sender_t *s = p;
  s->frames++;
  frames++;
  last = *f;
  uint32_t sum = 0;
  size_t n = (size_t)f->line_stride_in_bytes * (size_t)f->yres;
  for (size_t i = 0; i < n; i++) sum = sum * 31 + f->p_data[i];
  last_sum = sum;
  memcpy(last_first, f->p_data, 4);
  /* For checks in the real app: one line per frame, if asked. */
  const char *log = getenv("FAKE_NDI_LOG");
  if (log) {
    FILE *fp = fopen(log, "a");
    if (fp) {
      size_t mid = ((size_t)f->yres / 2) * (size_t)f->line_stride_in_bytes + (size_t)f->xres * 2;
      fprintf(fp, "%s %d %d %c%c%c%c %d alpha_mid=%d\n", s->name, f->xres, f->yres, f->FourCC & 255, (f->FourCC >> 8) & 255,
              (f->FourCC >> 16) & 255, (f->FourCC >> 24) & 255, s->frames, f->p_data[mid + 3]);
      fclose(fp);
    }
  }
}
int NDIlib_send_get_no_connections(void *p, uint32_t timeout) { (void)p; (void)timeout; return 2; }

/* For the tests. */
int fake_frames(void) { return frames; }
int fake_initialized(void) { return initialized; }
const char *fake_last_name(void) { return last_name; }
int fake_last_int(int which) {
  switch (which) {
    case 0: return last.xres; case 1: return last.yres; case 2: return (int)last.FourCC;
    case 3: return last.frame_rate_N; case 4: return last.frame_rate_D; case 5: return last.frame_format_type;
    case 6: return last.line_stride_in_bytes; case 7: return last.timecode == INT64_MAX;
    case 8: return (int)(last.picture_aspect_ratio * 1000); case 9: return last.p_metadata == NULL;
    case 10: return (int)sizeof(NDIlib_video_frame_v2_t); case 11: return (int)offsetof(NDIlib_video_frame_v2_t, p_data);
    case 12: return (int)offsetof(NDIlib_video_frame_v2_t, timestamp); case 13: return (int)sizeof(NDIlib_send_create_t);
  }
  return -1;
}
uint32_t fake_last_sum(void) { return last_sum; }
int fake_last_byte(int i) { return last_first[i & 3]; }
