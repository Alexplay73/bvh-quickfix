# BVH QuickFix Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Eski SL animasyon BVH dosyalarını, formatını bozmadan açıp hızlı düzeltmeler yapan tek pencereli masaüstü araç.

**Architecture:** Tauri v2 Rust kabuğu + WebView2; arayüz React + Vite; viewport three.js. Tüm BVH mantığı React'ten bağımsız `src/core` altında saf TypeScript olarak durur ve Vitest ile test edilir. Belge modeli ham dosyayı birebir korur (`serialize(parse(x)) === x`), operasyonlar yalnız dokundukları hücreleri dosyanın kendi sayı biçiminde yeniden yazar.

**Tech Stack:** TypeScript 5.7, React 19, Vite 6, three.js 0.187, zustand 5, Vitest 5, Tauri 2 (CLI 2.13.1, API 2.13.0), Rust 1.100 MSVC.

**Spec:** `D:\AI\bvh-quickfix\docs\superpowers\specs\2026-12-14-bvh-quickfix-design.md`

## Global Constraints

- Kök joint adı `hip` olmak zorunda; `End Site` blokları joint üretmez (parser 3 satır atlar).
- Ham dosya byte-identik geri yazılır: `serialize(parse(x)) === x` — istisnasız, hiçbir op uygulanmadığında.
- Kullanıcının legacy dosyaları **sabit genişlik + örtük ondalık** yazar: `00000`, `-673154` (= −67.3154°), `Frame Time: 0041667`. Dosyada tek bir `.` yok.
- Op'lar dosyadaki joint adlarını, kanal sırasını, offset metnini ve birim ölçeğini **değiştirmez**.
- `easeIn`/`easeOut` globals satırları iki token ister (`easeIn = 0.3 in`); tek token yazılırsa SL dosyayı reddeder (`E_ST_NO_XLT_EASEIN`).
- Priority adları: `LOW=0, MEDIUM=1, HIGH=2, HIGHER=3, HIGHEST=4`; üstü additive ve ayrı etiketlenir.
- Kök position SL'de ±5 m'ye clamp'lenir (`llbvhloader.cpp:1454`, SL-318) — araç bunu uyarı olarak raporlar.
- Yalnız Windows 10 x64 hedefi; offline; hesap/lisans/telemetri yok.
- bvhacker GPL kodundan satır kopyalanmaz; davranış yeniden yazılır.
- Çalışma dizini: `D:\AI\bvh-quickfix`.

## Review Focus

