/*
 * Level-Generator für "Weihnachtspfad" (Pfad-Puzzle).
 *
 *   gcc -O3 -march=native -o gen gen.c
 *   ./gen <worker> <workers> <outdir>
 *
 * Jeder Worker bearbeitet die Kandidaten j mit j % workers == worker und hängt
 * fertige Level zeilenweise (JSON) an <outdir>/seg<S>_w<W>.jsonl an. Bereits
 * vorhandene Einträge werden beim Neustart übersprungen (Zwischenstände).
 * Alle Zufallszahlen hängen nur von (Segment, Kandidat) ab => reproduzierbar.
 */
#include <stdint.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <time.h>

typedef unsigned __int128 u128;
#define BIT(i) (((u128)1) << (i))

static inline int popc(u128 x) {
    return __builtin_popcountll((uint64_t)x) + __builtin_popcountll((uint64_t)(x >> 64));
}
static inline int ctz128(u128 x) {
    uint64_t lo = (uint64_t)x;
    return lo ? __builtin_ctzll(lo) : 64 + __builtin_ctzll((uint64_t)(x >> 64));
}

/* ---------- RNG (splitmix64) ---------- */
static uint64_t rs;
static uint64_t rnd(void) {
    uint64_t z = (rs += 0x9E3779B97F4A7C15ULL);
    z = (z ^ (z >> 30)) * 0xBF58476D1CE4E5B9ULL;
    z = (z ^ (z >> 27)) * 0x94D049BB133111EBULL;
    return z ^ (z >> 31);
}
static int rndi(int n) { return (int)(rnd() % (uint64_t)n); }

/* ---------- Segmente der Schwierigkeitskurve ---------- */
typedef struct { int from, to, n, wmin, wmax; long limit; int trade; } Seg;
static const Seg SEGS[] = {
    /* von  bis  N  Wände  Knotenlimit  max. Wand-für-Zahl-Tausch */
    {1, 30, 4, 0, 0, 200000, 0},
    {31, 99, 5, 0, 0, 500000, 0},
    {100, 150, 5, 1, 2, 500000, 1},
    {151, 249, 6, 0, 0, 2000000, 0},
    {250, 350, 6, 1, 3, 2000000, 2},
    {351, 450, 7, 1, 2, 4000000, 2},
    {451, 550, 7, 2, 4, 4000000, 3},
    {551, 650, 7, 3, 5, 4000000, 5},
    {651, 780, 8, 2, 4, 6000000, 5},
    {781, 920, 8, 4, 6, 6000000, 8},
    {921, 1000, 9, 4, 7, 8000000, 10},
};
#define NSEG ((int)(sizeof(SEGS) / sizeof(SEGS[0])))

/* ---------- Gitter ---------- */
static int N, NN;
static int wallR[81], wallD[81];      /* Wand rechts / unten von Zelle */
static u128 mR, mL, mD, mU, ALL, BLACK; /* Zellen, die in Richtung ziehen dürfen */

static void build_masks(void) {
    mR = mL = mD = mU = ALL = BLACK = 0;
    for (int r = 0; r < N; r++)
        for (int c = 0; c < N; c++) {
            int i = r * N + c;
            ALL |= BIT(i);
            if ((r + c) & 1) BLACK |= BIT(i);
            if (c < N - 1 && !wallR[i]) mR |= BIT(i);
            if (c > 0 && !wallR[i - 1]) mL |= BIT(i);
            if (r < N - 1 && !wallD[i]) mD |= BIT(i);
            if (r > 0 && !wallD[i - N]) mU |= BIT(i);
        }
}
/* alle Nachbarn von S (über erlaubte Kanten) */
static inline u128 neigh(u128 S) {
    return ((S & mR) << 1) | ((S & mL) >> 1) | ((S & mD) << N) | ((S & mU) >> N);
}

/* ---------- Solver ---------- */
static int num[81];        /* Zahl auf Zelle oder 0 */
static int K, endCell, startCell;
static long nodes, limitNodes;
static int sols, aborted, haveAlt;
static int stk[81], alt[81];
static const int *truth;

