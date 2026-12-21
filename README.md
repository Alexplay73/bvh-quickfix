# BVH QuickFix

Eski Second Life animasyon BVH dosyaları için hızlı düzeltme aracı. bvhacker'ın
yerini alır: tek ikili, çift tıkla açılır, dosyayı **olduğu gibi** korur.
Windows ve Linux'ta çalışır (Tauri 2 + Rust + React).

## Kurulum

Paketler [Releases](../../releases) sayfasında:

| Platform | Dosya |
| --- | --- |
| Windows 10/11 (x64) | `BVH QuickFix_<sürüm>_x64-setup.exe` — NSIS, kullanıcı başına kurulum |
| Debian / Ubuntu (x64) | `bvh-quickfix_<sürüm>_amd64.deb` |
| Fedora / RHEL (x64) | `bvh-quickfix-<sürüm>-1.x86_64.rpm` |
| Diğer Linux (x64) | `bvh-quickfix_<sürüm>_amd64.AppImage` — `chmod +x` sonra çalıştır |

Linux'ta WebKitGTK 4.1 gerekir (Ubuntu 22.04+, Debian 12+ ve türevlerinde
kutudan çıkar; `.deb` ve `.rpm` bunu bağımlılık olarak çeker).

## Ne yapar

- Bir BVH açar, iskeleti gösterir, joint ağacından seçim yaptırır.
- Slider ile seçili jointin X/Y/Z rotasyonuna **tüm frame'lere** delta basar
  (bvhacker davranışı); "sadece bu kare" seçeneği var.
- `Clamp X/Y/Z`: ekseni tüm frame'lerde 0 yazar.
- `Limit'e çek`: anatomik aralığa çeker (sadece basıldığında).
- `NoOffset`, `Centre` (ayaklar zemine), `!Zero` / `!Zero all`, `T-Pose`,
  `LoopFix`, `Trim`, `30fps`, `+10 kare`, `+loop`.
- `[GLOBALS]` bloğu: priority, loop, easeIn/easeOut, hand, emote.
- Geri al (tek adım), `.bvh.bak`, son açılanlar, sürükle-bırak.

## Ne yapmaz

Bento'ya çevirmez (onun için BentoForge), keyframe/interpolasyon yazmaz,
`.anim` üretmez, SL'ye yüklemez.

## Dosyayı nasıl korur

`serialize(parse(x)) === x`: hierarchy, kanal sırası, sayı biçimi (sabit
genişlik, örtük ondalık: `-673154` = −67.3154°) ve satır sonu aynen kalır.
Op yalnız dokunduğu hücreleri, dosyanın kendi biçiminde yeniden yazar.

## Geliştirme

Gereken: Node 20+, Rust 1.77+ (stable), Tauri 2 ön koşulları.

```bash
npm install
npm test              # 117 test
npm run tauri dev     # geliştirme penceresi
npm run tauri build   # paket
```

- Windows çıktısı: `src-tauri/target/release/bvh-quickfix.exe`, kurulum
  `src-tauri/target/release/bundle/nsis/BVH QuickFix_<sürüm>_x64-setup.exe`
- Linux çıktısı (`src-tauri/tauri.linux.conf.json` ile): `.deb` + `.AppImage` +
  `.rpm`, `src-tauri/target/release/bundle/` altında

Linux derleme önkoşulları (Ubuntu 22.04):

```bash
sudo apt-get install -y libwebkit2gtk-4.1-dev libayatana-appindicator3-dev \
  librsvg2-dev patchelf libxdo-dev libssl-dev rpm
```

`.github/workflows/build.yml` iki platform için de paket üretir: her push/PR'da
artifact olarak, `v*` etiketinde aynı adda bir GitHub Release'e eklenerek.

## Klavye

`Ctrl+O` aç · `Ctrl+S` kaydet · `Ctrl+Shift+S` farklı kaydet · `Ctrl+Z` geri al ·
`Space` oynat/duraklat

## Belgeler

- Tasarım: `docs/superpowers/specs/2026-12-14-bvh-quickfix-design.md`
- SL'de doğrulama: `docs/TEST-SL.md`

## Lisans

MIT — `LICENSE`. bvhacker'ın kodu kopyalanmadı; davranışı yeniden yazıldı.

---

**English (short):** BVH QuickFix is a small desktop tool that repairs legacy
Second Life BVH animations in place (joint rotation offsets, axis clamp,
T-pose/loop/trim/frame-rate ops, `[GLOBALS]` block) while keeping the file
byte-identical for untouched cells. Windows and Linux bundles ship via GitHub
Releases. MIT licensed.