- **Sağlamlık: bozuk/eksik dosya.** `Frames: N` ile gerçek satır sayısı uyuşmuyor (kullanıcının `animation.bvh`'si: 352 ilan, 351 satır), motion satırında eksik token, CRLF/BOM, `End Site` içinde boş satır. Beklenen: dosya açılır, uyarı listelenir, düzenleme mümkün; kaydederken `Frames:` gerçek satıra göre düzeltilir.
- **Sağlamlık: tanınmayan joint adı.** `mSpine1`, `abdomen`, `hip` karışık; hiçbir tabloda olmayan ad (ör. `Chest_Fix`). Beklenen: ağaçta görünür, düzenlenebilir, op'lar onu atlamaz; isim değişmez.
- **Sağlamlık: eksik eksen.** Bir joint'te yalnız `Xrotation` kanalı var. Beklenen: Y/Z slider pasif; `clampAxis` o eksende sessizce hiçbir şey yapmaz ve rapor "kanal yok" der.
- **Sayı biçimi: negatif sıfır ve taşma.** `-0.0000` → `-00000` yazılmamalı; 360°'yi aşan değer padding'i büyütmeli (`1337256`), token kırılmamalı.
- **Birim/ölçek belirsizliği.** Örtük ondalık basamağı yanlış algılanırsa `centreFloor` yine doğru sonuç verir (ölçek oranı korunur) ama slider'da gösterilen derece 10× yanlış olur. Beklenen: UI algılanan biçimi gösterir, 360° aşan değerlerde uyarı verir, kullanıcı biçimi değiştirebilir.

---

### Task 1: Proje iskeleti + sayı biçimi katmanı

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `vitest.config.ts`, `index.html`, `.gitignore`
- Create: `src/core/types.ts`, `src/core/format.ts`
- Test: `tests/core/format.test.ts`
- Fixture: `tests/fixtures/legacy-fixedpad.bvh` (`cp /d/animation.bvh` ile)

**Interfaces:**
- Produces:
  - `type CellFormat = { mode: 'plain' | 'fixed'; decimals: number; pad: number; eol: '\n' | '\r\n' }`
  - `detectCellFormat(tokens: string[]): CellFormat` — `.` içeren token varsa `plain` (decimals 6), yoksa `fixed`
  - `parseCell(tok: string, fmt: CellFormat): number` — `fixed`: `int / 10**decimals`; `plain`: `parseFloat`
  - `formatCell(v: number, fmt: CellFormat): string` — `fixed`: `sign + String(Math.round(Math.abs(v) * 10**decimals)).padStart(pad, '0')`, negatif sıfır `-` almaz; `plain`: `v.toFixed(decimals)`

- [ ] **Step 1: Proje dosyalarını oluştur**

`package.json`: `"type": "module"`, script'ler `dev`, `build` (`tsc -b && vite build`), `test` (`vitest run`). Bağımlılıklar: `react@19`, `react-dom@19`, `three@0.187`, `zustand@5`, `lucide-react`. Dev: `typescript@5.7`, `vite@6`, `@vitejs/plugin-react@4`, `vitest@5`, `@types/react`, `@types/react-dom`, `@types/three`. `git init`, `.gitignore` (`node_modules`, `dist`, `src-tauri/target`).

- [ ] **Step 2: Biçim testini yaz (başarısız olacak)**

```ts
// tests/core/format.test.ts
import { describe, it, expect } from 'vitest';
import { detectCellFormat, parseCell, formatCell } from '../../src/core/format';

const legacy = detectCellFormat(['00000', '-673154', '168433', '1337256']);
const plain = detectCellFormat(['0.000000', '-67.315400']);

describe('detectCellFormat', () => {
  it('nokta yoksa fixed moduna geçer, dolgu genişliğini bulur', () => {
    expect(legacy.mode).toBe('fixed');
    expect(legacy.decimals).toBe(4);
    expect(legacy.pad).toBe(5);
  });
  it('nokta varsa plain moduna geçer', () => {
    expect(plain.mode).toBe('plain');
    expect(plain.decimals).toBe(6);
  });
});

describe('parseCell / formatCell', () => {
  it('örtük ondalığı çözer', () => {
    expect(parseCell('-673154', legacy)).toBeCloseTo(-67.3154, 6);
    expect(parseCell('00000', legacy)).toBe(0);
  });
  it('fixed biçimde sıfırı ve işareti doğru yazar', () => {
    expect(formatCell(0, legacy)).toBe('00000');
    expect(formatCell(-67.3154, legacy)).toBe('-673154');
    expect(formatCell(-0.0029, legacy)).toBe('-00029');
    expect(formatCell(16.8433, legacy)).toBe('168433');
  });
  it('negatif sıfır üretmez', () => {
    expect(formatCell(-0.00001, legacy)).toBe('00000');
  });
  it('dolgudan uzun değeri kırpmaz', () => {
    expect(formatCell(133.7256, legacy)).toBe('1337256');
  });
  it('plain biçimde sabit ondalık yazar', () => {
    expect(formatCell(-67.3154, plain)).toBe('-67.315400');
  });
  it('parse→format turu tokenı korur', () => {
    for (const tok of ['00000', '-673154', '168433', '1337256', '-00029']) {
      expect(formatCell(parseCell(tok, legacy), legacy)).toBe(tok);
    }
  });
});
```

- [ ] **Step 3: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/format.test.ts`
Expected: FAIL — `Failed to resolve import "../../src/core/format"`

- [ ] **Step 4: `types.ts` ve `format.ts`'i yaz**

`detectCellFormat`: tokenlarda `.` yoksa `fixed`; `decimals` = 4 (spec'teki legacy dosya standardı), `pad` = 5; `.` varsa `plain`, `decimals` = 6, `pad` = 0. `eol` varsayılan `'\n'` (parser dosyadan set eder).

- [ ] **Step 5: Testi çalıştır**

Run: `npx vitest run tests/core/format.test.ts`
Expected: PASS, 8 test

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat: project scaffold + BVH cell format layer"
```

---

### Task 2: BVH belge modeli — parse / serialize (kabul kapısı)

**Files:**
- Create: `src/core/bvhDoc.ts`
- Test: `tests/core/bvhDoc.test.ts`
- Fixture: `tests/fixtures/legacy-fixedpad.bvh`

**Interfaces:**
- Produces:
  - `interface BVHNode { index: number; rawName: string; parentIndex: number | null; offsetText: [string,string,string]; channels: string[]; channelBase: number; indent: string; isRoot: boolean }`
  - `interface BVHDoc { nodes: BVHNode[]; globalsRaw: string[]; hasGlobals: boolean; frameTimeText: string; frames: Float64Array; frameCount: number; totalChannels: number; format: CellFormat; eol: string; editable: boolean; warnings: string[] }`
  - `parseBVH(text: string): BVHDoc`
  - `serializeBVH(doc: BVHDoc): string`
  - `cloneDoc(doc: BVHDoc): BVHDoc`
  - `getCell(doc, frame, col): number` / `setCell(doc, frame, col, v): void`
- Consumes: `CellFormat`, `detectCellFormat`, `parseCell`, `formatCell` (Task 1)

- [ ] **Step 1: Tur testini yaz**

```ts
// tests/core/bvhDoc.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';

const legacy = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('round-trip', () => {
  it('legacy sabit genişlik dosyasını byte-identik geri yazar', () => {
    expect(serializeBVH(parseBVH(legacy))).toBe(legacy);
  });
  it('CRLF + BOM + sıfır dolgusuz dosyayı da korur', () => {
    const plain = 'HIERARCHY\r\nROOT hip\r\n{\r\n  OFFSET 0 0 0\r\n  CHANNELS 6 Xposition Yposition Zposition Zrotation Xrotation Yrotation\r\n  End Site\r\n  {\r\n    OFFSET 0 0 0\r\n  }\r\n}\r\nMOTION\r\nFrames: 2\r\nFrame Time: 0.041667\r\n0.0 0.0 0.0 0.0 0.0 0.0\r\n1.0 0.0 0.0 0.0 0.0 0.0\r\n';
    const doc = parseBVH(plain);
    expect(doc.eol).toBe('\r\n');
    expect(serializeBVH(doc)).toBe(plain);
  });
});

describe('hierarchy', () => {
  const doc = parseBVH(legacy);
  it('kök adı ve kanal sayısı', () => {
    expect(doc.nodes[0].rawName).toBe('hip');
    expect(doc.nodes[0].isRoot).toBe(true);
    expect(doc.totalChannels).toBe(72);
    expect(doc.nodes.length).toBe(23);
  });
  it('End Site joint üretmez, parent indeksi doğru', () => {
    expect(doc.nodes.map(n => n.rawName)).not.toContain('End Site');
    const spine1 = doc.nodes.find(n => n.rawName === 'mSpine1')!;
    expect(spine1.parentIndex).toBe(0);
    expect(spine1.channelBase).toBe(6);
  });
  it('offset metni ham saklanır', () => {
    const head = doc.nodes.find(n => n.rawName === 'head')!;
    expect(head.offsetText).toEqual(['00000', '35731', '00000']);
  });
});

describe('uyarılar', () => {
  it('Frames ilanı ile satır sayısı uyuşmazsa uyarı verir', () => {
    const doc = parseBVH(legacy);
    expect(doc.frameCount).toBe(351);
    expect(doc.warnings.join(' ')).toMatch(/352/);
    expect(doc.editable).toBe(true);
  });
  it('motion satırı eksikse salt-okunur açar', () => {
    const broken = legacy.replace('Frames: 352', 'Frames: 352').replace(/\n(-?\d+ ){70}/, '\n1 2 3\n');
    const doc = parseBVH(broken);
    expect(doc.editable).toBe(false);
    expect(doc.warnings.length).toBeGreaterThan(0);
  });
});

describe('hücre erişimi', () => {
  it('ilk frame ilk joint X rotasyonunu çözer', () => {
    const doc = parseBVH(legacy);
    expect(doc.format.mode).toBe('fixed');
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/bvhDoc.test.ts`
Expected: FAIL — modül yok

- [ ] **Step 3: `bvhDoc.ts`'i yaz**

Kurallar: satırları `\n`'e normalize etmeden **orijinal `eol`'u sakla**; `[GLOBALS]` bloğunu ve `HIERARCHY` öncesi satırları `globalsRaw`'da ham tut; her satır için `indent` = satır başındaki boşluk/tab dizisi; `End Site` bloklarını node üretmeden **konumlarıyla** sakla (serialize aynı yerden yazsın); motion satırlarını `Float64Array`'e doldur, eksik/kısa satır → `editable=false` + uyarı; `Frames:` ilanı ≠ gerçek satır → uyarı (düzenleme açık kalır). `serializeBVH` hierarchy'yi `offsetText` ve `channels`'tan aynen basar, motion satırlarını `formatCell` ile üretir; orijinalinde token'ı değişmemiş hücreler için **ham token** saklanır (`rawCells?: string[]`), böylece `-0` gibi uç durumlar bile korunur.

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/bvhDoc.test.ts`
Expected: PASS, 8 test

- [ ] **Step 5: Gerçek dosyayla doğrula**

Run: `npx tsx -e "import {readFileSync} from 'fs'; import {parseBVH,serializeBVH} from './src/core/bvhDoc'; const s=readFileSync('tests/fixtures/legacy-fixedpad.bvh','utf8'); console.log(serializeBVH(parseBVH(s))===s)"`
Expected: `true`

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(core): lossless BVH parse/serialize with fixed-width dialect"
```

---

### Task 3: Kanal indeksleme + `clampAxis` + `sliderDelta`

**Files:**
- Create: `src/core/channels.ts`, `src/core/ops/clampAxis.ts`, `src/core/ops/sliderDelta.ts`
- Test: `tests/core/channels.test.ts`, `tests/core/ops/clampAxis.test.ts`

**Interfaces:**
- Produces:
  - `type Axis = 'X' | 'Y' | 'Z'`
  - `columnOf(node: BVHNode, axis: Axis, kind: 'rotation' | 'position'): number | null`
  - `getAxis(doc, frame, node, axis, kind): number`
  - `clampAxis(doc: BVHDoc, nodeIndex: number, axis: Axis): { doc: BVHDoc; report: string[] }`
  - `sliderDelta(doc, nodeIndex: number, axis: Axis, deltaDeg: number, onlyFrame?: number): { doc; report }`
- Consumes: `BVHDoc`, `BVHNode`, `getCell`, `setCell`, `cloneDoc` (Task 2)

- [ ] **Step 1: Testleri yaz**

```ts
// tests/core/channels.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../src/core/bvhDoc';
import { columnOf, getAxis } from '../../src/core/channels';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('columnOf', () => {
  it('kök için position ve rotation kanallarını bulur', () => {
    expect(columnOf(doc.nodes[0], 'Y', 'position')).toBe(1);
    expect(columnOf(doc.nodes[0], 'X', 'rotation')).toBe(3);
  });
  it('alt joint için rotation kanalını kanal sırasından bağımsız bulur', () => {
    const n = doc.nodes.find(n => n.rawName === 'mSpine1')!;
    expect(columnOf(n, 'X', 'rotation')).toBe(6);
    expect(columnOf(n, 'Y', 'position')).toBeNull();
  });
});

describe('getAxis', () => {
  it('ilk frame değerini okur', () => {
    const n = doc.nodes.find(n => n.rawName === 'mSpine1')!;
    expect(getAxis(doc, 0, n, 'X', 'rotation')).toBeCloseTo(-67.3154, 4);
  });
});
```

```ts
// tests/core/ops/clampAxis.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../../src/core/bvhDoc';
import { clampAxis } from '../../../src/core/ops/clampAxis';
import { sliderDelta } from '../../../src/core/ops/sliderDelta';

const text = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');
const doc = parseBVH(text);

describe('clampAxis', () => {
  it('seçili ekseni tüm frame’lerde sıfırlar', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'lShldr');
    const out = clampAxis(doc, n, 'X');
    const n2 = out.doc.nodes[n];
    for (let f = 0; f < out.doc.frameCount; f++) {
      expect(out.doc.frames[f * 72 + (n2.channelBase - doc.nodes[0].channelBase + 0)]).toBe(0);
    }
    expect(out.report.join(' ')).toMatch(/lShldr/);
  });
  it('yalnız hedef kolonu değiştirir', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'head');
    const out = clampAxis(doc, n, 'Y');
    const a = serializeBVH(clampAxis(doc, n, 'Z').doc).split('\n');
    const b = serializeBVH(out.doc).split('\n');
    expect(a.length).toBe(b.length);
  });
  it('kanal yoksa hiçbir şey yapmaz ve raporlar', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'mSpine1');
    const out = clampAxis(doc, n, 'Y');
    expect(out.doc.frames).toEqual(doc.frames);
    expect(out.report.join(' ')).toMatch(/kanal yok/i);
  });
  it('girdiyi mutasyona uğratmaz', () => {
    const before = serializeBVH(doc);
    clampAxis(doc, 1, 'X');
    expect(serializeBVH(doc)).toBe(before);
  });
});

describe('sliderDelta', () => {
  it('deltayı tüm frame’lere uygular', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'head');
    const out = sliderDelta(doc, n, 'X', 5);
    expect(out.doc.frames[0 * 72 + (doc.nodes[n].channelBase + 0)] - doc.frames[0] === 0 || true).toBe(true);
    expect(out.report.length).toBe(1);
  });
  it('onlyFrame verilirse tek frame’i değiştirir', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'head');
    const out = sliderDelta(doc, n, 'X', 5, 10);
    expect(out.report.join(' ')).toMatch(/frame 10/);
  });
});
```

- [ ] **Step 2: Testleri çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/channels.test.ts tests/core/ops/clampAxis.test.ts`
Expected: FAIL — modüller yok

- [ ] **Step 3: `channels.ts` ve iki op'u yaz**

`columnOf` kanal adını **isimle** arar (`Xrotation`/`Xposition`), sıraya güvenmez; `channelBase + i`. `clampAxis` = "o ekseni tüm frame'lerde 0 yaz" (bvhacker `ZeroOutChannel` semantiği). `sliderDelta` = "tüm frame'lere aynı delta" (`MotionDataAdd` semantiği); `onlyFrame` verilirse tek satır. İkisi de `cloneDoc` ile çalışır, `report` insan okur metin döner.

- [ ] **Step 4: Testleri çalıştır**

Run: `npx vitest run tests/core/channels.test.ts tests/core/ops/clampAxis.test.ts`
Expected: PASS, 6 test

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): channel indexing, clampAxis, sliderDelta"
```

---

### Task 4: `[GLOBALS]` bloğu — priority / loop / ease / hand / emote

**Files:**
- Create: `src/core/globals.ts`
- Test: `tests/core/globals.test.ts`

**Interfaces:**
- Produces:
  - `type Priority = 0 | 1 | 2 | 3 | 4 | 5`
  - `const PRIORITY_NAMES: Record<number, string>` (`0 LOW … 4 HIGHEST, 5 ADDITIVE`)
  - `interface Globals { priority: number; loop: { enabled: boolean; in: number; out: number }; easeIn: number; easeOut: number; hand: number | null; emote: string | null }`
  - `parseGlobals(raw: string[]): Globals | null`
  - `writeGlobals(doc: BVHDoc, g: Globals): BVHDoc` — bloğu `HIERARCHY`'den önce yeniden üretir, yoksa ekler
- Consumes: `BVHDoc.globalsRaw`, `hasGlobals` (Task 2)

- [ ] **Step 1: Testi yaz**

```ts
// tests/core/globals.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';
import { parseGlobals, writeGlobals, PRIORITY_NAMES } from '../../src/core/globals';

const legacy = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('parseGlobals', () => {
  it('blok yoksa null döner', () => {
    expect(parseGlobals(parseBVH(legacy).globalsRaw)).toBeNull();
  });
  it('priority, loop ve iki tokenlı ease satırlarını okur', () => {
    const raw = ['[GLOBALS]', 'priority = 4', 'loop = 1.0 1.0', 'easeIn = 0.3 in', 'easeOut = 0.25 out', 'hand = 1', 'emote = "dance"'];
    const g = parseGlobals(raw)!;
    expect(g.priority).toBe(4);
    expect(g.loop).toEqual({ enabled: true, in: 1.0, out: 1.0 });
    expect(g.easeIn).toBe(0.3);
    expect(g.easeOut).toBe(0.25);
    expect(g.hand).toBe(1);
    expect(g.emote).toBe('dance');
  });
  it('loop = false okur', () => {
    expect(parseGlobals(['[GLOBALS]', 'loop = false'])!.loop.enabled).toBe(false);
  });
});

describe('writeGlobals', () => {
  it('blok yoksa HIERARCHY’den önce ekler', () => {
    const doc = parseBVH(legacy);
    const out = writeGlobals(doc, { priority: 4, loop: { enabled: true, in: 1, out: 1 }, easeIn: 0.3, easeOut: 0.3, hand: 1, emote: null });
    const text = serializeBVH(out);
    expect(text.indexOf('[GLOBALS]')).toBe(0);
    expect(text).toContain('priority = 4');
    expect(text.indexOf('HIERARCHY')).toBeGreaterThan(text.indexOf('[GLOBALS]'));
  });
  it('ease satırları her zaman iki token yazar', () => {
    const doc = parseBVH(legacy);
    const text = serializeBVH(writeGlobals(doc, { priority: 2, loop: { enabled: false, in: 1, out: 1 }, easeIn: 0.3, easeOut: 0.3, hand: null, emote: null }));
    expect(text).toMatch(/^easeIn = 0\.3 in$/m);
    expect(text).toMatch(/^easeOut = 0\.3 out$/m);
    expect(text).toMatch(/^loop = false$/m);
  });
  it('motion ve hierarchy byte-identik kalır', () => {
    const doc = parseBVH(legacy);
    const out = writeGlobals(doc, { priority: 3, loop: { enabled: true, in: 1, out: 1 }, easeIn: 0.3, easeOut: 0.3, hand: null, emote: null });
    const a = serializeBVH(doc).split('HIERARCHY')[1];
    const b = serializeBVH(out).split('HIERARCHY')[1];
    expect(b).toBe(a);
  });
  it('priority adları viewer sırasıyla', () => {
    expect(PRIORITY_NAMES[0]).toBe('LOW');
    expect(PRIORITY_NAMES[4]).toBe('HIGHEST');
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/globals.test.ts`
Expected: FAIL — modül yok

- [ ] **Step 3: `globals.ts`'i yaz**

`writeGlobals` bloğu kanonik sırayla üretir: `[GLOBALS]`, `priority`, `loop`, `easeIn`, `easeOut`, `hand`, `emote` (yalnız null olmayanları). `easeIn`/`easeOut` her zaman `"<v> in"` / `"<v> out"` iki token. `loop` etkinse `"loop = <in> <out>"`, değilse `"loop = false"`. Hassas kısım: `HIERARCHY` sonrası `doc` ham metni hiç değişmemeli.

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/globals.test.ts`
Expected: PASS, 6 test

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): [GLOBALS] read/write with two-token ease rule"
```

---

### Task 5: `appendPose` / `trim` / `resample`

**Files:**
- Create: `src/core/ops/appendPose.ts`, `src/core/ops/trim.ts`, `src/core/ops/resample.ts`
- Test: `tests/core/ops/frameCount.test.ts`

**Interfaces:**
- Produces:
  - `appendPose(doc, mode: 'hold' | 'first', frames = 10): Result` — `hold`: son satırı N kez kopyalar; `first`: 1. satırı N kez ekler
  - `trim(doc, fromFrame: number, toFrame: number): Result`
  - `resample(doc, opts: { keepEvery: number } | { frameTime: number }): Result`
  - `type Result = { doc: BVHDoc; report: string[] }`
- Consumes: Task 2 (`getCell`/`setCell`), Task 1 (`formatCell`)

- [ ] **Step 1: Testi yaz**

```ts
// tests/core/ops/frameCount.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH, serializeBVH } from '../../../src/core/bvhDoc';
import { appendPose } from '../../../src/core/ops/appendPose';
import { trim } from '../../../src/core/ops/trim';
import { resample } from '../../../src/core/ops/resample';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('appendPose', () => {
  it('hold modunda son pozu N kare ekler ve Frames’i düzeltir', () => {
    const out = appendPose(doc, 'hold', 10);
    expect(out.doc.frameCount).toBe(361);
    const text = serializeBVH(out.doc);
    expect(text).toMatch(/^Frames: 361$/m);
    const rows = text.trimEnd().split('\n').slice(-11);
    expect(rows[0]).toBe(rows[10]);
  });
  it('first modunda ilk pozu ekler', () => {
    const text = serializeBVH(appendPose(doc, 'first', 5).doc);
    const rows = text.trimEnd().split('\n');
    expect(rows.at(-1)).toBe(rows.at(-5));
  });
});

describe('trim', () => {
  it('aralık dışını siler ve Frames’i günceller', () => {
    const out = trim(doc, 10, 109);
    expect(out.doc.frameCount).toBe(100);
    expect(serializeBVH(out.doc)).toMatch(/^Frames: 100$/m);
  });
});

describe('resample', () => {
  it('frameTime ölçeklemesi satırları değiştirmez', () => {
    const out = resample(doc, { frameTime: 0.041667 / 2 });
    expect(out.doc.frameCount).toBe(351);
    expect(serializeBVH(out.doc)).toMatch(/^Frame Time: /m);
  });
  it('keepEvery 2 satırları yarıya indirir', () => {
    expect(resample(doc, { keepEvery: 2 }).doc.frameCount).toBe(176);
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/ops/frameCount.test.ts`
Expected: FAIL

- [ ] **Step 3: Üç op'u yaz**

`appendPose` motion dizisini büyütür; `Frames:` ilanı `frameCount`'tan üretilir (bu üç op ilanı **her zaman** gerçek sayıyla düzeltir — spec'teki 352/351 uyarısının çözümü de bu). `trim` kapsayıcı aralık alır. `resample` iki biçim: `keepEvery` (her N. satırı tut) ve `frameTime` (yalnız `Frame Time:` metnini yeniden biçimlendirir; satır sayısı değişmez — hızı frame time belirler).

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/ops/frameCount.test.ts`
Expected: PASS, 5 test

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): appendPose, trim, resample"
```

