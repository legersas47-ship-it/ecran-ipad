/* Pont entre mGBA (MPL 2.0, https://mgba.io) et la page jeu/ : voir jeu/LISEZMOI.md */
#include <mgba/core/core.h>
#include <mgba/core/blip_buf.h>
#include <mgba/core/log.h>
#include <mgba/internal/gba/gba.h>
#include <mgba-util/vfs.h>
#include <emscripten.h>
#include <stdlib.h>
#include <string.h>
static struct mCore* c; static color_t* img; static short son[8192 * 2]; static unsigned L, H; static void* sauve;
static void muet(struct mLogger* l, int k, enum mLogLevel n, const char* f, va_list a) { (void)l; (void)k; (void)n; (void)f; (void)a; }
static struct mLogger journal = { .log = muet };
EMSCRIPTEN_KEEPALIVE int gba_ouvrir(void* rom, int n, void* sav, int ns, int freq) {
  mLogSetDefaultLogger(&journal);
  if (c) { mCoreConfigDeinit(&c->config); c->deinit(c); c = 0; }
  struct VFile* v = VFileFromMemory(rom, n);
  c = mCoreFindVF(v); if (!c) return 0;
  c->init(c); mCoreInitConfig(c, 0);
  mCoreConfigSetDefaultValue(&c->config, "idleOptimization", "detect");
  c->opts.useBios = false; c->opts.skipBios = true; c->opts.volume = 0x100;
  mCoreLoadConfig(c);
  c->desiredVideoDimensions(c, &L, &H);
  free(img); img = calloc(256 * 256, sizeof(color_t)); c->setVideoBuffer(c, img, L);
  c->setAudioBufferSize(c, 2048);
  if (!c->loadROM(c, v)) return 0;
  struct VFile* s = VFileMemChunk(ns > 0 ? sav : 0, ns > 0 ? ns : 0);
  c->loadSave(c, s);
  c->reset(c);
  blip_set_rates(c->getAudioChannel(c, 0), c->frequency(c), freq); blip_set_rates(c->getAudioChannel(c, 1), c->frequency(c), freq);
  return 1;
}
EMSCRIPTEN_KEEPALIVE void gba_image(int touches, int dessiner) {
  c->setKeys(c, touches);
  if (c->platform(c) == mPLATFORM_GBA) { struct GBA* g = c->board; g->video.frameskipCounter = dessiner ? 0 : 1; g->video.frameskip = 0; }
  c->runFrame(c);
  if (dessiner) { unsigned i, n = L * H; for (i = 0; i < n; i++) img[i] |= 0xFF000000; }
}
EMSCRIPTEN_KEEPALIVE void* gba_pixels(void) { return img; }
EMSCRIPTEN_KEEPALIVE int gba_largeur(void) { return L; }
EMSCRIPTEN_KEEPALIVE int gba_hauteur(void) { return H; }
EMSCRIPTEN_KEEPALIVE short* gba_son(void) { return son; }
EMSCRIPTEN_KEEPALIVE int gba_lire_son(void) {
  blip_t* g = c->getAudioChannel(c, 0); blip_t* d = c->getAudioChannel(c, 1);
  int n = blip_samples_avail(g); if (n > 8192) n = 8192;
  blip_read_samples(g, son, n, 1); blip_read_samples(d, son + 1, n, 1); return n;
}
EMSCRIPTEN_KEEPALIVE int gba_sauvegarde(void) { free(sauve); sauve = 0; return c->savedataClone(c, &sauve); }
EMSCRIPTEN_KEEPALIVE void* gba_sauvegarde_ptr(void) { return sauve; }
EMSCRIPTEN_KEEPALIVE int gba_etat_taille(void) { return c->stateSize(c); }
EMSCRIPTEN_KEEPALIVE int gba_etat_lire(void* p) { return c->saveState(c, p); }
EMSCRIPTEN_KEEPALIVE int gba_etat_charger(void* p) { return c->loadState(c, p); }
EMSCRIPTEN_KEEPALIVE int gba_mem(int a) { return c->busRead8(c, a); }
EMSCRIPTEN_KEEPALIVE void gba_ecrire(int a, int v) { c->busWrite8(c, a, v); }
