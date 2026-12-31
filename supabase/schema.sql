-- =============================================================================
-- PORTAL TABUNGAN SISWA — SDIT ATTIN SUMBAR
-- Skema Database Supabase (PostgreSQL 15+)
-- =============================================================================
-- Cara pakai:
--   1. Buka Dashboard Supabase -> SQL Editor -> New Query
--   2. Tempel seluruh isi file ini lalu klik Run
--   3. Skema ini bersifat idempoten (aman dijalankan ulang tanpa merusak data)
--
-- Prinsip keamanan utama yang diterapkan:
--   - Otorisasi KETAT berbasis auth.users.raw_app_meta_data (BUKAN user_metadata)
--     dan terintegrasi langsung dengan Edge Function manage-wali-accounts.
--   - Validasi sesi aktif terhadap auth.sessions + pengecekan banned_until /
--     deleted_at / is_anonymous sehingga penonaktifan atau reset password
--     langsung mencabut akses database seketika.
--   - RLS aktif di SEMUA tabel skema public; role anon tidak memiliki akses sama
--     sekali (0 privilege).
--   - Mengikuti perubahan Data API Supabase 2026: semua GRANT / REVOKE ditulis
--     eksplisit (tidak mengandalkan auto-expose tabel baru).
--   - Seluruh mutasi saldo, transaksi, audit log, siswa, guru/kelas, dan
--     kenaikan kelas berjalan atomik melalui fungsi RPC dengan row-level locking
--     (SELECT ... FOR UPDATE) dan advisory lock untuk nomor struk anti-bentrok.
--   - Nominal uang memakai BIGINT (Rupiah bulat eksak, tanpa galat floating point).
--   - Semua fungsi SECURITY DEFINER menggunakan SET search_path = '' dan
--     memverifikasi identitas pemanggil (auth.uid()) di baris pertama.
-- =============================================================================

BEGIN;

-- =============================================================================
-- 1. SKEMA PRIVATE (TIDAK DIEKSPOS KE DATA API / PostgREST)
-- =============================================================================

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT USAGE ON SCHEMA private TO authenticated, service_role;

-- Helper tanggal hari ini dalam zona waktu sekolah (WIB / Asia/Jakarta)
CREATE OR REPLACE FUNCTION private.wib_today()
RETURNS date
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT (now() AT TIME ZONE 'Asia/Jakarta')::date;
$$;

-- Helper pemicu updated_at otomatis
CREATE OR REPLACE FUNCTION private.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Normalisasi kunci kelas (selaras dengan normalizeClassKey di aplikasi)
CREATE OR REPLACE FUNCTION private.normalize_class_key(p_class_id text)
RETURNS text
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT upper(btrim(COALESCE(p_class_id, '')));
$$;

-- Menurunkan nama panggilan wali kelas (selaras dengan deriveShortName di SavingsContext.tsx)
CREATE OR REPLACE FUNCTION private.derive_short_name(p_full_name text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_trimmed text := btrim(COALESCE(p_full_name, ''));
  v_parts text[];
  v_first text;
  v_second text;
BEGIN
  IF v_trimmed = '' THEN
    RETURN 'Wali Kelas';
  END IF;

  v_parts := regexp_split_to_array(v_trimmed, '\s+');
  v_first := v_parts[1];
  v_second := COALESCE(v_parts[2], '');

  IF v_first ~* '^(Ibu|Pak|Bu|Ustadz|Ustadzah)$' THEN
    IF lower(v_first) = 'ibu' THEN
      v_first := 'Bu';
    END IF;
    RETURN btrim(v_first || ' ' || v_second);
  END IF;

  IF array_length(v_parts, 1) >= 2 THEN
    RETURN btrim(v_first || ' ' || v_second);
  END IF;

  RETURN v_first;
END;
$$;

-- Helper konteks autentikasi aktif: memverifikasi auth.uid(), non-anonymous,
-- session_id aktif di auth.sessions, user tidak diblokir/dihapus, dan membaca
-- role/class_id/username/display_name langsung dari auth.users.raw_app_meta_data.
CREATE OR REPLACE FUNCTION private.current_auth_ctx()
RETURNS TABLE (
  user_id uuid,
  role text,
  class_id text,
  username text,
  display_name text
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_jwt jsonb := COALESCE(auth.jwt(), '{}'::jsonb);
  v_session_text text := v_jwt ->> 'session_id';
  v_session_id uuid;
  v_is_anon boolean := COALESCE((v_jwt ->> 'is_anonymous')::boolean, false);
  v_meta jsonb;
  v_banned_until timestamptz;
  v_deleted_at timestamptz;
  v_role text;
  v_class_id text;
BEGIN
  IF v_uid IS NULL OR v_is_anon THEN
    RETURN;
  END IF;

  -- Fail-closed jika claim session_id tidak ada atau bukan UUID valid
  IF v_session_text IS NULL
     OR v_session_text !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
    RETURN;
  END IF;
  v_session_id := v_session_text::uuid;

  -- Pastikan sesi masih terdaftar dan belum kedaluwarsa di auth.sessions
  IF NOT EXISTS (
    SELECT 1
    FROM auth.sessions s
    WHERE s.id = v_session_id
      AND s.user_id = v_uid
      AND (s.not_after IS NULL OR s.not_after > now())
  ) THEN
    RETURN;
  END IF;

  -- Baca raw_app_meta_data langsung dari auth.users agar perubahan role,
  -- perpindahan kelas, ban, atau penghapusan akun langsung efektif seketika.
  SELECT u.raw_app_meta_data, u.banned_until, u.deleted_at
  INTO v_meta, v_banned_until, v_deleted_at
  FROM auth.users u
  WHERE u.id = v_uid;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF v_deleted_at IS NOT NULL OR (v_banned_until IS NOT NULL AND v_banned_until > now()) THEN
    RETURN;
  END IF;

  v_meta := COALESCE(v_meta, '{}'::jsonb);
  v_role := NULLIF(btrim(COALESCE(v_meta ->> 'role', '')), '');
  IF v_role NOT IN ('admin_tu', 'wali_kelas') THEN
    RETURN;
  END IF;

  v_class_id := NULLIF(btrim(COALESCE(v_meta ->> 'class_id', '')), '');
  IF v_role = 'wali_kelas' AND v_class_id IS NULL THEN
    RETURN;
  END IF;

  RETURN QUERY SELECT
    v_uid,
    v_role,
    v_class_id,
    NULLIF(btrim(COALESCE(v_meta ->> 'username', '')), ''),
    COALESCE(
      NULLIF(btrim(COALESCE(v_meta ->> 'display_name', '')), ''),
      CASE
        WHEN v_role = 'admin_tu' THEN 'Admin Tata Usaha'
        ELSE 'Wali Kelas ' || v_class_id
      END
    );
END;
$$;

-- Helper RLS cepat (dibungkus (select ...) di policy agar dievaluasi 1x per query)
CREATE OR REPLACE FUNCTION private.is_active_admin_tu()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM private.current_auth_ctx() ctx
    WHERE ctx.role = 'admin_tu'
  );
$$;

CREATE OR REPLACE FUNCTION private.active_wali_class_key()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT upper(btrim(ctx.class_id))
  FROM private.current_auth_ctx() ctx
  WHERE ctx.role = 'wali_kelas'
  LIMIT 1;
$$;

-- =============================================================================
-- 2. TABEL UTAMA (SKEMA public)
-- =============================================================================

-- 2.1 Pengaturan Sekolah & Tahun Ajaran Aktif (single-row config)
CREATE TABLE IF NOT EXISTS public.app_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  school_name text NOT NULL DEFAULT 'SDIT ATTIN SUMBAR'
    CHECK (char_length(btrim(school_name)) BETWEEN 2 AND 120),
  academic_year text NOT NULL DEFAULT 'TA 2026/2027'
    CHECK (char_length(btrim(academic_year)) BETWEEN 4 AND 40),
  auth_email_domain text NOT NULL DEFAULT 'auth.attintabsis.id'
    CHECK (auth_email_domain ~* '^[a-z0-9.-]+\.[a-z]{2,}$'),
  last_synced_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO public.app_settings (id, school_name, academic_year, auth_email_domain)
VALUES (1, 'SDIT ATTIN SUMBAR', 'TA 2026/2027', 'auth.attintabsis.id')
ON CONFLICT (id) DO NOTHING;

-- 2.2 Master Kelas (SchoolClass)
CREATE TABLE IF NOT EXISTS public.classes (
  id text PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 60),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 60),
  grade smallint NOT NULL CHECK (grade BETWEEN 1 AND 12),
  teacher_id text NULL,
  teacher_name text NOT NULL DEFAULT 'Belum ditugaskan',
  teacher_short_name text NOT NULL DEFAULT 'Belum ada',
  room text NOT NULL DEFAULT '-',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS classes_name_upper_uidx
  ON public.classes (upper(btrim(name)));

-- 2.3 Master Wali Kelas (Teacher) — aturan 1 kelas maksimal 1 wali kelas
CREATE TABLE IF NOT EXISTS public.teachers (
  id text PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 80),
  name text NOT NULL CHECK (char_length(btrim(name)) >= 2),
  short_name text NOT NULL CHECK (char_length(btrim(short_name)) >= 1),
  phone text NOT NULL DEFAULT '-',
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE CASCADE,
  class_name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS teachers_class_id_uidx
  ON public.teachers (class_id);

-- FK melingkar classes.teacher_id -> teachers.id (idempoten)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'classes_teacher_id_fkey'
      AND conrelid = 'public.classes'::regclass
  ) THEN
    ALTER TABLE public.classes
      ADD CONSTRAINT classes_teacher_id_fkey
      FOREIGN KEY (teacher_id) REFERENCES public.teachers(id)
      ON DELETE SET NULL;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS classes_teacher_id_idx
  ON public.classes (teacher_id);