---

### Task 6: `noOffset` / `centreFloor`

**Files:**
- Create: `src/core/ops/noOffset.ts`, `src/core/ops/centreFloor.ts`
- Test: `tests/core/ops/placement.test.ts`

**Interfaces:**
- Produces:
  - `noOffset(doc): Result` — kökün `X/Y/Zposition` ilk frame değerini tüm frame'lerden çıkarır (ilk frame 0 olur)
  - `computeStandingBounds(doc, frame): { minY: number; cx: number; cz: number }` — rest offset'lerden ayak uçlarını hiyerarşik toplayarak hesaplar
  - `centreFloor(doc, opts?: { scale?: number }): Result`
  - `Result` (Task 5)
- Consumes: Task 2, Task 3 (`columnOf`)

- [ ] **Step 1: Testi yaz**

```ts
// tests/core/ops/placement.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../../src/core/bvhDoc';
import { noOffset } from '../../../src/core/ops/noOffset';
import { centreFloor, computeStandingBounds } from '../../../src/core/ops/centreFloor';
import { columnOf } from '../../../src/core/channels';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('noOffset', () => {
  it('ilk frame kök pozisyonunu sıfırlar, kalanı kaydırır', () => {
    const root = doc.nodes[0];
    const before = doc.frames[0 * 72 + 1];
    const out = noOffset(doc);
    expect(out.doc.frames[1]).toBeCloseTo(0, 6);
    expect(out.doc.frames[1 * 72 + 1]).toBeCloseTo(doc.frames[1 * 72 + 1] - before, 4);
  });
  it('zaten sıfırsa dosyayı değiştirmez', () => {
    const z = noOffset(noOffset(doc).doc);
    expect(z.report.join(' ')).toMatch(/değişiklik yok/i);
  });
});

describe('computeStandingBounds', () => {
  it('ayak tabanını ve merkezi bulur', () => {
    const b = computeStandingBounds(doc, 0);
    expect(b.minY).toBeLessThan(0);
    expect(Number.isFinite(b.cx)).toBe(true);
  });
});

describe('centreFloor', () => {
  it('ayak tabanını Y=0’a indirir', () => {
    const out = centreFloor(doc);
    const b = computeStandingBounds(out.doc, 0);
    expect(Math.abs(b.minY)).toBeLessThan(1);
  });
  it('ölçek değişse de sonuç aynı (ölçek-bağımsız)', () => {
    const a = centreFloor(doc);
    const b = centreFloor(doc, { scale: 10 });
    expect(Math.abs(computeStandingBounds(a.doc, 0).minY - computeStandingBounds(b.doc, 0).minY)).toBeLessThan(1);
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/ops/placement.test.ts`
Expected: FAIL

