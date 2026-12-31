# Setup Supabase — Manajemen Akun Wali Kelas

Folder ini berisi Edge Function `manage-wali-accounts` yang dipakai halaman admin **Akun Wali Kelas** (`/akun-wali-kelas`) untuk:

- Menampilkan daftar akun login wali kelas (`role: 'wali_kelas'`)
- Menambahkan akun baru beserta password awal (aturan **1 kelas = 1 akun**)
- Memperbarui kelas, username, atau nama tampilan akun wali kelas
- Mereset password wali kelas yang lupa password (sesi lama otomatis dicabut)
- Menonaktifkan / mengaktifkan kembali akun (misalnya saat pergantian wali kelas)
- Menghapus akun login wali kelas tanpa menghapus data siswa/tabungan

> **Keamanan:** Kunci rahasia `service_role` / `SUPABASE_SECRET_KEY` **tidak pernah** dikirim ke browser atau `.env` frontend (`VITE_*`). Semua operasi admin Auth berjalan di dalam Edge Function ini setelah memverifikasi JWT pemanggil dan memastikan `app_metadata.role === 'admin_tu'`.

## 1. Isi file `.env` di root proyek

Salin `.env.example` menjadi `.env`, lalu isi:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=<publishable-key-anda>
VITE_AUTH_EMAIL_DOMAIN=auth.attintabsis.id
```

## 2. Pastikan ada minimal 1 akun Admin TU

Di Dashboard Supabase → **Authentication → Users** (atau lewat API admin / CLI), buat akun admin dengan email `adminsd@auth.attintabsis.id` (sesuaikan domain), password kuat, **Auto Confirm User** aktif, dan **`app_metadata`**:

```json
{
  "role": "admin_tu",
  "username": "adminsd",
  "display_name": "Admin Tata Usaha"
}
```

Jangan letakkan `role` di `user_metadata` karena `user_metadata` dapat diubah oleh pengguna sendiri.

## 3. Deploy Edge Function `manage-wali-accounts`

Jalankan perintah berikut dari root proyek (bisa menggunakan `npx supabase` tanpa instalasi global, atau `supabase` jika sudah terpasang global):

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase functions deploy manage-wali-accounts --no-verify-jwt
```

### Secret opsional pada Edge Function

`SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` otomatis tersedia di runtime Edge Function Supabase. Jika Anda mengganti domain email internal atau ingin membatasi origin CORS produksi, atur secret berikut:

```bash
supabase secrets set AUTH_EMAIL_DOMAIN=auth.attintabsis.id
supabase secrets set ALLOWED_ORIGINS=https://domain-aplikasi-anda.sch.id,http://localhost:5173
```

## 4. Uji Coba

1. Jalankan aplikasi (`npm run dev` atau `bun run dev`), lalu masuk sebagai **Admin TU**.
2. Buka menu **MASTER DATA → Akun Wali Kelas**.
3. Buat akun wali kelas untuk salah satu kelas, salin kredensial dari kartu yang muncul (misalnya untuk dikirim via WhatsApp).
4. Buka tab incognito/perangkat lain, masuk dengan username dan kata sandi tersebut — wali kelas langsung diarahkan ke halaman kelasnya sendiri (`/wali-kelas`).
5. Untuk lupa password, klik **Reset Password** di baris akun kelas tersebut, atur kata sandi baru, lalu kirimkan ke wali kelas. Password lama langsung tidak berlaku.
