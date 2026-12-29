// The hunter and everything they wear, sculpted as signed distance fields and rendered by sphere tracing.
// scripts/art/render.py builds this, asks it for each layer and packs them into src/assets/gear/. Nothing here ships.
//
//   sculpt <kind> <tier 1-3> <rarity 0-5> <w> <h> <aa> <mode fig|icon> <out.rgba>
//
// `fig` renders one layer of the figure (the bare body held out, so the layers stack back to front); `icon` renders the
// piece alone, close. Distances are in metres: x to the viewer's right, y up, z towards the viewer.
#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <cstring>
#include <string>
#include <vector>
#include <algorithm>
using std::max; using std::min; using std::string;
struct V { float x, y, z; };
static inline V v(float x, float y, float z) { return {x, y, z}; }
static inline V operator+(V a, V b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
static inline V operator-(V a, V b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
static inline V operator*(V a, float s) { return {a.x * s, a.y * s, a.z * s}; }
static inline V operator*(V a, V b) { return {a.x * b.x, a.y * b.y, a.z * b.z}; }
static inline float dot(V a, V b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
static inline float len(V a) { return sqrtf(dot(a, a)); }
static inline V norm(V a) { return a * (1.f / (len(a) + 1e-9f)); }
static inline V cross(V a, V b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
static inline float cl(float x, float a, float b) { return x < a ? a : x > b ? b : x; }
static inline float mix(float a, float b, float t) { return a + (b - a) * t; }
static inline V mix(V a, V b, float t) { return a + (b - a) * t; }
static inline float ss(float a, float b, float x) { float t = cl((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }
static inline V rx(V p, float a) { float c = cosf(a), s = sinf(a); return {p.x, c * p.y - s * p.z, s * p.y + c * p.z}; }
static inline V ry(V p, float a) { float c = cosf(a), s = sinf(a); return {c * p.x + s * p.z, p.y, -s * p.x + c * p.z}; }
static inline V rz(V p, float a) { float c = cosf(a), s = sinf(a); return {c * p.x - s * p.y, s * p.x + c * p.y, p.z}; }
static inline float smin(float a, float b, float k) { float h = max(k - fabsf(a - b), 0.f) / k; return min(a, b) - h * h * k * .25f; }
static inline float smax(float a, float b, float k) { return -smin(-a, -b, k); }

// ---------------------------------------------------------------- shapes
static inline float sph(V p, V c, float r) { return len(p - c) - r; }
static inline float ell(V p, V c, V r) { V q = p - c; float k0 = len(v(q.x / r.x, q.y / r.y, q.z / r.z)); float k1 = len(v(q.x / (r.x * r.x), q.y / (r.y * r.y), q.z / (r.z * r.z))); return k0 * (k0 - 1.f) / (k1 + 1e-6f); }
static inline float box(V p, V b, float r) { V q = v(fabsf(p.x) - b.x + r, fabsf(p.y) - b.y + r, fabsf(p.z) - b.z + r); V m = v(max(q.x, 0.f), max(q.y, 0.f), max(q.z, 0.f)); return len(m) + min(max(q.x, max(q.y, q.z)), 0.f) - r; }
static inline float cone(V p, V a, V b, float ra, float rb, float *h = nullptr) { V ab = b - a; float t = cl(dot(p - a, ab) / dot(ab, ab), 0, 1); if (h) *h = dot(p - a, ab) / dot(ab, ab); return (len(p - (a + ab * t)) - mix(ra, rb, t)) * .97f; }
static inline float tor(V p, float R, float r) { float q = sqrtf(p.x * p.x + p.z * p.z) - R; return sqrtf(q * q + p.y * p.y) - r; }
static inline float cyl(V p, float r, float h, float e) { float a = sqrtf(p.x * p.x + p.y * p.y) - r + e, b = fabsf(p.z) - h + e; return min(max(a, b), 0.f) + sqrtf(max(a, 0.f) * max(a, 0.f) + max(b, 0.f) * max(b, 0.f)) - e; }

static float hash(int x, int y, int z) { unsigned h = x * 374761393u + y * 668265263u + z * 2147483647u; h = (h ^ (h >> 13)) * 1274126177u; return ((h ^ (h >> 16)) & 0xffff) / 65535.f; }
static float noise(V p) {
  int X = (int)floorf(p.x), Y = (int)floorf(p.y), Z = (int)floorf(p.z); float x = p.x - X, y = p.y - Y, z = p.z - Z;
  x = x * x * (3 - 2 * x); y = y * y * (3 - 2 * y); z = z * z * (3 - 2 * z);
  auto l = [&](int j, int k) { return mix(hash(X, Y + j, Z + k), hash(X + 1, Y + j, Z + k), x); };
  return mix(mix(l(0, 0), l(1, 0), y), mix(l(0, 1), l(1, 1), y), z);
}
static float fbm(V p) { return noise(p) * .5f + noise(p * 2.1f) * .27f + noise(p * 4.3f) * .15f + noise(p * 8.7f) * .08f; }

// ---------------------------------------------------------------- what a surface is
enum { NONE, SKIN, SUIT, TROUSER, HAIR, EYE, LEATHER, PLATE, DARK, TRIM, GLOW, WOOD, PAGE, CAPE, MAIL, VOIDM, EDGE, SHOE };
struct H { float d; int m; };
static inline H U(H a, H b) { return a.d < b.d ? a : b; }
static inline void add(H &a, float d, int m) { if (d < a.d) { a.d = d; a.m = m; } }

static int TIER = 1, RAR = 0; static string KIND; static bool ICON = false;

// ---------------------------------------------------------------- the pose
static const V SHR = v(.222f, 1.468f, -.005f), ELR = v(.342f, 1.222f, -.045f), WRR = v(.392f, .985f, .055f), HAR = v(.408f, .915f, .085f);
static const V SHL = v(-.222f, 1.468f, -.005f), ELL = v(-.352f, 1.235f, -.03f), WRL = v(-.352f, 1.045f, .15f), HAL = v(-.352f, .99f, .21f);
static const V HPR = v(.088f, .945f, 0), KNR = v(.150f, .515f, .05f), ANR = v(.182f, .095f, -.005f), TOR = v(.215f, .038f, .165f);
static const V HPL = v(-.088f, .945f, 0), KNL = v(-.132f, .515f, .015f), ANL = v(-.178f, .095f, -.05f), TOL = v(-.250f, .038f, .095f);

static float torso(V p) {
  float d = ell(p, v(0, 1.335f, -.004f), v(.186f, .190f, .120f));
  d = smin(d, cone(p, v(-.172f, 1.460f, -.012f), v(.172f, 1.460f, -.012f), .062f, .062f), .07f);
  V q = p; q.z *= 1.18f;
  d = smin(d, cone(q, v(0, 1.21f, 0), v(0, 1.04f, 0), .124f, .120f), .08f);
  d = smin(d, ell(p, v(0, .975f, 0), v(.146f, .092f, .112f)), .06f);
  V s = v(fabsf(p.x), p.y, p.z);
  d = smin(d, ell(s, v(.078f, 1.375f, .072f), v(.082f, .062f, .045f)), .03f);
  return d;
}
static float neck(V p) { float d = cone(p, v(0, 1.48f, -.02f), v(0, 1.63f, .0f), .058f, .05f); V s = v(fabsf(p.x), p.y, p.z); return smin(d, cone(s, v(.02f, 1.56f, -.03f), v(.13f, 1.485f, -.02f), .03f, .035f), .04f); }
static float upperArm(V p, V S, V E) { return smin(cone(p, S, E, .062f, .045f), ell(p, S + (E - S) * .14f, v(.064f, .080f, .066f)), .04f); }
static float foreArm(V p, V E, V W) { return smin(cone(p, E, W, .044f, .031f), ell(p, E + (W - E) * .28f, v(.049f, .07f, .049f)), .04f); }
static float thigh(V p, V A, V K) { return smin(cone(p, A, K, .085f, .054f), ell(p, A + (K - A) * .33f + v(0, 0, .012f), v(.086f, .17f, .088f)), .05f); }
static float calf(V p, V K, V A) { return smin(cone(p, K, A, .050f, .034f), ell(p, K + (A - K) * .33f + v(0, 0, -.022f), v(.055f, .11f, .054f)), .04f); }
static float foot(V p, V A, V T) { V d = T - A; V heel = v(A.x - d.x * .25f, .045f, A.z - .035f); float f = smin(cone(p, heel, v(T.x, .036f, T.z), .046f, .038f), cone(p, A, heel, .04f, .045f), .04f); f = smin(f, cone(p, A, v(mix(A.x, T.x, .7f), .05f, mix(A.z, T.z, .7f)), .04f, .036f), .05f); return smax(f, -p.y + .002f, .012f); }

/** A closed hand about the axis its grip runs along. */
static float fist(V p, V c, V axis, V fwd, float g) {
  V u = norm(axis), w = norm(cross(u, fwd)), f = cross(w, u); V q = p - c; q = v(dot(q, w), dot(q, u), dot(q, f));
  float d = box(q, v(.034f + g, .046f + g, .030f + g), .024f);
  for (int i = 0; i < 4; i++) { float y = .033f - i * .022f; d = smin(d, cone(q, v(-.026f, y, .026f), v(.026f, y, .030f), .0125f + g * .8f, .0125f + g * .8f), .008f); }
  d = smin(d, cone(q, v(-.030f, .018f, -.004f), v(-.012f, .044f, .036f), .0135f + g * .8f, .0115f + g * .8f), .01f);
  return d;
}
static const V SWAX = v(.20f, -.93f, .31f);
static V WAX() { return norm(SWAX); }

static float headSkin(V p) {
  float d = ell(p, v(0, 1.752f, -.012f), v(.076f, .092f, .092f));
  V s = v(fabsf(p.x), p.y, p.z);
  d = smin(d, ell(p, v(0, 1.688f, .020f), v(.053f, .062f, .058f)), .045f);
  d = smin(d, cone(s, v(.05f, 1.695f, .0f), v(.012f, 1.638f, .056f), .020f, .016f), .03f);   // jaw
  d = smin(d, cone(s, v(.006f, 1.742f, .078f), v(.05f, 1.744f, .058f), .011f, .009f), .016f); // brow
  d = smin(d, ell(s, v(.043f, 1.700f, .052f), v(.017f, .014f, .016f)), .022f);               // cheek
  d = smax(d, -ell(s, v(.028f, 1.722f, .088f), v(.017f, .0095f, .017f)), .012f);             // socket
  d = smin(d, cone(p, v(0, 1.732f, .080f), v(0, 1.697f, .096f), .007f, .0095f), .012f);        // nose
  d = smin(d, ell(p, v(0, 1.668f, .076f), v(.019f, .0055f, .007f)), .008f);                   // lips
  d = smin(d, ell(p, v(0, 1.660f, .075f), v(.015f, .0055f, .007f)), .008f);
  d = smin(d, ell(s, v(.077f, 1.712f, -.008f), v(.010f, .026f, .016f)), .008f);               // ear
  return d;
}
static float hair(V p) {
  float d = ell(p, v(0, 1.775f, -.022f), v(.086f, .088f, .094f));
  // The face is left open under a fringe.
  d = smax(d, -ell(p, v(.004f, 1.695f, .105f), v(.066f, .074f, .075f)), .012f);
  struct S { V a, b; float r; };
  static const S sp[] = {
    // the fringe, falling to the brow and parted off its middle
    {{-.034f, 1.835f, .045f}, {-.066f, 1.738f, .088f}, .027f}, {{-.012f, 1.842f, .055f}, {-.036f, 1.728f, .104f}, .025f}, {{.012f, 1.846f, .055f}, {.004f, 1.748f, .110f}, .024f},
    {{.030f, 1.842f, .05f}, {.044f, 1.734f, .100f}, .026f}, {{.048f, 1.835f, .035f}, {.078f, 1.726f, .070f}, .027f},
    // the sides
    {{-.058f, 1.815f, .015f}, {-.092f, 1.690f, .040f}, .029f}, {{.060f, 1.815f, .010f}, {.095f, 1.684f, .034f}, .029f}, {{-.066f, 1.78f, -.035f}, {-.108f, 1.672f, -.02f}, .034f}, {{.066f, 1.78f, -.035f}, {.110f, 1.668f, -.025f}, .034f},
    // the crown, swept up and to one side
    {{-.045f, 1.830f, .02f}, {-.105f, 1.888f, .058f}, .036f}, {{-.015f, 1.845f, .02f}, {-.046f, 1.932f, .078f}, .038f}, {{.020f, 1.848f, .015f}, {.022f, 1.948f, .066f}, .038f}, {{.045f, 1.838f, .0f}, {.092f, 1.930f, .040f}, .037f},
    {{.062f, 1.815f, -.02f}, {.142f, 1.872f, .006f}, .035f}, {{-.062f, 1.810f, -.02f}, {-.140f, 1.838f, .012f}, .035f}, {{.005f, 1.840f, -.045f}, {.050f, 1.945f, -.040f}, .042f}, {{-.04f, 1.835f, -.04f}, {-.080f, 1.918f, -.030f}, .040f},
    // the nape
    {{-.03f, 1.72f, -.085f}, {-.055f, 1.61f, -.085f}, .038f}, {{.03f, 1.72f, -.085f}, {.060f, 1.608f, -.085f}, .038f},
  };
  for (auto &s : sp) d = smin(d, cone(p, s.a, s.b, s.r, .001f), .010f);
  return d + (sinf(p.x * 260.f + p.y * 40.f) * .5f + sinf(p.x * 143.f - p.z * 160.f) * .5f) * .0011f;
}

static H body(V p, bool head = true, bool hands = true, bool hairOn = true) {
  H h{1e9f, NONE};
  float t = torso(p) - .005f, seam = 0;
  float fold = (noise(v(p.x * 9, p.y * 16, p.z * 9)) - .5f) * .010f * ss(1.32f, 1.05f, p.y);
  add(h, t + fold + seam, SUIT);
  add(h, neck(p), p.y > 1.525f ? SKIN : SUIT);
  // The belt.
  float belt = max(torso(p) - .017f, fabsf(p.y - .985f) - .020f); add(h, belt * .9f, LEATHER);
  add(h, box(p - v(0, .985f, .142f), v(.027f, .024f, .010f), .006f), EDGE);
  for (int k = 0; k < 2; k++) {
    V S = k ? SHL : SHR, E = k ? ELL : ELR, W = k ? WRL : WRR, Ha = k ? HAL : HAR;
    float u = upperArm(p, S, E), f = foreArm(p, E, W), a = smin(u, f, .03f);
    float sl = dot(p - S, norm(E - S));
    add(h, max(a - .009f + (noise(p * 26.f) - .5f) * .006f, sl - .175f), SUIT);
    add(h, a, SKIN);
    if (hands) { add(h, smin(cone(p, W, Ha, .029f, .030f), k ? fist(p, HAL, v(1, .12f, .05f), v(0, -.25f, 1), 0) : fist(p, HAR, WAX(), v(.35f, .25f, 1), 0), .02f), SKIN); }
    V A = k ? HPL : HPR, K = k ? KNL : KNR, N = k ? ANL : ANR, T = k ? TOL : TOR;
    float th = smin(thigh(p, A, K), calf(p, K, N), .03f) - .007f;
    float wr = (noise(v(p.x * 12, p.y * 30, p.z * 12)) - .5f) * .010f * (ss(.62f, .50f, p.y) + ss(.30f, .14f, p.y) * .9f);
    add(h, smin(th + wr, k ? 1e3f : 1e3f, .01f), TROUSER);
    add(h, foot(p, N, T) - .004f, SHOE);
    float sole = max(foot(p, N, T) - .012f, p.y - .020f); add(h, sole, DARK);
  }
  if (head) {
    add(h, headSkin(p), SKIN);
    V s = v(fabsf(p.x), p.y, p.z);
    add(h, ell(s, v(.0275f, 1.7215f, .0765f), v(.0115f, .0062f, .006f)), EYE);
    add(h, cone(s, v(.013f, 1.7415f, .0885f), v(.052f, 1.7475f, .0650f), .0042f, .0022f), HAIR);
    if (hairOn) add(h, hair(p), HAIR);
  }
  return h;
}

// ---------------------------------------------------------------- plate work
/** A plate around a limb from share `h0` to `h1` of its length, its two edges rolled in trim. */
static void band(H &o, float limb, float h, float L, float h0, float h1, float th, int m, float roll = .006f, int tm = TRIM, float flare = 0) {
  float fl = flare * ss(h0 + .35f * (h1 - h0), h0, h);
  float s = fabsf(limb - th - fl) - .0035f;
  float cut = max((h0 - h) * L, (h - h1) * L);
  add(o, smax(s, cut, .004f), m);
  if (roll > 0) {
    float e0 = sqrtf((limb - th - fl) * (limb - th - fl) + (h - h0) * (h - h0) * L * L) - roll, e1 = sqrtf((limb - th) * (limb - th) + (h - h1) * (h - h1) * L * L) - roll;
    add(o, min(e0, e1), tm);
  }
}
/** One plate of a shoulder: a dome over the joint, cut below, its rim in trim. */
static void lame(H &o, V p, V c, V r, float tilt, float side, float cut, float th, int m, float roll) {
  V q = p - c; q.x *= side; q = rz(q, tilt);
  float e = ell(q, v(0, 0, 0), r); float s = fabsf(e) - th;
  float k = cut - q.y;
  add(o, smax(s, k, .006f), m);
  add(o, (sqrtf(e * e + (q.y - cut) * (q.y - cut)) - roll) * .9f, TRIM);
}

static H chest(V p, int T) {
  H o{1e9f, NONE};
  V s = v(fabsf(p.x), p.y, p.z);
  float t = torso(p);
  if (T == 1) {
    // A leather jerkin: two panels laced over the chest, a collar, a shoulder strap and a skirt of flaps.
    float j = t - .020f + (noise(p * 14.f) - .5f) * .005f;
    float neckline = 1.505f - .085f * ss(.085f, .0f, s.x) * (p.z > 0 ? 1 : .3f);
    float cut = max(p.y - neckline, .955f - p.y);
    float arm = -(cone(s, v(.198f, 1.47f, 0), v(.36f, 1.18f, 0), .078f, .07f));
    j = smax(smax(j, cut, .008f), arm, .012f);
    float lap = p.z > 0 ? ss(.007f, .001f, fabsf(p.x + .012f)) * .006f : 0;
    add(o, (j + lap) * .85f, LEATHER);
    float hem = max(fabsf(t - .024f) - .006f, fabsf(p.y - neckline + .004f) - .007f); add(o, max(hem, arm) * .8f, TRIM);
    for (int i = 0; i < 4; i++) { float y = 1.375f - i * .078f; add(o, max(fabsf(t - .028f) - .005f, max(fabsf(p.y - y) - .011f, max(s.x - .070f, -p.z))) * .85f, DARK); add(o, box(p - v(.030f, y, .150f - (i > 1 ? .012f : 0)), v(.012f, .014f, .010f), .004f), TRIM); }
    for (int k = -3; k <= 3; k++) { float a = k * .52f; V q = ry(p - v(0, .93f, 0), -a * 1.0f); q.z -= .152f - .012f * fabsf(sinf(a)); q = rx(q, -.10f); q.x *= 1; float fl = box(q - v(0, -.045f, 0), v(.039f, .085f, .006f), .006f); add(o, fl * .9f, LEATHER); add(o, box(q - v(0, -.125f, .002f), v(.034f, .006f, .007f), .004f), TRIM); }
    float b = max(t - .036f, fabsf(p.y - .985f) - .024f); add(o, b * .9f, DARK); add(o, box(p - v(0, .985f, .162f), v(.032f, .029f, .010f), .007f), TRIM);
    for (int k = 0; k < 2; k++) { float sd = k ? -1.f : 1.f; V c = k ? SHL : SHR; lame(o, p, c + v(.022f * sd, .010f, 0), v(.092f, .075f, .092f), .38f, sd, .0f, .0055f, LEATHER, .0055f); }
    return o;
  }
  for (int k = 0; k < 2; k++) { V S = k ? SHL : SHR, E = k ? ELL : ELR, W = k ? WRL : WRR; float al = dot(p - S, norm(E - S)); add(o, max(smin(upperArm(p, S, E), foreArm(p, E, W), .03f) - .011f, al - .285f), MAIL); }
  add(o, max(neck(p) - .010f, p.y - 1.625f), MAIL);
  // A cuirass: the torso carried out to a ridge down its middle, a waist, a belt of plate and a gorget.
  float ridge = .012f + .008f * (T - 1);
  float front = p.z > 0 ? ridge * max(0.f, 1 - s.x / .15f) * ss(1.02f, 1.25f, p.y) : 0;
  float c = t - .024f - front;
  float neckline = 1.490f - .035f * ss(.09f, .0f, s.x);
  float arm = -(cone(s, v(.205f, 1.475f, 0), v(.36f, 1.20f, 0), .080f, .072f));
  float cu = smax(smax(c, max(p.y - neckline, 1.085f - p.y), .006f), arm, .010f);
  // Engraved lines: a sternum plate and the ribs.
  float vee = fabsf(p.y - (1.235f + s.x * .62f)); float g1 = ss(.0055f, .001f, vee) * (s.x < .15f && p.z > 0 ? 1 : 0);
  add(o, (cu + g1 * .005f) * .85f, PLATE);
  if (p.z > 0) {
    float tr = max(fabsf(c - .001f) - .0045f, max(vee - .0055f, max(s.x - .148f, 1.09f - p.y))); add(o, max(tr, arm) * .8f, TRIM);
    if (T == 3) { float v2 = fabsf(p.y - (1.330f + s.x * .75f)); add(o, max(max(fabsf(c - .001f) - .004f, max(v2 - .004f, s.x - .115f)), arm) * .8f, TRIM); }
  }
  add(o, max(max(fabsf(c) - .008f, fabsf(p.y - neckline + .003f) - .008f), arm) * .8f, TRIM);
  // The faulds, three hoops under the waist.
  for (int i = 0; i < 3; i++) { float y = 1.085f - i * .042f; float w = t - .020f - .008f * i; add(o, smax(fabsf(w) - .006f, fabsf(p.y - y + .015f) - .027f, .005f) * .9f, i == 1 ? DARK : PLATE); }
  float b = max(t - .044f, fabsf(p.y - .985f) - .020f); add(o, b * .9f, LEATHER);
  add(o, box(rz(p - v(0, .985f, .170f), .785f), v(.026f, .026f, .012f), .005f), TRIM);
  if (T == 3) add(o, box(rz(p - v(0, .985f, .180f), .785f), v(.013f, .013f, .010f), .004f), GLOW);
  // Tassets, hung from the belt.
  int n = T == 3 ? 2 : 1;
  for (int lay = 0; lay < n; lay++) for (int k = 0; k < 4; k++) {
    float a = (k - 1.5f) * .80f; float L = (fabsf(k - 1.5f) < 1 ? .165f : .180f) - lay * .055f;
    V q = ry(p - v(0, .965f, 0), -a); q.z -= .150f + lay * .013f + .026f * fabsf(sinf(a)); q = rx(q, -.13f);
    float wd = .068f - lay * .010f, y = q.y + L * .55f;
    float pt = max(0.f, -(y) / L) * .35f; // narrowed to a point
    V z = v(q.x / (1 - pt), y, q.z - .010f * (1 - (q.x / wd) * (q.x / wd)));
    float pl = box(z, v(wd, L * .62f, .006f), .006f); add(o, pl * .75f, lay ? DARK : PLATE);
    float rim = max(fabsf(box(v(z.x, z.y, 0), v(wd - .002f, L * .62f - .002f, 1.f), .006f)) - .0045f, fabsf(z.z) - .0095f); add(o, rim * .75f, TRIM);
  }
  // The gorget.
  { V q = p - v(0, 1.515f, -.012f); float R = .088f + (q.y) * (T == 3 ? .28f : .10f); float r = sqrtf(q.x * q.x + q.z * q.z * 1.12f) - R; float top = T == 3 ? .062f - .045f * ss(-.03f, .07f, q.z) : .030f; float g = smax(fabsf(r) - .006f, max(q.y - top, -.035f - q.y), .004f); add(o, g * .85f, T == 3 ? DARK : PLATE); add(o, (sqrtf(r * r + (q.y - top) * (q.y - top)) - .0055f) * .8f, TRIM); }
  // The pauldrons.
  for (int k = 0; k < 2; k++) {
    float sd = k ? -1.f : 1.f; V S = k ? SHL : SHR;
    if (T == 2) {
      lame(o, p, S + v(.052f * sd, -.062f, 0), v(.090f, .070f, .092f), .62f, sd, -.004f, .005f, PLATE, .0055f);
      lame(o, p, S + v(.036f * sd, -.022f, 0), v(.099f, .080f, .102f), .50f, sd, .000f, .005f, PLATE, .0058f);
      lame(o, p, S + v(.014f * sd, .014f, 0), v(.106f, .084f, .108f), .34f, sd, .006f, .006f, PLATE, .0065f);
    } else {
      lame(o, p, S + v(.066f * sd, -.086f, 0), v(.092f, .072f, .094f), .74f, sd, -.004f, .005f, DARK, .0055f);
      lame(o, p, S + v(.054f * sd, -.044f, 0), v(.106f, .082f, .106f), .62f, sd, .000f, .005f, PLATE, .0062f);
      lame(o, p, S + v(.028f * sd, .012f, 0), v(.124f, .098f, .120f), .44f, sd, .004f, .0065f, PLATE, .0080f);
      // A crest of three blades sweeping up off the shoulder.
      for (int i = 0; i < 3; i++) { V a = S + v((.085f - i * .012f) * sd, .062f - i * .004f, .045f - i * .050f), e = a + v((.105f - i * .015f) * sd, .110f - i * .022f, -.03f - i * .02f); V m = mix(a, e, .5f) + v(.020f * sd, -.018f, 0); float q = smin(cone(p, a, m, .024f, .015f), cone(p, m, e, .015f, .001f), .015f); add(o, q * .9f, i == 1 ? PLATE : DARK); }
      add(o, ell(p, S + v(.060f * sd, .040f, .098f), v(.017f, .017f, .012f)), GLOW);
    }
  }
  if (T == 3) { add(o, ell(rz(p - v(0, 1.362f, .172f), 0), v(0, 0, 0), v(.020f, .030f, .014f)), GLOW); V q = p - v(0, 1.362f, .166f); float e = sqrtf(q.x * q.x / 1.0f + q.y * q.y * .46f); add(o, max(fabsf(e - .024f) - .005f, fabsf(q.z) - .012f) * .8f, TRIM); }
  return o;
}
/** The cape of the highest grades, behind everything. */
static H cape(V p, int T) {
  H o{1e9f, NONE}; if (T < 3) return o;
  float u = cl((1.50f - p.y) / 1.30f, -.1f, 1.1f);
  float w = .17f + .30f * powf(max(u, 0.f), .8f) , sway = .05f * u * u;
  float x = p.x - sway;
  float f = sinf(x * 34.f + p.y * 3.f) * .016f * u + sinf(x * 15.f - p.y * 5.f + 1.f) * .030f * u + (fbm(p * 6.f) - .5f) * .02f * u;
  float zc = -.120f - .16f * u - .06f * u * u + f + x * x * .5f;
  float hem = .10f + .07f * fabsf(sinf(x * 21.f)) + .05f * noise(v(x * 40.f, 0, 0));
  float d = max(fabsf(p.z - zc) - .005f, max(fabsf(x) - w, max(p.y - 1.50f, hem - p.y)));
  add(o, d * .55f, CAPE);
  return o;
}

static H hands(V p, int T) {
  H o{1e9f, NONE};
  for (int k = 0; k < 2; k++) {
    V E = k ? ELL : ELR, W = k ? WRL : WRR, Ha = k ? HAL : HAR, S = k ? SHL : SHR;
    float h; cone(p, E, W, 1, 1, &h); float L = len(W - E); float a = smin(foreArm(p, E, W), cone(p, W, Ha, .030f, .030f), .02f);
    float fi = k ? fist(p, HAL, v(1, .12f, .05f), v(0, -.25f, 1), T == 1 ? .004f : .007f) : fist(p, HAR, WAX(), v(.35f, .25f, 1), T == 1 ? .004f : .007f);
    add(o, smin(fi, cone(p, W, Ha, .034f, .034f), .02f), T == 1 ? LEATHER : DARK);
    if (T == 1) {
      float cut = (.42f - h) * L; add(o, smax(a - .010f + (noise(p * 30.f) - .5f) * .004f, cut, .006f), LEATHER);
      band(o, a, h, L, .40f, .52f, .013f, DARK, .0045f); band(o, a, h, L, .82f, .92f, .013f, DARK, .0045f);
    } else {
      band(o, a, h, L, T == 3 ? .10f : .22f, .98f, .014f, PLATE, .0065f, TRIM, T == 3 ? .030f : .016f);
      band(o, a, h, L, .60f, .70f, .021f, DARK, .0f);
      // The back of the hand, and the knuckles.
      V u = k ? norm(v(1, .12f, .05f)) : WAX(); V f = k ? v(0, -.25f, 1) : v(.35f, .25f, 1); V w = norm(cross(u, f)), ff = cross(w, u); V q = p - Ha; q = v(dot(q, w), dot(q, u), dot(q, ff));
      add(o, box(q - v(.034f, .002f, .010f), v(.012f, .042f, .032f), .009f), PLATE);
      for (int i = 0; i < 4; i++) { float y = .033f - i * .022f; V c0 = v(.030f, y, .040f); add(o, ell(q, c0, v(.012f, .010f, .010f)), TRIM); if (T == 3) add(o, cone(q, v(-.012f, y, .042f), v(-.034f, y, .012f), .010f, .002f), PLATE); }
      // The elbow.
      V out = norm(E - (S + W) * .5f); add(o, ell(p, E + out * .012f, v(.054f, .050f, .054f)), PLATE); 
      { V q2 = p - (E + out * .020f); float e = len(q2) - .046f; add(o, max(fabsf(e) - .004f, fabsf(dot(q2, out) - .012f) - .006f), TRIM); }
      if (T == 3) { add(o, cone(p, E + out * .03f, E + out * .115f + v(0, .035f, -.02f), .024f, .001f) * .9f, DARK); V m = mix(E, W, .35f) + out * .040f; add(o, cone(p, m, m + out * .060f + v(0, .055f, 0), .020f, .001f) * .9f, PLATE); add(o, ell(p, mix(E, W, .45f) + v(k ? -.03f : .03f, 0, .036f), v(.012f, .018f, .012f)), GLOW); }
    }
  }
  return o;
}

static H legs(V p, int T) {
  H o{1e9f, NONE};
  for (int k = 0; k < 2; k++) {
    V A = k ? HPL : HPR, K = k ? KNL : KNR, N = k ? ANL : ANR; float sd = k ? -1.f : 1.f;
    float h; cone(p, A, K, 1, 1, &h); float L = len(K - A); float hc; cone(p, K, N, 1, 1, &hc); float Lc = len(N - K);
    float a = smin(thigh(p, A, K), calf(p, K, N), .03f);
    if (ICON && T > 1 && p.y < .40f) { float cut = .40f - p.y; if (cut > .05f) { add(o, cut, NONE); continue; } }
    if (T == 1) {
      float w = (noise(v(p.x * 12, p.y * 26, p.z * 12)) - .5f) * .009f * ss(.70f, .50f, p.y);
      add(o, max(a - .013f + w, .10f - p.y), CAPE);
      band(o, a, h, L, .36f, .43f, .018f, DARK, .0f); add(o, box(p - (A + (K - A) * .395f + v(.02f * sd, 0, .098f)), v(.012f, .013f, .009f), .004f), TRIM);
      V q = p - (K + v(0, .004f, .038f)); float e = ell(q, v(0, 0, 0), v(.056f, .066f, .044f)); add(o, e, DARK); add(o, max(fabsf(e - .001f) - .004f, fabsf(sqrtf(q.x * q.x + q.y * q.y * .7f) - .046f) - .005f), TRIM);
    } else {
      add(o, max(a - .010f, .10f - p.y), MAIL);
      // The cuisse: a plate to the thigh, its outer edge ridged.
      float ridge = p.z > A.z ? .012f * max(0.f, 1 - fabsf(p.x - mix(A.x, K.x, h)) / .07f) : 0;
      band(o, a - ridge, h, L, .10f, .80f, .018f, PLATE, .0065f);
      band(o, a, h, L, .60f, .66f, .024f, DARK, .0f);
      // The poleyn.
      V c = K + v(0, .002f, .034f), q = p - c;
      for (int i = -1; i <= 1; i++) { V r = v(.066f - fabsf((float)i) * .006f, .040f, .058f); float e = ell(q, v(0, i * .034f, -.004f * fabsf((float)i)), r); add(o, e, i ? DARK : PLATE); }
      float e = ell(q, v(0, 0, .0f), v(.070f, .044f, .062f)); add(o, max(fabsf(e) - .004f, fabsf(q.y) - .0055f), TRIM);
      if (T == 3) { V tip = c + v(.012f * sd, .070f, .078f); add(o, cone(p, c + v(0, 0, .045f), tip, .030f, .001f) * .9f, PLATE); V w = K + v(.062f * sd, .0f, .0f); add(o, cone(p, w, w + v(.052f * sd, .062f, -.020f), .026f, .001f) * .9f, DARK); add(o, ell(p, A + (K - A) * .30f + v(.015f * sd, 0, .118f), v(.010f, .020f, .008f)), GLOW); }
      (void)hc; (void)Lc;
    }
  }
  return o;
}

static H feet(V p, int T) {
  H o{1e9f, NONE};
  for (int k = 0; k < 2; k++) {
    V K = k ? KNL : KNR, N = k ? ANL : ANR, Te = k ? TOL : TOR; float sd = k ? -1.f : 1.f;
    float h; cone(p, K, N, 1, 1, &h); float L = len(N - K); float c = calf(p, K, N), f = foot(p, N, Te); float a = smin(c, f, .03f);
    V dir = norm(v(Te.x - N.x, 0, Te.z - N.z)); float along = dot(p - v(N.x, 0, N.z), dir);
    add(o, max(f - .017f, p.y - .022f), DARK);
    if (T == 1) {
      add(o, smax(a - .016f + (noise(v(p.x * 20, p.y * 34, p.z * 20)) - .5f) * .007f, (.36f - h) * L, .008f), LEATHER);
      band(o, a, h, L, .35f, .45f, .021f, DARK, .0055f); band(o, a, h, L, .84f, .91f, .022f, DARK, .0f); add(o, box(p - (K + (N - K) * .875f + v(.012f * sd, 0, .062f)), v(.012f, .013f, .010f), .004f), TRIM);
      add(o, max(f - .020f, max(.118f - along, p.y - .072f)), DARK);
    } else {
      float ridge = p.z > mix(K.z, N.z, h) ? .014f * max(0.f, 1 - fabsf(p.x - mix(K.x, N.x, h)) / .05f) : 0;
      add(o, smax(a - .010f, (.30f - h) * L, .006f), MAIL);
      band(o, c - ridge, h, L, .20f, .93f, .018f, PLATE, .0068f, TRIM, T == 3 ? .016f : .006f);
      // The sabaton, in lames to the toe.
      for (int i = 0; i < 4; i++) { float at = .040f + i * .034f; float q = smax(f - .015f - .003f * (3 - i) , max(at - .004f - along, i == 3 ? -1.f : along - at - .034f), .005f); add(o, max(q, .016f - p.y), i % 2 ? DARK : PLATE); }
      add(o, smax(f - .017f, along - .045f, .006f) + max(0.f, p.y - .10f) * .8f, PLATE);
      if (T == 3) { V t0 = v(Te.x, .045f, Te.z) + dir * .015f; add(o, cone(p, t0, t0 + dir * .070f + v(0, .018f, 0), .032f, .001f) * .9f, PLATE); V w = K + (N - K) * .34f + v(.050f * sd, 0, -.02f); add(o, cone(p, w, w + v(.055f * sd, .095f, -.04f), .024f, .001f) * .9f, DARK); add(o, ell(p, K + (N - K) * .40f + v(0, 0, .078f - .02f), v(.009f, .026f, .012f)), GLOW); }
    }
  }
  return o;
}

static H head(V p, int T) {
  H o{1e9f, NONE}; V s = v(fabsf(p.x), p.y, p.z);
  if (T == 1) {
    // A hood, deep over the face, its mantle on the shoulders.
    float out = ell(p, v(0, 1.755f, -.018f), v(.106f, .124f, .122f));
    out = smin(out, cone(p, v(0, 1.79f, .01f), v(0, 1.852f, -.10f), .075f, .018f), .06f);
    out = smin(out, ell(p, v(0, 1.545f, -.020f), v(.165f, .062f, .118f)), .075f);
    float open = ell(p, v(0, 1.712f, .125f), v(.064f, .092f, .105f));
    float fold = (sinf(p.y * 70.f + s.x * 60.f + noise(p * 14.f) * 5.f)) * .0030f * ss(1.68f, 1.56f, p.y) + (noise(p * 13.f) - .5f) * .009f;
    float d = smax(out + fold, -open, .014f); add(o, smax(d, -(out + .012f), .004f) * .8f, CAPE);
    add(o, max(max(fabsf(open) - .0055f, fabsf(out + .002f) - .010f), 1.60f - p.y) * .8f, TRIM);
    add(o, max(out + .014f, p.z - .042f) * .8f, VOIDM);
    if (!ICON) { add(o, ell(s, v(.0275f, 1.7215f, .0785f), v(.0120f, .0050f, .006f)), EYE); add(o, headSkin(p) - .0005f, SKIN); }
    add(o, ell(p, v(0, 1.545f, .105f), v(.016f, .016f, .010f)), TRIM);
    return o;
  }
  // A close helm: a skull ridged down its middle, cheeks drawn to a point, a slit lit from inside.
  float ridge = .014f * max(0.f, 1 - s.x / .05f);
  float sk = ell(p, v(0, 1.755f, -.010f), v(.098f, .118f, .116f)) - ridge * (p.y > 1.74f ? 1 : ss(1.62f, 1.74f, p.y));
  float ch = ell(p, v(0, 1.690f, .012f), v(.080f, .092f, .092f)); V q = s; q.x = max(0.f, s.x - .004f);
  ch = smin(ch, cone(q, v(.045f, 1.70f, .055f), v(.0f, 1.612f, .098f), .040f, .012f), .03f);
  float d = smin(sk, ch, .03f);
  float slit = max(fabsf(p.y - (1.722f + s.x * (T == 3 ? .34f : .06f))) - (T == 3 ? .0085f : .0100f) - .03f * max(0.f, s.x - .03f) * (T == 3), max(s.x - .066f, -p.z));
  float breath = max(s.x - .0065f, max(p.y - 1.722f, 1.640f - p.y)); breath = max(breath, -p.z);
  float hole = T == 2 ? min(slit, breath) : slit;
  float sh = smax(d, -max(hole, -(d + .022f)), .003f);
  add(o, smax(sh, 1.600f - p.y + .10f * ss(.0f, .10f, p.z) * -.2f, .006f), PLATE);
  add(o, max(d + .016f, 1.61f - p.y), VOIDM);
  add(o, max(ell(s, v(.031f, 1.7225f + (T == 3 ? .008f : 0), .092f), v(.019f, .0065f, .020f)), -1.f), EYE);
  // The comb, the brow and the cheek seam.
  add(o, max(max(fabsf(sk) - .008f, s.x - .0065f), 1.752f - p.y) * .85f, TRIM);
  float br = fabsf(p.y - (1.744f + s.x * (T == 3 ? .40f : .10f))); add(o, max(max(fabsf(d) - .007f, br - .0065f), max(s.x - .092f, -p.z)) * .8f, TRIM);
  add(o, max(max(fabsf(d) - .006f, fabsf(p.y - 1.606f) - .007f), 0.f) * .8f, TRIM);
  for (int i = 0; i < 3; i++) add(o, max(max(fabsf(d + .001f) - .003f, fabsf(s.x - .034f - i * .013f) - .0028f), fabsf(p.y - 1.676f - i * .006f) - .017f) * .8f, VOIDM);
  if (T == 2) { add(o, cyl(ry(s - v(.099f, 1.735f, -.005f), 1.571f), .020f, .008f, .004f), TRIM); }
  else {
    // Horns, swept back and up, and a crown of two smaller ones.
    V a = v(.070f, 1.800f, .030f), b = v(.140f, 1.850f, -.005f), c = v(.172f, 1.945f, -.03f), e = v(.150f, 2.035f, -.02f);
    float rib = sinf(p.y * 210.f) * .0014f;
    float h = smin(smin(cone(s, a, b, .031f, .024f), cone(s, b, c, .024f, .015f), .012f), cone(s, c, e, .015f, .001f), .010f); add(o, (h + rib) * .88f, DARK);
    { V m = mix(a, b, .30f); V ax = norm(b - a); V r = s - m; float al = dot(r, ax); float ra = len(r - ax * al); add(o, max(fabsf(ra - .029f) - .006f, fabsf(al) - .008f) * .85f, TRIM); }
    add(o, cone(s, v(.036f, 1.840f, .055f), v(.052f, 1.920f, .050f), .017f, .001f) * .9f, PLATE);
    add(o, ell(p, v(0, 1.800f, .110f), v(.011f, .018f, .010f)), GLOW);
    add(o, cone(s, v(.075f, 1.66f, .03f), v(.118f, 1.63f, -.03f), .022f, .001f) * .9f, DARK);
  }
  return o;
}

// ---------------------------------------------------------------- what is held. Each is built along +y from its grip.
static float blade(V q, float L, float w, float t, float taper, float curve) {
  float u = cl(q.y / L, 0, 1); float cx = curve * u * u; float x = q.x - cx; float ww = w * (1 - taper * u) * (1 - ss(.80f, 1.0f, u)) + .0005f;
  float d = fabsf(x) * t + fabsf(q.z) * ww - ww * t; d /= sqrtf(ww * ww + t * t); return max(d, max(-q.y, q.y - L)) * .8f;
}
static float bladeMat(V q, float w, float taper, float L) { return fabsf(q.x) / (w * (1 - taper * cl(q.y / L, 0, 1))); }
static H weapon(V q, const string &k, int T) {
  H o{1e9f, NONE};
  float gl = k == "dagger" ? .050f : k == "sword" ? .062f : .0f;
  if (k == "sword" || k == "dagger") {
    bool dg = k == "dagger"; float L = dg ? (T == 1 ? .30f : .36f) : (T == 1 ? .66f : T == 2 ? .74f : .80f); float w = dg ? (T == 3 ? .034f : .024f) : (T == 1 ? .026f : T == 2 ? .032f : .042f); float cv = dg ? (T == 1 ? 0 : -.05f) : 0;
    V b = q - v(0, gl + .014f, 0);
    float d = blade(b, L, w, .0085f, .28f, cv);
    if (T == 3) { float tooth = fabsf(fmodf(b.y * 6.f + 10.f, 1.f) - .5f); d += -.0f; float sp = b.y > .02f && b.y < L * .45f ? .010f * max(0.f, tooth - .30f) * 5.f : 0; d = min(d, blade(b, L, w + sp, .0085f, .28f, cv)); }
    float u = cl(b.y / L, 0, 1), x = fabsf(b.x - cv * u * u);
    float ful = T == 1 ? .0045f : .008f; bool in = x < ful && b.y > .01f && b.y < L * (T == 3 ? .80f : .62f);
    add(o, d + (in ? .0022f : 0), in ? (T == 3 ? GLOW : T == 2 ? TRIM : DARK) : x > w * (1 - .28f * u) * .62f ? EDGE : PLATE);
    // Guard, grip and pommel.
    V g = q - v(0, gl + .008f, 0); float gw = dg ? .042f : T == 1 ? .068f : T == 2 ? .085f : .100f; V gb = g; gb.y -= (T == 1 ? 0 : (T == 2 ? 2.2f : 4.f) * g.x * g.x);
    add(o, box(gb, v(gw, .0095f, .013f), .006f) * .85f, TRIM);
    if (T > 1) { add(o, cone(v(fabsf(g.x), g.y, g.z), v(gw * .95f, (T == 2 ? 2.2f : 4.f) * gw * gw * .9f, 0), v(gw * 1.12f, (T == 2 ? .030f : .062f), 0), .0105f, .002f), T == 3 ? DARK : TRIM); add(o, ell(g, v(0, .002f, .012f), v(.013f, .013f, .008f)), T == 3 ? GLOW : TRIM); }
    float wr = sinf(q.y * 420.f + q.x * 60.f) * .0009f; add(o, max(sqrtf(q.x * q.x + q.z * q.z) - .0135f + wr, fabsf(q.y) - gl) * .9f, LEATHER);
    add(o, T == 1 ? sph(q, v(0, -gl - .010f, 0), .018f) : box(rz(q - v(0, -gl - .013f, 0), .785f), v(.015f, .015f, .012f), .004f), TRIM);
  } else if (k == "axe") {
    float L = T == 1 ? .42f : T == 2 ? .47f : .52f;
    add(o, max(sqrtf(q.x * q.x + q.z * q.z * 1.4f) - .0135f, max(-q.y - .13f, q.y - L)) * .9f, T == 3 ? DARK : WOOD);
    float wr = sinf(q.y * 380.f) * .0010f; add(o, max(sqrtf(q.x * q.x + q.z * q.z * 1.2f) - .0165f + wr, fabsf(q.y + .01f) - .075f) * .9f, LEATHER);
    add(o, sph(q, v(0, -.135f, 0), .019f), TRIM);
    int sides = T == 3 ? 2 : 1;
    for (int i = 0; i < sides; i++) {
      V h = q - v(0, L - .085f, 0); if (i) h.x = -h.x; float R = T == 1 ? .115f : T == 2 ? .135f : .150f;
      float disc = sqrtf((h.x - .012f) * (h.x - .012f) + h.y * h.y) - R; float up = sqrtf((h.x - .062f) * (h.x - .062f) + (h.y - R * 1.08f) * (h.y - R * 1.08f)) - R * .70f, dn = sqrtf((h.x - .062f) * (h.x - .062f) + (h.y + R * 1.12f) * (h.y + R * 1.12f)) - R * .74f;
      float flat = max(disc, max(-up, max(-dn, -h.x))); float th = .011f * (1 - .85f * ss(R * .62f, R, sqrtf(h.x * h.x + h.y * h.y)));
      bool ed = disc > -.018f; float in2 = fabsf(sqrtf((h.x - .012f) * (h.x - .012f) + h.y * h.y) - R * .66f);
      add(o, smax(flat, fabsf(h.z) - th, .003f) * .85f, ed ? EDGE : in2 < .0055f ? (T == 3 ? GLOW : TRIM) : PLATE);
    }
    { V h = q - v(0, L - .085f, 0); add(o, box(h, v(.022f, .036f, .020f), .006f), TRIM); if (T == 1) add(o, box(h - v(-.030f, 0, 0), v(.022f, .018f, .014f), .005f), PLATE); if (T == 2) add(o, cone(h, v(-.02f, 0, 0), v(-.105f, .012f, 0), .017f, .001f) * .9f, PLATE); if (T == 3) { add(o, ell(h, v(0, 0, .020f), v(.012f, .016f, .009f)), GLOW); } if (T > 1) add(o, cone(q, v(0, L - .02f, 0), v(0, L + .085f, 0), .014f, .001f) * .9f, EDGE); }
  } else { // A club: a shaft swelling to a flanged head.
    float L = .52f; add(o, cone(q, v(0, -.12f, 0), v(0, L - .12f, 0), .013f, .018f), T == 3 ? DARK : WOOD);
    float wr = sinf(q.y * 380.f) * .0010f; add(o, max(sqrtf(q.x * q.x + q.z * q.z) - .0170f + wr, fabsf(q.y + .01f) - .075f) * .9f, LEATHER);
    V h = q - v(0, L - .05f, 0); add(o, ell(h, v(0, 0, 0), v(.045f, .085f, .045f)), DARK); float a = atan2f(h.z, h.x); int n = 6; float st = 6.2831853f / n; float b = a - st * roundf(a / st); float r = sqrtf(h.x * h.x + h.z * h.z); V f = v(r * cosf(b), h.y, r * sinf(b));
    float fl = max(max(fabsf(f.z) - .0065f, fabsf(f.x + fabsf(f.y) * .55f - .035f) - .050f), fabsf(f.y) - .085f); add(o, fl * .8f, fabsf(f.x + fabsf(f.y) * .55f - .085f) < .012f ? EDGE : PLATE);
    add(o, tor(h - v(0, .080f, 0), .018f, .011f), TRIM); add(o, tor(h - v(0, -.082f, 0), .020f, .010f), TRIM); if (T == 3) add(o, sph(h, v(0, .105f, 0), .022f), GLOW); add(o, sph(q, v(0, -.130f, 0), .019f), TRIM);
  }
  return o;
}
/** Held facing +z, its middle at the origin. */
static H offhand(V q, const string &k, int T) {
  H o{1e9f, NONE};
  if (k == "shield") {
    float W = T == 1 ? .175f : T == 2 ? .190f : .205f, Ht = T == 1 ? .225f : T == 2 ? .255f : .285f;
    float dome = .055f * (1 - (q.x * q.x) / (W * W)) - .02f * (q.y * q.y) / (Ht * Ht); float ridge = (T > 1 ? .016f : .0f) * max(0.f, 1 - fabsf(q.x) / .10f); float z = q.z - dome - ridge;
    // The heater's outline: two arcs meeting at its point, the top dipped at its corners.
    float y = q.y - Ht * .55f; float R = W * 2.75f; float ax = fabsf(q.x) + (R - W);
    float side = y > 0 ? fabsf(q.x) - W : sqrtf(ax * ax + y * y * .92f) - R; float top = q.y - Ht * .82f - (T > 1 ? .05f * (1 - ss(0.f, W * .8f, fabsf(q.x))) : .012f * (1 - fabsf(q.x) / W)) + (T == 3 ? .045f * ss(W * .5f, W * .9f, fabsf(q.x)) * -1.f : 0);
    float e = max(side, top);
    add(o, smax(fabsf(z) - .007f, e, .006f) * .75f, T == 1 ? WOOD : PLATE);
    add(o, max(fabsf(z - .001f) - .0125f, fabsf(e + .010f) - .011f) * .75f, TRIM);
    if (T == 1) { add(o, max(fabsf(z - .002f) - .009f, max(fabsf(q.y - .03f) - .016f, e)) * .75f, DARK); add(o, max(fabsf(z - .002f) - .009f, max(fabsf(q.x) - .014f, e)) * .75f, DARK); add(o, ell(q, v(0, .03f, .062f), v(.042f, .042f, .030f)), TRIM); }
    else { float c = fabsf(e + .046f); add(o, max(fabsf(z - .001f) - .009f, c - .0035f) * .75f, T == 3 ? GLOW : DARK); float dm = fabsf(q.x) * 1.0f + fabsf(q.y - .045f) * .72f; add(o, max(fabsf(z - .004f) - .010f, fabsf(dm - .062f) - .0070f) * .7f, TRIM); add(o, ell(q, v(0, .045f, .078f), T == 3 ? v(.026f, .036f, .020f) : v(.024f, .032f, .016f)), T == 3 ? GLOW : TRIM);
      if (T == 3) for (int i = 0; i < 2; i++) { V s = v(fabsf(q.x), q.y, q.z); V a = v(W * (.92f - i * .10f), Ht * (.70f - i * .62f), .0f), b = a + v(.070f - i * .02f, .060f - i * .02f, -.01f); add(o, cone(s, a, b, .024f, .001f) * .9f, DARK); } }
  } else if (k == "buckler") {
    float R = T == 1 ? .150f : T == 2 ? .165f : .178f; float r = sqrtf(q.x * q.x + q.y * q.y); float a = atan2f(q.y, q.x); float z = q.z - .050f * (1 - r * r / (R * R)); float scal = T == 3 ? .014f * powf(fabsf(cosf(a * 4)), 6.f) : 0;
    add(o, smax(fabsf(z) - .006f, r - R - scal, .006f) * .8f, T == 1 ? LEATHER : PLATE); add(o, max(fabsf(z) - .012f, fabsf(r - R + .006f) - .010f) * .8f, TRIM);
    add(o, ell(q, v(0, 0, .052f), v(.050f, .050f, .036f)), T == 1 ? DARK : PLATE); add(o, max(fabsf(z - .002f) - .009f, fabsf(r - .056f) - .006f) * .8f, TRIM); if (T == 3) add(o, ell(q, v(0, 0, .086f), v(.020f, .020f, .012f)), GLOW);
    int n = T == 1 ? 8 : 6; float st = 6.2831853f / n; float b = a - st * roundf(a / st); V f = v(r * cosf(b), r * sinf(b), q.z);
    if (T == 1) add(o, ell(f, v(R - .034f, 0, .020f), v(.009f, .009f, .009f)), TRIM); else add(o, max(fabsf(z - .002f) - .0085f, max(fabsf(f.y) - .0055f - .03f * max(0.f, f.x - .06f), max(.06f - f.x, f.x - R))) * .75f, T == 3 ? DARK : TRIM);
    if (T == 3) add(o, cone(f, v(R - .004f, 0, 0), v(R + .055f, 0, .012f), .020f, .001f) * .85f, DARK);
  } else if (k == "tome") {
    // Open, held towards the reader's front so its cover and pages both show.
    V s = v(fabsf(q.x), q.y, q.z); V r = ry(s - v(.0f, 0, .0f), .42f); float W = .125f, Ht = .165f;
    float cv = box(r - v(W * .5f + .004f, 0, -.004f), v(W * .5f + .010f, Ht * .5f + .010f, .0065f), .004f); add(o, cv, T == 1 ? LEATHER : DARK);
    float pg = box(r - v(W * .5f, 0, .014f + .010f * sinf(cl(r.x / W, 0, 1) * 3.1f)), v(W * .5f, Ht * .5f, .012f), .004f) + sinf(r.z * 900.f) * .0004f; add(o, pg * .85f, PAGE);
    float ln = max(fabsf(fmodf(r.y + 1.f, .0225f) - .011f) - .0022f, max(fabsf(r.x - W * .52f) - W * .34f, max(fabsf(r.y) - Ht * .38f, -r.z))); if (ln < 0) add(o, pg * .85f - .0002f, T == 3 ? GLOW : DARK);
    V c = v(r.x, fabsf(r.y), r.z); add(o, box(c - v(W + .004f, Ht * .5f, -.002f), v(.018f, .018f, .0095f), .004f), TRIM); add(o, max(sqrtf(q.x * q.x + (q.z + .008f) * (q.z + .008f)) - .013f, fabsf(q.y) - Ht * .5f - .012f), TRIM);
    if (T > 1) { add(o, box(q - v(.0f, -Ht * .5f - .035f, .012f), v(.009f, .045f, .002f), .002f), GLOW); }
    if (T == 3) for (int i = 0; i < 5; i++) { float a = i * 1.2566f + .3f; add(o, box(rz(q - v(cosf(a) * .10f, .13f + sinf(a) * .028f, .06f), a), v(.010f, .010f, .002f), .002f), GLOW); }
  } else { // A focus: an orb held in a cage of metal.
    float R = T == 1 ? .058f : .066f; float a = atan2f(q.z, q.x);
    add(o, sph(q, v(0, .05f, 0), R), GLOW);
    for (int i = 0; i < 4; i++) { float t = i * 1.5708f + .5f; V u = v(cosf(t), 0, sinf(t)); V p0 = u * .020f + v(0, -.045f, 0), p1 = u * (R + .022f) + v(0, .03f, 0), p2 = u * (R + .004f) + v(0, .105f + (T - 1) * .012f, 0); add(o, smin(cone(q, p0, p1, .012f, .010f), cone(q, p1, p2, .010f, .001f), .012f), T == 3 ? DARK : TRIM); }
    add(o, cone(q, v(0, -.045f, 0), v(0, -.13f, 0), .022f, .012f), TRIM); add(o, tor(q - v(0, -.045f, 0), .022f, .010f), PLATE); if (T == 3) add(o, tor(rx(q - v(0, .05f, 0), .5f), R + .040f, .0045f), TRIM); (void)a;
  }
  return o;
}
static H amulet(V q, int T, bool icon) {
  H o{1e9f, NONE};
  // The chain: a loop narrowing to the pendant.
  V c = q - v(0, icon ? .080f : .062f, icon ? 0 : -.038f); float R = icon ? .070f : .058f; if (!icon) c = rx(c, .75f); float px = c.x / (1 - .32f * cl(-c.y / R, -1, 1)); float a = atan2f(c.y, px); float r = sqrtf(px * px + c.y * c.y) - R; float bead = icon ? .0048f + .0014f * sinf(a * 34.f) : .0032f;
  add(o, (sqrtf(r * r + c.z * c.z) - bead) * .75f, TRIM);
  float g = T == 1 ? sph(q, v(0, -.030f, 0), .022f) : box(rz(v(q.x, (q.y + .034f) * .74f, q.z), .785f), v(.021f, .021f, .013f), .004f); add(o, g * .9f, GLOW);
  if (T == 1) add(o, tor(rx(q - v(0, -.030f, 0), 1.5708f), .026f, .006f), TRIM); else { V b = rz(v(q.x, (q.y + .034f) * .74f, q.z), .785f); add(o, max(fabsf(box(v(b.x, b.y, 0), v(.026f, .026f, 1), .004f)) - .0045f, fabsf(b.z) - .010f) * .8f, TRIM); }
  add(o, sph(q, v(0, .006f, 0), .008f), TRIM);
  if (T == 3) { V s = v(fabsf(q.x), q.y, q.z); add(o, cone(s, v(.020f, -.020f, 0), v(.058f, .010f, 0), .008f, .001f), TRIM); add(o, cone(s, v(.022f, -.038f, 0), v(.056f, -.030f, 0), .007f, .001f), TRIM); add(o, cone(q, v(0, -.066f, 0), v(0, -.098f, 0), .008f, .001f), TRIM); }
  return o;
}
static H ring(V q, int T) {
  H o{1e9f, NONE}; V r = rx(q, 1.5708f); // band in the xy plane
  float R = .058f, a = atan2f(q.y, q.x), rr = sqrtf(q.x * q.x + q.y * q.y) - R; float w = .013f + .006f * ss(.0f, 1.f, sinf(a)); add(o, (sqrtf(rr * rr * 1.7f + q.z * q.z * .62f) - w * .78f) * .8f, T == 3 ? DARK : TRIM); (void)r;
  if (T > 1) add(o, max(fabsf(rr - .009f) - .003f, fabsf(q.z) - .003f) * .8f, T == 3 ? GLOW : DARK);
  V g = q - v(0, R + .026f, 0); float gs = T == 1 ? .020f : T == 2 ? .025f : .030f; V b = g; float gem = max(max(fabsf(b.x) + fabsf(b.y) * .8f, fabsf(b.z) + fabsf(b.y) * .8f) * .72f, (fabsf(b.x) + fabsf(b.z)) * .55f + fabsf(b.y) * .5f) - gs * .82f; add(o, gem * .75f, GLOW);
  int n = T == 1 ? 4 : 4; for (int i = 0; i < n; i++) { float t = i * 1.5708f + .785f; V u = v(cosf(t), 0, sinf(t)); add(o, cone(q, u * .010f + v(0, R + .004f, 0), u * (gs + .002f) + v(0, R + .040f, 0), .0085f, .0040f), T == 3 ? PLATE : TRIM); }
  if (T == 3) { V s = v(fabsf(q.x), q.y, q.z); add(o, cone(s, v(.030f, R + .002f, 0), v(.066f, R + .032f, 0), .011f, .001f), PLATE); }
  return o;
}

// ---------------------------------------------------------------- the scene for one layer
static V toWeapon(V p) { V u = WAX(), f = norm(v(.35f, .25f, 1)), w = norm(cross(u, f)); f = cross(w, u); V q = p - HAR; return v(dot(q, w), dot(q, u), dot(q, f)); }
static V toOff(V p, const string &k) {
  if (k == "tome") { V q = p - v(-.372f, 1.115f, .275f); return rx(ry(q, -.10f), .62f); }
  if (k == "focus") { V q = p - v(-.352f, 1.115f, .215f); return q; }
  V q = p - v(-.392f, 1.045f, .245f); return rx(ry(q, .30f), .05f);
}
static bool isWeapon(const string &k) { return k == "sword" || k == "dagger" || k == "axe" || k == "club"; }
static bool isOff(const string &k) { return k == "shield" || k == "buckler" || k == "tome" || k == "focus"; }
static H part(V p) {
  if (KIND == "body") return body(p, true, true, TIER == 1);
  if (KIND == "chest") return chest(p, TIER);
  if (KIND == "cape") return cape(p, TIER);
  if (KIND == "hands") return hands(p, TIER);
  if (KIND == "legs") return legs(p, TIER);
  if (KIND == "feet") return feet(p, TIER);
  if (KIND == "head") return head(p, TIER);
  if (KIND == "amulet") return amulet(ICON ? p : rx(p - v(0, 1.405f, TIER == 1 ? .172f : .186f), -.12f), TIER, ICON);
  if (KIND == "ring") return ring(p, TIER);
  if (isWeapon(KIND)) return weapon(ICON ? p : toWeapon(p), KIND, TIER);
  return offhand(ICON ? p : toOff(p, KIND), KIND, TIER);
}
static H held(V p) { // what stands in front of this layer and hides it
  if (ICON || KIND == "body") return {1e9f, NONE};
  return body(p, KIND != "head", true);
}
static float sceneD(V p) { return min(part(p).d, held(p).d); }

// ---------------------------------------------------------------- light
struct Look { V plate, dark, trim, glow, leather, cloth; float gl; };
static Look look(int r) {
  switch (r) {
    case 0: return {v(.20f, .205f, .22f), v(.085f, .087f, .095f), v(.36f, .37f, .40f), v(.55f, .62f, .72f), v(.115f, .066f, .038f), v(.050f, .046f, .044f), .15f};
    case 1: return {v(.17f, .225f, .30f), v(.045f, .060f, .090f), v(.14f, .52f, .78f), v(.20f, .75f, 1.f), v(.060f, .064f, .082f), v(.022f, .040f, .066f), .8f};
    case 2: return {v(.165f, .215f, .205f), v(.034f, .062f, .054f), v(.11f, .66f, .36f), v(.15f, 1.f, .55f), v(.080f, .070f, .050f), v(.03f, .10f, .075f), 1.f};
    case 3: return {v(.150f, .130f, .235f), v(.042f, .032f, .078f), v(.36f, .20f, .86f), v(.55f, .28f, 1.f), v(.075f, .055f, .095f), v(.075f, .045f, .14f), 1.2f};
    case 4: return {v(.085f, .083f, .092f), v(.034f, .033f, .040f), v(.92f, .52f, .14f), v(1.f, .62f, .15f), v(.12f, .070f, .035f), v(.13f, .060f, .022f), 1.3f};
    default: return {v(.060f, .056f, .068f), v(.026f, .024f, .031f), v(.78f, .035f, .065f), v(1.f, .10f, .18f), v(.070f, .030f, .034f), v(.150f, .012f, .026f), 1.7f};
  }
}
static V sky(V d, float rough) { // a dark studio: a wide softbox above, a tall strip at each side, a cool floor
  float k = .10f + rough * .7f; V c = mix(v(.020f, .026f, .040f), v(.075f, .090f, .125f), ss(-.6f, 1.f, d.y));
  float top = ss(.62f - k, .72f + k * .5f, d.y) ; c = c + v(1.f, 1.02f, 1.08f) * (top * .75f / (1 + rough * 1.6f));
  float front = ss(.70f - k, .80f + k * .6f, dot(d, norm(v(-.55f, .45f, .70f)))); c = c + v(1.10f, 1.06f, 1.0f) * (front * 1.35f / (1 + rough * 2.2f));
  float l = ss(.72f - k, .84f + k * .5f, dot(d, norm(v(-.93f, .12f, -.30f)))), r = ss(.66f - k, .80f + k * .5f, dot(d, norm(v(.93f, .18f, -.28f))));
  c = c + v(.55f, .80f, 1.15f) * (l * 1.8f / (1 + rough * 1.4f)) + v(.55f, .82f, 1.2f) * (r * 2.3f / (1 + rough * 1.4f));
  return c;
}
static V normalAt(V p) { const float e = .0007f; float a = sceneD(p + v(e, -e, -e)), b = sceneD(p + v(-e, -e, e)), c = sceneD(p + v(-e, e, -e)), d = sceneD(p + v(e, e, e)); return norm(v(a - b - c + d, -a - b + c + d, -a + b - c + d)); }
static float shadow(V p, V l) { float r = 1, t = .012f; for (int i = 0; i < 40 && t < 1.1f; i++) { float d = sceneD(p + l * t); r = min(r, 9.f * d / t); if (r < .01f) return 0; t += cl(d, .008f, .07f); } return cl(r, 0, 1); }
static float occl(V p, V n) { float o = 0, s = 1; for (int i = 1; i <= 5; i++) { float h = .012f * i * i * .55f + .004f; o += (h - sceneD(p + n * h)) * s; s *= .72f; } return cl(1 - o * 8.f, .05f, 1); }

static V shade(V p, V rd, int m, const Look &K) {
  V n = normalAt(p); V al = v(.2f, .2f, .2f); float ro = .5f, me = 0; V em = v(0, 0, 0); float n1 = fbm(p * 38.f), n2 = fbm(p * 11.f);
  V q = p; 
  switch (m) {
    case SKIN: al = v(.36f, .225f, .165f) * (.9f + .2f * n2); ro = .52f; break;
    case SUIT: al = v(.040f, .044f, .056f) * (.8f + .4f * n1); ro = .82f; break;
    case TROUSER: al = v(.033f, .035f, .043f) * (.8f + .5f * n1); ro = .85f; break;
    case SHOE: al = v(.030f, .030f, .034f); ro = .45f; break;
    case HAIR: al = v(.013f, .014f, .020f); ro = .56f; break;
    case EYE: al = v(0, 0, 0); em = (KIND == "body" || TIER < 2 ? v(.10f, .62f, 1.0f) : K.glow) * 1.5f; break;
    case LEATHER: al = K.leather * (.72f + .65f * n2); ro = .55f + .18f * n1; n = norm(n + v(noise(p * 260.f) - .5f, noise(p * 260.f + v(9, 0, 0)) - .5f, noise(p * 260.f + v(0, 9, 0)) - .5f) * .16f); break;
    case PLATE: al = K.plate * (.80f + .40f * n2); me = 1; ro = .27f + .22f * n1 + (RAR == 0 ? .16f : 0); n = norm(n + v(noise(q * 90.f) - .5f, noise(q * 90.f + v(9, 0, 0)) - .5f, 0) * (RAR == 0 ? .10f : .035f)); break;
    case DARK: al = K.dark * (.8f + .4f * n2); me = .85f; ro = .36f + .20f * n1; break;
    case TRIM: al = K.trim * (.85f + .3f * n2); me = 1; ro = .22f + .15f * n1; if (RAR > 0) em = K.trim * (.10f * K.gl); break;
    case EDGE: al = v(.62f, .65f, .70f); if (RAR >= 4) al = mix(al, K.trim, .35f); me = 1; ro = .16f + .12f * n1; break;
    case GLOW: { float f = powf(max(0.f, -dot(n, rd)), 2.f), w = noise(p * 55.f); al = K.glow * .35f; ro = .10f; em = K.glow * K.glow * (.10f + .55f * K.gl * (.25f + .75f * f) * (.55f + .8f * w)); break; }
    case WOOD: { float g = sinf(p.y * 24.f + fbm(v(p.x * 40, p.y * 5, p.z * 40)) * 9.f + p.x * 150.f); al = v(.185f, .108f, .058f) * (.75f + .25f * g); if (RAR == 1) al = al * v(.62f, .72f, .95f); ro = .62f; break; }
    case PAGE: al = v(.62f, .54f, .40f) * (.85f + .25f * n2); ro = .9f; break;
    case CAPE: al = K.cloth * (.75f + .5f * n1); ro = .86f; break;
    case MAIL: { float a = sinf(p.y * 620.f), b = sinf(atan2f(p.z, p.x) * 90.f + (a > 0 ? 1.6f : 0)); al = v(.12f, .125f, .14f) * (.55f + .45f * a * b); me = .8f; ro = .42f; break; }
    default: al = v(.004f, .004f, .006f); ro = 1;
  }
  V V_ = rd * -1.f; float nv = max(.02f, dot(n, V_)); float ao = occl(p, n);
  V f0 = mix(v(.04f, .04f, .04f), al, me); V dif = al * (1 - me);
  V c = v(0, 0, 0);
  struct L { V d, c; bool sh; }; static const L ls[] = {{norm(v(-.50f, .78f, .72f)), v(2.8f, 2.65f, 2.4f), true}, {norm(v(.95f, .30f, -.45f)), v(1.9f, 2.7f, 3.7f), false}, {norm(v(-.95f, .28f, -.50f)), v(1.5f, 2.2f, 3.1f), false}, {norm(v(.35f, .10f, .95f)), v(.40f, .46f, .58f), false}};
  for (auto &l : ls) {
    float nl = dot(n, l.d); if (nl <= 0) continue; float s = l.sh ? shadow(p + n * .004f, l.d) : mix(ao, 1, .35f); if (s <= 0) continue;
    V h = norm(l.d + V_); float nh = max(0.f, dot(n, h)), a = ro * ro, a2 = a * a + 1e-4f; float D = a2 / (3.14159f * powf(nh * nh * (a2 - 1) + 1, 2)); float k = (ro + 1) * (ro + 1) / 8; float G = nl / (nl * (1 - k) + k) * nv / (nv * (1 - k) + k); float F = powf(1 - max(0.f, dot(h, V_)), 5.f); V Fr = f0 + (v(1, 1, 1) - f0) * F;
    c = c + (dif * .30f + Fr * min(D * G / (4 * nl * nv), 9.f)) * l.c * (nl * s);
  }
  V r = rd - n * (2 * dot(rd, n)); float fr = powf(1 - nv, 5.f) * (1 - ro * .7f); V Fe = f0 + (v(1, 1, 1) - f0) * fr;
  float hz = cl(.35f + ao, 0, 1); c = c + sky(r, ro) * Fe * (ao * hz * 1.05f); c = c + dif * sky(n, 1.f) * (ao * 1.1f);
  if (m == SUIT || m == TROUSER || m == CAPE || m == HAIR) c = c + v(.30f, .42f, .60f) * (powf(1 - nv, 3.5f) * .16f * ao * (m == CAPE ? .7f : 1.f)); // cloth catches the rim
  return c + em;
}
static float aces(float x) { x = max(0.f, x); return cl((x * (2.51f * x + .03f)) / (x * (2.43f * x + .59f) + .14f), 0, 1); }

int main(int c, char **a) {
  if (c < 9) return 1; KIND = a[1]; TIER = atoi(a[2]); RAR = atoi(a[3]); int W = atoi(a[4]), Hh = atoi(a[5]), A = atoi(a[6]); ICON = !strcmp(a[7], "icon");
  Look K = look(RAR); std::vector<float> img(W * Hh * 4);
  // The camera: a long lens a little below the chest, the hunter turned a quarter from it.
  float yaw = .30f, pitch = .02f, span = 2.20f; V at = v(.02f, .985f, 0); float roll = 0;
  if (ICON) {
    yaw = .38f; pitch = -.16f; span = .5f; at = v(0, 0, 0);
    if (KIND == "chest") { at = v(0, TIER == 1 ? 1.205f : TIER == 2 ? 1.185f : 1.225f, 0); span = TIER == 3 ? 1.02f : TIER == 2 ? .86f : .78f; } if (KIND == "head") { at = TIER == 1 ? v(0, 1.70f, 0) : TIER == 2 ? v(0, 1.735f, 0) : v(0, 1.795f, 0); span = TIER == 3 ? .52f : TIER == 1 ? .46f : .36f; }
    if (KIND == "hands") { at = v(TIER == 1 ? .392f : .380f, TIER == 1 ? 1.005f : 1.055f, .02f); span = TIER == 1 ? .31f : .44f; yaw = -.35f; roll = 3.0f; } if (KIND == "legs") { at = v(0, TIER == 1 ? .56f : .665f, 0); span = TIER == 1 ? 1.02f : .74f; } if (KIND == "feet") { at = v(0, .22f, .03f); span = .66f; yaw = .55f; pitch = -.28f; }
    if (KIND == "sword") { at = v(0, .33f, 0); span = TIER == 1 ? .74f : .86f; roll = -.785f; yaw = .25f; } if (KIND == "dagger") { at = v(0, .145f, 0); span = .44f; roll = -.785f; yaw = .25f; }
    if (KIND == "axe") { at = v(.03f, .19f, 0); span = .66f; roll = -.6f; yaw = .25f; } if (KIND == "club") { at = v(0, .20f, 0); span = .66f; roll = -.7f; }
    if (KIND == "shield") { at = v(0, -.03f, 0); span = TIER == 3 ? .66f : .56f; } if (KIND == "buckler") { span = TIER == 3 ? .52f : .42f; } if (KIND == "tome") { at = v(0, TIER == 3 ? .02f : -.005f, 0); span = .37f; yaw = .22f; pitch = -.42f; } if (KIND == "focus") { at = v(0, .005f, 0); span = .32f; }
    if (KIND == "amulet") { at = v(0, .035f, 0); span = .27f; yaw = .2f; } if (KIND == "ring") { at = v(0, .022f, 0); span = .24f; yaw = .62f; pitch = -.30f; }
  }
  float D = 7.f;
  // A coarse pass first: a tile the piece never comes near is left empty.
  const int B = 10; int bw = (W + B - 1) / B, bh = (Hh + B - 1) / B; std::vector<char> near_(bw * bh, 0); float reach = B * .75f / Hh * span + .004f;
  auto turn = [&](V q) { return ry(rx(q, -pitch), -yaw); };
#pragma omp parallel for schedule(dynamic, 2)
  for (int i = 0; i < bw * bh; i++) {
    float u = ((i % bw + .5f) * B - W * .5f) / Hh * span, w = (Hh * .5f - (i / bw + .5f) * B) / Hh * span; if (roll) { V t = rz(v(u, w, 0), -roll); u = t.x; w = t.y; }
    V ro = at + turn(v(0, 0, D)), rd = norm(turn(v(u, w, -D))); float t = D - 1.3f; for (int k = 0; k < 200 && t < D + 1.3f; k++) { float d = part(ro + rd * t).d; if (d < reach * 1.25f) { near_[i] = 1; break; } t += max(d * .82f, .004f); }
  }
#pragma omp parallel for schedule(dynamic, 4)
  for (int y = 0; y < Hh; y++) for (int x = 0; x < W; x++) {
    if (!near_[(y / B) * bw + x / B]) continue;
    V sum = v(0, 0, 0); float al = 0;
    for (int s = 0; s < A * A; s++) {
      float u = (x + (s % A + .5f) / A - W * .5f) / Hh * span, w = (Hh * .5f - (y + (s / A + .5f) / A)) / Hh * span;
      if (roll) { V t = rz(v(u, w, 0), -roll); u = t.x; w = t.y; }
      V ro = at + turn(v(0, 0, D)), rd = norm(turn(v(u, w, -D)));
      float t = D - 1.3f; int hit = 0; V p;
      for (int i = 0; i < 170 && t < D + 1.3f; i++) { p = ro + rd * t; H q = part(p); if (q.d < .00035f) { hit = q.m; break; } if (t > D + .9f && q.d > .3f) break; t += q.d * .82f; }
      if (hit <= 0) continue;
      if (!ICON && KIND != "body") { float e = D - 1.3f; bool hid = false; for (int i = 0; i < 120 && e < t - .002f; i++) { float d = held(ro + rd * e).d; if (d < .00035f) { hid = true; break; } e += d * .9f; } if (hid) continue; }
      V col = shade(p, rd, hit, K); sum = sum + v(powf(aces(col.x * .95f), 1 / 2.2f), powf(aces(col.y * .95f), 1 / 2.2f), powf(aces(col.z * .95f), 1 / 2.2f)); al += 1;
    }
    float *o = &img[(y * W + x) * 4]; if (al > 0) { o[0] = sum.x / al; o[1] = sum.y / al; o[2] = sum.z / al; o[3] = al / (A * A); }
  }
  std::vector<unsigned char> b(W * Hh * 4); for (size_t i = 0; i < b.size(); i++) b[i] = (unsigned char)(cl(img[i], 0, 1) * 255 + .5f);
  FILE *f = fopen(a[8], "wb"); fwrite(b.data(), 1, b.size(), f); fclose(f); return 0;
}