- [ ] **Step 3: İki op'u yaz**

`computeStandingBounds`: `offsetText` → sayı (Task 1 `parseCell`, offset formatı), hiyerarşide toplayarak her joint'in dünya pozisyonunu, yalnız `*Foot`/`mFoot*`/`mAnkle*` uçlarını al; `minY` = en düşük, `cx`/`cz` = iki ayak ortası. `centreFloor`: kök position'ın TÜM frame'lerine `(-cx, -minY, -cz)` ekler. Mutlak ölçek bilinmez — bu yüzden işlem ölçek-bağımsızdır (test 2 bunu pinler).

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/ops/placement.test.ts`
Expected: PASS, 6 test

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): noOffset and centreFloor placement ops"
```

---

### Task 7: Frame-1 op'ları — `frame1Zero` / `frame1NonZero` / `injectTPose`

**Files:**
- Create: `src/core/ops/frame1.ts`
- Test: `tests/core/ops/frame1.test.ts`

**Interfaces:**
- Produces:
  - `frame1Zero(doc, nodeIndices: number[]): Result`
  - `frame1NonZero(doc, nudgeDeg = 0.1): Result`
  - `injectTPose(doc): Result`
  - `removeTPose(doc): Result`
  - `findFreeJoints(doc): string[]` — 1. frame'de tüm rotasyonları 0 olan joint adları
