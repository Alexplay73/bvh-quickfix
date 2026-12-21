# BVH QuickFix — Tasarım (v1)

Tarih: 2026-12-14 · Durum: onay bekliyor

## Neden

bvhacker 2020'de ölmüş bir MFC/OpenGL aracı: 22 legacy joint'e gömülü kemik
tablosu, Windows-only, GPL, `SLify()` içinde 2006 offsetleri. Buna rağmen
iş akışında yeri dolu, çünkü **hızlı**: BVH aç, üç buton bas, kaydet.

Kullanıcının kendi dosyaları üzerinde doğrulandı: **eski animasyonlar Bento'ya
çevrilmeden de çalışıyor; Bento farkı yalnızca parmak ve yüz ifadelerinde.**
Bu, aracın şeklini belirleyen tek en önemli gerçek: araç dosyanın iskeletini,
kanal sırasını ve birim ölçeğini **koruyarak** yerinde düzenler, Bento modeline
çevirip geri yazmaz. (BentoForge'un `parseBVH`'ı tam tersini yapar: her şeyi
`m*` adlarına çevirir, `mSpine1..4` ekler, kök kanal sırasını değiştirir.)

İstenen: çok detaya girmeden eski animasyonlardaki hataları düzeltmek ve
eksiklerini eklemek — priority ayarları, eksen clamp'leri, sondaki poz.

## Hedef

Çift tıkla açılan tek `.exe` (Tauri v2 + Rust kabuk + WebView2). Soğuk açılış
< 1 sn. Ham BVH belgesi üzerinde çalışır: iskelet, kanal sırası, sayı biçimi
ve birim ölçeği korunur. Bento adlarına çevirme yok — onun için BentoForge
var. Offline; hesap, lisans, telemetri yok. Lisans: yeni kod, sahibi
kullanıcı; bvhacker davranışı **yeniden yazılır**, kodu kopyalanmaz.

## Hedef olmayan (v1)

Keyframe yazımı, A→B interpolasyon, timeline editörü, parmak/yüz UI'ı, `.anim`
çıktısı, SL upload, Bento dönüşümü, toplu dosya çevirme, mesh/skinning,
marketplace/kredi.

## Anti-hedef

- Çalışan bir legacy dosyayı sessizce farklı isimlerle, farklı kanal sırasıyla
  veya farklı birim ölçeğiyle geri yazmak.
- Bir op'un dosyayı bozması ve geri alınamaması.
- Açılışta tarayıcı/deploy/sunucu istemek.

## Yaklaşım

**Tauri v2 kabuk + saf TypeScript motor (seçildi).** Rust `.exe`, arayüz
React + Vite, viewport three.js. Motor React'e bağımlı değil, Vitest ile test
edilir. BentoForge'dan **taşınan**: `mathCoords.ts`, `jointLimits.ts`, alias
tabloları (`BVH_ALIAS_TO_SL`, `SL_TO_CLASSIC_BVH_NAME`). **Yeni yazılan**: ham
BVH belge modeli ve op'lar.

Elenenler: saf Rust + egui/wgpu (açılış 100 ms ama tüm motor sıfırdan Rust →
4–6 kat iş); Electron (150 MB, 1+ sn açılış, hedefin tersi).

```
~/bvh-quickfix (bu repo)
  src-tauri\        Rust kabuk: pencere, fs, drag&drop, recent files
  src\core\         SAF TS, React yok, testli
    bvhDoc.ts       ham belge modeli: parse / serialize / clone
    globals.ts      [GLOBALS] bloğu oku/yaz
    channels.ts     kanal indeksleme (isim → motion kolonu)
    bones.ts        ad çözümleme + okunabilir gruplama
    ops\            her op: (doc, params) => { doc, report }
  src\ui\           React: BoneTree, Viewport, Inspector, GlobalsPanel, Toolbar
  src\state\        zustand store + tek adım undo
  tests\            Vitest: round-trip + her op için golden
```

### Belge modeli

```ts
interface BVHNode { rawName: string; parent: number | null;
                    offsetText: [string, string, string];   // ham token
                    channels: string[]; channelBase: number; }
interface BVHDoc   { nodes: BVHNode[]; globals: string[]; frameTimeText: string;
                     frames: Float64Array; frameCount: number; totalChannels: number;
                     format: CellFormat; editable: boolean; }
interface CellFormat { pad: number; decimals: number; zeroPad: boolean; eol: string; }
```

**Kabul kapısı: `serialize(parse(x)) === x`.** Kullanıcının dosyaları sıfır
dolgulu sabit genişlikte yazıyor (`00000`, `-673154`, `Frame Time: 0041667`,
tab girinti, LF); bu yüzden offsetler ve biçim ham metin olarak saklanır. Bir
op hücreyi değiştirdiğinde değer dosyanın kendi biçiminde (aynı dolgu,
ondalık, işaret) yazılır; **sadece o hücreler** değişir, kalan byte'lar aynı
kalır — ayrı test edilir.

Ayrıştırılamayan dosya (bozuk motion satırı, eksik token) **salt-okunur**
açılır: uyarı görünür, düzenleme ve kaydetme kapalı.

### SL globals (`[GLOBALS]` bloğu)

Kullanıcının dosyalarında bu blok **yok**; priority/loop/ease'i upload dialogu
soruyor. Araç bloğu yazabilsin diye sözdizimi viewer kaynağından
(`llbvhloader.cpp`) doğrulandı — blok `HIERARCHY`'den **önce** gelir:

```
[GLOBALS]
priority = 4
loop = 1.0 1.0
easeIn = 0.3 in
easeOut = 0.3 out
hand = 1
emote = "dance"
```

Kaynaktan çıkan tuzaklar:

