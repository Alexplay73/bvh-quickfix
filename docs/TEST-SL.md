# SL'de doğrulama

Araç SL'ye yüklemez; doğrulama viewer'ın kendi BVH import dialoguyla yapılır.

## Kontrol listesi

1. `baba.bvh` aç → `30fps` → `+10 kare` → Globals: priority 3 → Kaydet.
2. SL upload dialogunda dosyayı seç, **Priority** alanının 3 geldiğini doğrula
   (dosyadaki `[GLOBALS]` bloğu dialogu ezer).
3. Motion'ı oynat: hareket var mı, dikiş takılıyor mu, ayaklar zeminde mi.
4. `animation.bvh` için: aç → hiçbir op uygulamadan Kaydet → dosya
   byte-identik kalmalı (`cmp orijinal yeni`).

## Bilinen sınırlar

- `limitClamp` aralıkları Bento iskeletine göre kalibre; legacy dosyada
  2470 hücreyi değiştirebiliyor. Uygulamadan önce ekrandaki raporu oku.
- Kök position SL'de ±5 m'ye kırpılır; araç bunu uyarı olarak gösterir.