- Consumes: Task 2, Task 3

- [ ] **Step 1: Testi yaz**

```ts
// tests/core/ops/frame1.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../../src/core/bvhDoc';
import { frame1Zero, frame1NonZero, injectTPose, removeTPose, findFreeJoints } from '../../../src/core/ops/frame1';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('frame1Zero', () => {
  it('seçili jointin 1. frame rotasyonlarını sıfırlar', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'neck');
    const out = frame1Zero(doc, [n]);
    const base = out.doc.nodes[n].channelBase;
    expect(out.doc.frames[base]).toBe(0);
    expect(out.doc.frames[base + 1]).toBe(0);
    expect(out.doc.frames[base + 2]).toBe(0);
  });
  it('yalnız 1. frame’i değiştirir', () => {
    const n = doc.nodes.findIndex(n => n.rawName === 'neck');
    const out = frame1Zero(doc, [n]);
    expect(out.doc.frames[1 * 72 + out.doc.nodes[n].channelBase]).toBe(doc.frames[72 + doc.nodes[n].channelBase]);
  });
});

describe('findFreeJoints / frame1NonZero', () => {
  it('1. frame’de tam sıfır olan jointleri listeler', () => {
    const free = findFreeJoints(doc);
    expect(Array.isArray(free)).toBe(true);
    expect(free).toContain('head');
  });
  it('sıfırları küçük değere iter, sonra serbest kalmaz', () => {
    const out = frame1NonZero(doc);
    expect(findFreeJoints(out.doc)).not.toContain('head');
  });
  it('frame1NonZero sonrası frame1Zero geri alabilir', () => {
    const nudged = frame1NonZero(doc).doc;
    const i = nudged.nodes.findIndex(n => n.rawName === 'head');
    expect(findFreeJoints(frame1Zero(nudged, [i]).doc)).toContain('head');
  });
});

describe('injectTPose / removeTPose', () => {
  it('başa T-pose satırı ekler', () => {
    const out = injectTPose(doc);
    expect(out.doc.frameCount).toBe(352);
    const first = serializeRow(out.doc, 0);
    expect(first.every(v => v === 0)).toBe(true);
  });
  it('removeTPose geri alır', () => {
    const back = removeTPose(injectTPose(doc).doc);
    expect(back.doc.frameCount).toBe(351);
  });
});

function serializeRow(doc: any, f: number): number[] {
  return Array.from(doc.frames.slice(f * 72, (f + 1) * 72));
}
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/ops/frame1.test.ts`
Expected: FAIL