-- 2.4 Master Siswa (Student)
-- Catatan: kolom balance sengaja TIDAK diberi CHECK (balance >= 0) karena data
-- historis Excel memiliki 2 siswa dengan saldo rekonsiliasi negatif (-60000 dan
-- -10000). Validasi anti-saldo negatif tetap ditegakkan ketat di semua RPC
-- transaksi baru, edit, dan hapus.
CREATE TABLE IF NOT EXISTS public.students (
  id text PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 80),
  nis text NOT NULL UNIQUE CHECK (nis ~ '^[0-9]{4,10}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) >= 2),
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  class_name text NOT NULL,
  balance bigint NOT NULL DEFAULT 0,
  parent_name text NOT NULL DEFAULT 'Wali Murid',
  parent_phone text NOT NULL DEFAULT '-',
  active boolean NOT NULL DEFAULT true,
  saved_today boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS students_class_id_active_idx
  ON public.students (class_id, active);
CREATE INDEX IF NOT EXISTS students_class_key_idx
  ON public.students (upper(btrim(class_id)));
CREATE INDEX IF NOT EXISTS students_active_idx
  ON public.students (active) WHERE active = true;
CREATE INDEX IF NOT EXISTS students_name_idx
  ON public.students (lower(name));

-- 2.5 Transaksi Setor & Tarik (Transaction)
-- Catatan: properti frontend isToday dihitung dinamis pada view transactions_v
-- agar tidak pernah basi saat pergantian hari (WIB).
CREATE TABLE IF NOT EXISTS public.transactions (
  id text PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 100),
  receipt_no text NOT NULL UNIQUE CHECK (char_length(btrim(receipt_no)) >= 4),
  student_id text NOT NULL REFERENCES public.students(id) ON DELETE CASCADE,
  student_name text NOT NULL,
  student_nis text NOT NULL,
  class_id text NOT NULL REFERENCES public.classes(id) ON DELETE RESTRICT,
  class_name text NOT NULL,
  type text NOT NULL CHECK (type IN ('Setor', 'Tarik')),
  amount bigint NOT NULL CHECK (amount > 0),
  original_amount bigint NULL CHECK (original_amount IS NULL OR original_amount > 0),
  edited boolean NOT NULL DEFAULT false,
  edit_reason text NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('Wali Kelas', 'Admin TU')),
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'Menunggu' CHECK (status IN ('Diterima', 'Menunggu')),
  note text NULL,
  transaction_date date NOT NULL DEFAULT ((now() AT TIME ZONE 'Asia/Jakarta')::date),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS transactions_student_id_date_idx
  ON public.transactions (student_id, transaction_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_class_id_date_idx
  ON public.transactions (class_id, transaction_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_class_key_idx
  ON public.transactions (upper(btrim(class_id)));
CREATE INDEX IF NOT EXISTS transactions_date_created_idx
  ON public.transactions (transaction_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS transactions_type_date_idx
  ON public.transactions (type, transaction_date DESC);
CREATE INDEX IF NOT EXISTS transactions_actor_user_id_idx
  ON public.transactions (actor_user_id);
CREATE INDEX IF NOT EXISTS transactions_pending_idx
  ON public.transactions (class_id, transaction_date DESC) WHERE status = 'Menunggu';
CREATE INDEX IF NOT EXISTS transactions_edited_idx
  ON public.transactions (transaction_date DESC, created_at DESC) WHERE edited = true;

-- 2.6 Log Audit Permanen (AuditLog)
-- Catatan: transaction_id sengaja TANPA FK ke public.transactions agar jejak
-- audit penghapusan transaksi tetap tersimpan permanen.
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id text PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 100),
  action text NOT NULL DEFAULT 'edit' CHECK (action IN ('edit', 'delete')),
  transaction_id text NOT NULL,
  receipt_no text NOT NULL,
  student_name text NOT NULL,
  student_nis text NOT NULL,
  class_id text NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  class_name text NOT NULL,
  actor_name text NOT NULL,
  actor_role text NOT NULL CHECK (actor_role IN ('Wali Kelas', 'Admin TU')),
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  previous_amount bigint NOT NULL CHECK (previous_amount > 0),
  new_amount bigint NOT NULL CHECK (new_amount >= 0),
  reason text NOT NULL CHECK (char_length(btrim(reason)) >= 5),
  acknowledged boolean NOT NULL DEFAULT false,
  acknowledged_by uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  acknowledged_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_created_at_idx
  ON public.audit_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS audit_logs_class_id_idx
  ON public.audit_logs (class_id);
CREATE INDEX IF NOT EXISTS audit_logs_class_key_idx
  ON public.audit_logs (upper(btrim(class_id)));
CREATE INDEX IF NOT EXISTS audit_logs_transaction_id_idx
  ON public.audit_logs (transaction_id);
CREATE INDEX IF NOT EXISTS audit_logs_actor_user_id_idx
  ON public.audit_logs (actor_user_id);
CREATE INDEX IF NOT EXISTS audit_logs_acknowledged_by_idx
  ON public.audit_logs (acknowledged_by);
CREATE INDEX IF NOT EXISTS audit_logs_unread_idx
  ON public.audit_logs (created_at DESC) WHERE acknowledged = false;

-- 2.7 Setoran Kas Tunai ke Bank (BankDeposit) — khusus Admin TU
CREATE TABLE IF NOT EXISTS public.bank_deposits (
  id text PRIMARY KEY CHECK (char_length(btrim(id)) BETWEEN 1 AND 100),
  month_key text NOT NULL CHECK (month_key ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
  deposit_date date NOT NULL,
  amount bigint NOT NULL CHECK (amount > 0),
  bank_name text NOT NULL CHECK (char_length(btrim(bank_name)) >= 2),
  account_number text NULL,
  reference_no text NULL,
  note text NULL,
  actor_name text NOT NULL CHECK (char_length(btrim(actor_name)) >= 1),
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bank_deposits_month_key_idx
  ON public.bank_deposits (month_key, deposit_date DESC);
CREATE INDEX IF NOT EXISTS bank_deposits_date_created_idx
  ON public.bank_deposits (deposit_date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS bank_deposits_actor_user_id_idx
  ON public.bank_deposits (actor_user_id);

-- 2.8 Riwayat Kenaikan Kelas Massal (khusus Admin TU)
CREATE TABLE IF NOT EXISTS public.class_promotions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  from_academic_year text NOT NULL,
  to_academic_year text NOT NULL,
  mapping jsonb NOT NULL,
  affected_count integer NOT NULL DEFAULT 0 CHECK (affected_count >= 0),
  actor_name text NOT NULL,
  actor_user_id uuid NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS class_promotions_created_at_idx
  ON public.class_promotions (created_at DESC);
CREATE INDEX IF NOT EXISTS class_promotions_actor_user_id_idx
  ON public.class_promotions (actor_user_id);

-- =============================================================================
-- 3. TRIGGER INTEGRITAS & AUDIT
-- =============================================================================

-- Trigger updated_at otomatis
DROP TRIGGER IF EXISTS app_settings_set_updated_at ON public.app_settings;
CREATE TRIGGER app_settings_set_updated_at
  BEFORE UPDATE ON public.app_settings
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS classes_set_updated_at ON public.classes;
CREATE TRIGGER classes_set_updated_at
  BEFORE UPDATE ON public.classes
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS teachers_set_updated_at ON public.teachers;
CREATE TRIGGER teachers_set_updated_at
  BEFORE UPDATE ON public.teachers
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS students_set_updated_at ON public.students;
CREATE TRIGGER students_set_updated_at
  BEFORE UPDATE ON public.students
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS transactions_set_updated_at ON public.transactions;
CREATE TRIGGER transactions_set_updated_at
  BEFORE UPDATE ON public.transactions
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

DROP TRIGGER IF EXISTS bank_deposits_set_updated_at ON public.bank_deposits;
CREATE TRIGGER bank_deposits_set_updated_at
  BEFORE UPDATE ON public.bank_deposits
  FOR EACH ROW EXECUTE FUNCTION private.set_updated_at();

-- Saat classes.teacher_id dilepas menjadi NULL (mis. wali dihapus), otomatis
-- normalkan label nama wali pada baris kelas tersebut.
CREATE OR REPLACE FUNCTION private.sync_class_on_teacher_unassign()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF NEW.teacher_id IS NULL AND OLD.teacher_id IS NOT NULL THEN
    NEW.teacher_name := 'Belum ditugaskan';
    NEW.teacher_short_name := 'Belum ada';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS classes_reset_unassigned_teacher ON public.classes;
CREATE TRIGGER classes_reset_unassigned_teacher
  BEFORE UPDATE OF teacher_id ON public.classes
  FOR EACH ROW
  WHEN (NEW.teacher_id IS NULL AND OLD.teacher_id IS NOT NULL)
  EXECUTE FUNCTION private.sync_class_on_teacher_unassign();

-- Stempel actor_user_id otomatis pada bank_deposits agar tidak bisa dipalsukan klien
CREATE OR REPLACE FUNCTION private.stamp_bank_deposit_actor()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF auth.uid() IS NOT NULL THEN
      NEW.actor_user_id := auth.uid();
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    NEW.actor_user_id := COALESCE(auth.uid(), OLD.actor_user_id);
    NEW.created_at := OLD.created_at;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bank_deposits_stamp_actor ON public.bank_deposits;
CREATE TRIGGER bank_deposits_stamp_actor
  BEFORE INSERT OR UPDATE ON public.bank_deposits
  FOR EACH ROW EXECUTE FUNCTION private.stamp_bank_deposit_actor();

-- Proteksi immutability tabel audit_logs: dilarang dihapus dan hanya kolom
-- acknowledged / acknowledged_by / acknowledged_at yang boleh diperbarui.
CREATE OR REPLACE FUNCTION private.protect_audit_logs()
RETURNS trigger
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF current_user IN ('authenticated', 'anon') THEN
      RAISE EXCEPTION 'Log audit bersifat permanen dan tidak dapat dihapus.'
        USING ERRCODE = '42501';
    END IF;
    RETURN OLD;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.action IS DISTINCT FROM OLD.action
     OR NEW.transaction_id IS DISTINCT FROM OLD.transaction_id
     OR NEW.receipt_no IS DISTINCT FROM OLD.receipt_no
     OR NEW.student_name IS DISTINCT FROM OLD.student_name
     OR NEW.student_nis IS DISTINCT FROM OLD.student_nis
     OR NEW.class_name IS DISTINCT FROM OLD.class_name
     OR NEW.actor_name IS DISTINCT FROM OLD.actor_name
     OR NEW.actor_role IS DISTINCT FROM OLD.actor_role
     OR NEW.actor_user_id IS DISTINCT FROM OLD.actor_user_id
     OR NEW.previous_amount IS DISTINCT FROM OLD.previous_amount
     OR NEW.new_amount IS DISTINCT FROM OLD.new_amount
     OR NEW.reason IS DISTINCT FROM OLD.reason
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Isi jejak audit bersifat permanen dan tidak dapat diubah.'
      USING ERRCODE = '42501';
  END IF;

  -- class_id hanya boleh berubah menjadi NULL jika kelas asalnya memang sudah dihapus (ON DELETE SET NULL)
  IF NEW.class_id IS DISTINCT FROM OLD.class_id THEN
    IF NOT (
      NEW.class_id IS NULL
      AND NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = OLD.class_id)
    ) THEN
      RAISE EXCEPTION 'class_id pada log audit tidak dapat diubah secara manual.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS audit_logs_immutable_guard ON public.audit_logs;
CREATE TRIGGER audit_logs_immutable_guard
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION private.protect_audit_logs();

-- =============================================================================
-- 4. HELPER INTERNAL RPC (NOMOR STRUK, REKALKULASI, SYNC TIMESTAMP, AUTH)
-- =============================================================================

CREATE OR REPLACE FUNCTION private.touch_last_synced()
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $$
  UPDATE public.app_settings
  SET last_synced_at = now()
  WHERE id = 1;
$$;

-- Generator nomor struk atomik per tanggal (STR-YYYYMMDD-001)
-- Menggunakan advisory lock per tanggal agar aman terhadap input paralel dan
-- otomatis melanjutkan urutan terbesar setelah impor data Excel historis.
CREATE OR REPLACE FUNCTION private.next_receipt_no(p_date date, p_offset integer DEFAULT 0)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_prefix text := 'STR-' || to_char(p_date, 'YYYYMMDD') || '-';
  v_max_seq integer := 0;
  v_seq integer;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext('tabsis_receipt_' || p_date::text));

  SELECT COALESCE(
    MAX(
      CASE
        WHEN substring(t.receipt_no FROM char_length(v_prefix) + 1) ~ '^[0-9]+$'
          THEN substring(t.receipt_no FROM char_length(v_prefix) + 1)::integer
        ELSE 0
      END
    ),
    0
  )
  INTO v_max_seq
  FROM public.transactions t
  WHERE t.receipt_no LIKE v_prefix || '%';

  v_seq := v_max_seq + 1 + GREATEST(COALESCE(p_offset, 0), 0);
  RETURN v_prefix || lpad(v_seq::text, 3, '0');
END;
$$;

CREATE OR REPLACE FUNCTION private.refresh_student_saved_today(p_student_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_saved boolean;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM public.transactions t
    WHERE t.student_id = p_student_id
      AND t.type = 'Setor'
      AND t.transaction_date = private.wib_today()
  )
  INTO v_saved;

  UPDATE public.students
  SET saved_today = v_saved
  WHERE id = p_student_id;

  RETURN v_saved;
END;
$$;

CREATE OR REPLACE FUNCTION private.make_wib_timestamp(p_date date, p_reference timestamptz DEFAULT now())
RETURNS timestamptz
LANGUAGE sql
IMMUTABLE
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT (p_date::timestamp + (p_reference AT TIME ZONE 'Asia/Jakarta')::time) AT TIME ZONE 'Asia/Jakarta';
$$;

-- =============================================================================
-- 5. VIEW (DENGAN security_invoker = true AGAR RLS SELALU DITEGAKKAN)
-- =============================================================================

-- View transaksi dengan flag is_today dinamis berdasarkan tanggal WIB hari ini
CREATE OR REPLACE VIEW public.transactions_v
WITH (security_invoker = true)
AS
SELECT
  t.id,
  t.receipt_no,
  t.student_id,
  t.student_name,
  t.student_nis,
  t.class_id,
  t.class_name,
  t.type,
  t.amount,
  t.original_amount,
  t.edited,
  t.edit_reason,
  t.actor_name,
  t.actor_role,
  t.actor_user_id,
  t.status,
  t.note,
  t.transaction_date,
  t.created_at,
  t.updated_at,
  (t.transaction_date = (now() AT TIME ZONE 'Asia/Jakarta')::date) AS is_today
FROM public.transactions t;

-- View siswa dengan flag saved_today dinamis berdasarkan setoran WIB hari ini
CREATE OR REPLACE VIEW public.students_v
WITH (security_invoker = true)
AS
SELECT
  s.id,
  s.nis,
  s.name,
  s.class_id,
  s.class_name,
  s.balance,
  s.parent_name,
  s.parent_phone,
  s.active,
  EXISTS (
    SELECT 1
    FROM public.transactions t
    WHERE t.student_id = s.id
      AND t.type = 'Setor'
      AND t.transaction_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
  ) AS saved_today,
  s.created_at,
  s.updated_at
FROM public.students s;

-- View ringkasan saldo & status kas per kelas
CREATE OR REPLACE VIEW public.class_summary_v
WITH (security_invoker = true)
AS
SELECT
  c.id,
  c.name,
  c.grade,
  c.teacher_id,
  c.teacher_name,
  c.teacher_short_name,
  c.room,
  COALESCE(st.active_student_count, 0)::integer AS active_student_count,
  COALESCE(st.total_balance, 0)::bigint AS total_balance,
  COALESCE(st.saved_today_count, 0)::integer AS saved_today_count,
  COALESCE(tx.pending_amount, 0)::bigint AS pending_amount,
  COALESCE(tx.pending_count, 0)::integer AS pending_count
FROM public.classes c
LEFT JOIN LATERAL (
  SELECT
    COUNT(*) FILTER (WHERE s.active) AS active_student_count,
    COALESCE(SUM(s.balance) FILTER (WHERE s.active), 0) AS total_balance,
    COUNT(*) FILTER (
      WHERE s.active AND EXISTS (
        SELECT 1
        FROM public.transactions t0
        WHERE t0.student_id = s.id
          AND t0.type = 'Setor'
          AND t0.transaction_date = (now() AT TIME ZONE 'Asia/Jakarta')::date
      )
    ) AS saved_today_count
  FROM public.students s
  WHERE s.class_id = c.id
) st ON true
LEFT JOIN LATERAL (
  SELECT
    COALESCE(SUM(t.amount), 0) AS pending_amount,
    COUNT(*) AS pending_count
  FROM public.transactions t
  WHERE t.class_id = c.id
    AND t.status = 'Menunggu'
) tx ON true;

-- View rekonsiliasi setoran tunai siswa vs setor bank per bulan (khusus Admin TU)
CREATE OR REPLACE VIEW public.monthly_reconciliation_v
WITH (security_invoker = true)
AS
WITH tx_monthly AS (
  SELECT
    to_char(t.transaction_date, 'YYYY-MM') AS month_key,
    COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Setor'), 0)::bigint AS student_deposits,
    COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Tarik'), 0)::bigint AS student_withdrawals
  FROM public.transactions t
  GROUP BY 1
),
bd_monthly AS (
  SELECT
    b.month_key,
    COALESCE(SUM(b.amount), 0)::bigint AS bank_deposited,
    COUNT(*)::integer AS bank_deposit_count
  FROM public.bank_deposits b
  GROUP BY 1
)
SELECT
  COALESCE(tm.month_key, bm.month_key) AS month_key,
  COALESCE(tm.student_deposits, 0)::bigint AS student_deposits,
  COALESCE(tm.student_withdrawals, 0)::bigint AS student_withdrawals,
  (COALESCE(tm.student_deposits, 0) - COALESCE(tm.student_withdrawals, 0))::bigint AS net_cash,
  COALESCE(bm.bank_deposited, 0)::bigint AS bank_deposited,
  COALESCE(bm.bank_deposit_count, 0)::integer AS bank_deposit_count,
  ((COALESCE(tm.student_deposits, 0) - COALESCE(tm.student_withdrawals, 0)) - COALESCE(bm.bank_deposited, 0))::bigint AS diff
FROM tx_monthly tm
FULL OUTER JOIN bd_monthly bm ON bm.month_key = tm.month_key
WHERE (SELECT private.is_active_admin_tu())
ORDER BY month_key DESC;

-- =============================================================================
-- 6. ROW LEVEL SECURITY (RLS) — AKTIF DI SEMUA TABEL
-- =============================================================================

ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.classes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teachers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.students ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bank_deposits ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.class_promotions ENABLE ROW LEVEL SECURITY;

-- 6.1 app_settings
DROP POLICY IF EXISTS "app_settings_select_authenticated" ON public.app_settings;
CREATE POLICY "app_settings_select_authenticated"
  ON public.app_settings
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin_tu())
    OR (SELECT private.active_wali_class_key()) IS NOT NULL
  );

DROP POLICY IF EXISTS "app_settings_update_admin" ON public.app_settings;
CREATE POLICY "app_settings_update_admin"
  ON public.app_settings
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()))
  WITH CHECK ((SELECT private.is_active_admin_tu()));