static void dfs(int head, u128 fr, int nextNum, int depth) {
    if (aborted) return;
    if (++nodes > limitNodes) { aborted = 1; return; }
    stk[depth] = head;
    if (!fr) {
        sols++;
        if (!haveAlt && memcmp(stk, truth, sizeof(int) * NN) != 0) {
            memcpy(alt, stk, sizeof(int) * NN);
            haveAlt = 1;
        }
        return;
    }
    int F = popc(fr);
    /* Paritätsprüfung (Schachbrett): Farben müssen sich abwechseln */
    int headBlack = (BLACK >> head) & 1;
    u128 opp = headBlack ? (fr & ~BLACK) : (fr & BLACK);
    if (popc(opp) != (F + 1) / 2) return;

    u128 hb = BIT(head), eb = BIT(endCell);
    u128 av = fr | hb;
    u128 a = (av >> 1) & mR, b = (av << 1) & mL, c = (av >> N) & mD, d = (av << N) & mU;
    u128 twos = (a & b) | (a & c) | (a & d) | (b & c) | (b & d) | (c & d);
    /* Gradprüfung: jedes freie Feld (außer Ziel) braucht >= 2 Nachbarn */
    if ((fr & ~eb) & ~twos) return;
    if (F > 1) {
        /* Ziel braucht >= 1 freien Nachbarn (Kopf zählt nicht, er darf noch nicht hin) */
        if (!(neigh(eb) & fr & ~eb)) return;
    }
    /* Zusammenhang per Flood-Fill */
    u128 seen = neigh(hb) & fr, prev = 0;
    while (seen != prev) { prev = seen; seen |= neigh(seen) & fr; }
    if (seen != fr) return;

    /* Kandidaten */
    u128 cand = neigh(hb) & fr;
    int forced = -1;
    u128 t = cand;
    while (t) {
        int x = ctz128(t); t &= t - 1;
        if (x == endCell) continue;
        int deg = (int)((a >> x) & 1) + (int)((b >> x) & 1) + (int)((c >> x) & 1) + (int)((d >> x) & 1);
        if (deg == 2) { /* nur Kopf + ein weiterer Ausgang => Zwangszug */
            if (forced >= 0) return;
            forced = x;
        }
    }
    if (forced >= 0) cand = BIT(forced);
    while (cand) {
        int x = ctz128(cand); cand &= cand - 1;
        if (x == endCell && F > 1) continue;
        int nn = nextNum;
        if (num[x]) {
            if (num[x] != nextNum) continue;
            nn++;
        }
        dfs(x, fr & ~BIT(x), nn, depth + 1);
        if (aborted || sols >= 2) return;
    }
}

/* Löst das aktuelle Level. Rückgabe: Anzahl Lösungen (0,1,2), -1 bei Abbruch. */
static int solve(long limit) {
    nodes = 0; limitNodes = limit; sols = 0; aborted = 0; haveAlt = 0;
    dfs(startCell, ALL & ~BIT(startCell), 2, 0);
    if (aborted) return -1;
    return sols;
}

/* ---------- Hamiltonpfad per Backbite ---------- */
static int path[81], pos[81];

static void reverse_range(int i, int j) {
    while (i < j) { int t = path[i]; path[i] = path[j]; path[j] = t; i++; j--; }
}
static void gen_path(void) {
    /* Schlangenpfad */
    int k = 0;
    for (int r = 0; r < N; r++)
        for (int c = 0; c < N; c++) path[k++] = r * N + ((r & 1) ? (N - 1 - c) : c);
    long steps = 4L * NN * NN; /* deutlich mehr als N²·4 für gute Durchmischung */
    for (long s = 0; s < steps; s++) {
        if (rnd() & 1) reverse_range(0, NN - 1);
        int e = path[NN - 1];
        int r = e / N, c = e % N, v;
        switch (rndi(4)) {
            case 0: if (c == N - 1) continue; v = e + 1; break;
            case 1: if (c == 0) continue; v = e - 1; break;
            case 2: if (r == N - 1) continue; v = e + N; break;
            default: if (r == 0) continue; v = e - N; break;
        }
        int i = 0;
        while (path[i] != v) i++;
        if (i == NN - 2) continue;
        reverse_range(i + 1, NN - 1);
    }
    if (rnd() & 1) reverse_range(0, NN - 1);
    for (int i = 0; i < NN; i++) pos[path[i]] = i;
}