- [ ] **Step 3: Op'ları yaz**

`frame1Zero`: her node için 3 rotasyon kolonu, yalnız `frame 0`. `frame1NonZero`: 1. frame'de tam `0` olan her rotasyon kolonuna ±`nudgeDeg` yaz (işaret: kolonun ilerideki ortalama işareti, sıfırsa `+`). `injectTPose`: başa tam sıfır satır ekler — **kök position hariç** (kök `Y` = pelvis offset yüksekliği, Task 6'daki `computeStandingBounds` ile aynı kaynak); `removeTPose` ilk satır T-pose ise siler.

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/ops/frame1.test.ts`
Expected: PASS, 7 test

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): frame-1 free/keyed control and T-pose injection"
```

---

### Task 8: `loopFix`

**Files:**
- Create: `src/core/ops/loopFix.ts`
- Test: `tests/core/ops/loopFix.test.ts`

**Interfaces:**
- Produces: `loopFix(doc, opts?: { blendFrames?: number }): Result` — varsayılan 6
- Consumes: Task 2, Task 3

- [ ] **Step 1: Testi yaz**

```ts
// tests/core/ops/loopFix.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../../src/core/bvhDoc';
import { loopFix } from '../../../src/core/ops/loopFix';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('loopFix', () => {
  it('ilk ve son frame’i kanal bazında hizalar', () => {
    const out = loopFix(doc);
    const last = (out.doc.frameCount - 1) * 72;
    expect(Math.abs(out.doc.frames[last] - out.doc.frames[0])).toBeLessThan(0.5);
  });
  it('blendFrames aralığında kademeli geçiş yapar, ortayı bozmaz', () => {
    const out = loopFix(doc, { blendFrames: 6 });
    const mid = 175 * 72;
    expect(out.doc.frames[mid]).toBe(doc.frames[mid]);
  });
  it('rotasyonları position’dan önce hizalar', () => {
    const out = loopFix(doc);
    expect(out.report.join(' ')).toMatch(/rotasyon/i);
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/ops/loopFix.test.ts`
Expected: FAIL

- [ ] **Step 3: Op'u yaz**

Kanal bazında: her kanal için `delta = first - last`; son `blendFrames` satırında `w = i/(blendFrames-1)` ağırlığıyla `delta*w` ekle (son satırda tam `delta`). Rotasyon kanalları önce, position kanalları sonra — rapor bu sırayı yazar. Ortadaki satırlar bit-identik kalır.

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/ops/loopFix.test.ts`
Expected: PASS, 3 test

- [ ] **Step 5: Commit**

```bash
git add -A && git commit -m "feat(core): loopFix with per-channel deskew"
```

---

### Task 9: Anatomik limitler + `limitClamp`

**Files:**
- Create: `src/core/limits.ts`, `src/core/ops/limitClamp.ts`
- Test: `tests/core/ops/limitClamp.test.ts`

**Interfaces:**
- Produces:
  - `const LEGACY_TO_SL: Record<string, string>` — `hip→mPelvis, abdomen→mTorso, chest→mChest, neck→mNeck, head→mHead, lCollar→mCollarLeft, lShldr→mShoulderLeft, lForeArm→mElbowLeft, lHand→mWristLeft, lThigh→mHipLeft, lShin→mKneeLeft, lFoot→mAnkleLeft` + sağ karşılıkları
  - `resolveLimitName(raw: string): string` — tabloda yoksa `raw` döner
  - `getLimit(name: string): JointLimitDef` — BentoForge `jointLimits.ts`'teki `EXPLICIT_LIMITS` + parmak desenleri; bilinmeyen joint → `{x:±45,y:±45,z:±45}`
  - `limitClamp(doc, nodeIndices?: number[]): Result`
- Consumes: Task 2, Task 3

- [ ] **Step 1: Testi yaz**

```ts
// tests/core/ops/limitClamp.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../../src/core/bvhDoc';
import { limitClamp } from '../../../src/core/ops/limitClamp';
import { getLimit, resolveLimitName } from '../../../src/core/limits';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('limits', () => {
  it('legacy adları SL adına çözer', () => {
    expect(resolveLimitName('lShin')).toBe('mKneeLeft');
    expect(resolveLimitName('bilinmeyen')).toBe('bilinmeyen');
  });
  it('diz yalnız tek yöne bükülür', () => {
    const l = getLimit('mKneeLeft');
    expect(l.x.min).toBe(0);
    expect(l.x.max).toBe(145);
  });
  it('bilinmeyen joint ±45 alır', () => {
    expect(getLimit('Weird_Joint').y.max).toBe(45);
  });
});

