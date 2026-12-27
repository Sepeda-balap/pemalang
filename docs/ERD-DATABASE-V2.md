# ERD Database Gudang dan Omzet — V2

Status: rancangan arsitektur database untuk ditinjau sebelum implementasi  
Branch: \`redesign/warehouse-omzet-v2\`  
Acuan: \`docs/REQUIREMENTS-V2.md\`  
Metode HPP: **moving weighted average / rata-rata tertimbang bergerak**  
Zona waktu operasional: **Asia/Jakarta (WIB)**

---

## 1. Prinsip desain

Database V2 dirancang ulang mengikuti proses bisnis baru. Struktur lama (konsinyasi, payroll, keuangan umum, komisi, dan alokasi ongkir) bukan fondasi desain V2.

1. **Ledger sebagai sumber kebenaran stok.** Semua perubahan kuantitas harus menghasilkan baris immutable pada \`public.inventory_movements\`. Saldo lokasi merupakan hasil penjumlahan ledger, bukan angka yang diedit langsung dari UI.
2. **HPP per produk, bukan per lokasi.** Moving average dihitung pada tingkat produk untuk seluruh stok milik usaha. Transfer antar lokasi tidak mengubah nilai persediaan atau HPP rata-rata.
3. **Satuan dasar sebagai satuan penyimpanan.** Semua ledger menyimpan kuantitas dalam satuan dasar produk. Satuan transaksi dan faktor konversinya disimpan sebagai snapshot.
4. **Pemisahan data operasional dan finansial.** Tabel kuantitas yang dibutuhkan Gudang berada di schema \`public\`; harga beli, harga jual, diskon, omzet, HPP, nilai persediaan, dan event biaya berada di schema \`private\`.
5. **Posting melalui fungsi database.** Penerimaan, transfer, retur, penjualan, pembatalan, dan koreksi dilakukan melalui RPC / fungsi transaksi yang memvalidasi role, status, saldo, dan concurrency secara atomik.
6. **Transaksi posted tidak dihapus.** Koreksi dilakukan dengan reversal dan transaksi pengganti yang tertaut serta diaudit.
7. **Semua waktu disimpan sebagai \`timestamptz\` UTC.** Tanggal operasional dan penguncian User Gudang ditentukan dengan zona \`Asia/Jakarta\`.
8. **Tidak ada akun login Sales atau Driver.** Mereka adalah master data operasional, bukan pengguna aplikasi.

## 2. Batas schema dan akses

| Schema | Isi | Akses |
|---|---|---|
| \`auth\` | Akun autentikasi Supabase | Dikelola Supabase Auth |
| \`public\` | Profil, master nonfinansial, lokasi, dokumen operasional, ledger kuantitas | RLS Admin dan Gudang sesuai kebutuhan |
| \`private\` | Harga, data penjualan/omzet, HPP, nilai persediaan, ledger biaya, audit sensitif | Admin dan fungsi database terotorisasi; tidak diberikan akses langsung kepada role Gudang |

**Penting:** RLS hanya membatasi baris, bukan kolom. Karena itu harga dan nilai finansial tidak boleh diletakkan pada tabel publik yang dapat dibaca Gudang. Akses UI Admin menggunakan server/RPC yang memeriksa role. Jangan memberikan hak \`USAGE\` atau \`SELECT\` schema private kepada role database client Gudang.

## 3. ERD konseptual

Diagram berikut menunjukkan entitas utama dan relasi FK. Detail finansial dipisahkan ke schema \`private\` dan ditampilkan dengan awalan \`private.\`.

\`\`\`mermaid
erDiagram
    AUTH_USERS ||--|| PROFILES : "memiliki"
    PROFILES ||--o{ GOODS_RECEIPTS : "mencatat"
    PROFILES ||--o{ STOCK_TRANSFERS : "mencatat"
    PROFILES ||--o{ STOCK_RETURNS : "mencatat"
    PROFILES ||--o{ SALES : "mencatat"
    PROFILES ||--o{ AUDIT_LOGS : "melakukan"

    PRODUCT_CATEGORIES ||--o{ PRODUCTS : "mengelompokkan"
    UNITS ||--o{ PRODUCTS : "satuan dasar"
    PRODUCTS ||--o{ PRODUCT_UNIT_CONVERSIONS : "memiliki"
    UNITS ||--o{ PRODUCT_UNIT_CONVERSIONS : "satuan kemasan"
    PRODUCTS ||--o{ PRODUCT_SALE_PRICES : "harga jual"
    UNITS ||--o{ PRODUCT_SALE_PRICES : "harga per satuan"

    VEHICLES ||--o{ VEHICLE_DRIVER_ASSIGNMENTS : "riwayat driver"
    DRIVERS ||--o{ VEHICLE_DRIVER_ASSIGNMENTS : "ditugaskan"
    VEHICLES ||--o| STOCK_LOCATIONS : "lokasi stok"
    SALESPEOPLE ||--o| STOCK_LOCATIONS : "lokasi stok"
    STOCK_TRANSFERS ||--o| STOCK_LOCATIONS : "lokasi transit"

    SUPPLIERS ||--o{ GOODS_RECEIPTS : "pemasok"
    STOCK_LOCATIONS ||--o{ GOODS_RECEIPTS : "lokasi penerimaan"
    GOODS_RECEIPTS ||--|{ GOODS_RECEIPT_ITEMS : "memuat"
    PRODUCTS ||--o{ GOODS_RECEIPT_ITEMS : "diterima"
    UNITS ||--o{ GOODS_RECEIPT_ITEMS : "satuan transaksi"
    GOODS_RECEIPT_ITEMS ||--o| PRIVATE_RECEIPT_ITEM_COSTS : "biaya dan harga"

    STOCK_LOCATIONS ||--o{ STOCK_TRANSFERS : "asal"
    STOCK_LOCATIONS ||--o{ STOCK_TRANSFERS : "tujuan"
    STOCK_TRANSFERS ||--|{ STOCK_TRANSFER_ITEMS : "memuat"
    PRODUCTS ||--o{ STOCK_TRANSFER_ITEMS : "dipindahkan"
    UNITS ||--o{ STOCK_TRANSFER_ITEMS : "satuan transaksi"

    STOCK_LOCATIONS ||--o{ STOCK_RETURNS : "sumber retur"
    STOCK_RETURNS ||--|{ STOCK_RETURN_ITEMS : "memuat"
    PRODUCTS ||--o{ STOCK_RETURN_ITEMS : "diretur"
    UNITS ||--o{ STOCK_RETURN_ITEMS : "satuan transaksi"

    SALESPEOPLE ||--o{ PRIVATE_SALES : "mendapat omzet"
    PRIVATE_SALES ||--|{ PRIVATE_SALE_ITEMS : "memuat"
    PRODUCTS ||--o{ PRIVATE_SALE_ITEMS : "terjual"
    STOCK_LOCATIONS ||--o{ PRIVATE_SALE_ITEMS : "sumber stok"
    UNITS ||--o{ PRIVATE_SALE_ITEMS : "satuan transaksi"

    PRODUCTS ||--o{ INVENTORY_MOVEMENTS : "ledger kuantitas"
    STOCK_LOCATIONS ||--o{ INVENTORY_MOVEMENTS : "lokasi ledger"
    PRODUCTS ||--|| PRIVATE_INVENTORY_COST_BALANCES : "saldo biaya"
    PRODUCTS ||--o{ PRIVATE_INVENTORY_COST_MOVEMENTS : "ledger biaya"

    INVENTORY_MOVEMENTS }o--|| PROFILES : "dicatat oleh"
    AUDIT_LOGS }o--o| PROFILES : "aktor"
\`\`\`

Catatan: diagram merangkum relasi. Nama tabel finansial pada implementasi akan menggunakan nama tabel sebenarnya di schema \`private\`, bukan nama placeholder \`PRIVATE_...\` pada diagram.

## 4. Kamus tabel dan kolom

### A. Identitas dan akses

#### \`public.profiles\`
Satu profil untuk setiap akun Supabase Auth.

| Kolom | Tipe | Aturan |
|---|---|---|
| \`id\` | uuid | PK, FK ke \`auth.users.id\`, cascade hanya saat akun Auth benar-benar dihapus melalui prosedur admin |
| \`display_name\` | text | wajib |
| \`role\` | text/enum | \`admin\` atau \`warehouse\`; tidak dapat diubah sendiri oleh pemilik profil |
| \`is_active\` | boolean | default true |
| \`created_at\` | timestamptz | default now() |
| \`updated_at\` | timestamptz | diperbarui trigger |

Aturan: tidak ada kolom password. Password dikelola Supabase Auth. Admin mengelola akun melalui server action yang memakai Supabase Auth Admin API dan memvalidasi role Admin.

### B. Master produk, kategori, dan satuan

#### \`public.product_categories\`
- \`id\` uuid PK
- \`name\` text NOT NULL UNIQUE
- \`description\` text NULL
- \`is_active\` boolean NOT NULL DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz

#### \`public.units\`
- \`id\` uuid PK
- \`code\` text NOT NULL UNIQUE (contoh: \`pcs\`, \`dus\`, \`pack\`)
- \`name\` text NOT NULL
- \`is_active\` boolean NOT NULL DEFAULT true

Satuan bersifat reusable. Faktor konversi selalu didefinisikan per produk, bukan global, karena satu dus produk A dapat berbeda isi dari satu dus produk B.

#### \`public.products\`
- \`id\` uuid PK
- \`sku\` text NOT NULL UNIQUE
- \`name\` text NOT NULL
- \`category_id\` uuid FK → \`product_categories.id\`
- \`base_unit_id\` uuid FK → \`units.id\`
- \`description\` text NULL
- \`is_active\` boolean NOT NULL DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz

Tidak ada kolom harga beli, harga jual, HPP, atau nilai persediaan pada tabel ini.

#### \`public.product_unit_conversions\`
Konversi satuan transaksi ke satuan dasar produk.

- \`id\` uuid PK
- \`product_id\` uuid FK → \`products.id\`
- \`unit_id\` uuid FK → \`units.id\`
- \`factor_to_base\` numeric(20,6) NOT NULL CHECK > 0
- \`is_active\` boolean NOT NULL DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz
- UNIQUE (\`product_id\`, \`unit_id\`)

Satuan dasar memiliki faktor 1 (baris eksplisit atau diperlakukan sebagai konversi implisit oleh fungsi database; implementasi harus memilih satu pola dan konsisten). Setiap baris transaksi menyimpan faktor snapshot agar perubahan konversi master tidak mengubah histori.

#### \`private.product_sale_prices\`
Harga jual default per produk dan satuan transaksi.

- \`id\` uuid PK
- \`product_id\` uuid FK → \`public.products.id\`
- \`unit_id\` uuid FK → \`public.units.id\`
- \`price\` numeric(20,2) NOT NULL CHECK >= 0
- \`valid_from\` timestamptz NOT NULL
- \`valid_until\` timestamptz NULL
- \`set_by\` uuid FK → \`public.profiles.id\`
- \`created_at\` timestamptz
- UNIQUE/partial index untuk satu harga aktif per kombinasi produk+satuan

Riwayat harga tidak ditimpa. Harga transaksi penjualan disimpan sebagai snapshot di detail penjualan.

### C. Master kendaraan, driver, dan sales

#### \`public.vehicles\`
- \`id\` uuid PK
- \`vehicle_code\` text UNIQUE NOT NULL
- \`name\` text NOT NULL
- \`license_plate\` text UNIQUE NOT NULL
- \`is_active\` boolean DEFAULT true
- \`notes\` text NULL
- \`created_at\`, \`updated_at\` timestamptz

#### \`public.drivers\`
- \`id\` uuid PK
- \`driver_code\` text UNIQUE NULL
- \`full_name\` text NOT NULL
- \`phone\` text NULL
- \`is_active\` boolean DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz

#### \`public.salespeople\`
- \`id\` uuid PK
- \`salesperson_code\` text UNIQUE NULL
- \`full_name\` text NOT NULL
- \`phone\` text NULL
- \`is_active\` boolean DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz

Driver dan sales adalah master operasional, bukan akun login.

#### \`public.vehicle_driver_assignments\`
Riwayat siapa yang mengemudikan kendaraan.

- \`id\` uuid PK
- \`vehicle_id\` uuid FK → \`vehicles.id\`
- \`driver_id\` uuid FK → \`drivers.id\`
- \`assigned_from\` timestamptz NOT NULL
- \`assigned_until\` timestamptz NULL
- \`assigned_by\` uuid FK → \`profiles.id\`
- \`reason\` text NULL
- \`created_at\` timestamptz

Constraint: satu assignment aktif per kendaraan. Kebijakan apakah satu driver boleh mengemudikan lebih dari satu kendaraan pada rentang waktu sama harus ditegakkan dengan exclusion constraint/validasi RPC. Pergantian driver tidak membuat movement stok.

### D. Lokasi stok

#### \`public.stock_locations\`
Lokasi adalah pemilik/titik tanggung jawab stok.

- \`id\` uuid PK
- \`location_type\` text/enum: \`central_warehouse\`, \`vehicle\`, \`salesperson\`, \`in_transit\`
- \`name\` text NOT NULL
- \`vehicle_id\` uuid NULL FK → \`vehicles.id\`
- \`salesperson_id\` uuid NULL FK → \`salespeople.id\`
- \`transfer_id\` uuid NULL FK → \`stock_transfers.id\` (untuk lokasi transit per transfer)
- \`is_active\` boolean DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz

Constraint penting:
- Tepat satu lokasi \`central_warehouse\` aktif untuk usaha ini.
- \`vehicle\` wajib memiliki \`vehicle_id\`, dan tidak boleh memiliki \`salesperson_id\` atau \`transfer_id\`.
- \`salesperson\` wajib memiliki \`salesperson_id\`, dan tidak boleh memiliki \`vehicle_id\` atau \`transfer_id\`.
- \`in_transit\` wajib memiliki \`transfer_id\`, dan tidak boleh memiliki vehicle/salesperson.
- Unique partial index pada \`vehicle_id\`, \`salesperson_id\`, dan \`transfer_id\` sesuai jenis lokasi.
- Driver tidak memiliki lokasi stok. Stok muatan melekat pada kendaraan.

Satu lokasi gudang pusat dibuat saat bootstrap. Lokasi kendaraan/sales dibuat otomatis ketika master terkait dibuat atau melalui fungsi admin.

### E. Penerimaan barang

#### \`public.suppliers\` (opsional tetapi direkomendasikan)
- \`id\` uuid PK
- \`supplier_code\` text UNIQUE NULL
- \`name\` text NOT NULL
- \`phone\`, \`address\` text NULL
- \`is_active\` boolean DEFAULT true
- \`created_at\`, \`updated_at\` timestamptz

Supplier hanya referensi pemasok, bukan modul utang/piutang atau pembayaran.

#### \`public.goods_receipts\`
- \`id\` uuid PK
- \`receipt_no\` text UNIQUE NOT NULL
- \`supplier_id\` uuid NULL FK → \`suppliers.id\`
- \`destination_location_id\` uuid FK → \`stock_locations.id\` (harus central warehouse)
- \`receipt_date\` date NOT NULL
- \`status\` text/enum: \`draft\`, \`pending_pricing\`, \`posted\`, \`cancelled\`
- \`notes\` text NULL
- \`recorded_by\` uuid FK → \`profiles.id\`
- \`posted_by\` uuid NULL FK → \`profiles.id\`
- \`posted_at\` timestamptz NULL
- \`created_at\`, \`updated_at\` timestamptz

Alur: Gudang mengisi barang dan jumlah. Admin mengisi harga beli serta harga jual default. Posting hanya dapat dilakukan setelah data harga yang diwajibkan lengkap.

#### \`public.goods_receipt_items\`
- \`id\` uuid PK
- \`receipt_id\` uuid FK → \`goods_receipts.id\`
- \`product_id\` uuid FK → \`products.id\`
- \`unit_id\` uuid FK → \`units.id\`
- \`quantity\` numeric(20,6) NOT NULL CHECK > 0
- \`conversion_factor_snapshot\` numeric(20,6) NOT NULL CHECK > 0
- \`base_quantity\` numeric(20,6) NOT NULL CHECK > 0
- \`condition\` text/enum default \`good\`
- \`notes\` text NULL
- \`created_at\` timestamptz

\`base_quantity = quantity × conversion_factor_snapshot\`. Gudang dapat membaca kuantitas, tetapi tidak harga.

#### \`private.goods_receipt_item_costs\`
- \`receipt_item_id\` uuid PK/FK → \`public.goods_receipt_items.id\`
- \`purchase_unit_price\` numeric(20,2) NOT NULL CHECK >= 0
- \`purchase_base_unit_cost\` numeric(20,6) NOT NULL CHECK >= 0
- \`line_purchase_cost\` numeric(20,2) NOT NULL CHECK >= 0
- \`default_sale_price\` numeric(20,2) NULL CHECK >= 0
- \`priced_by\` uuid FK → \`public.profiles.id\`
- \`priced_at\` timestamptz NOT NULL

Biaya beli disimpan per satuan transaksi dan biaya per satuan dasar. Ongkos kirim tidak memiliki kolom dan tidak masuk HPP V2.

### F. Transfer / barang keluar / muat kendaraan

#### \`public.stock_transfers\`
Satu model untuk pengeluaran gudang ke kendaraan, pengeluaran gudang langsung ke sales, dan transfer kendaraan ke kendaraan.

- \`id\` uuid PK
- \`transfer_no\` text UNIQUE NOT NULL
- \`transfer_type\` text/enum: \`warehouse_to_vehicle\`, \`warehouse_to_salesperson\`, \`vehicle_to_vehicle\`
- \`source_location_id\` uuid FK → \`stock_locations.id\`
- \`destination_location_id\` uuid FK → \`stock_locations.id\`
- \`transit_location_id\` uuid NULL UNIQUE FK → \`stock_locations.id\`
- \`transfer_date\` date NOT NULL
- \`status\` text/enum: \`draft\`, \`dispatched\`, \`received\`, \`cancelled\`
- \`driver_id_snapshot\` uuid NULL FK → \`drivers.id\` (driver saat muat, untuk catatan; bukan pemilik stok)
- \`notes\` text NULL
- \`recorded_by\` uuid FK → \`profiles.id\`
- \`dispatched_by\`, \`received_by\` uuid NULL FK → \`profiles.id\`
- \`dispatched_at\`, \`received_at\` timestamptz NULL
- \`created_at\`, \`updated_at\` timestamptz

Untuk transfer ke kendaraan, simpan driver aktif saat pengiriman sebagai snapshot. Saat transfer kendaraan ke kendaraan, sumber dan tujuan harus berbeda. Untuk pengambilan langsung sales, tujuan harus lokasi sales.

#### \`public.stock_transfer_items\`
- \`id\` uuid PK
- \`transfer_id\` uuid FK → \`stock_transfers.id\`
- \`product_id\` uuid FK → \`products.id\`
- \`unit_id\` uuid FK → \`units.id\`
- \`quantity\` numeric(20,6) CHECK > 0
- \`conversion_factor_snapshot\` numeric(20,6) CHECK > 0
- \`base_quantity\` numeric(20,6) CHECK > 0
- \`created_at\` timestamptz

Alur stok yang direkomendasikan:
1. Draft belum memengaruhi saldo.
2. Dispatch memindahkan saldo dari lokasi sumber ke lokasi transit.
3. Receive memindahkan saldo dari transit ke lokasi tujuan.
4. Pembatalan setelah dispatch dilakukan melalui reversal, bukan menghapus movement.

Untuk pengeluaran gudang yang langsung diterima kendaraan/sales pada satu proses, RPC dapat menjalankan dispatch dan receive dalam satu transaksi atomik.

### G. Retur dan barang rusak/reject

#### \`public.stock_returns\`
- \`id\` uuid PK
- \`return_no\` text UNIQUE NOT NULL
- \`source_location_id\` uuid FK → \`stock_locations.id\` (vehicle atau salesperson)
- \`destination_location_id\` uuid FK → \`stock_locations.id\` (central warehouse)
- \`return_date\` date NOT NULL
- \`status\` text/enum: \`draft\`, \`posted\`, \`cancelled\`
- \`notes\` text NULL
- \`recorded_by\` uuid FK → \`profiles.id\`
- \`posted_by\` uuid NULL FK → \`profiles.id\`
- \`posted_at\` timestamptz NULL
- \`created_at\`, \`updated_at\` timestamptz

#### \`public.stock_return_items\`
- \`id\` uuid PK
- \`return_id\` uuid FK → \`stock_returns.id\`
- \`product_id\` uuid FK → \`products.id\`
- \`unit_id\` uuid FK → \`units.id\`
- \`quantity\` numeric(20,6) CHECK > 0
- \`conversion_factor_snapshot\` numeric(20,6) CHECK > 0
- \`base_quantity\` numeric(20,6) CHECK > 0
- \`condition\` text/enum: \`good\`, \`damaged\`, \`reject\`, \`expired\`
- \`notes\` text NULL
- \`created_at\` timestamptz

Saat posting, saldo sumber berkurang dan saldo gudang bertambah pada kondisi item yang diterima. Retur tidak menghasilkan omzet. Kondisi non-good tidak boleh tersedia untuk penjualan.

### H. Penjualan dan omzet — schema private

#### \`private.sales\`
- \`id\` uuid PK
- \`sale_no\` text UNIQUE NOT NULL
- \`sale_date\` date NOT NULL
- \`salesperson_id\` uuid FK → \`public.salespeople.id\`
- \`status\` text/enum: \`draft\`, \`posted\`, \`cancelled\`
- \`notes\` text NULL
- \`recorded_by\` uuid FK → \`public.profiles.id\`
- \`posted_by\` uuid NULL FK → \`public.profiles.id\`
- \`posted_at\` timestamptz NULL
- \`created_at\`, \`updated_at\` timestamptz

#### \`private.sale_items\`
- \`id\` uuid PK
- \`sale_id\` uuid FK → \`private.sales.id\`
- \`product_id\` uuid FK → \`public.products.id\`
- \`source_location_id\` uuid FK → \`public.stock_locations.id\` (wajib vehicle atau salesperson)
- \`unit_id\` uuid FK → \`public.units.id\`
- \`quantity\` numeric(20,6) CHECK > 0
- \`conversion_factor_snapshot\` numeric(20,6) CHECK > 0
- \`base_quantity\` numeric(20,6) CHECK > 0
- \`sale_unit_price_snapshot\` numeric(20,2) CHECK >= 0
- \`gross_amount\` numeric(20,2) CHECK >= 0
- \`discount_amount\` numeric(20,2) DEFAULT 0 CHECK >= 0
- \`net_amount\` numeric(20,2) CHECK >= 0
- \`average_cost_snapshot\` numeric(20,6) CHECK >= 0
- \`cogs_amount\` numeric(20,2) CHECK >= 0
- \`created_at\` timestamptz

Constraint: \`gross_amount = round(quantity × sale_unit_price_snapshot, 2)\`; \`net_amount = gross_amount - discount_amount\`; diskon tidak boleh melebihi gross. HPP dihitung dari \`base_quantity × average_cost_snapshot\` dengan aturan pembulatan konsisten. Harga jual dapat berbeda dari default, tetapi perubahan snapshot hanya melalui Admin.

Penjualan mengurangi sumber lokasi yang dipilih tepat satu kali. Salesperson pada header adalah penerima atribusi omzet; source location pada item menentukan stok yang dikurangi. Tidak ada tabel komisi/fee.

### I. Ledger stok dan saldo

#### \`public.inventory_movements\`
Ledger kuantitas immutable. Satu event transfer menghasilkan baris keluar dan masuk (atau pasangan source→transit dan transit→destination).

- \`id\` uuid PK
- \`product_id\` uuid FK → \`products.id\`
- \`stock_location_id\` uuid FK → \`stock_locations.id\`
- \`quantity_delta_base\` numeric(20,6) NOT NULL CHECK <> 0
- \`stock_condition\` text/enum: \`good\`, \`damaged\`, \`reject\`, \`expired\`
- \`movement_type\` text/enum: \`receipt\`, \`transfer_out\`, \`transfer_in\`, \`sale\`, \`return_out\`, \`return_in\`, \`adjustment_in\`, \`adjustment_out\`, \`writeoff\`, \`reversal\`
- \`reference_type\` text NOT NULL
- \`reference_id\` uuid NOT NULL
- \`reference_line_id\` uuid NULL
- \`occurred_at\` timestamptz NOT NULL
- \`recorded_by\` uuid FK → \`profiles.id\`
- \`reversal_of_id\` uuid NULL FK → \`inventory_movements.id\`
- \`notes\` text NULL
- \`created_at\` timestamptz

Index minimum:
- (\`product_id\`, \`stock_location_id\`, \`stock_condition\`, \`occurred_at\`)
- (\`reference_type\`, \`reference_id\`)
- (\`recorded_by\`, \`created_at\`)

Saldo dihitung dari \`SUM(quantity_delta_base)\` per produk, lokasi, dan kondisi. Buat view seperti \`public.v_stock_balances\` dan \`public.v_stock_by_location\`. View untuk role Gudang hanya mengembalikan produk, lokasi, kondisi, dan kuantitas—tanpa join ke schema private.

### J. HPP rata-rata tertimbang bergerak — schema private

#### \`private.inventory_cost_balances\`
Satu baris saldo biaya per produk, dikunci saat fungsi posting memproses produk tersebut. HPP rata-rata hanya memakai stok kondisi good/layak jual. Stok damaged/reject/expired tetap dicatat sebagai persediaan non-layak jual pada kelompok nilai terpisah dan tidak masuk penyebut HPP penjualan.

- \`product_id\` uuid PK/FK → \`public.products.id\`
- \`sellable_quantity_base\` numeric(20,6) NOT NULL DEFAULT 0
- \`sellable_inventory_value\` numeric(20,2) NOT NULL DEFAULT 0
- \`average_unit_cost\` numeric(20,6) NOT NULL DEFAULT 0
- \`non_sellable_quantity_base\` numeric(20,6) NOT NULL DEFAULT 0
- \`non_sellable_inventory_value\` numeric(20,2) NOT NULL DEFAULT 0
- \`version\` bigint NOT NULL DEFAULT 0
- \`updated_at\` timestamptz NOT NULL

Rumus penerimaan kondisi good:
- \`new_sellable_qty = old_sellable_qty + receipt_good_base_qty\`
- \`new_sellable_value = old_sellable_value + (receipt_good_base_qty × purchase_base_unit_cost)\`
- \`new_average = new_sellable_value / new_sellable_qty\` jika new_sellable_qty > 0

Penerimaan kondisi damaged/reject/expired menambah kuantitas dan nilai kelompok non-sellable sesuai harga beli, tetapi tidak mengubah average_unit_cost.

Rumus penjualan (hanya dari kondisi good):
- \`cogs = sale_base_qty × current_average_unit_cost\`
- \`new_sellable_qty = old_sellable_qty - sale_base_qty\`
- \`new_sellable_value = old_sellable_value - cogs\`
- \`average_unit_cost\` tetap sama setelah penjualan, kecuali stok layak jual menjadi nol (saldo nilai dan rata-rata dinormalisasi menjadi nol).

Transfer antar lokasi dan retur antar lokasi tidak mengubah saldo biaya global. Perubahan kondisi good→damaged/reject memindahkan kuantitas dan nilai tercatat dari kelompok sellable ke non-sellable pada biaya rata-rata saat reklasifikasi; kondisi damaged/reject→good memindahkan nilai tercatat sebaliknya dan menghitung ulang rata-rata sellable. Write-off mengurangi kuantitas dan nilai kelompok yang dihapuskan dengan nilai tercatatnya. Perubahan kondisi dan write-off wajib memiliki movement kuantitas, cost movement, alasan, dan audit yang saling tertaut.

Saldo biaya harus direkonsiliasi dengan kuantitas dan nilai persediaan di semua lokasi, termasuk transit, dipisahkan menurut kondisi sellable/non-sellable.

#### \`private.inventory_cost_movements\`
Ledger biaya immutable untuk audit HPP dan nilai persediaan.

- \`id\` uuid PK
- \`product_id\` uuid FK → \`public.products.id\`
- \`cost_pool\` text/enum: \`sellable\`, \`non_sellable\`\n- \`movement_type\` text/enum: \`receipt\`, \`sale_cogs\`, \`condition_reclassification\`, \`writeoff\`, \`opening_balance\`, \`reversal\`, \`adjustment\`
- \`reference_type\` text NOT NULL
- \`reference_id\` uuid NOT NULL
- \`reference_line_id\` uuid NULL
- \`quantity_delta_base\` numeric(20,6) NOT NULL
- \`value_delta\` numeric(20,2) NOT NULL
- \`average_cost_before\` numeric(20,6) NOT NULL
- \`average_cost_after\` numeric(20,6) NOT NULL
- \`quantity_after\` numeric(20,6) NOT NULL
- \`value_after\` numeric(20,2) NOT NULL
- \`created_by\` uuid FK → \`public.profiles.id\`
- \`created_at\` timestamptz NOT NULL

Penerimaan menambah quantity dan value. Penjualan mengurangi quantity dan value sebesar HPP. Transfer tidak membuat cost movement. Semua operasi mengunci \`inventory_cost_balances\` produk terkait (\`SELECT ... FOR UPDATE\`) agar dua posting bersamaan tidak memakai rata-rata usang.

**Catatan nilai awal:** bila stok awal dimasukkan, Admin wajib mengisi jumlah dan nilai/HPP awal per produk. Nilai awal menjadi event \`opening_balance\`; jangan membuat stok awal tanpa biaya jika laporan nilai persediaan dan HPP akan digunakan.

### K. Audit, koreksi, dan rekonsiliasi

#### \`private.audit_logs\`
- \`id\` uuid PK
- \`actor_profile_id\` uuid NULL FK → \`public.profiles.id\`
- \`action\` text NOT NULL
- \`entity_type\` text NOT NULL
- \`entity_id\` uuid NULL
- \`before_data\` jsonb NULL
- \`after_data\` jsonb NULL
- \`reason\` text NULL
- \`request_id\` uuid NULL
- \`ip_address\` inet NULL (opsional, bila kebijakan privasi mengizinkan)
- \`occurred_at\` timestamptz NOT NULL DEFAULT now()

Audit mencatat pembuatan/perubahan master, perubahan assignment driver, posting, pembatalan, reversal, koreksi Admin, perubahan harga, dan pengelolaan akun. Jangan mencatat password, token, secret, atau data autentikasi.

#### \`public.stock_adjustments\` dan \`public.stock_adjustment_items\` (direkomendasikan untuk tahap berikutnya)
Dipakai untuk stok opname dan selisih fisik. Adjustment harus memerlukan alasan dan persetujuan Admin; hasilnya membuat inventory movement. Jika selisih mengubah nilai persediaan, pasangan cost movement dibuat oleh fungsi Admin. Jangan mengizinkan pengubahan ledger langsung.

## 5. Relasi dan aturan bisnis wajib

1. Satu produk memiliki satu satuan dasar.
2. Konversi satuan selalu spesifik untuk produk dan disimpan snapshot pada setiap item transaksi.
3. Satu kendaraan mempunyai satu lokasi stok; satu sales mempunyai satu lokasi stok.
4. Lokasi stok kendaraan tidak bergantung pada driver.
5. Setiap penerimaan posted menambah stok gudang dan memperbarui moving average berdasarkan harga beli tanpa ongkir.
6. Transfer hanya memindahkan kuantitas antar lokasi. Transfer tidak membuat omzet atau COGS dan tidak mengubah HPP rata-rata.
7. Retur memindahkan stok dari lokasi vehicle/sales ke gudang. Retur tidak membuat omzet.
8. Barang kondisi damaged/reject/expired tidak dapat dijual dan tidak masuk perhitungan moving average sellable.
9. Penjualan harus memilih sumber stok untuk setiap baris. Sumber hanya lokasi vehicle atau salesperson dan saldo harus mencukupi.
10. Penjualan menyimpan harga jual, faktor konversi, HPP rata-rata, gross, diskon nominal, net, dan COGS sebagai snapshot.
11. Diskon nominal per item tidak boleh negatif dan tidak boleh melebihi nilai gross item.
12. Biaya angkut, gaji, fee/komisi sales, payroll, konsinyasi, dan akuntansi umum tidak dimodelkan pada V2.
13. Semua posting multi-item dan pembaruan ledger dilakukan satu transaksi database.
14. Saldo tidak boleh negatif. Validasi harus aman untuk transaksi bersamaan menggunakan row locking/advisory locking yang konsisten per produk dan lokasi.
15. User Gudang hanya dapat mengubah draft/transaksi pada tanggal WIB yang sama. Setelah tanggal berganti, perubahan hanya melalui Admin dengan alasan dan audit.
16. Dokumen posted tidak dihapus; pembatalan membuat reversal yang merujuk transaksi/movement asli.

## 6. Fungsi database / RPC yang diperlukan

Semua fungsi harus memverifikasi role di sisi database, bukan mempercayai role yang dikirim browser.

| RPC / fungsi | Tanggung jawab |
|---|---|
| \`create_goods_receipt_draft\` | Membuat draft penerimaan dan item kuantitas |
| \`set_goods_receipt_pricing\` | Admin menetapkan harga beli dan harga jual |
| \`post_goods_receipt\` | Memvalidasi harga, membuat movement, memperbarui moving average, posting atomik |
| \`create_stock_transfer\` | Membuat draft transfer dan baris |
| \`dispatch_stock_transfer\` | Memindahkan stok sumber ke transit |
| \`receive_stock_transfer\` | Memindahkan stok transit ke tujuan |
| \`post_stock_return\` | Memindahkan stok sumber ke gudang dengan kondisi item |
| \`post_sale\` | Admin memvalidasi sumber, stok, harga/diskon, mengambil snapshot HPP, membuat movement dan cost movement |
| \`reverse_posted_transaction\` | Membuat reversal dan audit dengan alasan wajib |
| \`admin_correct_transaction\` | Koreksi historis dengan alasan dan audit lengkap |
| \`admin_set_opening_stock\` | Membuat saldo awal kuantitas dan nilai HPP |
| \`admin_writeoff_damaged_stock\` | Menghapus stok rusak/reject dari persediaan dengan nilai biaya rata-rata |
| \`get_warehouse_stock_summary\` | Ringkasan kuantitas saja untuk Gudang |
| \`get_admin_dashboard\` | Ringkasan omzet, diskon, HPP, nilai stok dan laba kotor untuk Admin |

Fungsi posting harus idempotent: pemanggilan ulang untuk dokumen yang sudah posted tidak boleh membuat movement ganda.

## 7. View dan laporan

### View yang aman untuk Gudang
- \`public.v_stock_balances\`: saldo per produk, lokasi, kondisi.
- \`public.v_stock_by_vehicle\`: saldo per kendaraan.
- \`public.v_stock_by_salesperson\`: saldo yang dipegang sales.
- \`public.v_daily_warehouse_operations\`: jumlah barang masuk/keluar/retur, tanpa harga.

### View / RPC Admin di schema private
- \`private.v_sales_daily\`: gross, diskon, net, COGS, laba kotor.
- \`private.v_sales_by_salesperson\`: omzet per sales.
- \`private.v_inventory_valuation\`: kuantitas dan nilai persediaan per produk/lokasi.
- \`private.v_product_cost_history\`: histori moving average.
- \`private.v_stock_reconciliation\`: perbandingan saldo ledger kuantitas dengan saldo biaya.

Laba kotor yang ditampilkan adalah **omzet bersih dikurangi HPP, sebelum ongkos kirim dan fee sales**. Jangan memberi label laba bersih.

## 8. Constraint, index, dan integritas

- Semua PK menggunakan UUID.
- Kuantitas menggunakan \`numeric(20,6)\`; uang menggunakan \`numeric(20,2)\`; biaya unit menggunakan presisi minimal \`numeric(20,6)\`.
- Foreign key dokumen transaksi tidak boleh cascade-delete setelah dokumen posted.
- Gunakan CHECK untuk kuantitas positif, harga nonnegatif, diskon tidak melebihi gross, dan faktor konversi positif.
- Gunakan unique index untuk nomor dokumen, SKU, kode satuan, lokasi per kendaraan/sales, serta satu assignment aktif per kendaraan.
- Index semua FK yang sering dipakai, tanggal transaksi, status, product/location pada ledger, dan referensi dokumen.
- Gunakan constraint/trigger untuk mencegah perubahan item setelah dokumen posted kecuali melalui fungsi koreksi Admin.
- Fungsi posting harus lock saldo lokasi dan saldo biaya per produk secara deterministik untuk mencegah deadlock.
- Jangan mengandalkan trigger asynchronous untuk posting stok; seluruh perubahan harus dalam satu transaksi database.

## 9. Keputusan implementasi yang masih perlu dibakukan

Rancangan ini sudah menetapkan struktur domain dan alur. Sebelum SQL migration dibuat, beberapa detail teknis perlu dikunci saat review:

1. **Pembulatan HPP:** simpan biaya rata-rata dengan 6 desimal; nilai COGS per item dibulatkan ke 2 desimal. Total nilai persediaan dihitung dari ledger biaya dengan aturan pembulatan konsisten.
2. **Pemisahan stok rusak:** kuantitas dan nilai stok non-layak jual dipisahkan dari stok good agar tidak mencemari moving average HPP barang yang bisa dijual.
3. **Stok awal:** perlu proses import saldo awal per produk, lokasi, kondisi, serta nilai tercatat sellable/non-sellable; setiap saldo awal harus punya dokumen dan audit.
4. **Transfer:** gunakan lokasi transit agar stok yang sedang dibawa dapat dilihat dan tidak dihitung seolah masih di sumber/tujuan.
5. **Retur rusak:** tetap tercatat sebagai stok fisik milik usaha, tetapi tidak tersedia untuk dijual. Nilainya tetap di pool non-sellable sampai direklasifikasi atau di-write-off melalui transaksi Admin.
6. **Supplier:** master supplier disediakan sebagai referensi penerimaan; tidak ada modul utang atau pembayaran pemasok.
7. **Penghapusan akun/master:** nonaktifkan (soft disable) jika sudah pernah direferensikan transaksi.

## 10. Yang tidak termasuk ERD V2

Tidak dibuat tabel untuk:
- payroll, salary, tunjangan, kasbon, insentif;
- fee/komisi sales;
- ongkos angkut atau alokasi freight;
- toko konsinyasi, penjualan toko, piutang toko, setoran toko;
- jurnal umum, kas/bank, utang/piutang, laporan keuangan umum.

## 11. Tahapan implementasi setelah ERD disetujui

1. Audit schema Supabase aktif, baseline migration yang hilang, function, trigger, view, RLS, FK, dan data legacy.
2. Putuskan apakah project Supabase yang ada akan dibersihkan melalui migrasi terkontrol atau V2 dibuat pada project/database baru. Jangan drop tabel lama sebelum backup dan dependency audit.
3. Uji schema V2 pada database development kosong.
4. Implementasikan enum, master, lokasi, dokumen, ledger, biaya, RLS, dan RPC secara bertahap.
5. Uji skenario concurrency, reversal, WIB lock, role isolation, dan rekonsiliasi sebelum migrasi produksi.
6. Setelah uji pemulihan backup berhasil dan pemilik menyetujui, baru lakukan cutover.

**Status:** ERD ini merupakan rancangan teknis untuk review. Belum ada tabel, fungsi, atau migration database yang dibuat/diubah oleh dokumen ini.