-- 6.2 classes
DROP POLICY IF EXISTS "classes_select_scoped" ON public.classes;
CREATE POLICY "classes_select_scoped"
  ON public.classes
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin_tu())
    OR upper(btrim(id)) = (SELECT private.active_wali_class_key())
  );

DROP POLICY IF EXISTS "classes_insert_admin" ON public.classes;
CREATE POLICY "classes_insert_admin"
  ON public.classes
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "classes_update_admin" ON public.classes;
CREATE POLICY "classes_update_admin"
  ON public.classes
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()))
  WITH CHECK ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "classes_delete_admin" ON public.classes;
CREATE POLICY "classes_delete_admin"
  ON public.classes
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()));

-- 6.3 teachers
DROP POLICY IF EXISTS "teachers_select_scoped" ON public.teachers;
CREATE POLICY "teachers_select_scoped"
  ON public.teachers
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin_tu())
    OR upper(btrim(class_id)) = (SELECT private.active_wali_class_key())
  );

DROP POLICY IF EXISTS "teachers_insert_admin" ON public.teachers;
CREATE POLICY "teachers_insert_admin"
  ON public.teachers
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "teachers_update_admin" ON public.teachers;
CREATE POLICY "teachers_update_admin"
  ON public.teachers
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()))
  WITH CHECK ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "teachers_delete_admin" ON public.teachers;
CREATE POLICY "teachers_delete_admin"
  ON public.teachers
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()));

-- 6.4 students (SELECT via RLS; INSERT/UPDATE/DELETE hanya melalui RPC atomik)
DROP POLICY IF EXISTS "students_select_scoped" ON public.students;
CREATE POLICY "students_select_scoped"
  ON public.students
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin_tu())
    OR upper(btrim(class_id)) = (SELECT private.active_wali_class_key())
  );

-- 6.5 transactions (SELECT via RLS; semua mutasi hanya melalui RPC atomik)
DROP POLICY IF EXISTS "transactions_select_scoped" ON public.transactions;
CREATE POLICY "transactions_select_scoped"
  ON public.transactions
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin_tu())
    OR upper(btrim(class_id)) = (SELECT private.active_wali_class_key())
  );

-- 6.6 audit_logs (SELECT via RLS; mutasi hanya acknowledge via RPC admin)
DROP POLICY IF EXISTS "audit_logs_select_scoped" ON public.audit_logs;
CREATE POLICY "audit_logs_select_scoped"
  ON public.audit_logs
  FOR SELECT
  TO authenticated
  USING (
    (SELECT private.is_active_admin_tu())
    OR (
      class_id IS NOT NULL
      AND upper(btrim(class_id)) = (SELECT private.active_wali_class_key())
    )
  );