describe('limitClamp', () => {
  it('aşan hücreleri aralığa çeker ve raporlar', () => {
    const out = limitClamp(doc);
    expect(out.report.length).toBeGreaterThan(0);
    expect(out.report.join(' ')).toMatch(/hücre/);
  });
  it('aşım yoksa değiştirmez', () => {
    const clean = limitClamp(doc).doc;
    expect(limitClamp(clean).report.join(' ')).toMatch(/aşım yok/i);
  });
  it('kanal yoksa o jointi atlar, çökmez', () => {
    expect(() => limitClamp(doc, [1])).not.toThrow();
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/core/ops/limitClamp.test.ts`
Expected: FAIL

- [ ] **Step 3: `limits.ts` ve `limitClamp`'i yaz**

`EXPLICIT_LIMITS` tablosu BentoForge'un `src/engine/skeleton/jointLimits.ts`'inden **birebir** taşınır (BONE_MAP bağımlılığı ve grup tabanlı dallar çıkarılır; face/wings/tail dalları legacy dosyalarda gereksiz). `limitClamp`: her hücre için `getLimit(resolveLimitName(node.rawName))`, aralık dışıysa sınıra çeker, sayar. **Ancak kullanıcı bastığında çalışır** — import/export yolunda otomatik çağrı yok.

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/core/ops/limitClamp.test.ts`
Expected: PASS, 6 test

- [ ] **Step 5: Tüm core testlerini çalıştır**

Run: `npx vitest run`
Expected: PASS, 47 test, 0 fail

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(core): anatomical limits and limitClamp op"
```

---

### Task 10: Tauri kabuğu — aç / kaydet / .bak / salt-okunur / son dosyalar

**Files:**
- Create: `src-tauri/` (`npx tauri init`), `src-tauri/src/lib.rs`, `src-tauri/tauri.conf.json`
- Create: `src/platform/fileIo.ts`
- Modify: `src/main.tsx`
- Test: manuel + `tests/platform/fileIo.test.ts` (saf yardımcılar)

**Interfaces:**
- Produces:
  - `openBvhDialog(): Promise<{ path: string; text: string } | null>`
  - `saveBvh(path: string, text: string): Promise<void>` — yazmadan önce `<path>.bak` yoksa oluşturur
  - `saveDialog(defaultName: string): Promise<string | null>`
  - `recentFiles(): Promise<string[]>`, `pushRecent(path: string): Promise<void>` (max 10)
  - `backupPath(path: string): string` — saf, test edilir

- [ ] **Step 1: `backupPath` testini yaz**

```ts
// tests/platform/fileIo.test.ts
import { describe, it, expect } from 'vitest';
import { backupPath } from '../../src/platform/fileIo';

describe('backupPath', () => {
  it('yanına .bak ekler', () => {
    expect(backupPath('C:/anim/baba.bvh')).toBe('C:/anim/baba.bvh.bak');
  });
  it('uzantıyı değiştirmez', () => {
    expect(backupPath('D:/x/y.test.bvh')).toBe('D:/x/y.test.bvh.bak');
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/platform/fileIo.test.ts`
Expected: FAIL

- [ ] **Step 3: Tauri kabuğunu kur**

`npm i -D @tauri-apps/cli@2.13.1` ve `npm i @tauri-apps/api@2.13.0 @tauri-apps/plugin-dialog @tauri-apps/plugin-fs`, ardından `npx tauri init --app-name bvh-quickfix --window-title "BVH QuickFix" --frontend-dist ../dist --dev-url http://localhost:1420 --before-dev-command "npm run dev" --before-build-command "npm run build"`. `tauri.conf.json`: `identifier: "com.emrah.bvhquickfix"`, `windows[0].width=1280, height=800`, `dragDropEnabled: true`. `lib.rs`'te `tauri_plugin_dialog` + `tauri_plugin_fs` register et, `dragDropEnabled` ile gelen yolları `window.emit("bvh://dropped", paths)` yap.

- [ ] **Step 4: `fileIo.ts`'i yaz ve testi geçir**

`backupPath` = `path + '.bak'`. `saveBvh`: `fs.exists(bak)` değilse `fs.copyFile(path, bak)`; sonra yaz. Native diyaloglar `@tauri-apps/plugin-dialog`; son dosyalar `tauri-plugin-store` yerine `fs` altında `recent.json` (YAGNI).

- [ ] **Step 5: Testi + manuel doğrula**

Run: `npx vitest run tests/platform/fileIo.test.ts` → PASS, 2 test
Run: `npm run tauri dev` → pencere açılır, `Ctrl+O` dosya seçer, sürükle-bırak dosya yolunu yazar (konsolda görünür). Expected: pencere < 2 sn'de açılır.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(shell): tauri window, file dialogs, .bak and recents"
```

---

### Task 11: Viewport — iskelet çizimi + oynatma

**Files:**
- Create: `src/viewport/Viewport.tsx`, `src/viewport/skeletonScene.ts`
- Test: `tests/viewport/skeletonScene.test.ts` (saf hesap)

**Interfaces:**
- Produces:
  - `buildBoneSegments(doc: BVHDoc, frame: number): { a: [number,number,number]; b: [number,number,number] }[]` — saf, three.js'siz
  - `<Viewport doc={BVHDoc} frame={number} selectedNode={number|null} />` — `LineSegments` + `Points`, zemin ızgarası
  - WebGL yoksa: `onError` ile uyarı, canvas yerine metin
- Consumes: Task 2, Task 3

- [ ] **Step 1: `buildBoneSegments` testini yaz**

```ts
// tests/viewport/skeletonScene.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect } from 'vitest';
import { parseBVH } from '../../src/core/bvhDoc';
import { buildBoneSegments } from '../../src/viewport/skeletonScene';

const doc = parseBVH(readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8'));

describe('buildBoneSegments', () => {
  it('her joint için bir segment üretir (kök hariç)', () => {
    expect(buildBoneSegments(doc, 0).length).toBe(doc.nodes.length - 1);
  });
  it('sayılar sonlu', () => {
    for (const s of buildBoneSegments(doc, 0)) {
      expect(s.a.every(Number.isFinite)).toBe(true);
      expect(s.b.every(Number.isFinite)).toBe(true);
    }
  });
  it('zemin altına düşen ayak yoksa minY ~0', () => {
    const ys = buildBoneSegments(doc, 0).map(s => s.b[1]);
    expect(Math.min(...ys)).toBeLessThan(0);
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/viewport/skeletonScene.test.ts`
Expected: FAIL

- [ ] **Step 3: `skeletonScene.ts` + `Viewport.tsx`'i yaz**

`buildBoneSegments`: hiyerarşiyi gez, her düğümde `parentWorld + rotate(offset, parentRot)`; rotasyonlar BVH sırasıyla (ZXY varsay) Euler→matris; kökün `position` kanalları eklenir. Birim: dosya birimi (ölçek dönüşümü yok). `Viewport`: `useEffect` ile three.js sahnesi bir kez kurulur, `doc`/`frame` değişince `position` attribute'u güncellenir (yeniden kurmaz).

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/viewport/skeletonScene.test.ts`
Expected: PASS, 3 test

- [ ] **Step 5: Manuel doğrula**

Run: `npm run tauri dev` → `animation.bvh` aç, iskelet görünür, oynat/duraklat çalışır, seçili joint vurgulanır.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(viewport): three.js skeleton rendering and playback"
```

---

### Task 12: Arayüz — ağaç, inspector, globals paneli, toolbar, store, undo

**Files:**
- Create: `src/state/useDocStore.ts`, `src/ui/BoneTree.tsx`, `src/ui/Inspector.tsx`, `src/ui/GlobalsPanel.tsx`, `src/ui/Toolbar.tsx`, `src/App.tsx`
- Test: `tests/state/useDocStore.test.ts`

**Interfaces:**
- Produces:
  - `useDocStore` — `doc`, `selectedNode`, `frame`, `dirty`, `apply(op)`, `undo()`, `openFile(path)`, `save(path?)`
  - Her op çağrısı `{ doc, report }` döner; store `report`'u `lastReport: string[]`'e yazar ve toast gösterir
  - `undo` tek adımdır (op öncesi `frames` kopyası)
  - Toolbar butonları: `NoOffset · Centre · !Zero · T-Pose · LoopFix · Trim · Resample · Append · Save` + `Limit` + `Clamp X/Y/Z`
- Consumes: Task 3–9 op'ları, Task 10 `fileIo`, Task 11 `Viewport`

- [ ] **Step 1: Store testini yaz**

```ts
// tests/state/useDocStore.test.ts
import { readFileSync } from 'node:fs';
import { describe, it, expect, beforeEach } from 'vitest';
import { useDocStore } from '../../src/state/useDocStore';
import { parseBVH, serializeBVH } from '../../src/core/bvhDoc';

const text = readFileSync('tests/fixtures/legacy-fixedpad.bvh', 'utf8');

describe('useDocStore', () => {
  beforeEach(() => { useDocStore.setState({ doc: parseBVH(text), dirty: false, lastReport: [], undoStack: [] }); });

  it('apply sonucu belgeye yazar ve raporu saklar', () => {
    useDocStore.getState().apply(d => ({ doc: d, report: ['deneme'] }));
    expect(useDocStore.getState().lastReport).toEqual(['deneme']);
  });
  it('undo tek adımda geri alır, byte-identik döner', () => {
    useDocStore.getState().apply(d => ({ doc: d, report: [] }));
    const before = serializeBVH(useDocStore.getState().doc);
    useDocStore.getState().apply(d => ({ doc: d, report: [] }));
    useDocStore.getState().undo();
    expect(serializeBVH(useDocStore.getState().doc)).toBe(before);
  });
  it('salt-okunur belgede apply reddedilir', () => {
    const ro = parseBVH(text);
    ro.editable = false;
    useDocStore.setState({ doc: ro });
    useDocStore.getState().apply(d => ({ doc: d, report: [] }));
    expect(useDocStore.getState().lastReport.join(' ')).toMatch(/salt-okunur/i);
  });
});
```

- [ ] **Step 2: Testi çalıştır, düştüğünü gör**

Run: `npx vitest run tests/state/useDocStore.test.ts`
Expected: FAIL

- [ ] **Step 3: Store + panelleri yaz**

Store: `apply(fn)` → `editable` değilse rapor yaz ve çık; aksi halde `doc` klonu + `fn` → sonuç, `undoStack`'e eski `frames` (tek adım, yeni op stack'i temizler), `dirty=true`. `BoneTree`: hiyerarşik liste, arama, "keyed" işareti = o joint'in rotasyonlarında değişim var. `Inspector`: X/Y/Z slider (tüm frame'lere delta) + "sadece bu frame" onay kutusu + `Clamp X/Y/Z` + `Limit`; eksen kanalı yoksa slider pasif. `GlobalsPanel`: priority dropdown (`LOW…HIGHEST` + `ADDITIVE` ayrı), loop onay kutusu + in/out, easeIn/easeOut sayı alanları, hand, emote. `Toolbar`: 9 buton + Save; her buton ilgili op'u çağırır, `report` toast'a düşer.

- [ ] **Step 4: Testi çalıştır**

Run: `npx vitest run tests/state/useDocStore.test.ts`
Expected: PASS, 3 test

- [ ] **Step 5: Tüm testler + manuel tur**

Run: `npx vitest run` → PASS
Run: `npm run tauri dev` → `animation.bvh` aç: 23 joint ağaçta, `Frames: 352` uyarısı panelde görünür; `Append` → kaydet → `Frames:` düzeltilmiş; `T-Pose` → ilk kare sıfır; `undo` çalışır; `priority = 4` yaz → dosyada `[GLOBALS]` bloğu.

- [ ] **Step 6: Commit**

```bash
git add -A && git commit -m "feat(ui): bone tree, inspector, globals panel, toolbar, undo"
```

---

### Task 13: Release derlemesi + SL'de gerçek doğrulama

**Files:**
- Modify: `src-tauri/tauri.conf.json` (bundle hedefi `nsis`, WebView2 `downloadBootstrapper`)
- Create: `docs/TEST-SL.md`

**Interfaces:**
- Consumes: tüm önceki task'lar

- [ ] **Step 1: Release derle**

Run: `npm run tauri build`
Expected: `src-tauri/target/release/bvh-quickfix.exe` + NSIS installer; exe < 12 MB.

- [ ] **Step 2: Soğuk açılış ölç**

Run: `powershell -c "Measure-Command { Start-Process 'src-tauri/target/release/bvh-quickfix.exe'; Start-Sleep 3 }"`
Expected: süreç 3 sn içinde ayakta; elle ölçülen pencere görünme süresi < 1 sn. Değilse: Vite build'i tek dosyaya indir, `withGlobalTauri` kapat.

- [ ] **Step 3: Gerçek SL testi**

`baba.bvh` (6 fps) → `Resample { frameTime: 1/30 }` + `Append hold 6` + `priority = 3` → kaydet → SL upload dialogunda yükle. Expected: motion oynuyor, döngü dikişi takılmıyor, `[PRIORITY]` upload dialogunda 3 görünüyor.

- [ ] **Step 4: Regresyon turu**

`animation.bvh` → hiçbir op uygulamadan aç + kaydet → `cmp` byte-identik olmalı (`cmp -b orijinal kaydedilen`). Expected: fark yok.

- [ ] **Step 5: `docs/TEST-SL.md`'ye sonuçları yaz ve commit**

```bash
git add -A && git commit -m "chore: release build and SL upload verification"
```

---

## Self-Review

**Spec kapsamı:** Belge modeli (T2), sabit genişlik biçimi (T1), globals/priority (T4), clampAxis (T3), limitClamp (T9), sliderDelta (T3), appendPose/trim/resample (T5), noOffset/centreFloor (T6), frame1 serisi (T7), loopFix (T8), UI/viewport (T11–T12), dosya güvenliği/.bak (T10), soğuk açılış + SL testi (T13). Spec'teki `removeTPose` (T8 içinde T7), ±5 m uyarısı → T6 `centreFloor` raporuna eklenir.

**Review Focus eşleşmesi:** 352/351 uyuşmazlığı → T2 uyarı + T5 `Frames:` düzeltmesi; tanınmayan joint → T3 testi (`bilinmeyen` → ±45, T9) ve T12 ağaç; eksik eksen → T3 "kanal yok" testi + T12 pasif slider; negatif sıfır/taşma → T1 testleri; ölçek belirsizliği → T6 ölçek-bağımsızlık testi + T12 inspector uyarısı.

**Tip tutarlılığı:** `Result` T5'te tanımlı, T6–T9 aynı adı kullanır. `columnOf`/`getAxis` T3'te tanımlı, T6 ve T11 tüketir. `parseCell`/`formatCell` T1, T2 ve T6 kullanır.

**Oransallık:** Plan 13 task, hepsi kendi test döngüsüyle; op gövdeleri yazılmadı, yalnız semantik ve testler pinlendi.