/* ---------- Level erzeugen ---------- */
static int hint[81];

static void assign_numbers(void) {
    memset(num, 0, sizeof(num));
    int k = 0;
    for (int i = 0; i < NN; i++)
        if (hint[i]) num[path[i]] = ++k;
    K = k;
    startCell = path[0];
    endCell = path[NN - 1];
}

typedef struct { int ok; long nodes; int nwalls; int wa[64], wb[64]; } Result;

static Result make_level(int n, int nwalls, long limit, int trade) {
    Result res; memset(&res, 0, sizeof(res));
    N = n; NN = n * n;
    truth = path;
    for (int attempt = 0; attempt < 200; attempt++) {
        gen_path();
        memset(wallR, 0, sizeof(wallR)); memset(wallD, 0, sizeof(wallD));
        /* Wände nur zwischen Nachbarn, die im Pfad NICHT aufeinander folgen */
        int ca[200], cb[200], cn = 0;
        for (int i = 0; i < NN; i++) {
            int r = i / N, c = i % N;
            if (c < N - 1 && abs(pos[i] - pos[i + 1]) != 1) { ca[cn] = i; cb[cn++] = i + 1; }
            if (r < N - 1 && abs(pos[i] - pos[i + N]) != 1) { ca[cn] = i; cb[cn++] = i + N; }
        }
        for (int i = cn - 1; i > 0; i--) {
            int j = rndi(i + 1);
            int t = ca[i]; ca[i] = ca[j]; ca[j] = t; t = cb[i]; cb[i] = cb[j]; cb[j] = t;
        }
        int nw = nwalls < cn ? nwalls : cn;
        for (int w = 0; w < nw; w++) {
            if (cb[w] == ca[w] + 1) wallR[ca[w]] = 1; else wallD[ca[w]] = 1;
            res.wa[w] = ca[w]; res.wb[w] = cb[w];
        }
        res.nwalls = nw;
        build_masks();

        /* Startzahlen */
        memset(hint, 0, sizeof(hint));
        hint[0] = hint[NN - 1] = 1;
        int init = NN / 10;
        for (int k = 0; k < init; k++) hint[1 + rndi(NN - 2)] = 1;

        /* Eindeutigkeit herstellen */
        int unique = 0, bad = 0;
        for (int it = 0; it < NN && !bad; it++) {
            assign_numbers();
            int s = solve(limit);
            if (s < 0 || s == 0) { bad = 1; break; }
            if (s == 1) { unique = 1; break; }
            if (!haveAlt) { bad = 1; break; }
            int i = 0;
            while (i < NN && alt[i] == path[i]) i++;
            if (i >= NN) { bad = 1; break; }
            int pick = -1;
            if (!hint[i]) pick = i;
            else if (!hint[pos[alt[i]]]) pick = pos[alt[i]];
            else {
                for (int j = i; j < NN; j++)
                    if (alt[j] != path[j] && !hint[j]) { pick = j; break; }
            }
            if (pick < 0 || pick <= 0 || pick >= NN - 1) { bad = 1; break; }
            hint[pick] = 1;
        }
        if (!unique || bad) continue;

        /* Minimierung: jede Zwischenzahl testweise entfernen */
        int order[81], on = 0;
        for (int i = 1; i < NN - 1; i++) if (hint[i]) order[on++] = i;
        for (int i = on - 1; i > 0; i--) { int j = rndi(i + 1); int t = order[i]; order[i] = order[j]; order[j] = t; }
        for (int k = 0; k < on; k++) {
            hint[order[k]] = 0;
            assign_numbers();
            if (solve(limit) != 1) hint[order[k]] = 1;
        }
        /* Wand-für-Zahl-Tausch: zusätzliche Wand nur behalten, wenn dadurch
           mindestens eine Zahl entfallen kann. */
        int traded = 0;
        for (int w = nw; w < cn && traded < trade && w < nw + 6 * (trade + 1); w++) {
            int A = ca[w], B = cb[w];
            if (B == A + 1) wallR[A] = 1; else wallD[A] = 1;
            build_masks();
            int removed = 0;
            on = 0;
            for (int i = 1; i < NN - 1; i++) if (hint[i]) order[on++] = i;
            for (int i = on - 1; i > 0; i--) { int j = rndi(i + 1); int t2 = order[i]; order[i] = order[j]; order[j] = t2; }
            for (int k = 0; k < on; k++) {
                hint[order[k]] = 0;
                assign_numbers();
                if (solve(limit) != 1) hint[order[k]] = 1; else removed++;
            }
            if (removed) {
                res.wa[res.nwalls] = A; res.wb[res.nwalls] = B; res.nwalls++;
                traded++;
            } else {
                if (B == A + 1) wallR[A] = 0; else wallD[A] = 0;
                build_masks();
            }
        }
        assign_numbers();
        if (solve(limit) != 1) continue; /* sollte nie passieren */
        res.ok = 1;
        res.nodes = nodes;
        return res;
    }
    return res;
}

