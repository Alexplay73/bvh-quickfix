# BVH QuickFix

Eski Second Life animasyon BVH dosyaları için hızlı düzeltme aracı. bvhacker'ın
yerini alır: tek `.exe`, çift tıkla açılır, dosyayı **olduğu gibi** korur.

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

```bash
npm install
npm test              # 117 test
npm run tauri dev     # geliştirme penceresi
npm run tauri build   # NSIS kurulum + exe
```

Çıktı: `src-tauri/target/release/bvh-quickfix.exe`

## Klavye

`Ctrl+O` aç · `Ctrl+S` kaydet · `Ctrl+Shift+S` farklı kaydet · `Ctrl+Z` geri al ·
`Space` oynat/duraklat

## Belgeler

- Tasarım: `docs/superpowers/specs/2026-12-14-bvh-quickfix-design.md`
- Plan: `docs/superpowers/plans/2026-12-14-bvh-quickfix.md`