-- 6.7 bank_deposits (khusus Admin TU penuh)
DROP POLICY IF EXISTS "bank_deposits_select_admin" ON public.bank_deposits;
CREATE POLICY "bank_deposits_select_admin"
  ON public.bank_deposits
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "bank_deposits_insert_admin" ON public.bank_deposits;
CREATE POLICY "bank_deposits_insert_admin"
  ON public.bank_deposits
  FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "bank_deposits_update_admin" ON public.bank_deposits;
CREATE POLICY "bank_deposits_update_admin"
  ON public.bank_deposits
  FOR UPDATE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()))
  WITH CHECK ((SELECT private.is_active_admin_tu()));

DROP POLICY IF EXISTS "bank_deposits_delete_admin" ON public.bank_deposits;
CREATE POLICY "bank_deposits_delete_admin"
  ON public.bank_deposits
  FOR DELETE
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()));

-- 6.8 class_promotions (SELECT khusus Admin TU; INSERT hanya via RPC run_batch_promotion)
DROP POLICY IF EXISTS "class_promotions_select_admin" ON public.class_promotions;
CREATE POLICY "class_promotions_select_admin"
  ON public.class_promotions
  FOR SELECT
  TO authenticated
  USING ((SELECT private.is_active_admin_tu()));

-- =============================================================================
-- 7. FUNGSI RPC ATOMIK & AMAN (TRANSAKSI, AUDIT, SISWA, GURU/KELAS, PROMOSI)
-- =============================================================================