/* ---------- Zwischenstände ---------- */
static char *done_flags;

static void load_done(const char *fn, int count) {
    FILE *f = fopen(fn, "r");
    if (!f) return;
    char line[8192];
    while (fgets(line, sizeof(line), f)) {
        char *p = strstr(line, "\"j\":");
        size_t L = strlen(line);
        if (!p || L < 2 || line[L - 2] != '}') continue; /* unvollständige Zeile ignorieren */
        int j = atoi(p + 4);
        if (j >= 0 && j < count) done_flags[j] = 1;
    }
    fclose(f);
}

int main(int argc, char **argv) {
    if (argc < 4) { fprintf(stderr, "usage: gen <worker> <workers> <outdir> [segFrom segTo]\n"); return 1; }
    int W = atoi(argv[1]), T = atoi(argv[2]);
    const char *dir = argv[3];
    int sFrom = argc > 4 ? atoi(argv[4]) : 0, sTo = argc > 5 ? atoi(argv[5]) : NSEG - 1;
    for (int s = sFrom; s <= sTo; s++) {
        const Seg *sg = &SEGS[s];
        int count = sg->to - sg->from + 1;
        char fn[512];
        snprintf(fn, sizeof(fn), "%s/seg%02d_w%d.jsonl", dir, s, W);
        done_flags = calloc(count, 1);
        load_done(fn, count);
        FILE *out = fopen(fn, "a");
        if (!out) { perror(fn); return 1; }
        time_t t0 = time(NULL);
        for (int j = 0; j < count; j++) {
            if (j % T != W || done_flags[j]) continue;
            rs = 0xC0FFEE1225ULL ^ ((uint64_t)(s + 1) * 1000003ULL) ^ ((uint64_t)(j + 1) * 0x9E3779B97F4A7C15ULL);
            rnd(); rnd();
            int nw = sg->wmin + (sg->wmax > sg->wmin ? rndi(sg->wmax - sg->wmin + 1) : 0);
            Result r = make_level(sg->n, nw, sg->limit, sg->trade);
            if (!r.ok) { fprintf(stderr, "seg %d j %d: FAILED\n", s, j); continue; }
            fprintf(out, "{\"seg\":%d,\"j\":%d,\"n\":%d,\"nodes\":%ld,\"p\":[", s, j, N, r.nodes);
            for (int i = 0; i < NN; i++) fprintf(out, i ? ",%d" : "%d", path[i]);
            fprintf(out, "],\"h\":[");
            int first = 1;
            for (int i = 0; i < NN; i++) if (hint[i]) { fprintf(out, first ? "%d" : ",%d", i); first = 0; }
            fprintf(out, "],\"w\":[");
            for (int w = 0; w < r.nwalls; w++) fprintf(out, w ? ",[%d,%d]" : "[%d,%d]", r.wa[w], r.wb[w]);
            fprintf(out, "]}\n");
            fflush(out);
        }
        fclose(out);
        fprintf(stderr, "worker %d: seg %d (%dx%d) done in %lds\n", W, s, sg->n, sg->n, (long)(time(NULL) - t0));
        free(done_flags);
    }
    return 0;
}