- `easeIn`/`easeOut` **iki token** ister (`sscanf " %*s = %f %127s"`); tek
  değer yazılırsa ayrıştırıcı `E_ST_NO_XLT_EASEIN` ile dosyayı **reddeder**.
  İkinci kelime okunup atılır ama zorunlu.
- `loop = 1.0 1.0` (in/out noktaları) veya `loop = true/false`.
- `priority`: viewer `LOW=0, MEDIUM=1, HIGH=2, HIGHER=3, HIGHEST=4`; üstü
  additive. UI 0–4'ü adlarıyla sunar, additive ayrı ve etiketli.
- Per-joint priority = global + isim tabanlı modifier (`llbvhloader.cpp:1048`);
  BVH'den modifier verilemez — araç bunu vaat etmez.

### Op'lar

`op(doc, params) -> { doc, report }`, hepsi saf. Undo: op öncesi etkilenen
hücre aralığı saklanır, tek adım geri.

| Op | Ne yapar |
|---|---|
| `clampAxis` | **bvhacker'ın Clamp X/Y/Z'si** (`ZeroOutChannel`): seçili joint'in o eksenindeki rotasyonu **tüm frame'lerde** 0 yazar. Kanal, dosyanın `CHANNELS` sırasından **isimle** bulunur — bvhacker kanal-sırası switch'i yapıyordu, isimle indeksleme her sıraya dayanır. |
| `limitClamp` | Anatomik limit: `jointLimits` aralıkları legacy ad → SL adı alias'ıyla okunur, aşımlar aralığa çekilir. **Yalnız kullanıcı bastığında**; import/export'ta otomatik uygulanmaz. Rapor: kaç hücre, hangi joint. Slider da limiti gösterir, aşımda uyarır. |
| `sliderDelta` | Seçili joint'in X/Y/Z'sine delta → **tüm frame'lere** aynı delta (bvhacker `MotionDataAdd` semantiği). "Sadece bu frame" onay kutusu. |
| `appendPose` | Sona kare ekler: son pozu N kare tutar (donma) veya 1. frame pozunu kopyalar. `Frames:` güncellenir. |
| `noOffset` | Kök position'ın ilk frame değerini 0'a çeker (çift offset = çift boy). |
| `centreFloor` | Rest pozundan ayak bbox'ı: X/Z merkez, Y taban. |
| `frame1Zero` | Seçili joint'in 1. frame rotasyonlarını 0'lar → SL o kemiği serbest bırakır (neck varsayılan). |
| `frame1NonZero` | 1. frame'de tam 0 olan rotasyonları küçük bir değere iter. T-Pose'dan **önce** çalışır. |
| `injectTPose` | 1. frame'e referans duruş yazar (yeni satır); `removeTPose` geri alır. |
| `loopFix` | İlk/son N frame'i kanal bazında hizalar (rotasyon, sonra position). Döngülü klipte. |
| `trim` | Aralık dışı satırları siler, `Frames:` güncellenir. |
| `resample` | `frameTime` ölçekleme ve/veya satır seyreltme (6 fps dosyalar için). |

`mirror`, `smooth` (LPFilter), `SLify/ReSizeJoints` (2006 offset yazımı), Bento
adı yeniden yazımı **yok**.

Ek uyarı (viewer kaynağı): kök position ±5 m'ye clamp'leniyor (SL-318,
`llbvhloader.cpp:1454`). `centreFloor` ya da slider sonrası bu sınırı aşan
hücre varsa rapor edilir.

### UI

Tek pencere, üç bölme. Solda joint ağacı (keyed olanlar işaretli, arama);
ortada three.js viewport (`LineSegments` + `Points`, zemin ızgarası,
oynatma/durdurma); sağda seçili joint için X/Y/Z slider + `Clamp X/Y/Z` +
`Limit`, altında globals paneli (priority / loop / easeIn / easeOut / hand /
emote). Üstte buton şeridi:

`NoOffset · Centre · !Zero · T-Pose · LoopFix · Trim · Resample · Append · Save`

Ctrl+S, sürükle-bırak, son açılanlar (10). WebGL yoksa uygulama boş kalmaz:
uyarı gösterilir, ağaç ve paneller çalışmaya devam eder (BentoForge'daki
`fix(viewport)` dersi).

### Birimler

`units.ts` yalnızca tespit edip **raporlar** (kök offset yüksekliğinden cm /
inch / metre tahmini, "Centre & Floor için 1 birim = 1 cm varsayıyorum" gibi).
Otomatik ölçekleme yok; ölçek kullanıcı seçer, dosya başına saklanır.

### Dosya güvenliği

İlk yazımda `<ad>.bvh.bak`; varsayılan Save As; kirli belge kapatılırken onay;
tek adım geri al; `rawName` tek gerçek kaynak (hiçbir op adları kendiliğinden
değiştirmez, çözümlenemeyen ad "bilinmeyen joint" olarak yine düzenlenebilir).

## Doğrulama

1. `serialize(parse(f)) === f`: `D:\animation.bvh` (22 joint / 352 frame /
   24 fps), `baba.bvh` (22 joint / 6 fps), bir Mixamo BVH, bir Bento parmaklı
   BVH.
2. Op sonrası diff testi: değişen byte'lar yalnız hedef kanal hücrelerinde.
3. Her op için golden dosya.
4. SL'de gerçek test: `baba.bvh` → Append + priority → upload → motion oynuyor.
5. Release build soğuk açılış ölçümü; WebView2 bootstrapper'lı kurulum.

## Yapımcıya kalan

Tauri config, tek-instance, pencere hafızası, kısayollar; `loopFix` blend frame
sayısı ve `appendPose` varsayılan N; test fixture'larının saklanması; offline
kurulum için WebView2 evergren/fixed sürüm stratejisi.