-- 7.1 Catat 1 transaksi (Setor / Tarik)
-- - Wali Kelas: HANYA Setor untuk siswa aktif di kelasnya sendiri, status dipaksa 'Menunggu'
-- - Admin TU: Setor & Tarik untuk semua siswa aktif, status default 'Diterima'
CREATE OR REPLACE FUNCTION public.record_transaction(
  p_student_id text,
  p_type text,
  p_amount bigint,
  p_note text DEFAULT NULL,
  p_transaction_date date DEFAULT NULL,
  p_status text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_student public.students%ROWTYPE;
  v_tx_date date := COALESCE(p_transaction_date, private.wib_today());
  v_status text;
  v_actor_role text;
  v_actor_name text;
  v_new_balance bigint;
  v_tx public.transactions%ROWTYPE;
  v_id text;
  v_receipt_no text;
  v_created_at timestamptz;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  IF p_type NOT IN ('Setor', 'Tarik') THEN
    RAISE EXCEPTION 'Jenis transaksi harus Setor atau Tarik.'
      USING ERRCODE = '22023';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Nominal harus lebih dari Rp 0.'
      USING ERRCODE = '22023';
  END IF;

  IF v_tx_date > private.wib_today() THEN
    RAISE EXCEPTION 'Tanggal transaksi tidak boleh melebihi hari ini.'
      USING ERRCODE = '22023';
  END IF;

  -- Kunci baris siswa untuk mencegah race condition / double withdrawal
  SELECT * INTO v_student
  FROM public.students s
  WHERE s.id = p_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data siswa tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_student.active THEN
    RAISE EXCEPTION 'Siswa berstatus Alumni tidak dapat melakukan transaksi.'
      USING ERRCODE = '22023';
  END IF;

  IF v_ctx.role = 'wali_kelas' THEN
    IF private.normalize_class_key(v_student.class_id) <> private.normalize_class_key(v_ctx.class_id) THEN
      RAISE EXCEPTION 'Wali Kelas hanya dapat mencatat transaksi untuk kelasnya sendiri.'
        USING ERRCODE = '42501';
    END IF;
    IF p_type <> 'Setor' THEN
      RAISE EXCEPTION 'Penarikan dana hanya dapat dilakukan oleh Admin Tata Usaha.'
        USING ERRCODE = '42501';
    END IF;
    v_actor_role := 'Wali Kelas';
    v_status := 'Menunggu';
  ELSE
    v_actor_role := 'Admin TU';
    v_status := COALESCE(p_status, 'Diterima');
    IF v_status NOT IN ('Diterima', 'Menunggu') THEN
      RAISE EXCEPTION 'Status transaksi tidak valid.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_actor_name := v_ctx.display_name;

  IF p_type = 'Tarik' AND p_amount > v_student.balance THEN
    RAISE EXCEPTION 'Saldo % tidak mencukupi untuk penarikan ini.', v_student.name
      USING ERRCODE = '22023';
  END IF;

  v_new_balance := CASE
    WHEN p_type = 'Setor' THEN v_student.balance + p_amount
    ELSE v_student.balance - p_amount
  END;

  v_receipt_no := private.next_receipt_no(v_tx_date, 0);
  v_id := 'tx-' || replace(gen_random_uuid()::text, '-', '');
  v_created_at := private.make_wib_timestamp(v_tx_date, now());

  INSERT INTO public.transactions (
    id, receipt_no, student_id, student_name, student_nis,
    class_id, class_name, type, amount, edited,
    actor_name, actor_role, actor_user_id, status, note,
    transaction_date, created_at
  )
  VALUES (
    v_id, v_receipt_no, v_student.id, v_student.name, v_student.nis,
    v_student.class_id, v_student.class_name, p_type, p_amount, false,
    v_actor_name, v_actor_role, v_ctx.user_id, v_status,
    NULLIF(btrim(COALESCE(p_note, '')), ''),
    v_tx_date, v_created_at
  )
  RETURNING * INTO v_tx;

  UPDATE public.students
  SET
    balance = v_new_balance,
    saved_today = CASE
      WHEN p_type = 'Setor' AND v_tx_date = private.wib_today() THEN true
      ELSE saved_today
    END
  WHERE id = v_student.id;

  PERFORM private.touch_last_synced();

  RETURN to_jsonb(v_tx) || jsonb_build_object(
    'is_today', (v_tx.transaction_date = private.wib_today()),
    'student_balance', v_new_balance
  );
END;
$$;

-- 7.2 Input cepat setoran massal per kelas (recordBulkDeposits)
-- Format p_items: [{"student_id":"s-01-01","amount":10000}, ...]
CREATE OR REPLACE FUNCTION public.record_bulk_deposits(
  p_class_id text,
  p_items jsonb,
  p_transaction_date date DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_class public.classes%ROWTYPE;
  v_tx_date date := COALESCE(p_transaction_date, private.wib_today());
  v_actor_role text;
  v_status text;
  v_created_at timestamptz;
  v_elem jsonb;
  v_student_id text;
  v_amount_text text;
  v_amount bigint;
  v_row record;
  v_student public.students%ROWTYPE;
  v_count integer := 0;
  v_total bigint := 0;
  v_receipt_no text;
  v_tx_id text;
  v_created_ids text[] := ARRAY[]::text[];
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  IF v_tx_date > private.wib_today() THEN
    RAISE EXCEPTION 'Tanggal menabung tidak boleh melebihi hari ini.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_class
  FROM public.classes c
  WHERE private.normalize_class_key(c.id) = private.normalize_class_key(p_class_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data kelas tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ctx.role = 'wali_kelas' THEN
    IF private.normalize_class_key(v_class.id) <> private.normalize_class_key(v_ctx.class_id) THEN
      RAISE EXCEPTION 'Wali Kelas hanya dapat mencatat setoran massal untuk kelasnya sendiri.'
        USING ERRCODE = '42501';
    END IF;
    v_actor_role := 'Wali Kelas';
    v_status := 'Menunggu';
  ELSE
    v_actor_role := 'Admin TU';
    v_status := 'Diterima';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Masukkan minimal satu nominal setoran di atas Rp 0.'
      USING ERRCODE = '22023';
  END IF;

  -- Validasi dan deduplikasi daftar input dalam memori (tanpa temp table agar
  -- aman terhadap search_path = '' dan PgBouncer transaction pooling)
  DECLARE
    v_pairs jsonb := '[]'::jsonb;
    v_seen text[] := ARRAY[]::text[];
  BEGIN
    FOR v_elem IN SELECT * FROM jsonb_array_elements(p_items)
    LOOP
      v_student_id := NULLIF(btrim(COALESCE(v_elem ->> 'student_id', v_elem ->> 'studentId', '')), '');
      v_amount_text := btrim(COALESCE(v_elem ->> 'amount', ''));
      IF v_student_id IS NULL OR v_amount_text !~ '^[0-9]+$' THEN
        CONTINUE;
      END IF;
      v_amount := v_amount_text::bigint;
      IF v_amount <= 0 THEN
        CONTINUE;
      END IF;

      IF v_student_id = ANY(v_seen) THEN
        RAISE EXCEPTION 'Siswa % muncul lebih dari sekali dalam satu setoran massal.', v_student_id
          USING ERRCODE = '22023';
      END IF;

      v_seen := array_append(v_seen, v_student_id);
      v_pairs := v_pairs || jsonb_build_array(
        jsonb_build_object('student_id', v_student_id, 'amount', v_amount)
      );
    END LOOP;

    IF jsonb_array_length(v_pairs) = 0 THEN
      RAISE EXCEPTION 'Masukkan minimal satu nominal setoran di atas Rp 0.'
        USING ERRCODE = '22023';
    END IF;

    v_created_at := private.make_wib_timestamp(v_tx_date, now());

    -- Kunci & proses siswa dalam urutan student_id terurut untuk mencegah deadlock
    FOR v_row IN
      SELECT
        (elem ->> 'student_id') AS student_id,
        (elem ->> 'amount')::bigint AS amount
      FROM jsonb_array_elements(v_pairs) AS elem
      ORDER BY (elem ->> 'student_id') ASC
    LOOP
      SELECT * INTO v_student
      FROM public.students s
      WHERE s.id = v_row.student_id
        AND s.active = true
        AND s.class_id = v_class.id
      FOR UPDATE;

      IF NOT FOUND THEN
        RAISE EXCEPTION 'Siswa % tidak aktif atau bukan anggota kelas %.', v_row.student_id, v_class.name
          USING ERRCODE = '22023';
      END IF;

      v_receipt_no := private.next_receipt_no(v_tx_date, 0);
      v_tx_id := 'tx-' || replace(gen_random_uuid()::text, '-', '');

      INSERT INTO public.transactions (
        id, receipt_no, student_id, student_name, student_nis,
        class_id, class_name, type, amount, edited,
        actor_name, actor_role, actor_user_id, status, note,
        transaction_date, created_at
      )
      VALUES (
        v_tx_id, v_receipt_no, v_student.id, v_student.name, v_student.nis,
        v_class.id, v_class.name, 'Setor', v_row.amount, false,
        v_ctx.display_name, v_actor_role, v_ctx.user_id, v_status,
        'Input cepat kelas ' || v_class.name,
        v_tx_date, v_created_at
      );

      UPDATE public.students
      SET
        balance = balance + v_row.amount,
        saved_today = CASE
          WHEN v_tx_date = private.wib_today() THEN true
          ELSE saved_today
        END
      WHERE id = v_student.id;

      v_count := v_count + 1;
      v_total := v_total + v_row.amount;
      v_created_ids := array_append(v_created_ids, v_tx_id);
    END LOOP;
  END;

  PERFORM private.touch_last_synced();

  RETURN jsonb_build_object(
    'count', v_count,
    'total', v_total,
    'date_key', v_tx_date::text,
    'transaction_ids', to_jsonb(v_created_ids)
  );
END;
$$;

-- 7.3 Edit transaksi + pencatatan otomatis ke audit_logs
CREATE OR REPLACE FUNCTION public.edit_transaction(
  p_transaction_id text,
  p_new_amount bigint,
  p_reason text,
  p_transaction_date date DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_tx public.transactions%ROWTYPE;
  v_student public.students%ROWTYPE;
  v_next_date date;
  v_next_note text;
  v_amount_changed boolean;
  v_date_changed boolean;
  v_note_changed boolean;
  v_delta bigint;
  v_new_balance bigint;
  v_actor_role text;
  v_updated_tx public.transactions%ROWTYPE;
  v_audit_id text;
  v_next_created_at timestamptz;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  IF p_new_amount IS NULL OR p_new_amount <= 0 THEN
    RAISE EXCEPTION 'Nominal baru harus lebih dari Rp 0.'
      USING ERRCODE = '22023';
  END IF;

  IF char_length(v_reason) < 5 THEN
    RAISE EXCEPTION 'Alasan perubahan wajib diisi minimal 5 karakter.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tx
  FROM public.transactions t
  WHERE t.id = p_transaction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ctx.role = 'wali_kelas' THEN
    IF private.normalize_class_key(v_tx.class_id) <> private.normalize_class_key(v_ctx.class_id) THEN
      RAISE EXCEPTION 'Wali Kelas hanya dapat mengedit transaksi kelasnya sendiri.'
        USING ERRCODE = '42501';
    END IF;
    v_actor_role := 'Wali Kelas';
  ELSE
    v_actor_role := 'Admin TU';
  END IF;

  v_next_date := COALESCE(p_transaction_date, v_tx.transaction_date);
  IF v_next_date > private.wib_today() THEN
    RAISE EXCEPTION 'Tanggal transaksi tidak boleh melebihi hari ini.'
      USING ERRCODE = '22023';
  END IF;

  v_next_note := CASE
    WHEN p_note IS NULL THEN v_tx.note
    ELSE NULLIF(btrim(p_note), '')
  END;

  v_amount_changed := (v_tx.amount <> p_new_amount);
  v_date_changed := (v_next_date <> v_tx.transaction_date);
  v_note_changed := (COALESCE(v_next_note, '') <> COALESCE(v_tx.note, ''));

  IF NOT v_amount_changed AND NOT v_date_changed AND NOT v_note_changed THEN
    RAISE EXCEPTION 'Belum ada perubahan pada nominal, tanggal, atau catatan.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_student
  FROM public.students s
  WHERE s.id = v_tx.student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data siswa terkait tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  v_delta := p_new_amount - v_tx.amount;
  v_new_balance := CASE
    WHEN v_tx.type = 'Setor' THEN v_student.balance + v_delta
    ELSE v_student.balance - v_delta
  END;

  IF v_new_balance < 0 THEN
    RAISE EXCEPTION 'Perubahan ini membuat saldo siswa menjadi negatif.'
      USING ERRCODE = '22023';
  END IF;

  v_next_created_at := CASE
    WHEN v_date_changed THEN private.make_wib_timestamp(v_next_date, v_tx.created_at)
    ELSE v_tx.created_at
  END;

  UPDATE public.transactions
  SET
    original_amount = CASE
      WHEN edited AND original_amount IS NOT NULL THEN original_amount
      ELSE v_tx.amount
    END,
    amount = p_new_amount,
    note = v_next_note,
    transaction_date = v_next_date,
    created_at = v_next_created_at,
    edited = true,
    edit_reason = v_reason
  WHERE id = v_tx.id
  RETURNING * INTO v_updated_tx;

  UPDATE public.students
  SET balance = v_new_balance
  WHERE id = v_student.id;

  IF v_date_changed AND v_tx.type = 'Setor' THEN
    PERFORM private.refresh_student_saved_today(v_student.id);
  END IF;

  v_audit_id := 'aud-' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.audit_logs (
    id, action, transaction_id, receipt_no, student_name, student_nis,
    class_id, class_name, actor_name, actor_role, actor_user_id,
    previous_amount, new_amount, reason, acknowledged
  )
  VALUES (
    v_audit_id, 'edit', v_tx.id, v_tx.receipt_no, v_tx.student_name, v_tx.student_nis,
    v_tx.class_id, v_tx.class_name, v_ctx.display_name, v_actor_role, v_ctx.user_id,
    v_tx.amount, p_new_amount, v_reason, false
  );

  PERFORM private.touch_last_synced();

  RETURN to_jsonb(v_updated_tx) || jsonb_build_object(
    'is_today', (v_updated_tx.transaction_date = private.wib_today()),
    'student_balance', v_new_balance,
    'audit_log_id', v_audit_id
  );
END;
$$;

-- 7.4 Hapus transaksi + pemulihan saldo + pencatatan permanen ke audit_logs
CREATE OR REPLACE FUNCTION public.delete_transaction(
  p_transaction_id text,
  p_reason text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_reason text := btrim(COALESCE(p_reason, ''));
  v_tx public.transactions%ROWTYPE;
  v_student public.students%ROWTYPE;
  v_new_balance bigint;
  v_actor_role text;
  v_audit_id text;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_reason) < 5 THEN
    RAISE EXCEPTION 'Alasan penghapusan wajib diisi minimal 5 karakter.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_tx
  FROM public.transactions t
  WHERE t.id = p_transaction_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ctx.role = 'wali_kelas' THEN
    IF private.normalize_class_key(v_tx.class_id) <> private.normalize_class_key(v_ctx.class_id) THEN
      RAISE EXCEPTION 'Wali Kelas hanya dapat menghapus transaksi kelasnya sendiri.'
        USING ERRCODE = '42501';
    END IF;
    v_actor_role := 'Wali Kelas';
  ELSE
    v_actor_role := 'Admin TU';
  END IF;

  SELECT * INTO v_student
  FROM public.students s
  WHERE s.id = v_tx.student_id
  FOR UPDATE;

  IF FOUND THEN
    IF v_tx.type = 'Setor' AND (v_student.balance - v_tx.amount) < 0 THEN
      RAISE EXCEPTION 'Setoran tidak dapat dihapus karena dana sudah ditarik sehingga saldo akan negatif.'
        USING ERRCODE = '22023';
    END IF;

    v_new_balance := CASE
      WHEN v_tx.type = 'Setor' THEN GREATEST(0, v_student.balance - v_tx.amount)
      ELSE v_student.balance + v_tx.amount
    END;
  END IF;

  v_audit_id := 'aud-' || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.audit_logs (
    id, action, transaction_id, receipt_no, student_name, student_nis,
    class_id, class_name, actor_name, actor_role, actor_user_id,
    previous_amount, new_amount, reason, acknowledged
  )
  VALUES (
    v_audit_id, 'delete', v_tx.id, v_tx.receipt_no, v_tx.student_name, v_tx.student_nis,
    v_tx.class_id, v_tx.class_name, v_ctx.display_name, v_actor_role, v_ctx.user_id,
    v_tx.amount, 0, v_reason, false
  );

  DELETE FROM public.transactions WHERE id = v_tx.id;

  IF v_student.id IS NOT NULL THEN
    UPDATE public.students
    SET balance = v_new_balance
    WHERE id = v_student.id;

    IF v_tx.type = 'Setor' AND v_tx.transaction_date = private.wib_today() THEN
      PERFORM private.refresh_student_saved_today(v_student.id);
    END IF;
  END IF;

  PERFORM private.touch_last_synced();

  RETURN jsonb_build_object(
    'deleted_transaction_id', v_tx.id,
    'audit_log_id', v_audit_id,
    'student_balance', v_new_balance
  );
END;
$$;

-- 7.5 Verifikasi rekonsiliasi kas fisik (khusus Admin TU)
CREATE OR REPLACE FUNCTION public.verify_transaction(p_transaction_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_tx public.transactions%ROWTYPE;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak memverifikasi kas fisik.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.transactions
  SET status = 'Diterima'
  WHERE id = p_transaction_id
  RETURNING * INTO v_tx;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  PERFORM private.touch_last_synced();
  RETURN to_jsonb(v_tx) || jsonb_build_object('is_today', (v_tx.transaction_date = private.wib_today()));
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_class_pending(p_class_id text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak memverifikasi kas fisik.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.transactions
  SET status = 'Diterima'
  WHERE private.normalize_class_key(class_id) = private.normalize_class_key(p_class_id)
    AND status = 'Menunggu';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count > 0 THEN
    PERFORM private.touch_last_synced();
  END IF;
  RETURN v_count;
END;
$$;

CREATE OR REPLACE FUNCTION public.verify_all_pending()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_count integer := 0;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak memverifikasi kas fisik.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.transactions
  SET status = 'Diterima'
  WHERE status = 'Menunggu';

  GET DIAGNOSTICS v_count = ROW_COUNT;
  IF v_count > 0 THEN
    PERFORM private.touch_last_synced();
  END IF;
  RETURN v_count;
END;
$$;

-- 7.6 Tinjau log audit (khusus Admin TU)
CREATE OR REPLACE FUNCTION public.acknowledge_audit(p_audit_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_row public.audit_logs%ROWTYPE;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() WHERE role = 'admin_tu' LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak meninjau log audit.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.audit_logs
  SET
    acknowledged = true,
    acknowledged_by = v_ctx.user_id,
    acknowledged_at = COALESCE(acknowledged_at, now())
  WHERE id = p_audit_id
  RETURNING * INTO v_row;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Log audit tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  RETURN to_jsonb(v_row);
END;
$$;

CREATE OR REPLACE FUNCTION public.acknowledge_all_audits()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_count integer := 0;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() WHERE role = 'admin_tu' LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak meninjau log audit.'
      USING ERRCODE = '42501';
  END IF;

  UPDATE public.audit_logs
  SET
    acknowledged = true,
    acknowledged_by = v_ctx.user_id,
    acknowledged_at = COALESCE(acknowledged_at, now())
  WHERE acknowledged = false;

  GET DIAGNOSTICS v_count = ROW_COUNT;
  RETURN v_count;
END;
$$;

-- 7.7 CRUD Siswa (terkunci ke kelas sendiri untuk Wali Kelas; balance aman)
CREATE OR REPLACE FUNCTION public.add_student(
  p_nis text,
  p_name text,
  p_class_id text,
  p_parent_name text DEFAULT 'Wali Murid',
  p_parent_phone text DEFAULT '-',
  p_initial_balance bigint DEFAULT 0,
  p_status text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_nis text := btrim(COALESCE(p_nis, ''));
  v_name text := btrim(COALESCE(p_name, ''));
  v_class public.classes%ROWTYPE;
  v_balance bigint := GREATEST(COALESCE(p_initial_balance, 0), 0);
  v_actor_role text;
  v_status text;
  v_student public.students%ROWTYPE;
  v_student_id text;
  v_tx_date date := private.wib_today();
  v_tx_id text;
  v_receipt_no text;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  IF v_nis !~ '^[0-9]{4,10}$' THEN
    RAISE EXCEPTION 'NIS harus terdiri dari 4–10 angka.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.students s WHERE s.nis = v_nis) THEN
    RAISE EXCEPTION 'NIS % sudah terdaftar.', v_nis
      USING ERRCODE = '23505';
  END IF;

  IF char_length(v_name) < 2 THEN
    RAISE EXCEPTION 'Nama siswa wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_class
  FROM public.classes c
  WHERE private.normalize_class_key(c.id) = private.normalize_class_key(p_class_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kelas tidak valid.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ctx.role = 'wali_kelas' THEN
    IF private.normalize_class_key(v_class.id) <> private.normalize_class_key(v_ctx.class_id) THEN
      RAISE EXCEPTION 'Wali Kelas hanya dapat menambahkan siswa ke kelasnya sendiri.'
        USING ERRCODE = '42501';
    END IF;
    v_actor_role := 'Wali Kelas';
    v_status := 'Menunggu';
  ELSE
    v_actor_role := 'Admin TU';
    v_status := COALESCE(p_status, 'Diterima');
    IF v_status NOT IN ('Diterima', 'Menunggu') THEN
      RAISE EXCEPTION 'Status transaksi awal tidak valid.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  v_student_id := 's-' || replace(gen_random_uuid()::text, '-', '');

  INSERT INTO public.students (
    id, nis, name, class_id, class_name, balance,
    parent_name, parent_phone, active, saved_today
  )
  VALUES (
    v_student_id,
    v_nis,
    v_name,
    v_class.id,
    v_class.name,
    v_balance,
    COALESCE(NULLIF(btrim(COALESCE(p_parent_name, '')), ''), 'Wali Murid'),
    COALESCE(NULLIF(btrim(COALESCE(p_parent_phone, '')), ''), '-'),
    true,
    (v_balance > 0)
  )
  RETURNING * INTO v_student;

  IF v_balance > 0 THEN
    v_tx_id := 'tx-' || replace(gen_random_uuid()::text, '-', '');
    v_receipt_no := private.next_receipt_no(v_tx_date, 0);

    INSERT INTO public.transactions (
      id, receipt_no, student_id, student_name, student_nis,
      class_id, class_name, type, amount, edited,
      actor_name, actor_role, actor_user_id, status, note,
      transaction_date, created_at
    )
    VALUES (
      v_tx_id, v_receipt_no, v_student.id, v_student.name, v_student.nis,
      v_class.id, v_class.name, 'Setor', v_balance, false,
      v_ctx.display_name, v_actor_role, v_ctx.user_id, v_status,
      'Saldo awal pendaftaran',
      v_tx_date, private.make_wib_timestamp(v_tx_date, now())
    );
  END IF;

  PERFORM private.touch_last_synced();
  RETURN to_jsonb(v_student);
END;
$$;

CREATE OR REPLACE FUNCTION public.update_student(
  p_id text,
  p_nis text,
  p_name text,
  p_class_id text,
  p_parent_name text,
  p_parent_phone text,
  p_active boolean
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_existing public.students%ROWTYPE;
  v_nis text := btrim(COALESCE(p_nis, ''));
  v_name text := btrim(COALESCE(p_name, ''));
  v_target_class_id text;
  v_class public.classes%ROWTYPE;
  v_updated public.students%ROWTYPE;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.students s
  WHERE s.id = p_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data siswa tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ctx.role = 'wali_kelas' THEN
    IF private.normalize_class_key(v_existing.class_id) <> private.normalize_class_key(v_ctx.class_id) THEN
      RAISE EXCEPTION 'Wali Kelas hanya dapat mengubah siswa kelasnya sendiri.'
        USING ERRCODE = '42501';
    END IF;
    -- Kunci perpindahan kelas bagi Wali Kelas
    v_target_class_id := v_existing.class_id;
  ELSE
    v_target_class_id := p_class_id;
  END IF;

  IF v_nis !~ '^[0-9]{4,10}$' THEN
    RAISE EXCEPTION 'NIS harus terdiri dari 4–10 angka.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.students s WHERE s.id <> p_id AND s.nis = v_nis) THEN
    RAISE EXCEPTION 'NIS % sudah digunakan siswa lain.', v_nis
      USING ERRCODE = '23505';
  END IF;

  IF char_length(v_name) < 2 THEN
    RAISE EXCEPTION 'Nama siswa wajib diisi minimal 2 karakter.'
      USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_class
  FROM public.classes c
  WHERE private.normalize_class_key(c.id) = private.normalize_class_key(v_target_class_id)
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Kelas tidak valid.'
      USING ERRCODE = 'P0002';
  END IF;

  UPDATE public.students
  SET
    nis = v_nis,
    name = v_name,
    class_id = v_class.id,
    class_name = CASE WHEN COALESCE(p_active, true) THEN v_class.name ELSE 'Alumni' END,
    parent_name = COALESCE(NULLIF(btrim(COALESCE(p_parent_name, '')), ''), 'Wali Murid'),
    parent_phone = COALESCE(NULLIF(btrim(COALESCE(p_parent_phone, '')), ''), '-'),
    active = COALESCE(p_active, true)
  WHERE id = p_id
  RETURNING * INTO v_updated;

  -- Sinkronkan snapshot nama & NIS pada riwayat transaksi siswa (selaras dengan SavingsContext.tsx)
  IF v_updated.name IS DISTINCT FROM v_existing.name
     OR v_updated.nis IS DISTINCT FROM v_existing.nis THEN
    UPDATE public.transactions
    SET
      student_name = v_updated.name,
      student_nis = v_updated.nis
    WHERE student_id = p_id;
  END IF;

  PERFORM private.touch_last_synced();
  RETURN to_jsonb(v_updated);
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_student(p_student_id text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_existing public.students%ROWTYPE;
  v_removed_tx_count integer := 0;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Autentikasi diperlukan atau akun tidak aktif.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing
  FROM public.students s
  WHERE s.id = p_student_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data siswa tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF v_ctx.role = 'wali_kelas'
     AND private.normalize_class_key(v_existing.class_id) <> private.normalize_class_key(v_ctx.class_id) THEN
    RAISE EXCEPTION 'Wali Kelas hanya dapat menghapus siswa kelasnya sendiri.'
      USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)::integer INTO v_removed_tx_count
  FROM public.transactions t
  WHERE t.student_id = p_student_id;

  DELETE FROM public.students WHERE id = p_student_id;

  PERFORM private.touch_last_synced();
  RETURN jsonb_build_object(
    'student', to_jsonb(v_existing),
    'removed_tx_count', v_removed_tx_count
  );
END;
$$;

-- 7.8 CRUD Wali Kelas & Kelas (khusus Admin TU)
CREATE OR REPLACE FUNCTION public.add_teacher_class(
  p_class_name text,
  p_grade smallint,
  p_room text,
  p_teacher_name text,
  p_teacher_short_name text DEFAULT NULL,
  p_phone text DEFAULT '-'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_class_name text := upper(btrim(COALESCE(p_class_name, '')));
  v_teacher_name text := btrim(COALESCE(p_teacher_name, ''));
  v_short_name text;
  v_phone text := COALESCE(NULLIF(btrim(COALESCE(p_phone, '')), ''), '-');
  v_room text;
  v_class_count integer;
  v_class_id text;
  v_teacher_id text;
  v_class public.classes%ROWTYPE;
  v_teacher public.teachers%ROWTYPE;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak menambah kelas atau wali kelas.'
      USING ERRCODE = '42501';
  END IF;

  IF char_length(v_teacher_name) < 2 THEN
    RAISE EXCEPTION 'Nama wali kelas wajib diisi minimal 2 karakter.'
      USING ERRCODE = '22023';
  END IF;

  IF v_class_name = '' THEN
    RAISE EXCEPTION 'Nama kelas wajib diisi (contoh: 1C atau 7A).'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (SELECT 1 FROM public.classes c WHERE upper(btrim(c.name)) = v_class_name) THEN
    RAISE EXCEPTION 'Kelas % sudah terdaftar.', v_class_name
      USING ERRCODE = '23505';
  END IF;

  IF p_grade IS NULL OR p_grade < 1 OR p_grade > 12 THEN
    RAISE EXCEPTION 'Tingkat kelas harus antara 1 sampai 12.'
      USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*)::integer INTO v_class_count FROM public.classes;
  v_room := COALESCE(NULLIF(btrim(COALESCE(p_room, '')), ''), 'R. ' || p_grade::text || '0' || (v_class_count + 1)::text);
  v_short_name := COALESCE(NULLIF(btrim(COALESCE(p_teacher_short_name, '')), ''), private.derive_short_name(v_teacher_name));

  v_class_id := regexp_replace(v_class_name, '\s+', '-', 'g');
  IF EXISTS (SELECT 1 FROM public.classes c WHERE c.id = v_class_id) THEN
    v_class_id := v_class_id || '-' || left(replace(gen_random_uuid()::text, '-', ''), 6);
  END IF;

  v_teacher_id := 't-' || left(replace(gen_random_uuid()::text, '-', ''), 12);

  INSERT INTO public.classes (
    id, name, grade, teacher_id, teacher_name, teacher_short_name, room
  )
  VALUES (
    v_class_id, v_class_name, p_grade, NULL, v_teacher_name, v_short_name, v_room
  )
  RETURNING * INTO v_class;

  INSERT INTO public.teachers (
    id, name, short_name, phone, class_id, class_name
  )
  VALUES (
    v_teacher_id, v_teacher_name, v_short_name, v_phone, v_class.id, v_class.name
  )
  RETURNING * INTO v_teacher;

  UPDATE public.classes
  SET teacher_id = v_teacher.id
  WHERE id = v_class.id
  RETURNING * INTO v_class;

  PERFORM private.touch_last_synced();
  RETURN jsonb_build_object(
    'teacher', to_jsonb(v_teacher),
    'school_class', to_jsonb(v_class)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.update_teacher_class(
  p_teacher_id text,
  p_class_id text,
  p_class_name text,
  p_grade smallint,
  p_room text,
  p_teacher_name text,
  p_teacher_short_name text DEFAULT NULL,
  p_phone text DEFAULT '-'
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_class public.classes%ROWTYPE;
  v_class_name text := upper(btrim(COALESCE(p_class_name, '')));
  v_teacher_name text := btrim(COALESCE(p_teacher_name, ''));
  v_short_name text;
  v_phone text := COALESCE(NULLIF(btrim(COALESCE(p_phone, '')), ''), '-');
  v_room text;
  v_resolved_teacher_id text;
  v_class public.classes%ROWTYPE;
  v_teacher public.teachers%ROWTYPE;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak mengubah kelas atau wali kelas.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_existing_class
  FROM public.classes c
  WHERE c.id = p_class_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data kelas tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF char_length(v_teacher_name) < 2 THEN
    RAISE EXCEPTION 'Nama wali kelas wajib diisi minimal 2 karakter.'
      USING ERRCODE = '22023';
  END IF;

  IF v_class_name = '' THEN
    RAISE EXCEPTION 'Nama kelas wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.classes c
    WHERE c.id <> p_class_id
      AND upper(btrim(c.name)) = v_class_name
  ) THEN
    RAISE EXCEPTION 'Nama kelas % sudah digunakan kelas lain.', v_class_name
      USING ERRCODE = '23505';
  END IF;

  IF p_grade IS NULL OR p_grade < 1 OR p_grade > 12 THEN
    RAISE EXCEPTION 'Tingkat kelas harus antara 1 sampai 12.'
      USING ERRCODE = '22023';
  END IF;

  v_room := COALESCE(NULLIF(btrim(COALESCE(p_room, '')), ''), v_existing_class.room);
  v_short_name := COALESCE(NULLIF(btrim(COALESCE(p_teacher_short_name, '')), ''), private.derive_short_name(v_teacher_name));

  SELECT t.id INTO v_resolved_teacher_id
  FROM public.teachers t
  WHERE t.class_id = v_existing_class.id
  LIMIT 1;

  IF v_resolved_teacher_id IS NULL THEN
    v_resolved_teacher_id := 't-' || left(replace(gen_random_uuid()::text, '-', ''), 12);
    INSERT INTO public.teachers (id, name, short_name, phone, class_id, class_name)
    VALUES (v_resolved_teacher_id, v_teacher_name, v_short_name, v_phone, v_existing_class.id, v_class_name)
    RETURNING * INTO v_teacher;
  ELSE
    UPDATE public.teachers
    SET
      name = v_teacher_name,
      short_name = v_short_name,
      phone = v_phone,
      class_id = v_existing_class.id,
      class_name = v_class_name
    WHERE id = v_resolved_teacher_id
    RETURNING * INTO v_teacher;
  END IF;

  UPDATE public.classes
  SET
    name = v_class_name,
    grade = p_grade,
    teacher_id = v_teacher.id,
    teacher_name = v_teacher_name,
    teacher_short_name = v_short_name,
    room = v_room
  WHERE id = v_existing_class.id
  RETURNING * INTO v_class;

  IF v_class_name IS DISTINCT FROM v_existing_class.name THEN
    UPDATE public.students
    SET class_name = v_class_name
    WHERE active = true AND class_id = v_existing_class.id;

    UPDATE public.transactions
    SET class_name = v_class_name
    WHERE class_id = v_existing_class.id;
  END IF;

  PERFORM private.touch_last_synced();
  RETURN jsonb_build_object(
    'teacher', to_jsonb(v_teacher),
    'school_class', to_jsonb(v_class)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_teacher(p_teacher_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak menghapus wali kelas.'
      USING ERRCODE = '42501';
  END IF;

  DELETE FROM public.teachers WHERE id = p_teacher_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data wali kelas tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  -- FK ON DELETE SET NULL + trigger classes_reset_unassigned_teacher otomatis
  -- mengembalikan label kelas ke "Belum ditugaskan".
  PERFORM private.touch_last_synced();
  RETURN true;
END;
$$;

CREATE OR REPLACE FUNCTION public.delete_empty_class(p_class_id text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_class public.classes%ROWTYPE;
  v_active_count integer := 0;
  v_total_students integer := 0;
  v_class_count integer := 0;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak menghapus kelas.'
      USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_class
  FROM public.classes c
  WHERE c.id = p_class_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Data kelas tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*)::integer INTO v_class_count FROM public.classes;
  IF v_class_count <= 1 THEN
    RAISE EXCEPTION 'Minimal harus terdapat 1 kelas aktif.'
      USING ERRCODE = '22023';
  END IF;

  SELECT
    COUNT(*) FILTER (WHERE s.active)::integer,
    COUNT(*)::integer
  INTO v_active_count, v_total_students
  FROM public.students s
  WHERE s.class_id = p_class_id;

  IF v_active_count > 0 THEN
    RAISE EXCEPTION 'Kelas % masih memiliki % siswa aktif. Pindahkan siswa terlebih dahulu.', v_class.name, v_active_count
      USING ERRCODE = '22023';
  END IF;

  IF v_total_students > 0 OR EXISTS (SELECT 1 FROM public.transactions t WHERE t.class_id = p_class_id) THEN
    RAISE EXCEPTION 'Kelas % masih terhubung dengan arsip Alumni atau riwayat transaksi sehingga tidak dapat dihapus permanen.', v_class.name
      USING ERRCODE = '23503';
  END IF;

  DELETE FROM public.classes WHERE id = p_class_id;
  PERFORM private.touch_last_synced();
  RETURN true;
END;
$$;

-- 7.9 Kenaikan kelas massal (khusus Admin TU, atomik tanpa efek berantai)
-- Format p_mapping: {"1 MADINAH": "2 SHAFA", "6 AL AQSA": "ALUMNI", ...}
CREATE OR REPLACE FUNCTION public.run_batch_promotion(p_mapping jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_ctx record;
  v_settings public.app_settings%ROWTYPE;
  v_key text;
  v_val text;
  v_affected integer := 0;
  v_year_match text[];
  v_next_year_start integer;
  v_next_academic_year text;
  v_promotion_id uuid;
BEGIN
  SELECT * INTO v_ctx FROM private.current_auth_ctx() WHERE role = 'admin_tu' LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak menjalankan kenaikan kelas massal.'
      USING ERRCODE = '42501';
  END IF;

  IF p_mapping IS NULL OR jsonb_typeof(p_mapping) <> 'object' THEN
    RAISE EXCEPTION 'Pemetaan kenaikan kelas tidak valid.'
      USING ERRCODE = '22023';
  END IF;

  -- Validasi semua kelas tujuan terlebih dahulu
  FOR v_key, v_val IN SELECT * FROM jsonb_each_text(p_mapping)
  LOOP
    IF v_val IS NULL OR btrim(v_val) = '' THEN
      CONTINUE;
    END IF;
    IF upper(btrim(v_val)) <> 'ALUMNI'
       AND NOT EXISTS (SELECT 1 FROM public.classes c WHERE c.id = v_val) THEN
      RAISE EXCEPTION 'Kelas tujuan "%" tidak ditemukan.', v_val
        USING ERRCODE = 'P0002';
    END IF;
  END LOOP;

  SELECT * INTO v_settings
  FROM public.app_settings
  WHERE id = 1
  FOR UPDATE;

  -- Satu perintah UPDATE membaca snapshot class_id awal, sehingga pemetaan
  -- berjenjang (1->2, 2->3) aman tanpa menumpuk siswa di kelas yang sama.
  WITH mapping_rows AS (
    SELECT m.key AS from_class_id, m.value AS target_class_id
    FROM jsonb_each_text(p_mapping) m
    WHERE m.value IS NOT NULL
      AND btrim(m.value) <> ''
      AND m.value <> m.key
  )
  UPDATE public.students s
  SET
    class_id = CASE
      WHEN upper(btrim(mr.target_class_id)) = 'ALUMNI' THEN s.class_id
      ELSE mr.target_class_id
    END,
    class_name = CASE
      WHEN upper(btrim(mr.target_class_id)) = 'ALUMNI' THEN 'Alumni'
      ELSE c.name
    END,
    active = (upper(btrim(mr.target_class_id)) <> 'ALUMNI')
  FROM mapping_rows mr
  LEFT JOIN public.classes c ON c.id = mr.target_class_id
  WHERE s.active = true
    AND s.class_id = mr.from_class_id;

  GET DIAGNOSTICS v_affected = ROW_COUNT;

  v_year_match := regexp_match(v_settings.academic_year, '(\d{4})');
  v_next_year_start := COALESCE(v_year_match[1]::integer, 2026) + 1;
  v_next_academic_year := CASE
    WHEN v_affected > 0 THEN 'TA ' || v_next_year_start::text || '/' || (v_next_year_start + 1)::text
    ELSE v_settings.academic_year
  END;

  IF v_affected > 0 THEN
    UPDATE public.app_settings
    SET
      academic_year = v_next_academic_year,
      last_synced_at = now()
    WHERE id = 1;
  END IF;

  INSERT INTO public.class_promotions (
    from_academic_year, to_academic_year, mapping, affected_count,
    actor_name, actor_user_id
  )
  VALUES (
    v_settings.academic_year, v_next_academic_year, p_mapping, v_affected,
    v_ctx.display_name, v_ctx.user_id
  )
  RETURNING id INTO v_promotion_id;

  RETURN jsonb_build_object(
    'promotion_id', v_promotion_id,
    'affected_count', v_affected,
    'from_academic_year', v_settings.academic_year,
    'to_academic_year', v_next_academic_year
  );
END;
$$;

-- 7.10 Ringkasan KPI Dashboard Admin TU (cepat di sisi server)
CREATE OR REPLACE FUNCTION public.get_dashboard_metrics()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := private.wib_today();
  v_result jsonb;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak mengakses metrik dashboard sekolah.'
      USING ERRCODE = '42501';
  END IF;

  SELECT jsonb_build_object(
    'total_school_balance', COALESCE((SELECT SUM(s.balance) FROM public.students s WHERE s.active = true), 0)::bigint,
    'active_student_count', COALESCE((SELECT COUNT(*) FROM public.students s WHERE s.active = true), 0)::integer,
    'class_count', COALESCE((SELECT COUNT(*) FROM public.classes), 0)::integer,
    'today_deposits', COALESCE((SELECT SUM(t.amount) FROM public.transactions t WHERE t.transaction_date = v_today AND t.type = 'Setor'), 0)::bigint,
    'today_withdrawals', COALESCE((SELECT SUM(t.amount) FROM public.transactions t WHERE t.transaction_date = v_today AND t.type = 'Tarik'), 0)::bigint,
    'today_withdrawal_count', COALESCE((SELECT COUNT(*) FROM public.transactions t WHERE t.transaction_date = v_today AND t.type = 'Tarik'), 0)::integer,
    'active_class_count_today', COALESCE((SELECT COUNT(DISTINCT t.class_id) FROM public.transactions t WHERE t.transaction_date = v_today AND t.type = 'Setor'), 0)::integer,
    'pending_cash_amount', COALESCE((SELECT SUM(t.amount) FROM public.transactions t WHERE t.status = 'Menunggu'), 0)::bigint,
    'pending_count', COALESCE((SELECT COUNT(*) FROM public.transactions t WHERE t.status = 'Menunggu'), 0)::integer,
    'unread_audit_count', COALESCE((SELECT COUNT(*) FROM public.audit_logs a WHERE a.acknowledged = false), 0)::integer,
    'total_bank_deposited', COALESCE((SELECT SUM(b.amount) FROM public.bank_deposits b), 0)::bigint,
    'today_wib', v_today::text
  )
  INTO v_result;

  RETURN v_result;
END;
$$;

-- 7.11 Seri grafik tren Setor vs Tarik (khusus Admin TU: '7H', '30H', 'Semester')
CREATE OR REPLACE FUNCTION public.get_trend_chart_data(p_period text DEFAULT '30H')
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_today date := private.wib_today();
  v_max_date date;
  v_points jsonb;
BEGIN
  IF NOT private.is_active_admin_tu() THEN
    RAISE EXCEPTION 'Hanya Admin Tata Usaha yang berhak mengakses data grafik tren sekolah.'
      USING ERRCODE = '42501';
  END IF;

  IF p_period NOT IN ('7H', '30H', 'Semester') THEN
    RAISE EXCEPTION 'Periode grafik harus 7H, 30H, atau Semester.'
      USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(MAX(t.transaction_date), v_today) INTO v_max_date
  FROM public.transactions t;

  IF p_period = '7H' THEN
    WITH buckets AS (
      SELECT gs::date AS d
      FROM generate_series(v_max_date - 6, v_max_date, interval '1 day') AS gs
    ),
    agg AS (
      SELECT
        b.d,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Setor'), 0) AS dep,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Tarik'), 0) AS wd
      FROM buckets b
      LEFT JOIN public.transactions t ON t.transaction_date = b.d
      GROUP BY b.d
    )
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'label', to_char(a.d, 'DD/MM'),
        'deposit', round(a.dep / 1000000.0, 2),
        'withdrawal', round(a.wd / 1000000.0, 2)
      ) ORDER BY a.d
    ), '[]'::jsonb)
    INTO v_points
    FROM agg a;

  ELSIF p_period = '30H' THEN
    WITH buckets AS (
      SELECT
        (v_max_date - ((5 - i) * 5 + 4))::date AS d_start,
        (v_max_date - ((5 - i) * 5))::date AS d_end
      FROM generate_series(0, 5) AS i
    ),
    agg AS (
      SELECT
        b.d_start,
        b.d_end,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Setor'), 0) AS dep,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Tarik'), 0) AS wd
      FROM buckets b
      LEFT JOIN public.transactions t
        ON t.transaction_date BETWEEN b.d_start AND b.d_end
      GROUP BY b.d_start, b.d_end
    )
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'label', to_char(a.d_start, 'DD/MM') || '–' || to_char(a.d_end, 'DD/MM'),
        'deposit', round(a.dep / 1000000.0, 2),
        'withdrawal', round(a.wd / 1000000.0, 2)
      ) ORDER BY a.d_start
    ), '[]'::jsonb)
    INTO v_points
    FROM agg a;

  ELSE
    WITH buckets AS (
      SELECT date_trunc('month', gs)::date AS m_start
      FROM generate_series(
        date_trunc('month', v_max_date) - interval '5 months',
        date_trunc('month', v_max_date),
        interval '1 month'
      ) AS gs
    ),
    agg AS (
      SELECT
        b.m_start,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Setor'), 0) AS dep,
        COALESCE(SUM(t.amount) FILTER (WHERE t.type = 'Tarik'), 0) AS wd
      FROM buckets b
      LEFT JOIN public.transactions t
        ON date_trunc('month', t.transaction_date)::date = b.m_start
      GROUP BY b.m_start
    )
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'label', to_char(a.m_start, 'Mon YY'),
        'deposit', round(a.dep / 1000000.0, 2),
        'withdrawal', round(a.wd / 1000000.0, 2)
      ) ORDER BY a.m_start
    ), '[]'::jsonb)
    INTO v_points
    FROM agg a;
  END IF;

  RETURN jsonb_build_object(
    'period', p_period,
    'max_date', v_max_date::text,
    'data', v_points
  );
END;
$$;

-- =============================================================================
-- 8. HAK AKSES EKSPLISIT (DATA API SUPABASE 2026 — LEAST PRIVILEGE)
-- =============================================================================

-- Cabut semua default privilege dari PUBLIC dan anon
REVOKE ALL ON TABLE public.app_settings FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.classes FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.teachers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.students FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.transactions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.audit_logs FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.bank_deposits FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.class_promotions FROM PUBLIC, anon, authenticated;

REVOKE ALL ON TABLE public.transactions_v FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.students_v FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.class_summary_v FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.monthly_reconciliation_v FROM PUBLIC, anon, authenticated;

-- Grant minimal untuk authenticated (setiap baris tetap difilter RLS!)
GRANT SELECT, UPDATE ON public.app_settings TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.classes TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.teachers TO authenticated;
GRANT SELECT ON public.students TO authenticated;          -- mutasi via RPC
GRANT SELECT ON public.transactions TO authenticated;      -- mutasi via RPC
GRANT SELECT ON public.audit_logs TO authenticated;        -- mutasi via RPC
GRANT SELECT, INSERT, UPDATE, DELETE ON public.bank_deposits TO authenticated;
GRANT SELECT ON public.class_promotions TO authenticated;  -- mutasi via RPC

GRANT SELECT ON public.transactions_v TO authenticated;
GRANT SELECT ON public.students_v TO authenticated;
GRANT SELECT ON public.class_summary_v TO authenticated;
GRANT SELECT ON public.monthly_reconciliation_v TO authenticated;

-- Cabut semua EXECUTE fungsi private dari PUBLIC dan anon; izinkan hanya helper RLS
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA private FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION private.is_active_admin_tu() TO authenticated;
GRANT EXECUTE ON FUNCTION private.active_wali_class_key() TO authenticated;

-- Cabut semua EXECUTE fungsi RPC public dari PUBLIC dan anon; berikan hanya ke authenticated
REVOKE ALL ON FUNCTION public.record_transaction(text, text, bigint, text, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.record_bulk_deposits(text, jsonb, date) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.edit_transaction(text, bigint, text, date, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_transaction(text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_transaction(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_class_pending(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.verify_all_pending() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.acknowledge_audit(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.acknowledge_all_audits() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_student(text, text, text, text, text, bigint, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_student(text, text, text, text, text, text, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_student(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.add_teacher_class(text, smallint, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_teacher_class(text, text, text, smallint, text, text, text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_teacher(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.delete_empty_class(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.run_batch_promotion(jsonb) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_dashboard_metrics() FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_trend_chart_data(text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.record_transaction(text, text, bigint, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.record_bulk_deposits(text, jsonb, date) TO authenticated;
GRANT EXECUTE ON FUNCTION public.edit_transaction(text, bigint, text, date, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_transaction(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_transaction(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_class_pending(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.verify_all_pending() TO authenticated;
GRANT EXECUTE ON FUNCTION public.acknowledge_audit(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.acknowledge_all_audits() TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_student(text, text, text, text, text, bigint, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_student(text, text, text, text, text, text, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_student(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.add_teacher_class(text, smallint, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.update_teacher_class(text, text, text, smallint, text, text, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_teacher(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.delete_empty_class(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.run_batch_promotion(jsonb) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_dashboard_metrics() TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_trend_chart_data(text) TO authenticated;

-- Pastikan service_role tetap memiliki akses penuh untuk Edge Functions / skrip admin server-side
GRANT ALL ON TABLE
  public.app_settings,
  public.classes,
  public.teachers,
  public.students,
  public.transactions,
  public.audit_logs,
  public.bank_deposits,
  public.class_promotions
TO service_role;

GRANT SELECT ON
  public.transactions_v,
  public.students_v,
  public.class_summary_v,
  public.monthly_reconciliation_v
TO service_role;

-- =============================================================================
-- 9. SUPABASE REALTIME (OPSIONAL — TETAP MENGHORMATI RLS)
-- =============================================================================

DO $$
DECLARE
  v_table text;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    FOREACH v_table IN ARRAY ARRAY[
      'classes',
      'teachers',
      'students',
      'transactions',
      'audit_logs',
      'bank_deposits',
      'app_settings'
    ]
    LOOP
      IF NOT EXISTS (
        SELECT 1
        FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime'
          AND schemaname = 'public'
          AND tablename = v_table
      ) THEN
        EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', v_table);
      END IF;
    END LOOP;
  END IF;
END $$;

COMMIT;

-- =============================================================================
-- LANGKAH SELANJUTNYA SETELAH MENJALANKAN schema.sql
-- =============================================================================
-- 1. Pastikan ada minimal 1 akun Admin TU di Authentication -> Users
--    (email: adminsd@auth.attintabsis.id, Auto Confirm aktif) dengan app_metadata:
--      {
--        "role": "admin_tu",
--        "username": "adminsd",
--        "display_name": "Admin Tata Usaha"
--      }
-- 2. Deploy Edge Function manajemen akun wali kelas:
--      supabase functions deploy manage-wali-accounts --no-verify-jwt
--    (lihat supabase/README.md untuk detail secret opsional)
-- 3. Opsional: impor data awal Excel (18 kelas, 13 wali kelas, 465 siswa,
--    9.187 transaksi dari src/data/excelSeedData.json) ke tabel public.*
-- 4. Hubungkan src/context/SavingsContext.tsx ke Supabase Client + RPC di atas.
-- =============================================================================
