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

## Ölçülen sonuçlar (2026-12-14)

| Ölçüm | Değer |
|---|---|
| Exe boyutu | 3.46 MB |
| NSIS kurulum | 1.29 MB |
| Soğuk açılış (pencere görünene kadar, 3 koşu medyanı) | **74 ms** |
| Test sayısı | 117 (16 dosya), hepsi geçiyor |
| `animation.bvh` tur (op yok → kaydet) | byte-identik |

Görsel doğrulama: T-pose örnek dosyasıyla viewport'ta insan iskeleti doğru
çiziliyor (kollar yatay, bacaklar aşağı), alt satırda 24.0 fps görünüyor.

Henüz yapılmayan: SL viewer'a gerçek upload (kullanıcı yapacak; kontrol
listesi yukarıda).

## Gözden geçirme sonrası düzeltmeler (2026-12-14)

Bağımsız inceleme 4 kritik hata buldu; hepsi düzeltildi ve regresyon testi eklendi:

1. **Geri al yalnız kare tamponunu geri alıyordu** → satır sayısını değiştiren bir op'tan
   sonra Ctrl+Z, `Frames:` ve satır defterini op sonrası hâlde bırakıp kayıtta `NaN`
   hücreler yazıyordu. Artık belgenin tamamı anlık görüntüleniyor.
2. **Ondalık sayısı ilk noktalı token'dan alınıyordu** → ilk karesi `0.0` yazılmış bir
   dosyada dokunulan satırın *dokunulmayan* hücreleri de 1 ondalığa kırpılıyordu.
3. **`pad` örnekteki en kısa token'dan, `parseCell` NaN'ı 0'a yutuyordu** → bozuk satır
   "düzenlenebilir" açılıp sıfıra yazılıyordu.
4. **`injectTPose` kök Y'sini 1. motion kolonuna yazıyordu** → kök position kanalı
   taşımıyorsa değer bir rotasyona düşüyordu.

Ayrıca: `OFFSET` tokenleri motion lehçesiyle çözülüyordu (karma dosyada iskelet
çöküyordu), `centreFloor` ayak bileğini zemine indiriyordu (taban ~20 birim gömülü
kalıyordu), `Frames:` başlığı kayıtta onarılmıyordu, sürükle-bırak Windows'ta hiç
tetiklenmiyordu, `limitClamp` önizlemesiz 2470 hücreyi yazıyordu, kirli belge onaysız
kapanıyordu. Hepsi düzeltildi; test sayısı 117.

## Kurulum (per-user)

`BVH QuickFix_0.1.0_x64-setup.exe` sessiz kuruldu (`/S`), exit 0:

| | |
|---|---|
| Kurulum yeri | `%LOCALAPPDATA%\BVH QuickFix\` (per-user, yönetici gerekmez) |
| exe | `bvh-quickfix.exe` 3.471.360 bayt |
| Kaldırıcı | `uninstall.exe`, Denetim Masası'nda "BVH QuickFix 0.1.0 / emrah" |
| Kısayollar | masaüstü + Başlat menüsü, ikisi de kurulu exe'yi gösteriyor |
| Kurulu exe soğuk açılış | 269 ms (ilk çalıştırma, antivirüs taraması dahil) |

Hedef kısayolun `target\release`'a değil kurulu kopyaya bakması önemli: `cargo clean`
kısayolu öldürmüyor artık.

## Kapatma davranışı (düzeltildi)

Şikâyet: çarpıya basınca pencere kapanmıyordu. İki ayrı hata üst üste binmişti:

1. **`onCloseRequested` pencereyi kendisi kapatıyor** (`destroy()`), ama
   `core:window:allow-destroy` yetkisi `capabilities/default.json`'da yoktu.
   Bu yüzden her kapatma isteği sessizce yutuluyordu — temiz dosyada bile.
   (Tauri v2'de bir close listener'ı varsa pencere artık kendi kendine kapanmaz;
   kapatma işini JS yapar.)
2. Onay için `window.confirm` kullanılmıştı; WebView2 bunu Tauri içinde
   bastırdığı için hep `false` dönüyordu → `preventDefault()` → kilit.

Artık: onay uygulama içi modal, odak **Vazgeç**'te (Enter düzenlemeyi çöpe atmaz),
"Kaydetmeden kapat" açıkça kırmızı. Native diyalog kaldırıldı.

Doğrulanan dört yol (UI Automation ile, kurulu exe üzerinde):

| durum | sonuç |
|---|---|
| temiz dosya + çarpı | pencere kapanır |
| düzenleme var + çarpı | modal çıkar, pencere açık kalır |
| modal → Vazgeç | modal kapanır, düzenleme ve Geri al korunur |
| modal → Kaydetmeden kapat | pencere kapanır |
