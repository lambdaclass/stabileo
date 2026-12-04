//! Stabileo Native Parallel Nonlinear Dynamic & 149-EQ IDA CLI (`stabileo_ida`).
//!
//! Native-only binary target (`--features parallel`, non-`wasm32`). For WebAssembly
//! builds, compile the `dedaliano-engine` library target (`--lib`).
//!
//! Subcommands (generated from one authoritative command/handler table):
//!   verify-oracle <opensees_unit_oracle.json> <catalog_149eq.bin>
//!   run-suite <catalog_149eq.bin> <out_flagship_c_json>
//!   append-cgl <catalog_149eq.bin> <existing_out.json>
//!   run-v3 <catalog_149eq.bin> <out_v3.json>
//!   run-v4-supplement <catalog_149eq.bin> <out_v4_supp.json> <out_static_supp.json>

#[cfg(target_arch = "wasm32")]
compile_error!(
    "stabileo_ida is a native-only CLI binary (requires native filesystem I/O and Rayon); \
     compile the library target (`--lib`) for wasm32-unknown-unknown."
);

#[cfg(not(target_arch = "wasm32"))]
mod native_cli {
    use dedaliano_engine::solver::nonlinear_dynamic::{
        bracket_record_collapse, bracket_record_collapse_with_options, compute_intensity_scale,
        default_time_history_intervals, design_3bay_smf, design_8st_omega_upper_base_w14x120,
        load_catalog_bin, refine_accel_preserving_ramp, run_ida_suite, run_ida_suite_rel,
        sdof_sa_exact_checked, try_design_3bay_smf, AiscSection, ComplianceAudit, DampingMode,
        DesignVariant, GroundMotionRecord, IdaBracketConfig, IdaSuiteResult, MechanismTraceResult,
        PushoverResult, RecordBracketResult, RecordBracketStatus, SmfDesignConfig, SmfDesignSpec,
        SmfModel2D, SynchronizedRoofTrace, G_ACC, IMK_CONSTITUTIVE_VARIANT,
    };
    use rayon::prelude::*;
    use serde::{Deserialize, Serialize};
    use std::collections::BTreeMap;
    use std::env;
    use std::ffi::OsString;
    use std::fmt::Write as _;
    use std::fs::{self, File, OpenOptions};
    use std::io::{BufWriter, Read, Write};
    use std::path::{Path, PathBuf};
    use std::str::FromStr;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::Instant;

    const PKG_VERSION: &str = env!("CARGO_PKG_VERSION");
    const CAMPAIGN_FORMAT_V2_FIXED7: &str = "flagship_c_v2_fixed7";
    const CAMPAIGN_FORMAT_V3_RELTOL1PCT: &str = "flagship_c_v3_reltol1pct";
    /// Maximum JSON input document size accepted by CLI readers (128 MiB).
    const MAX_JSON_BYTES: u64 = 128 * 1024 * 1024;

    type SubcommandHandler = fn(&[OsString]) -> Result<(), String>;

    struct SubcommandSpec {
        name: &'static str,
        usage_args: &'static str,
        expected_args: usize,
        handler: SubcommandHandler,
    }

    /// Single authoritative subcommand table storing usage metadata, arity, and
    /// handler function pointers together (eliminating separate dispatch matches).
    const SUBCOMMANDS: &[SubcommandSpec] = &[
        SubcommandSpec {
            name: "verify-oracle",
            usage_args: "<oracle.json> <catalog.bin>",
            expected_args: 2,
            handler: |a| cmd_verify_oracle(&PathBuf::from(&a[0]), &PathBuf::from(&a[1])),
        },
        SubcommandSpec {
            name: "run-suite",
            usage_args: "<catalog.bin> <out.json>",
            expected_args: 2,
            handler: |a| cmd_run_suite(&PathBuf::from(&a[0]), &PathBuf::from(&a[1])),
        },
        SubcommandSpec {
            name: "append-cgl",
            usage_args: "<catalog.bin> <existing_out.json>",
            expected_args: 2,
            handler: |a| cmd_append_cgl(&PathBuf::from(&a[0]), &PathBuf::from(&a[1])),
        },
        SubcommandSpec {
            name: "run-v3",
            usage_args: "<catalog.bin> <out_v3.json>",
            expected_args: 2,
            handler: |a| cmd_run_v3(&PathBuf::from(&a[0]), &PathBuf::from(&a[1])),
        },
        SubcommandSpec {
            name: "run-v4-supplement",
            usage_args: "<catalog.bin> <out_v4_supp.json> <out_static_supp.json>",
            expected_args: 3,
            handler: |a| {
                cmd_run_v4_supplement(
                    &PathBuf::from(&a[0]),
                    &PathBuf::from(&a[1]),
                    &PathBuf::from(&a[2]),
                )
            },
        },
    ];

    fn print_usage() {
        eprintln!("Stabileo IDA CLI v{PKG_VERSION}");
        eprintln!("Usage:");
        for spec in SUBCOMMANDS {
            eprintln!("  stabileo_ida {} {}", spec.name, spec.usage_args);
        }
    }

    static TMP_COUNTER: AtomicU64 = AtomicU64::new(0);

    /// RAII guard removing a temporary or lock file on drop ONLY if we created and own it.
    struct OwnedFileGuard {
        path: PathBuf,
        armed: bool,
    }

    impl OwnedFileGuard {
        fn new(path: PathBuf) -> Self {
            Self { path, armed: true }
        }

        fn disarm(&mut self) {
            self.armed = false;
        }
    }

    impl Drop for OwnedFileGuard {
        fn drop(&mut self) {
            if self.armed {
                let _ = fs::remove_file(&self.path);
            }
        }
    }

    /// Best-effort parent directory `sync_all` on Unix for crash-durable atomic rename.
    fn sync_parent_dir(parent: &Path) {
        #[cfg(unix)]
        {
            if let Ok(dir) = File::open(parent) {
                let _ = dir.sync_all();
            }
        }
        #[cfg(not(unix))]
        {
            let _ = parent;
        }
    }

    /// A fully written and `sync_all`'d temporary file staged in `dest`'s parent directory,
    /// ready for atomic rename publication. Cleans up its temp file automatically if dropped
    /// before [`Self::commit`].
    struct StagedAtomicFile {
        dest: PathBuf,
        parent: PathBuf,
        tmp_path: PathBuf,
        guard: OwnedFileGuard,
    }

    impl StagedAtomicFile {
        fn commit(mut self) -> Result<(), String> {
            if let Err(e) = fs::rename(&self.tmp_path, &self.dest) {
                return Err(format!(
                    "Failed atomically replacing {} from {}: {e}",
                    self.dest.display(),
                    self.tmp_path.display()
                ));
            }
            self.guard.disarm();
            sync_parent_dir(&self.parent);
            Ok(())
        }
    }

    /// Acquire a brand-new temporary file in `parent` using `create_new(true)` with bounded
    /// collision retries, arming cleanup ONLY after ownership is established so colliding
    /// pre-existing files are NEVER deleted.
    fn create_owned_temp_file(
        parent: &Path,
        base_fname: &str,
    ) -> Result<(File, PathBuf, OwnedFileGuard), String> {
        const MAX_TMP_ATTEMPTS: u32 = 64;
        let pid = std::process::id();
        for attempt in 0..MAX_TMP_ATTEMPTS {
            let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
            let tmp_path = if attempt == 0 {
                parent.join(format!(".{base_fname}.tmp.{pid}.{seq}"))
            } else {
                parent.join(format!(".{base_fname}.tmp.{pid}.{seq}.r{attempt}"))
            };
            match OpenOptions::new().write(true).create_new(true).open(&tmp_path) {
                Ok(file) => {
                    let guard = OwnedFileGuard::new(tmp_path.clone());
                    return Ok((file, tmp_path, guard));
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => continue,
                Err(e) => {
                    return Err(format!(
                        "Failed creating temporary file {}: {e}",
                        tmp_path.display()
                    ));
                }
            }
        }
        Err(format!(
            "Exhausted {MAX_TMP_ATTEMPTS} unique temporary filename attempts in {}",
            parent.display()
        ))
    }

    /// Streaming writer adapter that computes an exact 128-bit FNV-1a digest over all
    /// written bytes while forwarding to an underlying writer without holding a full-file copy.
    struct HashingWriter<W: Write> {
        inner: W,
        hasher: Fnv128,
        bytes_written: u64,
    }

    impl<W: Write> HashingWriter<W> {
        fn new(inner: W) -> Self {
            Self {
                inner,
                hasher: Fnv128::new(),
                bytes_written: 0,
            }
        }

        fn finish(mut self) -> std::io::Result<(W, String, u64)> {
            self.inner.flush()?;
            Ok((self.inner, self.hasher.finish_hex(), self.bytes_written))
        }
    }

    impl<W: Write> Write for HashingWriter<W> {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            let n = self.inner.write(buf)?;
            self.hasher.update_bytes(&buf[..n]);
            self.bytes_written = self.bytes_written.saturating_add(n as u64);
            Ok(n)
        }

        fn flush(&mut self) -> std::io::Result<()> {
            self.inner.flush()
        }
    }

    /// Stage a serializable JSON value directly into a newly created temp file next to `dest`,
    /// streaming UTF-8 JSON bytes through a buffered writer + 128-bit FNV hasher and calling
    /// `sync_all` before returning `(staged_handle, fnv128_hex)`.
    fn stage_temp_json<T: Serialize>(
        dest: &Path,
        value: &T,
    ) -> Result<(StagedAtomicFile, String), String> {
        if fs::metadata(dest).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Destination path {} is an existing directory",
                dest.display()
            ));
        }
        let parent = dest
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."))
            .to_path_buf();
        let fname = dest
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("output.json");

        let (file, tmp_path, guard) = create_owned_temp_file(&parent, fname)?;
        let mut hw = HashingWriter::new(BufWriter::new(file));
        if let Err(e) = serde_json::to_writer_pretty(&mut hw, value) {
            return Err(format!(
                "Failed serializing JSON to temporary file {}: {e}",
                tmp_path.display()
            ));
        }
        let (bw, digest, _) = hw.finish().map_err(|e| {
            format!(
                "Failed flushing temporary file {}: {e}",
                tmp_path.display()
            )
        })?;
        let file = bw.into_inner().map_err(|e| {
            format!(
                "Failed finalizing buffered writer for {}: {}",
                tmp_path.display(),
                e.error()
            )
        })?;
        file.sync_all().map_err(|e| {
            format!(
                "Failed syncing temporary file {}: {e}",
                tmp_path.display()
            )
        })?;
        drop(file);
        Ok((
            StagedAtomicFile {
                dest: dest.to_path_buf(),
                parent,
                tmp_path,
                guard,
            },
            digest,
        ))
    }

    /// Stage `content` into a newly created temp file next to `dest`, syncing file data
    /// before returning the staged handle.
    #[cfg(test)]
    fn stage_temp_file(dest: &Path, content: &str) -> Result<StagedAtomicFile, String> {
        if fs::metadata(dest).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Destination path {} is an existing directory",
                dest.display()
            ));
        }
        let parent = dest
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."))
            .to_path_buf();
        let fname = dest
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("output.json");

        let (mut file, tmp_path, guard) = create_owned_temp_file(&parent, fname)?;
        let write_res = (|| -> std::io::Result<()> {
            file.write_all(content.as_bytes())?;
            file.sync_all()?;
            Ok(())
        })();
        drop(file);
        if let Err(e) = write_res {
            return Err(format!(
                "Failed writing temporary file {}: {e}",
                tmp_path.display()
            ));
        }
        Ok(StagedAtomicFile {
            dest: dest.to_path_buf(),
            parent,
            tmp_path,
            guard,
        })
    }

    /// Atomically write `content` to `dest` via a newly owned temporary file in the same
    /// directory followed by `sync_all`, `rename`, and best-effort parent-dir `sync_all`.
    #[cfg(test)]
    fn write_file_atomic(dest: &Path, content: &str) -> Result<(), String> {
        stage_temp_file(dest, content)?.commit()
    }

    /// Atomically publish a JSON document to `dest` while holding the destination's
    /// exclusive sidecar `.lock` so all CLI publishers coordinate safely.
    #[cfg(test)]
    fn publish_json_locked<T: Serialize>(dest: &Path, value: &T) -> Result<(), String> {
        let _lock = acquire_exclusive_lock(dest)?;
        let (staged, _) = stage_temp_json(dest, value)?;
        staged.commit()
    }

    /// Bounded UTF-8 file read returning `(content, fnv128_hex, byte_len)`, rejecting
    /// inputs exceeding `max_bytes` before parsing.
    fn read_file_bounded_utf8(path: &Path, max_bytes: u64) -> Result<(String, String, u64), String> {
        let file = File::open(path)
            .map_err(|e| format!("Failed opening {}: {e}", path.display()))?;
        let mut buf = Vec::new();
        let limit = max_bytes
            .checked_add(1)
            .ok_or_else(|| "Byte limit overflow".to_string())?;
        file.take(limit)
            .read_to_end(&mut buf)
            .map_err(|e| format!("Failed reading {}: {e}", path.display()))?;
        if (buf.len() as u64) > max_bytes {
            return Err(format!(
                "Input file {} exceeds maximum JSON budget of {} bytes",
                path.display(),
                max_bytes
            ));
        }
        let byte_len = buf.len() as u64;
        let digest = fnv128_hex(&buf);
        let text = String::from_utf8(buf)
            .map_err(|e| format!("File {} is not valid UTF-8: {e}", path.display()))?;
        Ok((text, digest, byte_len))
    }

    /// Streaming 128-bit FNV-1a file digest using a fixed 8 KiB stack buffer (never loads
    /// the whole file into RAM), optionally enforcing a byte budget.
    fn hash_file_fnv128_streaming(
        path: &Path,
        max_bytes: Option<u64>,
    ) -> Result<(String, u64), String> {
        let mut file = File::open(path)
            .map_err(|e| format!("Failed opening {} for hashing: {e}", path.display()))?;
        let mut hasher = Fnv128::new();
        let mut total = 0u64;
        let mut chunk = [0u8; 8192];
        loop {
            let n = file
                .read(&mut chunk)
                .map_err(|e| format!("Failed reading {} for hashing: {e}", path.display()))?;
            if n == 0 {
                break;
            }
            total = total
                .checked_add(n as u64)
                .ok_or_else(|| "File byte counter overflow".to_string())?;
            if let Some(lim) = max_bytes {
                if total > lim {
                    return Err(format!(
                        "File {} exceeds maximum allowed size of {lim} bytes",
                        path.display()
                    ));
                }
            }
            hasher.update_bytes(&chunk[..n]);
        }
        Ok((hasher.finish_hex(), total))
    }

    /// Acquire an exclusive sidecar lock file next to `target` using `create_new(true)`,
    /// preventing concurrent read-modify-write races.
    fn acquire_exclusive_lock(target: &Path) -> Result<OwnedFileGuard, String> {
        let parent = target
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        let fname = target
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("target.json");
        let lock_path = parent.join(format!(".{fname}.lock"));
        let mut f = OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&lock_path)
            .map_err(|e| {
                if e.kind() == std::io::ErrorKind::AlreadyExists {
                    format!(
                        "Exclusive lock {} already exists (concurrent update in progress or stale lock)",
                        lock_path.display()
                    )
                } else {
                    format!("Failed creating lock {}: {e}", lock_path.display())
                }
            })?;
        let guard = OwnedFileGuard::new(lock_path);
        let _ = writeln!(f, "pid={}", std::process::id());
        let _ = f.sync_all();
        Ok(guard)
    }

    /// Deterministic dual-stream FNV-1a 128-bit digest for catalog identity and
    /// conflict-safe read-modify-write generation verification.
    struct Fnv128 {
        h1: u64,
        h2: u64,
    }

    impl Fnv128 {
        fn new() -> Self {
            Self {
                h1: 0xcbf2_9ce4_8422_2325,
                h2: 0xaf63_dc4c_8601_ec8c,
            }
        }

        fn update_bytes(&mut self, bytes: &[u8]) {
            for &b in bytes {
                self.h1 ^= b as u64;
                self.h1 = self.h1.wrapping_mul(0x0000_0100_0000_01b3);
                self.h2 ^= (b ^ 0x5a) as u64;
                self.h2 = self.h2.wrapping_mul(0x0000_0100_0000_01b3);
                self.h2 = self.h2.rotate_left(7);
            }
        }

        fn update_u64(&mut self, v: u64) {
            self.update_bytes(&v.to_le_bytes());
        }

        fn update_str(&mut self, s: &str) {
            self.update_u64(s.len() as u64);
            self.update_bytes(s.as_bytes());
        }

        fn finish_hex(self) -> String {
            format!("{:016x}{:016x}", self.h1, self.h2)
        }
    }

    fn fnv128_hex(bytes: &[u8]) -> String {
        let mut h = Fnv128::new();
        h.update_bytes(bytes);
        h.finish_hex()
    }

    /// Exact 128-bit content fingerprint over the entire catalog: record order, IDs,
    /// event/regime grouping metadata, `dt_s` bits, sample lengths, and every sample bit.
    fn compute_catalog_fingerprint(catalog: &[GroundMotionRecord]) -> String {
        let mut h = Fnv128::new();
        h.update_str("stabileo_catalog_v1");
        h.update_u64(catalog.len() as u64);
        for rec in catalog {
            h.update_str(&rec.record_id);
            h.update_str(&rec.event_id);
            h.update_str(&rec.regime);
            h.update_u64(rec.dt_s.to_bits());
            h.update_u64(rec.accel_ms2.len() as u64);
            for &a in &rec.accel_ms2 {
                h.update_u64(a.to_bits());
            }
        }
        h.finish_hex()
    }

    /// Normalize a path for alias comparison (canonicalizing existing files, resolving
    /// symlink targets including dangling symlinks, or canonicalizing parent dir + leaf).
    fn normalize_path_key(p: &Path) -> Result<PathBuf, String> {
        if p.exists() {
            return fs::canonicalize(p)
                .map_err(|e| format!("Failed canonicalizing {}: {e}", p.display()));
        }
        let abs = if p.is_absolute() {
            p.to_path_buf()
        } else {
            env::current_dir()
                .map_err(|e| format!("Failed reading cwd: {e}"))?
                .join(p)
        };
        // If `p` is a dangling symlink, resolve its target relative to its canonical parent
        if fs::symlink_metadata(&abs).is_ok_and(|m| m.file_type().is_symlink()) {
            if let Ok(target) = fs::read_link(&abs) {
                let parent = abs
                    .parent()
                    .filter(|par| !par.as_os_str().is_empty())
                    .unwrap_or_else(|| Path::new("."));
                let joined = if target.is_absolute() {
                    target
                } else {
                    parent.join(target)
                };
                if let (Some(tp), Some(tf)) = (joined.parent(), joined.file_name()) {
                    let ctp = if tp.exists() {
                        fs::canonicalize(tp).unwrap_or_else(|_| tp.to_path_buf())
                    } else {
                        tp.to_path_buf()
                    };
                    return Ok(ctp.join(tf));
                }
            }
        }
        let parent = abs
            .parent()
            .ok_or_else(|| format!("Invalid path without parent: {}", p.display()))?;
        let fname = abs
            .file_name()
            .ok_or_else(|| format!("Invalid path without filename: {}", p.display()))?;
        let canon_parent = if parent.exists() {
            fs::canonicalize(parent)
                .map_err(|e| format!("Failed canonicalizing {}: {e}", parent.display()))?
        } else {
            parent.to_path_buf()
        };
        Ok(canon_parent.join(fname))
    }

    /// Check whether two existing directory entries refer to the same underlying inode or
    /// directory entry (including hard links and dangling symlinks on Unix).
    ///
    /// Platform note: on Unix, `(dev, ino)` from both `metadata` (target identity) and
    /// `symlink_metadata` (link/entry identity, catching case-folded spellings of a dangling
    /// symlink) gives exact kernel file identity. On non-Unix targets without Win32
    /// `GetFileInformationByHandle` FFI, canonical path equality is used as a best-effort check.
    fn same_existing_file(a: &Path, b: &Path) -> bool {
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;
            if let (Ok(ma), Ok(mb)) = (fs::metadata(a), fs::metadata(b)) {
                if ma.dev() == mb.dev() && ma.ino() == mb.ino() {
                    return true;
                }
            }
            if let (Ok(la), Ok(lb)) = (fs::symlink_metadata(a), fs::symlink_metadata(b)) {
                if la.dev() == lb.dev() && la.ino() == lb.ino() {
                    return true;
                }
            }
            false
        }
        #[cfg(not(unix))]
        {
            if let (Ok(ca), Ok(cb)) = (fs::canonicalize(a), fs::canonicalize(b)) {
                return ca == cb;
            }
            false
        }
    }

    /// Reject colliding input/output paths (including symlink, dangling-symlink, and hard-link aliases).
    fn ensure_distinct_paths(a: &Path, b: &Path, label_a: &str, label_b: &str) -> Result<(), String> {
        let ka = normalize_path_key(a)?;
        let kb = normalize_path_key(b)?;
        if ka == kb || same_existing_file(a, b) {
            return Err(format!(
                "Path collision: {label_a} ({}) and {label_b} ({}) resolve to the same file",
                a.display(),
                b.display(),
            ));
        }
        Ok(())
    }

    /// Probe whether two leaf names collide under `parent_dir`'s filesystem equivalence rules
    /// (case folding, Unicode NFC/NFD normalization, etc.) strictly inside a PRIVATE unique
    /// probe namespace (`.stabileo-idprobe-{pid}-{seq}-*`) so public destination paths are
    /// NEVER created, truncated, or unlinked by this check.
    fn probe_same_dir_leaf_collision(
        parent_dir: &Path,
        leaf_a: &str,
        leaf_b: &str,
    ) -> Result<bool, String> {
        let pid = std::process::id();
        let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let prefix = format!(".stabileo-idprobe-{pid}-{seq}-");
        // Prefer exact prefixed leaf probes when safely under typical 255-byte NAME_MAX;
        // otherwise fall back to a private case-sensitivity probe (`A` vs `a`).
        if prefix.len() + leaf_a.len().max(leaf_b.len()) <= 220 {
            let probe_a = parent_dir.join(format!("{prefix}{leaf_a}"));
            let probe_b = parent_dir.join(format!("{prefix}{leaf_b}"));
            let _guard_a = match OpenOptions::new().write(true).create_new(true).open(&probe_a) {
                Ok(_) => OwnedFileGuard::new(probe_a.clone()),
                Err(e) => {
                    return Err(format!(
                        "Cannot probe destination directory {}: {e}",
                        parent_dir.display()
                    ));
                }
            };
            match OpenOptions::new().write(true).create_new(true).open(&probe_b) {
                Ok(_) => {
                    let _guard_b = OwnedFileGuard::new(probe_b.clone());
                    Ok(same_existing_file(&probe_a, &probe_b))
                }
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => Ok(true),
                Err(e) => Err(format!(
                    "Cannot probe destination directory {}: {e}",
                    parent_dir.display()
                )),
            }
        } else {
            let probe_upper = parent_dir.join(format!("{prefix}A"));
            let probe_lower = parent_dir.join(format!("{prefix}a"));
            let _guard_u = OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&probe_upper)
                .map(|_| OwnedFileGuard::new(probe_upper.clone()))
                .map_err(|e| {
                    format!(
                        "Cannot probe destination directory {}: {e}",
                        parent_dir.display()
                    )
                })?;
            let case_insensitive =
                match OpenOptions::new().write(true).create_new(true).open(&probe_lower) {
                    Ok(_) => {
                        let _guard_l = OwnedFileGuard::new(probe_lower.clone());
                        same_existing_file(&probe_upper, &probe_lower)
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => true,
                    Err(e) => {
                        return Err(format!(
                            "Cannot probe destination directory {}: {e}",
                            parent_dir.display()
                        ));
                    }
                };
            Ok(case_insensitive && leaf_a.to_lowercase() == leaf_b.to_lowercase())
        }
    }

    /// Verify that two output destination paths are valid non-directory paths and genuinely
    /// distinct under the target filesystem's identity rules (catching symlinks, dangling
    /// symlinks, hard links, and case-insensitive / Unicode-normalizing collisions) WITHOUT
    /// ever creating or unlinking files at the public destination paths `a` or `b`.
    fn ensure_distinct_output_pair(
        a: &Path,
        b: &Path,
        label_a: &str,
        label_b: &str,
    ) -> Result<(), String> {
        if fs::metadata(a).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Destination {label_a} ({}) is an existing directory",
                a.display()
            ));
        }
        if fs::metadata(b).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Destination {label_b} ({}) is an existing directory",
                b.display()
            ));
        }
        ensure_distinct_paths(a, b, label_a, label_b)?;

        let ka = normalize_path_key(a)?;
        let kb = normalize_path_key(b)?;
        if let (Some(pa), Some(pb), Some(la), Some(lb)) = (
            ka.parent(),
            kb.parent(),
            ka.file_name().and_then(|s| s.to_str()),
            kb.file_name().and_then(|s| s.to_str()),
        ) {
            if pa == pb && pa.exists() && probe_same_dir_leaf_collision(pa, la, lb)? {
                return Err(format!(
                    "Filesystem identity collision (e.g., case-insensitive/normalized leaf match): \
                     {label_a} ({}) and {label_b} ({}) resolve to the same destination entry",
                    a.display(),
                    b.display()
                ));
            }
        }
        Ok(())
    }

    /// Build a unique record lookup map, rejecting duplicate `record_id`s upfront.
    fn build_unique_record_map(
        catalog: &[GroundMotionRecord],
    ) -> Result<BTreeMap<&str, &GroundMotionRecord>, String> {
        let mut map = BTreeMap::new();
        for rec in catalog {
            if map.insert(rec.record_id.as_str(), rec).is_some() {
                return Err(format!("Duplicate record_id '{}' in catalog", rec.record_id));
            }
        }
        Ok(map)
    }

    /// Preflight required record IDs before running expensive suites.
    fn preflight_records<'a>(
        rec_map: &BTreeMap<&str, &'a GroundMotionRecord>,
        required_ids: &[&str],
    ) -> Result<(), String> {
        let missing: Vec<&str> = required_ids
            .iter()
            .copied()
            .filter(|rid| !rec_map.contains_key(rid))
            .collect();
        if !missing.is_empty() {
            return Err(format!(
                "Missing required catalog record_id(s): {}",
                missing.join(", ")
            ));
        }
        Ok(())
    }

    /// Subsample a paired curve `(x, y)` preserving index 0, every `stride`-th sample,
    /// the FIRST strict peak index of `y` (by `|y|` when `use_abs` is true, or signed `y`
    /// when `false`), and the final achieved point in strictly ascending index order.
    ///
    /// Using first strict maximum (`>`) aligns tie-breaking identically with
    /// `BasicTraceObserver::on_accepted_substep` and `SmfModel2D::run_pushover`.
    fn subsample_curve_preserving_peak_and_end(
        x: &[f64],
        y: &[f64],
        stride: usize,
        use_abs: bool,
    ) -> (Vec<f64>, Vec<f64>) {
        let n = x.len().min(y.len());
        if n == 0 {
            return (Vec::new(), Vec::new());
        }
        let st = stride.max(1);
        let mut peak_idx = 0usize;
        let mut peak_metric = if use_abs { y[0].abs() } else { y[0] };
        for (i, &val) in y[..n].iter().enumerate().skip(1) {
            let m = if use_abs { val.abs() } else { val };
            if m > peak_metric {
                peak_metric = m;
                peak_idx = i;
            }
        }
        let mut idxs: Vec<usize> = (0..n).step_by(st).collect();
        if !idxs.contains(&peak_idx) {
            idxs.push(peak_idx);
        }
        if !idxs.contains(&(n - 1)) {
            idxs.push(n - 1);
        }
        idxs.sort_unstable();
        idxs.dedup();
        let xs = idxs.iter().map(|&i| x[i]).collect();
        let ys = idxs.iter().map(|&i| y[i]).collect();
        (xs, ys)
    }

    fn compact_pushover(po: &PushoverResult, stride: usize) -> PushoverResult {
        let (roof_disp_m, v_base_n) =
            subsample_curve_preserving_peak_and_end(&po.roof_disp_m, &po.v_base_n, stride, false);
        PushoverResult {
            roof_disp_m,
            v_base_n,
            v_max_n: po.v_max_n,
            v_max_roof_disp_m: po.v_max_roof_disp_m,
            converged_to_target: po.converged_to_target,
            achieved_roof_drift: po.achieved_roof_drift,
            max_force_res_rel: po.max_force_res_rel,
        }
    }

    fn parse_model_key(mkey: &str) -> Result<(usize, DesignVariant, &str), String> {
        let (h_str, var_str) = mkey
            .split_once('_')
            .ok_or_else(|| format!("Malformed oracle model key '{mkey}' (expected '<N>st_<variant>')"))?;
        let n_str = h_str
            .strip_suffix("st")
            .ok_or_else(|| format!("Malformed height prefix '{h_str}' in model key '{mkey}'"))?;
        let n: usize = n_str
            .parse()
            .map_err(|e| format!("Invalid story count '{n_str}' in model key '{mkey}': {e}"))?;
        if n == 0 {
            return Err(format!("Zero story count in model key '{mkey}'"));
        }
        let variant = DesignVariant::from_str(var_str)?;
        Ok((n, variant, var_str))
    }

    fn parse_oracle_damping(dname: &str) -> Result<DampingMode, String> {
        match dname {
            "modal" => Ok(DampingMode::Modal { zeta: 0.05 }),
            "rayleigh" | "rayleigh_tangent" => Ok(DampingMode::RayleighTangent { zeta: 0.05 }),
            other => Err(format!("Unrecognized oracle damping case '{other}'")),
        }
    }

    #[derive(Deserialize)]
    struct OracleFile {
        models: BTreeMap<String, OracleModel>,
    }

    #[derive(Deserialize)]
    struct OracleModel {
        damping_cases: BTreeMap<String, OracleDampingCase>,
    }

    #[derive(Deserialize)]
    struct OracleDampingCase {
        periods_s: Vec<f64>,
        #[serde(rename = "pushover_Vmax_N")]
        pushover_vmax_n: f64,
        #[serde(default)]
        pushover_roof_m: Option<Vec<f64>>,
        #[serde(default, rename = "pushover_Vbase_N")]
        pushover_vbase_n: Option<Vec<f64>>,
        eq_runs: BTreeMap<String, OracleEqRun>,
    }

    #[derive(Deserialize)]
    struct OracleEqRun {
        rid: String,
        sa_g: f64,
        sa_raw: f64,
        scale: f64,
        collapsed: bool,
        coll_story: usize,
        peak_idrs: Vec<f64>,
        roof_max_m: f64,
    }

    /// Strict OpenSeesPy 3.8.0 oracle verification:
    /// validates every model and damping case independently (rejecting empty `eq_runs`),
    /// checks pushover convergence to target, validates `sa_g` vs `sa_raw * scale / G_ACC`,
    /// enforces outcome/story/magnitude invariants on oracle rows, disables unused trace
    /// recording, and returns `Err` on any tolerance or invariant breach.
    fn cmd_verify_oracle(oracle_path: &Path, catalog_path: &Path) -> Result<(), String> {
        const PERIOD_TOL_PCT: f64 = 0.10;
        const SA_RAW_TOL_PCT: f64 = 0.10;
        const SA_G_CONSISTENCY_REL_TOL: f64 = 1e-4;
        const PUSHOVER_TOL_PCT: f64 = 0.50;
        const NONCOLL_IDR_TOL_PCT: f64 = 5.0;
        const NONCOLL_ROOF_TOL_PCT: f64 = 2.0;
        const ORACLE_COLLAPSE_IDR: f64 = 0.10;
        const MIN_REF_PUSHOVER_DRIFT: f64 = 0.01;
        const REF_PUSHOVER_VMAX_SAMPLING_TOL_PCT: f64 = 1.0;

        let (raw, oracle_digest, oracle_bytes) =
            read_file_bounded_utf8(oracle_path, MAX_JSON_BYTES)?;
        let oracle: OracleFile =
            serde_json::from_str(&raw).map_err(|e| format!("Parse oracle: {e}"))?;
        if oracle.models.is_empty() {
            return Err("Oracle file contains zero models".into());
        }
        let (catalog_digest, catalog_bytes) = hash_file_fnv128_streaming(catalog_path, None)?;
        let catalog = load_catalog_bin(catalog_path)?;
        let rec_map = build_unique_record_map(&catalog)?;

        println!("=============================================================================");
        println!("STABILEO v{PKG_VERSION} vs OPENSEESPY 3.8.0 UNIT-TEST ORACLE VERIFICATION");
        println!("  Constitutive variant : {IMK_CONSTITUTIVE_VARIANT}");
        println!(
            "  Oracle fixture       : {} ({oracle_bytes} B, fnv128={oracle_digest})",
            oracle_path.display()
        );
        println!(
            "  Catalog binary       : {} ({catalog_bytes} B, fnv128={catalog_digest})",
            catalog_path.display()
        );
        println!("=============================================================================");

        let mut max_period_err_pct = 0.0_f64;
        let mut max_pushover_err_pct = 0.0_f64;
        let mut max_idr_err_pct = 0.0_f64;
        let mut max_story_idr_err_pct = 0.0_f64;
        let mut max_roof_err_pct = 0.0_f64;
        let mut max_sa_raw_err_pct = 0.0_f64;
        let mut eq_count = 0usize;
        let mut eq_collapse_agree = 0usize;
        let mut eq_story_agree = 0usize;
        let mut failures: Vec<String> = Vec::new();

        for (mkey, mval) in &oracle.models {
            if mval.damping_cases.is_empty() {
                failures.push(format!("Model {mkey} has zero damping_cases"));
                continue;
            }
            let (n, variant, raw_var) = parse_model_key(mkey)?;
            let mut cfg = SmfDesignConfig::new(n, variant);
            cfg.variant_label = Some(raw_var.to_string());
            let spec = try_design_3bay_smf(&cfg)?;
            let model = SmfModel2D::build(spec)?;
            let h_tot = (n as f64) * model.spec().h_story;
            let po = model.run_pushover(0.005, 0.08)?;
            if po.max_force_res_rel.is_none() {
                failures.push(format!("{mkey}: pushover converged zero increments"));
            }

            let p_preview: Vec<String> = model
                .modal()
                .periods
                .iter()
                .take(3)
                .enumerate()
                .map(|(k, &t)| format!("T{}={t:.5}s", k + 1))
                .collect();
            println!(
                "\nModel {mkey}: eigen_res={:.2e} | {} | Vmax={:.1}kN",
                model.modal().max_eigen_residual,
                p_preview.join(" "),
                po.v_max_n / 1e3
            );

            for (dname, dcase) in &mval.damping_cases {
                let dmode = parse_oracle_damping(dname)?;
                if dcase.periods_s.is_empty() {
                    failures.push(format!("{mkey}/{dname}: empty periods_s"));
                }
                if dcase.periods_s.len() > model.modal().periods.len() {
                    failures.push(format!(
                        "{mkey}/{dname}: oracle has {} periods > model's {}",
                        dcase.periods_s.len(),
                        model.modal().periods.len()
                    ));
                }
                let mut p_err_max = 0.0_f64;
                for (k, &p_ref) in dcase.periods_s.iter().enumerate() {
                    if !p_ref.is_finite() || p_ref <= 0.0 {
                        failures.push(format!(
                            "{mkey}/{dname}: invalid reference period[{k}]={p_ref}"
                        ));
                        continue;
                    }
                    if k < model.modal().periods.len() {
                        let e = 100.0 * (model.modal().periods[k] - p_ref).abs() / p_ref;
                        p_err_max = p_err_max.max(e);
                    }
                }
                if !dcase.pushover_vmax_n.is_finite() || dcase.pushover_vmax_n <= 0.0 {
                    failures.push(format!(
                        "{mkey}/{dname}: invalid reference pushover_Vmax_N={}",
                        dcase.pushover_vmax_n
                    ));
                    continue;
                }
                // Enforce oracle-defined pushover stopping condition (or full convergence to 0.08 target):
                // - When the oracle supplies a reference curve (`pushover_roof_m`, `pushover_Vbase_N`),
                //   require Stabileo to pass the oracle's peak-strength drift AND either converge to
                //   the full 0.08 target, match the oracle's own stopping drift, or enter the verified
                //   descending post-peak softening branch (`v_last < 0.95 * v_max`), plus match the
                //   reference curve pointwise along their shared displacement domain.
                // - When no reference curve is provided, require strict `po.converged_to_target`.
                match (&dcase.pushover_roof_m, &dcase.pushover_vbase_n) {
                    (Some(ref_u), Some(ref_v)) => {
                        let non_decreasing = ref_u.windows(2).all(|w| w[1] >= w[0]);
                        let ref_u_end = ref_u.last().copied().unwrap_or(0.0);
                        let ref_end_drift = ref_u_end / h_tot;
                        let ref_v_max = ref_v.iter().copied().fold(f64::NEG_INFINITY, f64::max);
                        if ref_u.len() < 2
                            || ref_u.len() != ref_v.len()
                            || ref_u.iter().any(|v| !v.is_finite() || *v < 0.0)
                            || ref_v.iter().any(|v| !v.is_finite())
                            || !non_decreasing
                        {
                            failures.push(format!(
                                "{mkey}/{dname}: invalid or unordered reference pushover curve arrays"
                            ));
                        } else if ref_u_end <= 0.0 || ref_end_drift < MIN_REF_PUSHOVER_DRIFT {
                            failures.push(format!(
                                "{mkey}/{dname}: degenerate reference pushover coverage (end drift {ref_end_drift:.5} < {MIN_REF_PUSHOVER_DRIFT})"
                            ));
                        } else if !ref_v_max.is_finite()
                            || ref_v_max <= 0.0
                            || (100.0 * (ref_v_max - dcase.pushover_vmax_n).abs()
                                / dcase.pushover_vmax_n)
                                > REF_PUSHOVER_VMAX_SAMPLING_TOL_PCT
                        {
                            failures.push(format!(
                                "{mkey}/{dname}: reference pushover curve peak {ref_v_max:.1} N inconsistent with declared pushover_Vmax_N={:.1} N",
                                dcase.pushover_vmax_n
                            ));
                        } else {
                            let mut ref_peak_idx = 0usize;
                            let mut ref_peak_v = ref_v[0];
                            for (idx_r, &vr) in ref_v.iter().enumerate().skip(1) {
                                if vr > ref_peak_v {
                                    ref_peak_v = vr;
                                    ref_peak_idx = idx_r;
                                }
                            }
                            let ref_peak_drift = ref_u[ref_peak_idx] / h_tot;
                            let po_v_last = po.v_base_n.last().copied().unwrap_or(0.0);
                            let passed_peak_softening = po.achieved_roof_drift >= ref_peak_drift
                                && (po_v_last < 0.95 * po.v_max_n
                                    || po.achieved_roof_drift >= ref_end_drift * 0.98);
                            if !po.converged_to_target && !passed_peak_softening {
                                failures.push(format!(
                                    "{mkey}/{dname}: pushover terminated prematurely at drift {:.4} (oracle peak at {:.4}, end at {:.4})",
                                    po.achieved_roof_drift, ref_peak_drift, ref_end_drift
                                ));
                            }
                            // Verify pointwise pushover curve parity along shared converged prefix
                            let po_u_end = po.roof_disp_m.last().copied().unwrap_or(0.0);
                            let mut max_curve_err_pct = 0.0_f64;
                            for (&ur, &vr) in ref_u.iter().zip(ref_v.iter()) {
                                if ur > po_u_end + 1e-9 {
                                    break;
                                }
                                let idx = po
                                    .roof_disp_m
                                    .partition_point(|&u| u < ur)
                                    .min(po.roof_disp_m.len().saturating_sub(1));
                                let v_interp = if idx == 0 {
                                    po.v_base_n[0]
                                } else {
                                    let u0 = po.roof_disp_m[idx - 1];
                                    let u1 = po.roof_disp_m[idx];
                                    let v0 = po.v_base_n[idx - 1];
                                    let v1 = po.v_base_n[idx];
                                    if (u1 - u0).abs() > 1e-12 {
                                        let t = ((ur - u0) / (u1 - u0)).clamp(0.0, 1.0);
                                        v0 + t * (v1 - v0)
                                    } else {
                                        v1
                                    }
                                };
                                let err_pct =
                                    100.0 * (v_interp - vr).abs() / dcase.pushover_vmax_n;
                                max_curve_err_pct = max_curve_err_pct.max(err_pct);
                            }
                            if max_curve_err_pct > 2.0 {
                                failures.push(format!(
                                    "{mkey}/{dname}: pushover curve pointwise error {max_curve_err_pct:.3}% > 2.0%"
                                ));
                            }
                        }
                    }
                    (Some(_), None) | (None, Some(_)) => {
                        failures.push(format!(
                            "{mkey}/{dname}: partial oracle pushover curve (must provide both pushover_roof_m and pushover_Vbase_N)"
                        ));
                    }
                    (None, None) => {
                        if !po.converged_to_target {
                            failures.push(format!(
                                "{mkey}/{dname}: pushover failed to converge to target roof drift 0.08 (achieved {:.4})",
                                po.achieved_roof_drift
                            ));
                        }
                    }
                }
                let po_err =
                    100.0 * (po.v_max_n - dcase.pushover_vmax_n).abs() / dcase.pushover_vmax_n;
                max_period_err_pct = max_period_err_pct.max(p_err_max);
                max_pushover_err_pct = max_pushover_err_pct.max(po_err);
                if p_err_max > PERIOD_TOL_PCT {
                    failures.push(format!(
                        "{mkey}/{dname}: period error {p_err_max:.4}% > {PERIOD_TOL_PCT}%"
                    ));
                }
                if po_err > PUSHOVER_TOL_PCT {
                    failures.push(format!(
                        "{mkey}/{dname}: pushover Vmax error {po_err:.4}% > {PUSHOVER_TOL_PCT}%"
                    ));
                }
                println!(
                    "  [{dname:16}] max_period_err={p_err_max:.4}% | Vmax_err={po_err:.4}% (Stab={:.1}kN vs OPS={:.1}kN)",
                    po.v_max_n / 1e3,
                    dcase.pushover_vmax_n / 1e3
                );

                if dcase.eq_runs.is_empty() {
                    failures.push(format!("{mkey}/{dname}: empty eq_runs"));
                    continue;
                }

                for (ekey, erun) in &dcase.eq_runs {
                    let rec = rec_map.get(erun.rid.as_str()).ok_or_else(|| {
                        format!("Missing record '{}' for {mkey}/{dname}/{ekey}", erun.rid)
                    })?;
                    if !erun.sa_g.is_finite() || erun.sa_g <= 0.0 {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: invalid oracle sa_g={}",
                            erun.sa_g
                        ));
                        continue;
                    }
                    if !erun.sa_raw.is_finite() || erun.sa_raw <= 0.0 {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: invalid oracle sa_raw={}",
                            erun.sa_raw
                        ));
                        continue;
                    }
                    if !erun.scale.is_finite() || erun.scale <= 0.0 {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: invalid oracle scale={}",
                            erun.scale
                        ));
                        continue;
                    }
                    let implied_sa_g = erun.sa_raw * erun.scale / G_ACC;
                    let sa_g_rel_err = (implied_sa_g - erun.sa_g).abs() / erun.sa_g;
                    if !sa_g_rel_err.is_finite() || sa_g_rel_err > SA_G_CONSISTENCY_REL_TOL {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: oracle sa_g={} inconsistent with sa_raw*scale/g={implied_sa_g:.6} (rel_err={sa_g_rel_err:.3e})",
                            erun.sa_g
                        ));
                        continue;
                    }
                    if !erun.collapsed && erun.coll_story != 0 {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: surviving oracle entry has nonzero coll_story={}",
                            erun.coll_story
                        ));
                        continue;
                    }
                    if erun.collapsed && (erun.coll_story == 0 || erun.coll_story > n) {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: collapsed oracle entry has invalid coll_story={} for {n}-story model",
                            erun.coll_story
                        ));
                        continue;
                    }
                    if erun.peak_idrs.len() != n {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: oracle peak_idrs len {} != n_stories {n}",
                            erun.peak_idrs.len()
                        ));
                        continue;
                    }
                    if erun.peak_idrs.iter().any(|&v| !v.is_finite() || v < 0.0) {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: oracle peak_idrs contains negative or nonfinite value"
                        ));
                        continue;
                    }
                    if erun.collapsed {
                        let st_idr = erun.peak_idrs[erun.coll_story - 1];
                        if st_idr < ORACLE_COLLAPSE_IDR {
                            failures.push(format!(
                                "{mkey}/{dname}/{ekey}: collapsed oracle row has peak_idrs[story {}]={st_idr:.6} < collapse threshold {ORACLE_COLLAPSE_IDR}",
                                erun.coll_story
                            ));
                            continue;
                        }
                    } else if let Some((st_idx, &st_idr)) = erun
                        .peak_idrs
                        .iter()
                        .enumerate()
                        .find(|(_, &v)| v >= ORACLE_COLLAPSE_IDR)
                    {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: surviving oracle row has peak_idrs[story {}]={st_idr:.6} >= collapse threshold {ORACLE_COLLAPSE_IDR}",
                            st_idx + 1
                        ));
                        continue;
                    }
                    if !erun.roof_max_m.is_finite() || erun.roof_max_m < 0.0 {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: oracle roof_max_m={} is negative or nonfinite",
                            erun.roof_max_m
                        ));
                        continue;
                    }

                    let sa_raw_s = sdof_sa_exact_checked(
                        &rec.accel_ms2,
                        rec.dt_s,
                        model.modal().periods[0],
                        0.05,
                    )?;
                    let sa_err = 100.0 * (sa_raw_s - erun.sa_raw).abs() / erun.sa_raw;
                    max_sa_raw_err_pct = max_sa_raw_err_pct.max(sa_err);
                    if sa_err > SA_RAW_TOL_PCT {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: Sa_raw error {sa_err:.4}% > {SA_RAW_TOL_PCT}%"
                        ));
                    }

                    // Trace capture disabled in oracle verification (trace is unused)
                    let res = model.run_time_history(
                        &rec.accel_ms2,
                        rec.dt_s,
                        erun.scale,
                        dmode,
                        0.10,
                        false,
                    )?;
                    let idr_max_s = res.peak_idrs.iter().copied().fold(0.0_f64, f64::max);
                    let idr_max_o = erun.peak_idrs.iter().copied().fold(0.0_f64, f64::max);
                    let idr_err = 100.0 * (idr_max_s - idr_max_o).abs() / idr_max_o.max(1e-9);
                    let per_story_err = res
                        .peak_idrs
                        .iter()
                        .zip(erun.peak_idrs.iter())
                        .map(|(&s, &o)| 100.0 * (s - o).abs() / o.max(1e-4))
                        .fold(0.0_f64, f64::max);
                    let roof_err = 100.0 * (res.roof_max_m - erun.roof_max_m).abs()
                        / erun.roof_max_m.max(1e-9);

                    eq_count += 1;
                    let coll_ok = res.collapsed == erun.collapsed && !res.nonconverged;
                    let story_ok = res.coll_story == erun.coll_story;
                    if coll_ok {
                        eq_collapse_agree += 1;
                    } else {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: collapse mismatch (Stab collapsed={} nonconv={} st={} vs OPS collapsed={} st={})",
                            res.collapsed, res.nonconverged, res.coll_story, erun.collapsed, erun.coll_story
                        ));
                    }
                    if coll_ok && story_ok {
                        eq_story_agree += 1;
                    } else if coll_ok {
                        failures.push(format!(
                            "{mkey}/{dname}/{ekey}: collapse story mismatch (Stab st={} vs OPS st={})",
                            res.coll_story, erun.coll_story
                        ));
                    }

                    if !erun.collapsed && !res.collapsed && !res.nonconverged {
                        max_idr_err_pct = max_idr_err_pct.max(idr_err);
                        max_story_idr_err_pct = max_story_idr_err_pct.max(per_story_err);
                        max_roof_err_pct = max_roof_err_pct.max(roof_err);
                        if per_story_err > NONCOLL_IDR_TOL_PCT {
                            failures.push(format!(
                                "{mkey}/{dname}/{ekey}: per-story IDR err {per_story_err:.2}% > {NONCOLL_IDR_TOL_PCT}%"
                            ));
                        }
                        if roof_err > NONCOLL_ROOF_TOL_PCT {
                            failures.push(format!(
                                "{mkey}/{dname}/{ekey}: roof err {roof_err:.2}% > {NONCOLL_ROOF_TOL_PCT}%"
                            ));
                        }
                    }
                    println!(
                        "    {ekey:34} | col={}/{} st={}/{} | maxIDR={:.4}/{:.4} (max:{:5.2}%, st:{:5.2}%) | roof={:.4}/{:.4} ({:5.2}%) | E_res={:.2e}",
                        res.collapsed as u8,
                        erun.collapsed as u8,
                        res.coll_story,
                        erun.coll_story,
                        idr_max_s,
                        idr_max_o,
                        idr_err,
                        per_story_err,
                        res.roof_max_m,
                        erun.roof_max_m,
                        roof_err,
                        res.energy_residual.unwrap_or(f64::NAN)
                    );
                }
            }
        }

        println!("\n-----------------------------------------------------------------------------");
        println!("SUMMARY:");
        println!("  Max modal period error       : {max_period_err_pct:.5}% (tol <= {PERIOD_TOL_PCT}%)");
        println!("  Max Sa_raw(T1) error         : {max_sa_raw_err_pct:.5}% (tol <= {SA_RAW_TOL_PCT}%)");
        println!("  Max pushover Vmax error      : {max_pushover_err_pct:.5}% (tol <= {PUSHOVER_TOL_PCT}%)");
        println!("  Collapse state agreement     : {eq_collapse_agree}/{eq_count}");
        println!("  Collapse + story agreement   : {eq_story_agree}/{eq_count}");
        println!("  Max non-coll max-IDR err     : {max_idr_err_pct:.4}%");
        println!("  Max non-coll per-story IDR   : {max_story_idr_err_pct:.4}% (tol <= {NONCOLL_IDR_TOL_PCT}%)");
        println!("  Max non-coll roof err        : {max_roof_err_pct:.4}% (tol <= {NONCOLL_ROOF_TOL_PCT}%)");
        println!("-----------------------------------------------------------------------------");

        if eq_count == 0 {
            return Err("Oracle verification ran zero EQ comparisons".into());
        }
        if !failures.is_empty() {
            let preview = failures.iter().take(10).cloned().collect::<Vec<_>>().join("\n  - ");
            return Err(format!(
                "Oracle verification failed {} check(s):\n  - {preview}",
                failures.len()
            ));
        }
        Ok(())
    }

    #[derive(Serialize)]
    struct ReferenceTraceOut {
        rid: String,
        sa_g: f64,
        collapsed: bool,
        nonconverged: bool,
        coll_story: usize,
        peak_idrs: Vec<f64>,
        roof_max_m: f64,
        roof_peak_time_s: f64,
        /// Exact timestamps (s) paired 1-to-1 with `roof_trace_m`, preserving the true
        /// accepted-substep roof peak and exact final accepted timestamp.
        roof_trace_times_s: Vec<f64>,
        roof_trace_m: Vec<f64>,
        energy_residual: Option<f64>,
        w_ext_j: f64,
        e_kin_j: f64,
        w_int_j: f64,
        d_visc_j: f64,
    }

    #[derive(Serialize)]
    struct FlagshipCSuiteOutput {
        meta: BTreeMap<String, serde_json::Value>,
        core_matrix: BTreeMap<String, IdaSuiteResult>,
        sensitivity_matrix: BTreeMap<String, IdaSuiteResult>,
        pushovers: BTreeMap<String, PushoverResult>,
        reference_traces: BTreeMap<String, BTreeMap<String, ReferenceTraceOut>>,
    }

    fn cmd_run_suite(catalog_path: &Path, out_path: &Path) -> Result<(), String> {
        ensure_distinct_paths(catalog_path, out_path, "catalog", "out_path")?;
        if fs::metadata(out_path).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Output path {} is an existing directory",
                out_path.display()
            ));
        }
        let _out_lock = acquire_exclusive_lock(out_path)?;
        let t_start = Instant::now();
        let catalog = load_catalog_bin(catalog_path)?;
        let rec_map = build_unique_record_map(&catalog)?;
        let catalog_fp = compute_catalog_fingerprint(&catalog);
        let bench_rids = [
            "izmit1999_A_YPT_HNN",
            "chichi1999_A_WNT0_HNE",
            "laquila2009_IT_AQV_HNE",
            "christchurch2011_NZ_CCCC_HN1",
            "pazarcik2023_TK_3138_HNN",
        ];
        preflight_records(&rec_map, &bench_rids)?;
        let n_recs = catalog.len();

        println!("=============================================================================");
        println!("STABILEO v{PKG_VERSION} PARALLEL {n_recs}-EQ IDA CAMPAIGN (FLAGSHIP C)");
        println!("Loaded {n_recs} earthquake records from {}", catalog_path.display());
        println!("=============================================================================");

        let heights = [4usize, 8, 12, 20];
        let variants = ["baseline", "asce_k2", "park_medina", "omega_upper", "omega_iso"];
        let dampings = [
            ("modal", DampingMode::Modal { zeta: 0.05 }),
            ("rayleigh", DampingMode::RayleighTangent { zeta: 0.05 }),
        ];

        let mut core_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
        let mut pushovers: BTreeMap<String, PushoverResult> = BTreeMap::new();
        let mut total_ida_runs = 0u64;

        for &n in &heights {
            for &var in &variants {
                let spec = design_3bay_smf(n, var)?;
                let model = SmfModel2D::build(spec)?;
                let po_full = model.run_pushover(0.005, 0.08)?;
                pushovers.insert(format!("{n}st_{var}"), compact_pushover(&po_full, 4));

                for &(dlabel, dmode) in &dampings {
                    let key = format!("{n}st_{var}_{dlabel}");
                    let res = run_ida_suite(&model, dmode, &catalog, 7)?;
                    total_ida_runs = total_ida_runs
                        .checked_add(res.total_runs as u64)
                        .ok_or("Overflow summing IDA runs")?;
                    println!(
                        "  [{key:26}] steel={:6.2}t | T1={:.3}s | Sa_GM={:.3}g | Upper={:4.1}% | dr/unr/cen={}/{}/{} | {:.1}s",
                        res.steel_tons,
                        res.periods_s[0],
                        res.sa_coll_g_gm_all.map_or(f64::NAN, |c| c.point),
                        100.0 * res.upper_half_coll_frac_all.map_or(f64::NAN, |c| c.point),
                        res.n_coll_drift_threshold,
                        res.n_unresolved,
                        res.n_censored,
                        res.elapsed_s.unwrap_or(0.0)
                    );
                    core_matrix.insert(key, res);
                }
            }
        }

        println!("\nRunning 8-story parametric sensitivity sweeps (eta, theta_p, zeta, P-Delta)...");
        let mut sensitivity_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();

        for &eta in &[1.5_f64, 2.0, 2.5, 3.0] {
            for &var in &["omega_upper", "omega_iso"] {
                let key = format!("sens_eta_{eta:.1}_{var}");
                let mut cfg = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
                cfg.variant_label = Some(var.to_string());
                cfg.eta = eta;
                let model = SmfModel2D::build(try_design_3bay_smf(&cfg)?)?;
                let res = run_ida_suite(&model, DampingMode::Modal { zeta: 0.05 }, &catalog, 7)?;
                total_ida_runs = total_ida_runs
                    .checked_add(res.total_runs as u64)
                    .ok_or("Overflow summing IDA runs")?;
                sensitivity_matrix.insert(key, res);
            }
        }
        for &dp_b in &[0.015_f64, 0.025, 0.035] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let key = format!("sens_dp_{dp_b:.3}_{var}");
                let mut cfg = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
                cfg.variant_label = Some(var.to_string());
                cfg.beam_dp = dp_b;
                cfg.col_dp = dp_b * 0.8;
                let model = SmfModel2D::build(try_design_3bay_smf(&cfg)?)?;
                let res = run_ida_suite(&model, DampingMode::Modal { zeta: 0.05 }, &catalog, 7)?;
                total_ida_runs = total_ida_runs
                    .checked_add(res.total_runs as u64)
                    .ok_or("Overflow summing IDA runs")?;
                sensitivity_matrix.insert(key, res);
            }
        }
        for &zeta in &[0.02_f64, 0.03, 0.05] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let key = format!("sens_zeta_{:.0}pct_{var}", zeta * 100.0);
                let model = SmfModel2D::build(design_3bay_smf(8, var)?)?;
                let res = run_ida_suite(&model, DampingMode::Modal { zeta }, &catalog, 7)?;
                total_ida_runs = total_ida_runs
                    .checked_add(res.total_runs as u64)
                    .ok_or("Overflow summing IDA runs")?;
                sensitivity_matrix.insert(key, res);
            }
        }
        for &pd in &[0.0_f64, 1.0, 1.2] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let key = format!("sens_pdelta_{pd:.1}_{var}");
                let mut cfg = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
                cfg.variant_label = Some(var.to_string());
                cfg.pdelta_factor = pd;
                let model = SmfModel2D::build(try_design_3bay_smf(&cfg)?)?;
                let res = run_ida_suite(&model, DampingMode::Modal { zeta: 0.05 }, &catalog, 7)?;
                total_ida_runs = total_ida_runs
                    .checked_add(res.total_runs as u64)
                    .ok_or("Overflow summing IDA runs")?;
                sensitivity_matrix.insert(key, res);
            }
        }

        let mut reference_traces: BTreeMap<String, BTreeMap<String, ReferenceTraceOut>> =
            BTreeMap::new();
        let mut trace_runs = 0u64;
        for &n in &[4usize, 8, 12, 20] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let model = SmfModel2D::build(design_3bay_smf(n, var)?)?;
                let t1 = model.modal().periods[0];
                let mut mtraces = BTreeMap::new();
                for &rid in &bench_rids {
                    let rec = rec_map[rid];
                    let (_, scale) = compute_intensity_scale(rec, t1, 0.05, 0.80 * G_ACC)?;
                    let tr = model.run_time_history(
                        &rec.accel_ms2,
                        rec.dt_s,
                        scale,
                        DampingMode::Modal { zeta: 0.05 },
                        0.10,
                        true,
                    )?;
                    trace_runs += 1;
                    let (roof_trace_times_s, roof_trace_m) =
                        subsample_curve_preserving_peak_and_end(
                            &tr.roof_trace_times_s,
                            &tr.roof_trace,
                            10,
                            true,
                        );
                    mtraces.insert(
                        rid.to_string(),
                        ReferenceTraceOut {
                            rid: rid.to_string(),
                            sa_g: 0.80,
                            collapsed: tr.collapsed,
                            nonconverged: tr.nonconverged,
                            coll_story: tr.coll_story,
                            peak_idrs: tr.peak_idrs,
                            roof_max_m: tr.roof_max_m,
                            roof_peak_time_s: tr.roof_peak_time_s,
                            roof_trace_times_s,
                            roof_trace_m,
                            energy_residual: tr.energy_residual,
                            w_ext_j: tr.w_ext_j,
                            e_kin_j: tr.e_kin_j,
                            w_int_j: tr.w_int_j,
                            d_visc_j: tr.d_visc_j,
                        },
                    );
                }
                reference_traces.insert(format!("{n}st_{var}"), mtraces);
            }
        }

        let total_elapsed = t_start.elapsed().as_secs_f64();
        let total_all_runs = total_ida_runs
            .checked_add(trace_runs)
            .ok_or("Overflow summing total runs")?;
        let mut meta = BTreeMap::new();
        meta.insert(
            "solver".into(),
            serde_json::json!(format!("Stabileo (dedaliano-engine {PKG_VERSION} Rust + Rayon)")),
        );
        meta.insert(
            "constitutive_variant".into(),
            serde_json::json!(IMK_CONSTITUTIVE_VARIANT),
        );
        meta.insert(
            "campaign_format".into(),
            serde_json::json!(CAMPAIGN_FORMAT_V2_FIXED7),
        );
        meta.insert("document_generation".into(), serde_json::json!(1u64));
        meta.insert("ida_n_bisect".into(), serde_json::json!(7u64));
        meta.insert("ida_rel_tol".into(), serde_json::Value::Null);
        meta.insert("catalog_fingerprint".into(), serde_json::json!(catalog_fp));
        meta.insert("n_records".into(), serde_json::json!(n_recs));
        meta.insert("n_core_suites".into(), serde_json::json!(core_matrix.len()));
        meta.insert(
            "n_sensitivity_suites".into(),
            serde_json::json!(sensitivity_matrix.len()),
        );
        // Stored-dataset totals (always recomputed consistently on upsert)
        meta.insert(
            "stored_ida_time_histories".into(),
            serde_json::json!(total_ida_runs),
        );
        meta.insert(
            "stored_trace_time_histories".into(),
            serde_json::json!(trace_runs),
        );
        meta.insert(
            "stored_total_time_histories".into(),
            serde_json::json!(total_all_runs),
        );
        // Execution telemetry from initial campaign creation
        meta.insert(
            "initial_run_ida_time_histories".into(),
            serde_json::json!(total_ida_runs),
        );
        meta.insert(
            "initial_run_elapsed_s".into(),
            serde_json::json!(total_elapsed),
        );
        meta.insert(
            "initial_run_throughput_runs_per_sec".into(),
            serde_json::json!((total_all_runs as f64) / total_elapsed.max(1e-6)),
        );

        let out = FlagshipCSuiteOutput {
            meta,
            core_matrix,
            sensitivity_matrix,
            pushovers,
            reference_traces,
        };
        let (staged, _) = stage_temp_json(out_path, &out)?;
        staged.commit()?;
        println!(
            "\nSTABILEO SUITE COMPLETE: {} suites, {} IDA + {} trace TH runs in {:.1}s -> {}",
            out.core_matrix.len() + out.sensitivity_matrix.len(),
            total_ida_runs,
            trace_runs,
            total_elapsed,
            out_path.display()
        );
        Ok(())
    }

    fn checked_sum_suite_runs(
        obj: &serde_json::Map<String, serde_json::Value>,
        section: &str,
    ) -> Result<u64, String> {
        let mut total = 0u64;
        for (k, v) in obj {
            let runs = v
                .get("total_runs")
                .and_then(|r| r.as_u64())
                .ok_or_else(|| {
                    format!("{section}.{k} missing valid non-negative integer total_runs")
                })?;
            total = total
                .checked_add(runs)
                .ok_or_else(|| format!("Overflow summing total_runs at {section}.{k}"))?;
        }
        Ok(total)
    }

    fn checked_count_reference_traces(
        val: Option<&serde_json::Value>,
    ) -> Result<u64, String> {
        let Some(v) = val else {
            return Ok(0);
        };
        let outer = v
            .as_object()
            .ok_or_else(|| "reference_traces must be a JSON object".to_string())?;
        let mut total = 0u64;
        for (mkey, inner) in outer {
            let inner_map = inner
                .as_object()
                .ok_or_else(|| format!("reference_traces.{mkey} must be a JSON object"))?;
            total = total
                .checked_add(inner_map.len() as u64)
                .ok_or_else(|| format!("Overflow counting reference_traces at {mkey}"))?;
        }
        Ok(total)
    }

    /// Validate that an existing JSON campaign document is a compatible fixed-7 V2 campaign
    /// generated against the EXACT same ground-motion catalog (records, sample intervals,
    /// samples, and regime grouping metadata) before running any CGL simulations.
    fn validate_append_cgl_document(
        doc: &serde_json::Value,
        catalog: &[GroundMotionRecord],
        catalog_fp: &str,
        json_path: &Path,
    ) -> Result<(), String> {
        let root = doc
            .as_object()
            .ok_or_else(|| format!("{}: top-level JSON must be an object", json_path.display()))?;
        if root.contains_key("ablation_matrix") || root.contains_key("mechanism_traces") {
            return Err(format!(
                "{}: appears to be a V3 campaign document; append-cgl only targets V2 fixed-7 campaigns",
                json_path.display()
            ));
        }
        let meta = root
            .get("meta")
            .and_then(|v| v.as_object())
            .ok_or_else(|| format!("{}: missing required object key 'meta'", json_path.display()))?;
        let core = root
            .get("core_matrix")
            .and_then(|v| v.as_object())
            .ok_or_else(|| {
                format!(
                    "{}: missing required object key 'core_matrix'",
                    json_path.display()
                )
            })?;
        let _pushovers = root
            .get("pushovers")
            .and_then(|v| v.as_object())
            .ok_or_else(|| {
                format!(
                    "{}: missing required object key 'pushovers'",
                    json_path.display()
                )
            })?;

        let fmt = meta
            .get("campaign_format")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                format!(
                    "{}: missing required string meta.campaign_format (expected '{CAMPAIGN_FORMAT_V2_FIXED7}')",
                    json_path.display()
                )
            })?;
        if fmt != CAMPAIGN_FORMAT_V2_FIXED7 {
            return Err(format!(
                "{}: incompatible campaign_format '{fmt}' (expected '{CAMPAIGN_FORMAT_V2_FIXED7}')",
                json_path.display()
            ));
        }
        let doc_gen = meta
            .get("document_generation")
            .and_then(|v| v.as_u64())
            .ok_or_else(|| {
                format!(
                    "{}: missing or invalid integer meta.document_generation (must be >= 1)",
                    json_path.display()
                )
            })?;
        if doc_gen == 0 {
            return Err(format!(
                "{}: invalid meta.document_generation=0 (must be >= 1)",
                json_path.display()
            ));
        }
        let _ = doc_gen
            .checked_add(1)
            .ok_or_else(|| format!("{}: meta.document_generation overflow", json_path.display()))?;
        let n_bisect = meta
            .get("ida_n_bisect")
            .and_then(|v| v.as_u64())
            .ok_or_else(|| format!("{}: missing integer meta.ida_n_bisect", json_path.display()))?;
        if n_bisect != 7 {
            return Err(format!(
                "{}: incompatible meta.ida_n_bisect={n_bisect} (expected 7)",
                json_path.display()
            ));
        }
        if !meta.get("ida_rel_tol").is_some_and(|v| v.is_null()) {
            return Err(format!(
                "{}: incompatible meta.ida_rel_tol (expected null for fixed-7 campaign)",
                json_path.display()
            ));
        }
        let prev_n_recs = meta
            .get("n_records")
            .and_then(|v| v.as_u64())
            .ok_or_else(|| {
                format!(
                    "{}: missing or invalid integer meta.n_records",
                    json_path.display()
                )
            })?;
        if prev_n_recs != catalog.len() as u64 {
            return Err(format!(
                "Catalog mismatch: {} requires {} records, supplied catalog has {}",
                json_path.display(),
                prev_n_recs,
                catalog.len()
            ));
        }
        let stored_fp = meta
            .get("catalog_fingerprint")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                format!(
                    "{}: missing required string meta.catalog_fingerprint",
                    json_path.display()
                )
            })?;
        if stored_fp != catalog_fp {
            return Err(format!(
                "Catalog fingerprint mismatch for {}: document has '{stored_fp}', supplied catalog has '{catalog_fp}'",
                json_path.display()
            ));
        }

        // Cross-check existing suites' record IDs, regime grouping, and valid total_runs upfront
        let expected_ids: Vec<&str> = catalog.iter().map(|r| r.record_id.as_str()).collect();
        let mut expected_regimes: BTreeMap<&str, u64> = BTreeMap::new();
        for rec in catalog {
            *expected_regimes.entry(rec.regime.as_str()).or_insert(0) += 1;
        }
        let check_matrix = |map: &serde_json::Map<String, serde_json::Value>,
                            section: &str|
         -> Result<u64, String> {
            let section_runs = checked_sum_suite_runs(map, section)?;
            for (k, suite) in map {
                let ids = suite
                    .get("per_record_ids")
                    .and_then(|v| v.as_array())
                    .ok_or_else(|| format!("{section}.{k} missing per_record_ids array"))?;
                if ids.len() != expected_ids.len() {
                    return Err(format!(
                        "{section}.{k} per_record_ids length {} != catalog length {}",
                        ids.len(),
                        expected_ids.len()
                    ));
                }
                for (i, (v, &exp)) in ids.iter().zip(expected_ids.iter()).enumerate() {
                    if v.as_str() != Some(exp) {
                        return Err(format!(
                            "{section}.{k} per_record_ids[{i}] mismatch against supplied catalog"
                        ));
                    }
                }
                let regs = suite
                    .get("regimes")
                    .and_then(|v| v.as_object())
                    .ok_or_else(|| format!("{section}.{k} missing regimes object"))?;
                if regs.len() != expected_regimes.len() {
                    return Err(format!(
                        "{section}.{k} regime grouping count {} != catalog regime count {}",
                        regs.len(),
                        expected_regimes.len()
                    ));
                }
                for (&rname, &rcount) in &expected_regimes {
                    let stored_rcount = regs
                        .get(rname)
                        .and_then(|r| r.get("n_records"))
                        .and_then(|n| n.as_u64());
                    if stored_rcount != Some(rcount) {
                        return Err(format!(
                            "{section}.{k} regime '{rname}' count {stored_rcount:?} != catalog count {rcount}"
                        ));
                    }
                }
            }
            Ok(section_runs)
        };
        let core_runs = check_matrix(core, "core_matrix")?;
        let sens_runs = if let Some(sens_val) = root.get("sensitivity_matrix") {
            let sens = sens_val.as_object().ok_or_else(|| {
                format!(
                    "{}: sensitivity_matrix must be an object",
                    json_path.display()
                )
            })?;
            check_matrix(sens, "sensitivity_matrix")?
        } else {
            0
        };
        let trace_runs = checked_count_reference_traces(root.get("reference_traces"))?;
        // Verify combined cross-section totals do not overflow BEFORE running simulations
        let existing_ida = core_runs.checked_add(sens_runs).ok_or_else(|| {
            format!(
                "{}: combined core_matrix + sensitivity_matrix total_runs overflow",
                json_path.display()
            )
        })?;
        let _ = existing_ida.checked_add(trace_runs).ok_or_else(|| {
            format!(
                "{}: combined stored_total_time_histories overflow",
                json_path.display()
            )
        })?;
        Ok(())
    }

    /// Append/replace Chao-Goel-Lee suites in an existing V2 fixed-7 campaign JSON safely:
    /// acquires the shared destination sidecar `.lock` (coordinating all Stabileo CLI
    /// publishers), reads under a strict JSON byte budget, validates campaign format +
    /// generation + solver config + 128-bit catalog fingerprint + per-record/regime identity +
    /// cross-section totals upfront, stages the replacement temp file completely BEFORE
    /// streaming-verifying that no external non-cooperating writer modified the destination
    /// bytes, and commits atomically via rename.
    fn cmd_append_cgl(catalog_path: &Path, json_path: &Path) -> Result<(), String> {
        ensure_distinct_paths(catalog_path, json_path, "catalog", "json_path")?;
        let t_start = Instant::now();
        let catalog = load_catalog_bin(catalog_path)?;
        let _ = build_unique_record_map(&catalog)?;
        let catalog_fp = compute_catalog_fingerprint(&catalog);

        let _lock_guard = acquire_exclusive_lock(json_path)?;

        let (raw, initial_doc_hash, _) = read_file_bounded_utf8(json_path, MAX_JSON_BYTES)?;
        let mut doc: serde_json::Value = serde_json::from_str(&raw)
            .map_err(|e| format!("Parse {}: {e}", json_path.display()))?;
        drop(raw);

        validate_append_cgl_document(&doc, &catalog, &catalog_fp, json_path)?;

        let heights = [4usize, 8, 12, 20];
        let dampings = [
            ("modal", DampingMode::Modal { zeta: 0.05 }),
            ("rayleigh", DampingMode::RayleighTangent { zeta: 0.05 }),
        ];

        let mut added_runs = 0u64;
        let mut new_pushovers: Vec<(String, serde_json::Value)> = Vec::new();
        let mut new_suites: Vec<(String, serde_json::Value)> = Vec::new();

        for &n in &heights {
            let model = SmfModel2D::build(design_3bay_smf(n, "chao_goel_lee")?)?;
            let po_full = model.run_pushover(0.005, 0.08)?;
            let po_val = serde_json::to_value(compact_pushover(&po_full, 4))
                .map_err(|e| format!("Serialize pushover: {e}"))?;
            new_pushovers.push((format!("{n}st_chao_goel_lee"), po_val));

            for &(dlabel, dmode) in &dampings {
                let key = format!("{n}st_chao_goel_lee_{dlabel}");
                let res = run_ida_suite(&model, dmode, &catalog, 7)?;
                added_runs = added_runs
                    .checked_add(res.total_runs as u64)
                    .ok_or("Overflow summing appended CGL runs")?;
                let res_val = serde_json::to_value(&res)
                    .map_err(|e| format!("Serialize suite {key}: {e}"))?;
                new_suites.push((key, res_val));
            }
        }

        if let Some(po_map) = doc["pushovers"].as_object_mut() {
            for (k, v) in new_pushovers {
                po_map.insert(k, v);
            }
        }
        if let Some(core_map) = doc["core_matrix"].as_object_mut() {
            for (k, v) in new_suites {
                core_map.insert(k, v);
            }
        }

        // Recompute ALL stored-dataset totals with checked arithmetic (idempotent & consistent)
        let core_obj = doc["core_matrix"]
            .as_object()
            .ok_or("core_matrix missing")?;
        let n_core = core_obj.len();
        let core_runs = checked_sum_suite_runs(core_obj, "core_matrix")?;
        let sens_runs = match doc.get("sensitivity_matrix") {
            Some(v) => {
                let m = v
                    .as_object()
                    .ok_or("sensitivity_matrix must be an object")?;
                checked_sum_suite_runs(m, "sensitivity_matrix")?
            }
            None => 0,
        };
        let stored_ida_runs = core_runs
            .checked_add(sens_runs)
            .ok_or("Overflow computing stored_ida_time_histories")?;
        let stored_trace_runs = checked_count_reference_traces(doc.get("reference_traces"))?;
        let stored_total_runs = stored_ida_runs
            .checked_add(stored_trace_runs)
            .ok_or("Overflow computing stored_total_time_histories")?;

        let prev_gen = doc["meta"]
            .get("document_generation")
            .and_then(|v| v.as_u64())
            .ok_or("meta.document_generation missing or invalid")?;
        let next_gen = prev_gen
            .checked_add(1)
            .ok_or("document_generation counter overflow")?;

        // Update stored-dataset counters consistently and record append solver provenance
        doc["meta"]["document_generation"] = serde_json::json!(next_gen);
        doc["meta"]["n_core_suites"] = serde_json::json!(n_core);
        doc["meta"]["stored_ida_time_histories"] = serde_json::json!(stored_ida_runs);
        doc["meta"]["stored_trace_time_histories"] = serde_json::json!(stored_trace_runs);
        doc["meta"]["stored_total_time_histories"] = serde_json::json!(stored_total_runs);
        if let Some(meta_obj) = doc["meta"].as_object_mut() {
            meta_obj.remove("ida_nonlinear_time_histories");
            meta_obj.remove("trace_nonlinear_time_histories");
            meta_obj.remove("total_nonlinear_time_histories");
        }
        doc["meta"]["last_append_cgl_solver"] =
            serde_json::json!(format!("Stabileo (dedaliano-engine {PKG_VERSION} Rust + Rayon)"));
        doc["meta"]["last_append_cgl_solver_version"] = serde_json::json!(PKG_VERSION);
        doc["meta"]["last_append_cgl_constitutive_variant"] =
            serde_json::json!(IMK_CONSTITUTIVE_VARIANT);
        doc["meta"]["last_append_cgl_runs"] = serde_json::json!(added_runs);
        doc["meta"]["last_append_cgl_elapsed_s"] =
            serde_json::json!(t_start.elapsed().as_secs_f64());

        // Stage and fsync the full replacement file BEFORE the final content-digest check so
        // serialization and I/O do not widen the external-writer race window before rename.
        let (staged, _) = stage_temp_json(json_path, &doc)?;
        verify_unchanged_before_commit(json_path, &initial_doc_hash)?;
        staged.commit()?;
        println!(
            "Upserted 8 Chao-Goel-Lee suites ({added_runs} TH runs in {:.1}s); stored IDA total = {stored_ida_runs} (gen {next_gen}).",
            t_start.elapsed().as_secs_f64()
        );
        Ok(())
    }

    fn verify_unchanged_before_commit(path: &Path, expected_hash: &str) -> Result<(), String> {
        let (current_hash, _) = hash_file_fnv128_streaming(path, Some(MAX_JSON_BYTES))?;
        if current_hash != expected_hash {
            return Err(format!(
                "Concurrent modification conflict on {}: digest changed from {expected_hash} to {current_hash}; aborting commit",
                path.display()
            ));
        }
        Ok(())
    }

    #[derive(Serialize)]
    struct FlagshipCV3Output {
        meta: BTreeMap<String, serde_json::Value>,
        core_matrix: BTreeMap<String, IdaSuiteResult>,
        sensitivity_matrix: BTreeMap<String, IdaSuiteResult>,
        ablation_matrix: BTreeMap<String, IdaSuiteResult>,
        pushovers: BTreeMap<String, PushoverResult>,
        mechanism_traces: BTreeMap<String, BTreeMap<String, MechanismTraceResult>>,
    }

    fn write_section_bits(out: &mut String, sec: &AiscSection) {
        let _ = write!(
            out,
            "{}:{:016x}:{:016x}:{:016x}:{:016x}:{:016x}:{:016x};",
            sec.name,
            sec.w_kgm.to_bits(),
            sec.area.to_bits(),
            sec.ix.to_bits(),
            sec.zx.to_bits(),
            sec.d.to_bits(),
            sec.mp.to_bits()
        );
    }

    /// Exact physical & compliance cache key hashing ALL fields of [`SmfDesignSpec`]
    /// (including `p_floor_n`, `k_elf`, `v_base_n`, `delivered_base_shear_n`, numeric
    /// section properties `w_kgm/area/ix/zx/d/mp`, and exact [`DampingMode`] bits)
    /// that can affect dynamics, mass, modal periods, or [`ComplianceAudit`].
    fn exact_physical_cache_key(spec: &SmfDesignSpec, dmode: DampingMode) -> String {
        let mut key = String::with_capacity(512);
        let _ = write!(
            key,
            "{}|{}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{}|B:",
            spec.n_stories,
            spec.n_bays,
            spec.l_bay.to_bits(),
            spec.h_story.to_bits(),
            spec.m_floor_kg.to_bits(),
            spec.p_floor_n.to_bits(),
            spec.k_elf.to_bits(),
            spec.v_base_n.to_bits(),
            spec.delivered_base_shear_n.to_bits(),
            spec.beam_dp.to_bits(),
            spec.col_dp.to_bits(),
            spec.pdelta_factor.to_bits(),
            spec.steel_tons.to_bits(),
            dmode.exact_cache_key()
        );
        for s in &spec.beams {
            write_section_bits(&mut key, s);
        }
        key.push_str("|CE:");
        for s in &spec.cols_ext {
            write_section_bits(&mut key, s);
        }
        key.push_str("|CI:");
        for s in &spec.cols_int {
            write_section_bits(&mut key, s);
        }
        key
    }

    fn cmd_run_v3(catalog_path: &Path, out_path: &Path) -> Result<(), String> {
        ensure_distinct_paths(catalog_path, out_path, "catalog", "out_path")?;
        if fs::metadata(out_path).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Output path {} is an existing directory",
                out_path.display()
            ));
        }
        let _out_lock = acquire_exclusive_lock(out_path)?;
        let t_start = Instant::now();
        let catalog = load_catalog_bin(catalog_path)?;
        let rec_map = build_unique_record_map(&catalog)?;
        let catalog_fp = compute_catalog_fingerprint(&catalog);
        let bench_rids = [
            "izmit1999_A_YPT_HNN",
            "chichi1999_A_WNT0_HNE",
            "laquila2009_IT_AQV_HNE",
            "christchurch2011_NZ_CCCC_HN1",
            "pazarcik2023_TK_3138_HNN",
        ];
        preflight_records(&rec_map, &bench_rids)?;
        let n_recs = catalog.len();

        println!("=============================================================================");
        println!("STABILEO v{PKG_VERSION} V3 CERTIFIED CAMPAIGN ({n_recs} records)");
        println!("=============================================================================");

        let mut cache: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
        let mut unique_runs_total = 0usize;
        let mut unique_suites_count = 0usize;
        let mut cache_hits = 0usize;

        let mut eval_or_cached = |spec: SmfDesignSpec,
                                  dmode: DampingMode,
                                  label: &str|
         -> Result<IdaSuiteResult, String> {
            let ckey = exact_physical_cache_key(&spec, dmode);
            if let Some(prev) = cache.get(&ckey) {
                cache_hits += 1;
                let mut cloned = prev.clone();
                cloned.variant = spec.variant.clone();
                cloned.elapsed_s = Some(0.0);
                println!(
                    "  [{label:38}] [CACHE HIT exact bits] Sa_GM={:.3}g | dr/unr/cen={}/{}/{}",
                    cloned.sa_coll_g_gm_all.map_or(f64::NAN, |c| c.point),
                    cloned.n_coll_drift_threshold,
                    cloned.n_unresolved,
                    cloned.n_censored
                );
                return Ok(cloned);
            }
            let model = SmfModel2D::build(spec)?;
            let res = run_ida_suite_rel(&model, dmode, &catalog, 7, Some(0.01))?;
            unique_runs_total += res.total_runs;
            unique_suites_count += 1;
            println!(
                "  [{label:38}] steel={:6.2}t | T1={:.3}s | Sa_GM={:.3}g | dr/unr/cen={}/{}/{} | {:.1}s",
                res.steel_tons,
                res.periods_s[0],
                res.sa_coll_g_gm_all.map_or(f64::NAN, |c| c.point),
                res.n_coll_drift_threshold,
                res.n_unresolved,
                res.n_censored,
                res.elapsed_s.unwrap_or(0.0)
            );
            cache.insert(ckey, res.clone());
            Ok(res)
        };

        let heights = [4usize, 8, 12, 20];
        let variants = [
            "baseline",
            "asce_k2",
            "park_medina",
            "chao_goel_lee",
            "omega_iso",
            "omega_upper",
        ];
        let dampings = [
            ("modal", DampingMode::Modal { zeta: 0.05 }),
            ("rayleigh", DampingMode::RayleighTangent { zeta: 0.05 }),
        ];

        let mut core_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
        let mut pushovers: BTreeMap<String, PushoverResult> = BTreeMap::new();

        for &n in &heights {
            for &var in &variants {
                let spec = design_3bay_smf(n, var)?;
                let model = SmfModel2D::build(spec.clone())?;
                let po_full = model.run_pushover(0.005, 0.08)?;
                pushovers.insert(format!("{n}st_{var}"), compact_pushover(&po_full, 4));
                for &(dlabel, dmode) in &dampings {
                    let key = format!("{n}st_{var}_{dlabel}");
                    let res = eval_or_cached(spec.clone(), dmode, &key)?;
                    core_matrix.insert(key, res);
                }
            }
        }

        let mut sensitivity_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
        for &eta in &[1.5_f64, 2.0, 2.5, 3.0] {
            for &var in &["omega_upper", "omega_iso"] {
                let key = format!("sens_eta_{eta:.1}_{var}");
                let mut cfg = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
                cfg.variant_label = Some(var.to_string());
                cfg.eta = eta;
                let res = eval_or_cached(
                    try_design_3bay_smf(&cfg)?,
                    DampingMode::Modal { zeta: 0.05 },
                    &key,
                )?;
                sensitivity_matrix.insert(key, res);
            }
        }
        for &dp_b in &[0.015_f64, 0.025, 0.035] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let key = format!("sens_dp_{dp_b:.3}_{var}");
                let mut cfg = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
                cfg.variant_label = Some(var.to_string());
                cfg.beam_dp = dp_b;
                cfg.col_dp = dp_b * 0.8;
                let res = eval_or_cached(
                    try_design_3bay_smf(&cfg)?,
                    DampingMode::Modal { zeta: 0.05 },
                    &key,
                )?;
                sensitivity_matrix.insert(key, res);
            }
        }
        for &zeta in &[0.02_f64, 0.03, 0.05] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let key = format!("sens_zeta_{:.0}pct_{var}", zeta * 100.0);
                let res = eval_or_cached(design_3bay_smf(8, var)?, DampingMode::Modal { zeta }, &key)?;
                sensitivity_matrix.insert(key, res);
            }
        }
        for &pd in &[0.0_f64, 1.0, 1.2] {
            for &var in &["baseline", "omega_upper", "omega_iso"] {
                let key = format!("sens_pdelta_{pd:.1}_{var}");
                let mut cfg = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
                cfg.variant_label = Some(var.to_string());
                cfg.pdelta_factor = pd;
                let res = eval_or_cached(
                    try_design_3bay_smf(&cfg)?,
                    DampingMode::Modal { zeta: 0.05 },
                    &key,
                )?;
                sensitivity_matrix.insert(key, res);
            }
        }

        let mut ablation_matrix: BTreeMap<String, IdaSuiteResult> = BTreeMap::new();
        let mut cfg_k1 = SmfDesignConfig::new(8, DesignVariant::OmegaUpper);
        cfg_k1.kappa2 = 1.0;
        let spec_k1 = try_design_3bay_smf(&cfg_k1)?;
        for &(dlabel, dmode) in &dampings {
            let key = format!("ablat_8st_omega_upper_kappa2_1.0_{dlabel}");
            ablation_matrix.insert(key.clone(), eval_or_cached(spec_k1.clone(), dmode, &key)?);
        }

        let spec_b120 = design_8st_omega_upper_base_w14x120()?;
        for &(dlabel, dmode) in &dampings {
            let key = format!("ablat_8st_omega_upper_base_w14x120_{dlabel}");
            ablation_matrix.insert(key.clone(), eval_or_cached(spec_b120.clone(), dmode, &key)?);
        }

        for &var in &["baseline", "omega_iso", "omega_upper"] {
            let mut cfg_mf = SmfDesignConfig::new(8, DesignVariant::from_str(var)?);
            cfg_mf.variant_label = Some(var.to_string());
            cfg_mf.mass_first_beams = true;
            let key = format!("ablat_8st_massfirst_{var}_modal");
            ablation_matrix.insert(
                key.clone(),
                eval_or_cached(
                    try_design_3bay_smf(&cfg_mf)?,
                    DampingMode::Modal { zeta: 0.05 },
                    &key,
                )?,
            );
        }

        let m8b = SmfModel2D::build(design_3bay_smf(8, "baseline")?)?;
        let (rz, _) = m8b.compute_rayleigh_modal_projections(0.05)?;
        let mut zetas6 = [0.05_f64; 6];
        for (k, &zk) in rz.iter().take(6).enumerate() {
            zetas6[k] = zk;
        }
        let key_rp = "ablat_8st_baseline_modal_rayleigh_proj";
        let res_rp = eval_or_cached(
            design_3bay_smf(8, "baseline")?,
            DampingMode::ModalCustom { zetas: zetas6 },
            key_rp,
        )?;
        ablation_matrix.insert(key_rp.to_string(), res_rp);

        let mut mechanism_traces: BTreeMap<String, BTreeMap<String, MechanismTraceResult>> =
            BTreeMap::new();
        let mut trace_runs = 0usize;
        for &(n, sa_target_g) in &[(8usize, 0.45_f64), (12usize, 0.30_f64)] {
            let base_model = SmfModel2D::build(design_3bay_smf(n, "baseline")?)?;
            let t1_base = base_model.modal().periods[0];
            for &var in &["baseline", "omega_iso", "omega_upper"] {
                let model = SmfModel2D::build(design_3bay_smf(n, var)?)?;
                let mut mtraces = BTreeMap::new();
                for &rid in &bench_rids {
                    let rec = rec_map[rid];
                    let (_, scale) =
                        compute_intensity_scale(rec, t1_base, 0.05, sa_target_g * G_ACC)?;
                    let tr = model.run_mechanism_trace(
                        &rec.accel_ms2,
                        rec.dt_s,
                        scale,
                        DampingMode::Modal { zeta: 0.05 },
                        0.10,
                    )?;
                    trace_runs += 1;
                    mtraces.insert(rid.to_string(), tr);
                }
                mechanism_traces.insert(format!("{n}st_{var}"), mtraces);
            }
        }

        let total_elapsed = t_start.elapsed().as_secs_f64();
        let mut meta = BTreeMap::new();
        meta.insert(
            "solver".into(),
            serde_json::json!(format!("Stabileo (dedaliano-engine {PKG_VERSION} Rust + Rayon, V3)")),
        );
        meta.insert(
            "campaign_format".into(),
            serde_json::json!(CAMPAIGN_FORMAT_V3_RELTOL1PCT),
        );
        meta.insert("document_generation".into(), serde_json::json!(1u64));
        meta.insert("ida_n_bisect".into(), serde_json::json!(7u64));
        meta.insert("ida_rel_tol".into(), serde_json::json!(0.01f64));
        meta.insert("catalog_fingerprint".into(), serde_json::json!(catalog_fp));
        meta.insert("n_records".into(), serde_json::json!(n_recs));
        meta.insert("n_core_suites".into(), serde_json::json!(core_matrix.len()));
        meta.insert(
            "n_sensitivity_suites".into(),
            serde_json::json!(sensitivity_matrix.len()),
        );
        meta.insert(
            "n_ablation_suites".into(),
            serde_json::json!(ablation_matrix.len()),
        );
        meta.insert(
            "n_unique_physical_suites".into(),
            serde_json::json!(unique_suites_count),
        );
        meta.insert("cache_hits".into(), serde_json::json!(cache_hits));
        meta.insert(
            "unique_ida_time_histories".into(),
            serde_json::json!(unique_runs_total),
        );
        meta.insert("mechanism_trace_runs".into(), serde_json::json!(trace_runs));
        meta.insert("total_elapsed_s".into(), serde_json::json!(total_elapsed));
        meta.insert(
            "constitutive_variant".into(),
            serde_json::json!(IMK_CONSTITUTIVE_VARIANT),
        );
        meta.insert(
            "throughput_runs_per_sec".into(),
            serde_json::json!(((unique_runs_total + trace_runs) as f64) / total_elapsed.max(1e-6)),
        );

        let out = FlagshipCV3Output {
            meta,
            core_matrix,
            sensitivity_matrix,
            ablation_matrix,
            pushovers,
            mechanism_traces,
        };
        let (staged, _) = stage_temp_json(out_path, &out)?;
        staged.commit()?;
        println!(
            "\nSTABILEO V3 COMPLETE: {} suites ({} unique, {} cache hits, {} IDA + {} trace runs) in {:.1}s -> {}",
            out.core_matrix.len() + out.sensitivity_matrix.len() + out.ablation_matrix.len(),
            unique_suites_count,
            cache_hits,
            unique_runs_total,
            trace_runs,
            total_elapsed,
            out_path.display()
        );
        Ok(())
    }

    #[derive(Serialize)]
    struct AdjudicatedRecordResult {
        suite_key: String,
        record_id: String,
        dt_refine_factor: usize,
        /// Common physical stopping time (s) held identical across `dt / {1, 2, 4}`.
        common_end_time_s: f64,
        /// Common base-grid (`factor = 1`) unscaled spectral ordinate `Sa_raw(T1)` in `m/s^2`
        /// held constant across refinement factors so retries vary ONLY time-step resolution.
        sa_raw_base_ms2: f64,
        /// Per-factor grid-recomputed unscaled `Sa_raw(T1)` (`m/s^2`) disclosed for transparency.
        sa_raw_by_factor_ms2: Vec<(usize, f64)>,
        status: RecordBracketStatus,
        sa_lo_g: f64,
        sa_hi_g: Option<f64>,
        rel_width_pct: Option<f64>,
        coll_story: Option<usize>,
        coll_time_s: Option<f64>,
        max_idr_at_coll: Option<f64>,
        energy_res_at_coll: Option<f64>,
        force_res_at_coll: Option<f64>,
        attempts_by_factor: Vec<(usize, usize)>,
        total_attempts: usize,
    }

    #[derive(Serialize)]
    struct StaticDesignSupplement {
        n_stories: usize,
        variant: String,
        steel_tons: f64,
        periods_s: Vec<f64>,
        eigen_residuals: Vec<f64>,
        max_m_ortho_err: f64,
        beams: Vec<String>,
        cols_ext: Vec<String>,
        cols_int: Vec<String>,
        compliance: ComplianceAudit,
    }

    #[derive(Serialize)]
    struct V4SupplementOutput {
        /// Generation identifier linking this dynamic supplement to its immutable companion static file.
        pair_generation_id: String,
        /// Immutable generation-named companion static filename in `out_static`'s directory.
        static_supplement_file: String,
        /// Convenience latest-pointer static filename (`out_static`), updated only after manifest commit.
        static_supplement_alias: String,
        /// 128-bit FNV digest of the exact serialized companion static supplement JSON bytes.
        static_supplement_fnv128: String,
        /// Constitutive hinge model variant identifier.
        constitutive_variant: String,
        adjudicated_cases: Vec<AdjudicatedRecordResult>,
        worst_eres_20st_baseline_audit: serde_json::Value,
        mode2_only_ablation: IdaSuiteResult,
        synchronized_roof_traces: BTreeMap<String, BTreeMap<String, SynchronizedRoofTrace>>,
    }

    /// Build the immutable generation-named companion path next to `out_static` so prior
    /// manifests continue resolving to their original static bytes even across updates or
    /// failed replacement attempts.
    fn immutable_companion_path(out_static: &Path, pair_gen: &str) -> PathBuf {
        let parent = out_static
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        let stem = out_static
            .file_stem()
            .and_then(|s| s.to_str())
            .unwrap_or("static_supplement");
        match out_static.extension().and_then(|s| s.to_str()) {
            Some(ext) if !ext.is_empty() => parent.join(format!("{stem}.{pair_gen}.{ext}")),
            _ => parent.join(format!("{stem}.{pair_gen}")),
        }
    }

    /// Acquire exclusive sidecar locks on two distinct destination paths in deterministic
    /// normalized-key order to prevent AB-BA deadlocks across concurrent CLI invocations.
    fn acquire_pair_locks(
        a: &Path,
        b: &Path,
    ) -> Result<(OwnedFileGuard, OwnedFileGuard), String> {
        let ka = normalize_path_key(a)?;
        let kb = normalize_path_key(b)?;
        if ka <= kb {
            let la = acquire_exclusive_lock(a)?;
            let lb = acquire_exclusive_lock(b)?;
            Ok((la, lb))
        } else {
            let lb = acquire_exclusive_lock(b)?;
            let la = acquire_exclusive_lock(a)?;
            Ok((la, lb))
        }
    }

    /// Crash-safe two-file supplement publication:
    /// 1. Acquires destination sidecar locks on both `out_supp` and `out_static`.
    /// 2. Streams `static_payload` to a staged temp file to obtain its exact FNV-128 digest,
    ///    then commits an immutable generation-named companion `<stem>.<pair_gen>.<ext>` first
    ///    (never overwriting any prior generation or existing `out_static`).
    /// 3. Arms a rollback guard on the newly created immutable companion, builds and stages
    ///    `out_supp` referencing that immutable companion + digest, and commits `out_supp`.
    ///    If staging or committing `out_supp` fails (e.g. `out_supp` is a directory), the
    ///    rollback guard deletes the newly created immutable companion while leaving any
    ///    pre-existing `out_supp` and `out_static` completely untouched.
    /// 4. Disarms the immutable companion guard and finally updates the `out_static` alias.
    fn publish_v4_supplement_pair_unlocked<S, M, F>(
        out_supp: &Path,
        out_static: &Path,
        static_payload: &S,
        build_manifest: F,
    ) -> Result<(PathBuf, String), String>
    where
        S: Serialize,
        M: Serialize,
        F: FnOnce(String, String, String, String) -> M,
    {
        // Stage the convenience alias temp file first to compute the exact digest via streaming
        let (staged_static_alias, static_digest) = stage_temp_json(out_static, static_payload)?;
        let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
        let pair_gen = format!(
            "v4pair-{}-{}-{}",
            std::process::id(),
            seq,
            &static_digest[..12]
        );
        let imm_static_path = immutable_companion_path(out_static, &pair_gen);
        let imm_leaf = imm_static_path
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("static_supplement.gen.json")
            .to_string();
        let alias_leaf = out_static
            .file_name()
            .and_then(|s| s.to_str())
            .unwrap_or("static_supplement.json")
            .to_string();

        let (staged_imm_static, imm_digest) = stage_temp_json(&imm_static_path, static_payload)?;
        if imm_digest != static_digest {
            return Err("Non-deterministic static supplement serialization digest mismatch".into());
        }

        let manifest = build_manifest(
            pair_gen,
            imm_leaf,
            alias_leaf,
            static_digest.clone(),
        );
        let (staged_supp, _) = stage_temp_json(out_supp, &manifest)?;

        // Publish immutable companion first (pure new filename; cannot clobber prior outputs)
        staged_imm_static.commit()?;
        let mut imm_rollback_guard = OwnedFileGuard::new(imm_static_path.clone());

        // Switch the referencing manifest next; if this fails, imm_rollback_guard cleans up
        // the newly created companion and leaves prior out_static & out_supp completely intact.
        staged_supp.commit()?;
        imm_rollback_guard.disarm();

        // Update convenience alias last; even if this failed, out_supp resolves to imm_static_path.
        staged_static_alias.commit()?;
        Ok((imm_static_path, static_digest))
    }

    #[cfg(test)]
    fn publish_v4_supplement_pair<S, M, F>(
        out_supp: &Path,
        out_static: &Path,
        static_payload: &S,
        build_manifest: F,
    ) -> Result<(PathBuf, String), String>
    where
        S: Serialize,
        M: Serialize,
        F: FnOnce(String, String, String, String) -> M,
    {
        ensure_distinct_output_pair(out_supp, out_static, "out_v4_supp", "out_static_supp")?;
        let _locks = acquire_pair_locks(out_supp, out_static)?;
        publish_v4_supplement_pair_unlocked(out_supp, out_static, static_payload, build_manifest)
    }

    /// Shared-bracket adjudication across `dt / {1, 2, 4}` preserving the exact terminal ramp,
    /// holding the base-grid spectral scaling `sa_raw_base` constant, AND holding the physical
    /// stopping time `common_end_time_s = n_intervals_base * dt_base` identical across all
    /// refinement factors while disclosing per-factor `sa_raw` values.
    fn adjudicate_single_record(
        suite_key: &str,
        model: &SmfModel2D,
        rec: &GroundMotionRecord,
        damping: DampingMode,
    ) -> Result<AdjudicatedRecordResult, String> {
        let cfg = IdaBracketConfig::standard(7, Some(0.01))?;
        let t1 = model.modal().periods[0];
        let (sa_raw_base, _) = compute_intensity_scale(rec, t1, 0.05, G_ACC)?;
        let n_intervals_base = default_time_history_intervals(rec.accel_ms2.len(), rec.dt_s, t1)?;
        let common_end_time_s = (n_intervals_base as f64) * rec.dt_s;
        let mut attempts_by_factor = Vec::new();
        let mut sa_raw_by_factor_ms2 = Vec::new();
        let mut total_attempts = 0usize;
        let mut last_result: Option<(usize, RecordBracketResult)> = None;

        for &fac in &[1usize, 2usize, 4usize] {
            let ag_r = refine_accel_preserving_ramp(&rec.accel_ms2, fac)?;
            let exact_intervals = n_intervals_base
                .checked_mul(fac)
                .ok_or_else(|| format!("Refined interval count overflow for factor {fac}"))?;
            let rec_r = GroundMotionRecord {
                record_id: rec.record_id.clone(),
                event_id: rec.event_id.clone(),
                regime: rec.regime.clone(),
                dt_s: rec.dt_s / (fac as f64),
                accel_ms2: ag_r,
            };
            let sa_raw_fac = sdof_sa_exact_checked(&rec_r.accel_ms2, rec_r.dt_s, t1, 0.05)?;
            sa_raw_by_factor_ms2.push((fac, sa_raw_fac));
            let br = bracket_record_collapse_with_options(
                model,
                &rec_r,
                damping,
                &cfg,
                Some(sa_raw_base),
                Some(exact_intervals),
            )?;
            attempts_by_factor.push((fac, br.runs));
            total_attempts += br.runs;
            let resolved = matches!(
                br.status,
                RecordBracketStatus::Collapsed { .. } | RecordBracketStatus::RightCensored { .. }
            );
            last_result = Some((fac, br));
            if resolved {
                break;
            }
        }

        let (fac, br) = last_result.ok_or("No adjudication factor executed")?;
        let (sa_lo_g, sa_hi_g, rel_width_pct, coll_story, coll_time_s, max_idr_at_coll) =
            match &br.status {
                RecordBracketStatus::Collapsed {
                    sa_lo_g,
                    sa_hi_g,
                    story,
                    time_s,
                    max_idr,
                } => (
                    *sa_lo_g,
                    Some(*sa_hi_g),
                    Some(100.0 * (*sa_hi_g - *sa_lo_g) / sa_hi_g.max(1e-12)),
                    Some(*story),
                    Some(*time_s),
                    Some(*max_idr),
                ),
                RecordBracketStatus::RightCensored { sa_lo_g, .. } => {
                    (*sa_lo_g, None, None, None, None, None)
                }
                RecordBracketStatus::Unresolved {
                    sa_lo_g, sa_hi_g, ..
                } => (
                    *sa_lo_g,
                    *sa_hi_g,
                    sa_hi_g.map(|hi| 100.0 * (hi - *sa_lo_g) / hi.max(1e-12)),
                    None,
                    None,
                    None,
                ),
            };

        Ok(AdjudicatedRecordResult {
            suite_key: suite_key.to_string(),
            record_id: rec.record_id.clone(),
            dt_refine_factor: fac,
            common_end_time_s,
            sa_raw_base_ms2: sa_raw_base,
            sa_raw_by_factor_ms2,
            status: br.status,
            sa_lo_g,
            sa_hi_g,
            rel_width_pct,
            coll_story,
            coll_time_s,
            max_idr_at_coll,
            energy_res_at_coll: br.last_coll_eres,
            force_res_at_coll: br.last_coll_fres,
            attempts_by_factor,
            total_attempts,
        })
    }

    fn cmd_run_v4_supplement(
        cat_path: &Path,
        out_supp: &Path,
        out_static: &Path,
    ) -> Result<(), String> {
        ensure_distinct_output_pair(out_supp, out_static, "out_v4_supp", "out_static_supp")?;
        ensure_distinct_paths(cat_path, out_supp, "catalog", "out_v4_supp")?;
        ensure_distinct_paths(cat_path, out_static, "catalog", "out_static_supp")?;
        let _pair_locks = acquire_pair_locks(out_supp, out_static)?;

        let catalog = load_catalog_bin(cat_path)?;
        let rec_map = build_unique_record_map(&catalog)?;

        let required_rids = [
            "christchurch2011_NZ_CCCC_HN1",
            "illapel2015_C1_CO02_HNN",
            "laquila2009_IT_GSA_HNN",
            "izmit1999_TK_4101_HNN",
            "chichi1999_A_B084_HNE",
            "chichi1999_A_B065_HNN",
        ];
        preflight_records(&rec_map, &required_rids)?;

        println!("=== 1. Adjudicating Flagship-C V3 target endpoints across dt/{{1,2,4}} ===");
        let mut cfg_pd12 = SmfDesignConfig::new(8, DesignVariant::Baseline);
        cfg_pd12.pdelta_factor = 1.2;
        let cases: Vec<(&str, SmfDesignSpec, DampingMode, &str)> = vec![
            (
                "20st_chao_goel_lee_modal",
                design_3bay_smf(20, "chao_goel_lee")?,
                DampingMode::Modal { zeta: 0.05 },
                "christchurch2011_NZ_CCCC_HN1",
            ),
            (
                "8st_park_medina_modal",
                design_3bay_smf(8, "park_medina")?,
                DampingMode::Modal { zeta: 0.05 },
                "illapel2015_C1_CO02_HNN",
            ),
            (
                "8st_park_medina_rayleigh",
                design_3bay_smf(8, "park_medina")?,
                DampingMode::RayleighTangent { zeta: 0.05 },
                "illapel2015_C1_CO02_HNN",
            ),
            (
                "sens_pdelta_1.2_baseline",
                try_design_3bay_smf(&cfg_pd12)?,
                DampingMode::Modal { zeta: 0.05 },
                "illapel2015_C1_CO02_HNN",
            ),
            (
                "sens_zeta_2pct_baseline",
                design_3bay_smf(8, "baseline")?,
                DampingMode::Modal { zeta: 0.02 },
                "laquila2009_IT_GSA_HNN",
            ),
            (
                "sens_zeta_3pct_omega_upper",
                design_3bay_smf(8, "omega_upper")?,
                DampingMode::Modal { zeta: 0.03 },
                "illapel2015_C1_CO02_HNN",
            ),
        ];
        let mut adjudicated_cases = Vec::new();
        for (skey, spec, dmode, rid) in cases {
            let m = SmfModel2D::build(spec)?;
            let r = adjudicate_single_record(skey, &m, rec_map[rid], dmode)?;
            println!(
                "  [{:28}] {:28} | fac={} | status={:?} | attempts={}",
                r.suite_key, r.record_id, r.dt_refine_factor, r.status, r.total_attempts
            );
            adjudicated_cases.push(r);
        }

        println!("\n=== 2. Auditing 20st_baseline_modal via shared bracket routine ===");
        let m20b = SmfModel2D::build(design_3bay_smf(20, "baseline")?)?;
        let cfg_20 = IdaBracketConfig::standard(7, Some(0.01))?;
        let per_rec_20: Result<Vec<_>, String> = catalog
            .par_iter()
            .map(|rec| {
                bracket_record_collapse(&m20b, rec, DampingMode::Modal { zeta: 0.05 }, &cfg_20)
            })
            .collect();
        let per_rec_20 = per_rec_20?;
        let total_att_20: usize = per_rec_20.iter().map(|r| r.runs).sum();
        let worst_f = per_rec_20
            .iter()
            .filter_map(|r| r.attempt_fres_max)
            .fold(0.0_f64, f64::max);
        let (worst_e, worst_rec, worst_status) = per_rec_20
            .iter()
            .filter_map(|r| {
                r.attempt_eres
                    .iter()
                    .copied()
                    .fold(None::<f64>, |acc, v| Some(acc.map_or(v, |p| p.max(v))))
                    .map(|me| (me, r.record_id.clone(), r.status.clone()))
            })
            .max_by(|a, b| a.0.total_cmp(&b.0))
            .ok_or("No accepted energy residuals recorded in 20st_baseline_modal audit")?;
        let worst_eres_20st_baseline_audit = serde_json::json!({
            "total_attempts": total_att_20,
            "worst_eres": worst_e,
            "worst_record_id": worst_rec,
            "worst_status": worst_status,
            "worst_force_res_rel": worst_f,
        });

        println!("\n=== 3. Running Mode-2-only damping ablation on 8st_baseline ===");
        let m8b = SmfModel2D::build(design_3bay_smf(8, "baseline")?)?;
        let (rz8, _) = m8b.compute_rayleigh_modal_projections(0.05)?;
        let m2_zetas = [0.05, rz8[1], 0.05, 0.05, 0.05, 0.05];
        let mode2_only_ablation = run_ida_suite_rel(
            &m8b,
            DampingMode::ModalCustom { zetas: m2_zetas },
            &catalog,
            7,
            Some(0.01),
        )?;

        println!("\n=== 4. Running synchronized roof-collapse causal mechanism traces ===");
        let roof_cases: Vec<(usize, &[(&str, f64)])> = vec![
            (
                8,
                &[
                    ("izmit1999_TK_4101_HNN", 0.684),
                    ("chichi1999_A_B084_HNE", 0.610),
                    ("chichi1999_A_B065_HNN", 0.407),
                ],
            ),
            (
                12,
                &[
                    ("izmit1999_TK_4101_HNN", 0.358),
                    ("chichi1999_A_B084_HNE", 0.206),
                    ("chichi1999_A_B065_HNN", 0.313),
                ],
            ),
        ];
        let mut synchronized_roof_traces = BTreeMap::new();
        for (n, recs_sa) in roof_cases {
            let base_m = SmfModel2D::build(design_3bay_smf(n, "baseline")?)?;
            let t1_base = base_m.modal().periods[0];
            for &var in &["baseline", "omega_iso", "omega_upper"] {
                let model = SmfModel2D::build(design_3bay_smf(n, var)?)?;
                let mut mtraces = BTreeMap::new();
                for &(rid, sa_g) in recs_sa {
                    let rec = rec_map[rid];
                    let (_, sc) = compute_intensity_scale(rec, t1_base, 0.05, sa_g * G_ACC)?;
                    let tr = model.run_synchronized_roof_trace(
                        &rec.accel_ms2,
                        rec.dt_s,
                        sc,
                        DampingMode::Modal { zeta: 0.05 },
                        0.10,
                    )?;
                    println!(
                        "  [{:2}st_{:11}] {:22} @{:.3}g | coll={} st={:2} tC={:5.2} | at_pkVnCol: Vn_col={:6.1}kN Vn_iner={:6.1}kN (M1={:6.1}, HM={:6.1})",
                        n,
                        var,
                        rid,
                        sa_g,
                        tr.collapsed,
                        tr.coll_story,
                        tr.coll_time_s,
                        tr.at_peak_vn_vn_col_kn,
                        tr.at_peak_vn_vn_iner_kn,
                        tr.at_peak_vn_vn_mode1_kn,
                        tr.at_peak_vn_vn_higher_kn,
                    );
                    mtraces.insert(rid.to_string(), tr);
                }
                synchronized_roof_traces.insert(format!("{n}st_{var}"), mtraces);
            }
        }

        println!("\n=== 5. Exporting 24-design static supplement ===");
        let mut static_supp = BTreeMap::new();
        for n in [4usize, 8, 12, 20] {
            for var in [
                "baseline",
                "asce_k2",
                "park_medina",
                "chao_goel_lee",
                "omega_iso",
                "omega_upper",
            ] {
                let m = SmfModel2D::build(design_3bay_smf(n, var)?)?;
                let comp = m.audit_code_compliance()?;
                static_supp.insert(
                    format!("{n}st_{var}"),
                    StaticDesignSupplement {
                        n_stories: n,
                        variant: var.to_string(),
                        steel_tons: m.spec().steel_tons,
                        periods_s: m.modal().periods.clone(),
                        eigen_residuals: m.modal().eigen_residuals.clone(),
                        max_m_ortho_err: m.modal().max_m_ortho_err,
                        beams: m.spec().beams.iter().map(|s| s.name.clone()).collect(),
                        cols_ext: m.spec().cols_ext.iter().map(|s| s.name.clone()).collect(),
                        cols_int: m.spec().cols_int.iter().map(|s| s.name.clone()).collect(),
                        compliance: comp,
                    },
                );
            }
        }

        let (imm_path, _) = publish_v4_supplement_pair_unlocked(
            out_supp,
            out_static,
            &static_supp,
            |pair_gen, imm_leaf, alias_leaf, static_digest| V4SupplementOutput {
                pair_generation_id: pair_gen,
                static_supplement_file: imm_leaf,
                static_supplement_alias: alias_leaf,
                static_supplement_fnv128: static_digest,
                constitutive_variant: IMK_CONSTITUTIVE_VARIANT.to_string(),
                adjudicated_cases,
                worst_eres_20st_baseline_audit,
                mode2_only_ablation,
                synchronized_roof_traces,
            },
        )?;
        println!(
            "Atomically published V4 supplement -> {}, immutable static companion -> {}, alias -> {}",
            out_supp.display(),
            imm_path.display(),
            out_static.display()
        );
        Ok(())
    }

    pub fn main() {
        let args: Vec<OsString> = env::args_os().collect();
        if args.len() < 2 {
            print_usage();
            std::process::exit(1);
        }
        let cmd = match args[1].to_str() {
            Some(s) => s,
            None => {
                eprintln!("ERROR: Subcommand name must be valid UTF-8");
                print_usage();
                std::process::exit(1);
            }
        };
        let extra = &args[2..];
        let res = match SUBCOMMANDS.iter().find(|s| s.name == cmd) {
            Some(spec) if extra.len() != spec.expected_args => {
                Err(format!("Expected: {} {}", spec.name, spec.usage_args))
            }
            Some(spec) => (spec.handler)(extra),
            None => {
                print_usage();
                Err(format!("Unknown subcommand: {cmd}"))
            }
        };
        if let Err(e) = res {
            eprintln!("ERROR: {e}");
            std::process::exit(1);
        }
    }

    #[cfg(test)]
    mod tests {
        use super::*;
        use tempfile::tempdir;

        fn write_tiny_catalog(path: &Path, recs: &[(&str, &str, &str, f64, &[f64])]) {
            let mut buf = Vec::new();
            buf.extend_from_slice(&(recs.len() as u32).to_le_bytes());
            for &(rid, ev, reg, dt, samples) in recs {
                buf.extend_from_slice(&(rid.len() as u16).to_le_bytes());
                buf.extend_from_slice(&(ev.len() as u16).to_le_bytes());
                buf.extend_from_slice(&(reg.len() as u16).to_le_bytes());
                buf.extend_from_slice(rid.as_bytes());
                buf.extend_from_slice(ev.as_bytes());
                buf.extend_from_slice(reg.as_bytes());
                buf.extend_from_slice(&dt.to_le_bytes());
                buf.extend_from_slice(&(samples.len() as u32).to_le_bytes());
                for &s in samples {
                    buf.extend_from_slice(&s.to_le_bytes());
                }
            }
            fs::write(path, &buf).unwrap();
        }

        #[test]
        fn test_oracle_rejects_empty_models_empty_eq_runs_bad_sa_g_and_invariants() {
            let dir = tempdir().unwrap();
            let empty_oracle = dir.path().join("empty.json");
            let cat = dir.path().join("cat.bin");
            let samples = [0.0, 1.0, -1.0, 0.5, 0.0];
            write_tiny_catalog(&cat, &[("rec1", "ev1", "regA", 0.01, &samples)]);

            fs::write(&empty_oracle, r#"{"models":{}}"#).unwrap();
            assert!(cmd_verify_oracle(&empty_oracle, &cat).is_err());
            assert!(parse_model_key("badkey").is_err());
            assert!(parse_model_key("0st_baseline").is_err());
            assert!(parse_model_key("8st_nonexistent").is_err());
            assert!(parse_oracle_damping("unknown_damping").is_err());

            // Empty eq_runs in one damping case must fail even if another case has entries
            let m4 = SmfModel2D::build(design_3bay_smf(4, "baseline").unwrap()).unwrap();
            let t1 = m4.modal().periods[0];
            let sa_raw = sdof_sa_exact_checked(&samples, 0.01, t1, 0.05).unwrap();
            let po = m4.run_pushover(0.005, 0.08).unwrap();
            let scale = 0.05 * G_ACC / sa_raw;
            let th = m4
                .run_time_history(&samples, 0.01, scale, DampingMode::Modal { zeta: 0.05 }, 0.10, false)
                .unwrap();

            let make_oracle = |extra_case: serde_json::Value, eq_override: serde_json::Value| {
                serde_json::json!({
                    "models": {
                        "4st_baseline": {
                            "damping_cases": {
                                "modal": {
                                    "periods_s": m4.modal().periods,
                                    "pushover_Vmax_N": po.v_max_n,
                                    "pushover_roof_m": po.roof_disp_m,
                                    "pushover_Vbase_N": po.v_base_n,
                                    "eq_runs": { "r1": eq_override }
                                },
                                "rayleigh_tangent": extra_case
                            }
                        }
                    }
                })
            };
            let good_eq = serde_json::json!({
                "rid": "rec1",
                "sa_g": 0.05,
                "sa_raw": sa_raw,
                "scale": scale,
                "collapsed": false,
                "coll_story": 0,
                "peak_idrs": th.peak_idrs,
                "roof_max_m": th.roof_max_m,
            });
            let empty_rayleigh = serde_json::json!({
                "periods_s": m4.modal().periods,
                "pushover_Vmax_N": po.v_max_n,
                "pushover_roof_m": po.roof_disp_m,
                "pushover_Vbase_N": po.v_base_n,
                "eq_runs": {}
            });
            let p_empty_eq = dir.path().join("oracle_empty_eq.json");
            fs::write(
                &p_empty_eq,
                serde_json::to_string(&make_oracle(empty_rayleigh, good_eq.clone())).unwrap(),
            )
            .unwrap();
            let err = cmd_verify_oracle(&p_empty_eq, &cat).unwrap_err();
            assert!(err.contains("empty eq_runs"), "Unexpected error: {err}");

            // Mismatched sa_g vs sa_raw * scale / G_ACC must fail
            let good_rayleigh = serde_json::json!({
                "periods_s": m4.modal().periods,
                "pushover_Vmax_N": po.v_max_n,
                "pushover_roof_m": po.roof_disp_m,
                "pushover_Vbase_N": po.v_base_n,
                "eq_runs": { "r1": good_eq.clone() }
            });
            let mut bad_sa_g = good_eq.clone();
            bad_sa_g["sa_g"] = serde_json::json!(9.99);
            let p_bad_sa = dir.path().join("oracle_bad_sa_g.json");
            fs::write(
                &p_bad_sa,
                serde_json::to_string(&make_oracle(good_rayleigh.clone(), bad_sa_g)).unwrap(),
            )
            .unwrap();
            let err = cmd_verify_oracle(&p_bad_sa, &cat).unwrap_err();
            assert!(err.contains("inconsistent with sa_raw*scale/g"), "Unexpected: {err}");

            // Surviving row with nonzero coll_story must fail
            let mut bad_surv_story = good_eq.clone();
            bad_surv_story["coll_story"] = serde_json::json!(2);
            let p_bad_st = dir.path().join("oracle_bad_surv_story.json");
            fs::write(
                &p_bad_st,
                serde_json::to_string(&make_oracle(good_rayleigh.clone(), bad_surv_story)).unwrap(),
            )
            .unwrap();
            let err = cmd_verify_oracle(&p_bad_st, &cat).unwrap_err();
            assert!(err.contains("nonzero coll_story"), "Unexpected: {err}");

            // Negative peak magnitude must fail
            let mut bad_neg_mag = good_eq.clone();
            bad_neg_mag["roof_max_m"] = serde_json::json!(-0.01);
            let p_bad_mag = dir.path().join("oracle_bad_mag.json");
            fs::write(
                &p_bad_mag,
                serde_json::to_string(&make_oracle(good_rayleigh.clone(), bad_neg_mag)).unwrap(),
            )
            .unwrap();
            let err = cmd_verify_oracle(&p_bad_mag, &cat).unwrap_err();
            assert!(err.contains("negative or nonfinite"), "Unexpected: {err}");

            // Internally impossible collapsed row with all-zero peak_idrs must fail
            let mut bad_coll_zeros = good_eq.clone();
            bad_coll_zeros["collapsed"] = serde_json::json!(true);
            bad_coll_zeros["coll_story"] = serde_json::json!(4);
            bad_coll_zeros["peak_idrs"] = serde_json::json!([0.0, 0.0, 0.0, 0.0]);
            let p_bad_coll = dir.path().join("oracle_bad_coll_zeros.json");
            fs::write(
                &p_bad_coll,
                serde_json::to_string(&make_oracle(good_rayleigh.clone(), bad_coll_zeros)).unwrap(),
            )
            .unwrap();
            let err = cmd_verify_oracle(&p_bad_coll, &cat).unwrap_err();
            assert!(err.contains("collapse threshold"), "Unexpected: {err}");

            // Internally impossible surviving row with IDR >= 0.10 must fail
            let mut bad_surv_idr = good_eq.clone();
            bad_surv_idr["peak_idrs"] = serde_json::json!([0.01, 0.02, 0.03, 0.12]);
            let p_bad_surv = dir.path().join("oracle_bad_surv_idr.json");
            fs::write(
                &p_bad_surv,
                serde_json::to_string(&make_oracle(good_rayleigh.clone(), bad_surv_idr)).unwrap(),
            )
            .unwrap();
            let err = cmd_verify_oracle(&p_bad_surv, &cat).unwrap_err();
            assert!(err.contains("collapse threshold"), "Unexpected: {err}");

            // Degenerate (0, 0) pushover reference curve must fail
            let degen_po_oracle = serde_json::json!({
                "models": {
                    "4st_baseline": {
                        "damping_cases": {
                            "modal": {
                                "periods_s": m4.modal().periods,
                                "pushover_Vmax_N": po.v_max_n,
                                "pushover_roof_m": [0.0],
                                "pushover_Vbase_N": [0.0],
                                "eq_runs": { "r1": good_eq.clone() }
                            }
                        }
                    }
                }
            });
            let p_degen_po = dir.path().join("oracle_degen_po.json");
            fs::write(&p_degen_po, serde_json::to_string(&degen_po_oracle).unwrap()).unwrap();
            let err = cmd_verify_oracle(&p_degen_po, &cat).unwrap_err();
            assert!(err.contains("reference pushover curve"), "Unexpected: {err}");

            // Unordered or inconsistent-Vmax pushover reference curve must fail
            let bad_vmax_po = serde_json::json!({
                "models": {
                    "4st_baseline": {
                        "damping_cases": {
                            "modal": {
                                "periods_s": m4.modal().periods,
                                "pushover_Vmax_N": po.v_max_n,
                                "pushover_roof_m": [0.0, 0.25, 0.50],
                                "pushover_Vbase_N": [0.0, 100.0, 50.0],
                                "eq_runs": { "r1": good_eq.clone() }
                            }
                        }
                    }
                }
            });
            let p_bad_vmax_po = dir.path().join("oracle_bad_vmax_po.json");
            fs::write(&p_bad_vmax_po, serde_json::to_string(&bad_vmax_po).unwrap()).unwrap();
            let err = cmd_verify_oracle(&p_bad_vmax_po, &cat).unwrap_err();
            assert!(err.contains("inconsistent with declared pushover_Vmax_N"), "Unexpected: {err}");

            // Pushover without reference curve failing converged_to_target must fail
            let no_curve_oracle = serde_json::json!({
                "models": {
                    "4st_baseline": {
                        "damping_cases": {
                            "modal": {
                                "periods_s": m4.modal().periods,
                                "pushover_Vmax_N": po.v_max_n,
                                "eq_runs": { "r1": good_eq }
                            }
                        }
                    }
                }
            });
            let p_no_curve = dir.path().join("oracle_no_curve.json");
            fs::write(&p_no_curve, serde_json::to_string(&no_curve_oracle).unwrap()).unwrap();
            let err = cmd_verify_oracle(&p_no_curve, &cat).unwrap_err();
            assert!(
                err.contains("failed to converge to target roof drift"),
                "Expected pushover target check failure, got: {err}"
            );
        }

        #[test]
        fn test_atomic_write_never_deletes_colliding_temp_and_distinct_pair_safety() {
            // Pre-existing file at exact next temp path must never be deleted on retry
            let dir = tempdir().unwrap();
            let p = dir.path().join("out.json");
            let pid = std::process::id();
            let next_seq = TMP_COUNTER.load(Ordering::Relaxed);
            let colliding_tmp = dir.path().join(format!(".out.json.tmp.{pid}.{next_seq}"));
            fs::write(&colliding_tmp, "PREEXISTING_SENTINEL").unwrap();

            write_file_atomic(&p, "{\"ok\":1}").unwrap();
            assert_eq!(fs::read_to_string(&p).unwrap(), "{\"ok\":1}");
            assert_eq!(
                fs::read_to_string(&colliding_tmp).unwrap(),
                "PREEXISTING_SENTINEL",
                "write_file_atomic must NEVER delete a pre-existing colliding temp file!"
            );

            // Same-path collision and Unix hard-link / dangling-symlink aliases rejected
            assert!(ensure_distinct_paths(&p, &p, "a", "b").is_err());
            #[cfg(unix)]
            {
                let hard_alias = dir.path().join("out_hardlink.json");
                fs::hard_link(&p, &hard_alias).unwrap();
                assert!(
                    ensure_distinct_paths(&p, &hard_alias, "a", "b").is_err(),
                    "Hard-link alias must be detected as colliding"
                );
                let missing_target = dir.path().join("does_not_exist.json");
                let dang1 = dir.path().join("dang1.json");
                let dang2 = dir.path().join("dang2.json");
                std::os::unix::fs::symlink(&missing_target, &dang1).unwrap();
                std::os::unix::fs::symlink(&missing_target, &dang2).unwrap();
                assert!(
                    ensure_distinct_output_pair(&dang1, &dang2, "a", "b").is_err(),
                    "Dangling symlinks resolving to the same target must be rejected"
                );
            }

            // Distinct new pair passes probe inside private namespace without touching public paths
            let new_a = dir.path().join("supp_a.json");
            let new_b = dir.path().join("supp_b.json");
            ensure_distinct_output_pair(&new_a, &new_b, "a", "b").unwrap();
            assert!(!new_a.exists() && !new_b.exists());
            assert!(ensure_distinct_output_pair(&new_a, &new_a, "a", "b").is_err());

            // Pre-existing public files remain untouched by ensure_distinct_output_pair
            fs::write(&new_a, "KEEP_A").unwrap();
            ensure_distinct_output_pair(&new_a, &new_b, "a", "b").unwrap();
            assert_eq!(fs::read_to_string(&new_a).unwrap(), "KEEP_A");
            assert!(!new_b.exists());

            // Destination directory rejected upfront
            let existing_dir = dir.path().join("dest_is_dir");
            fs::create_dir(&existing_dir).unwrap();
            assert!(ensure_distinct_output_pair(&existing_dir, &new_b, "a", "b").is_err());
        }

        #[test]
        fn test_v4_pair_publication_immutable_companion_and_no_clobber_on_failure() {
            let dir = tempdir().unwrap();
            let out_supp = dir.path().join("v4_supp.json");
            let out_static = dir.path().join("static_supp.json");
            fs::write(&out_static, "PRIOR_STATIC_BYTES").unwrap();

            // 1. Existing directory as dynamic destination must fail WITHOUT modifying prior out_static!
            let dir_supp = dir.path().join("supp_is_a_dir");
            fs::create_dir(&dir_supp).unwrap();
            let err = publish_v4_supplement_pair(
                &dir_supp,
                &out_static,
                &serde_json::json!({"new": true}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_fnv128": dig,
                    })
                },
            )
            .unwrap_err();
            assert!(err.contains("directory"), "Unexpected error: {err}");
            assert_eq!(
                fs::read_to_string(&out_static).unwrap(),
                "PRIOR_STATIC_BYTES",
                "Failed dynamic publish must NEVER overwrite existing static artifact"
            );

            // 2. Two sequential publishes keep generation-1 immutable companion intact while
            //    updating manifest and alias cleanly for generation-2!
            let (imm1, dig1) = publish_v4_supplement_pair(
                &out_supp,
                &out_static,
                &serde_json::json!({"gen": 1}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_fnv128": dig,
                    })
                },
            )
            .unwrap();
            let m1: serde_json::Value =
                serde_json::from_str(&fs::read_to_string(&out_supp).unwrap()).unwrap();
            assert_eq!(m1["static_supplement_fnv128"], dig1);
            assert!(imm1.exists());
            let imm1_bytes = fs::read_to_string(&imm1).unwrap();

            let (imm2, dig2) = publish_v4_supplement_pair(
                &out_supp,
                &out_static,
                &serde_json::json!({"gen": 2}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_fnv128": dig,
                    })
                },
            )
            .unwrap();
            assert_ne!(imm1, imm2);
            assert_ne!(dig1, dig2);
            assert_eq!(
                fs::read_to_string(&imm1).unwrap(),
                imm1_bytes,
                "Prior generation immutable companion must remain readable with original bytes"
            );
            let m2: serde_json::Value =
                serde_json::from_str(&fs::read_to_string(&out_supp).unwrap()).unwrap();
            assert_eq!(m2["static_supplement_fnv128"], dig2);
            assert_eq!(
                m2["static_supplement_file"].as_str().unwrap(),
                imm2.file_name().unwrap().to_str().unwrap()
            );
            assert_eq!(
                fnv128_hex(&fs::read(&out_static).unwrap()),
                dig2,
                "Convenience alias must match latest generation digest"
            );
        }

        #[test]
        fn test_append_cgl_compatibility_totals_bounded_io_and_lock_coordination() {
            let dir = tempdir().unwrap();
            let cat_a_path = dir.path().join("cat_a.bin");
            let cat_b_path = dir.path().join("cat_b.bin");
            let s_a = [0.0, 1.0, -1.0, 0.0];
            let s_b = [0.0, 2.0, -2.0, 0.0]; // same length, different samples!
            write_tiny_catalog(&cat_a_path, &[("rec1", "ev1", "regA", 0.01, &s_a)]);
            write_tiny_catalog(&cat_b_path, &[("rec1", "ev1", "regA", 0.01, &s_b)]);
            let cat_a = load_catalog_bin(&cat_a_path).unwrap();
            let cat_b = load_catalog_bin(&cat_b_path).unwrap();
            let fp_a = compute_catalog_fingerprint(&cat_a);
            let fp_b = compute_catalog_fingerprint(&cat_b);
            assert_ne!(fp_a, fp_b);

            let doc_path = dir.path().join("campaign.json");
            let valid_doc = serde_json::json!({
                "meta": {
                    "campaign_format": CAMPAIGN_FORMAT_V2_FIXED7,
                    "document_generation": 1,
                    "ida_n_bisect": 7,
                    "ida_rel_tol": null,
                    "n_records": 1,
                    "catalog_fingerprint": fp_a,
                },
                "core_matrix": {
                    "4st_baseline_modal": {
                        "total_runs": 10,
                        "per_record_ids": ["rec1"],
                        "regimes": { "regA": { "n_records": 1 } }
                    }
                },
                "pushovers": {}
            });
            // Valid document matches catalog A
            validate_append_cgl_document(&valid_doc, &cat_a, &fp_a, &doc_path).unwrap();
            // Same-length unrelated catalog B rejected by fingerprint
            assert!(validate_append_cgl_document(&valid_doc, &cat_b, &fp_b, &doc_path).is_err());

            // V3 document rejected
            let mut v3_doc = valid_doc.clone();
            v3_doc["ablation_matrix"] = serde_json::json!({});
            assert!(validate_append_cgl_document(&v3_doc, &cat_a, &fp_a, &doc_path).is_err());

            // Missing or zero/invalid document_generation rejected upfront (never defaulted to 1)
            let mut missing_gen = valid_doc.clone();
            missing_gen["meta"].as_object_mut().unwrap().remove("document_generation");
            assert!(validate_append_cgl_document(&missing_gen, &cat_a, &fp_a, &doc_path).is_err());
            let mut zero_gen = valid_doc.clone();
            zero_gen["meta"]["document_generation"] = serde_json::json!(0);
            assert!(validate_append_cgl_document(&zero_gen, &cat_a, &fp_a, &doc_path).is_err());
            let mut str_gen = valid_doc.clone();
            str_gen["meta"]["document_generation"] = serde_json::json!("bad");
            assert!(validate_append_cgl_document(&str_gen, &cat_a, &fp_a, &doc_path).is_err());

            // Missing meta.n_records rejected
            let mut missing_n = valid_doc.clone();
            missing_n["meta"].as_object_mut().unwrap().remove("n_records");
            assert!(validate_append_cgl_document(&missing_n, &cat_a, &fp_a, &doc_path).is_err());

            // Malformed total_runs rejected
            let mut bad_runs = valid_doc.clone();
            bad_runs["core_matrix"]["4st_baseline_modal"]["total_runs"] =
                serde_json::json!("not_a_number");
            assert!(validate_append_cgl_document(&bad_runs, &cat_a, &fp_a, &doc_path).is_err());

            // Cross-section core_matrix + sensitivity_matrix total_runs overflow rejected upfront
            let mut cross_ovf = valid_doc.clone();
            cross_ovf["core_matrix"]["4st_baseline_modal"]["total_runs"] =
                serde_json::json!(u64::MAX);
            cross_ovf["sensitivity_matrix"] = serde_json::json!({
                "sens_1": {
                    "total_runs": 1,
                    "per_record_ids": ["rec1"],
                    "regimes": { "regA": { "n_records": 1 } }
                }
            });
            assert!(validate_append_cgl_document(&cross_ovf, &cat_a, &fp_a, &doc_path).is_err());

            // Shared destination sidecar lock blocks other CLI publishers & streaming hash detects external edit
            fs::write(&doc_path, "{\"v\":1}").unwrap();
            let (raw_txt, h1, _) = read_file_bounded_utf8(&doc_path, 1024).unwrap();
            assert_eq!(raw_txt, "{\"v\":1}");
            // Bounded read rejects file over byte limit
            assert!(read_file_bounded_utf8(&doc_path, 3).is_err());
            assert!(hash_file_fnv128_streaming(&doc_path, Some(3)).is_err());

            let lock = acquire_exclusive_lock(&doc_path).unwrap();
            assert!(acquire_exclusive_lock(&doc_path).is_err());
            assert!(publish_json_locked(&doc_path, &serde_json::json!({"v": 99})).is_err());
            verify_unchanged_before_commit(&doc_path, &h1).unwrap();
            fs::write(&doc_path, "{\"v\":2}").unwrap();
            assert!(verify_unchanged_before_commit(&doc_path, &h1).is_err());
            drop(lock);
            // After guard drop, locked publisher succeeds cleanly
            publish_json_locked(&doc_path, &serde_json::json!({"v": 3})).unwrap();
            assert!(fs::read_to_string(&doc_path).unwrap().contains("\"v\": 3"));
        }

        #[test]
        fn test_exact_physical_cache_key_covers_all_physics_and_audit_inputs() {
            // Mutating p_floor_n, v_base_n, k_elf, or section numeric properties must change key
            let base = design_3bay_smf(4, "baseline").unwrap();
            let dm = DampingMode::Modal { zeta: 0.05 };
            let k0 = exact_physical_cache_key(&base, dm);

            let mut m_p = base.clone();
            m_p.p_floor_n *= 1.01;
            assert_ne!(k0, exact_physical_cache_key(&m_p, dm));

            let mut m_v = base.clone();
            m_v.v_base_n *= 1.01;
            assert_ne!(k0, exact_physical_cache_key(&m_v, dm));

            let mut m_k = base.clone();
            m_k.k_elf += 0.05;
            assert_ne!(k0, exact_physical_cache_key(&m_k, dm));

            let mut m_sec = base.clone();
            m_sec.beams[0].ix *= 1.01;
            assert_ne!(k0, exact_physical_cache_key(&m_sec, dm));

            let mut m_mp = base;
            m_mp.cols_int[0].mp *= 1.01;
            assert_ne!(k0, exact_physical_cache_key(&m_mp, dm));
        }

        #[test]
        fn test_timestamped_subsampling_preserves_first_strict_peak_and_end_timestamps() {
            // Paired (time, disp) subsampling keeps exact timestamps for FIRST strict peak and end
            let times: Vec<f64> = (0..25).map(|i| i as f64 * 0.01).collect();
            let mut vals = vec![0.1; 25];
            vals[13] = -2.5; // first equal peak off the stride-10 grid
            vals[17] = 2.5; // tied equal |peak| later: MUST select index 13 (matching BasicTraceObserver!)
            vals[24] = 0.7; // end off the stride-10 grid
            let (ts, vs) = subsample_curve_preserving_peak_and_end(&times, &vals, 10, true);
            assert_eq!(ts, vec![0.0, 0.10, 0.13, 0.20, 0.24]);
            assert_eq!(vs, vec![0.1, 0.1, -2.5, 0.1, 0.7]);
        }

        #[test]
        fn test_adjudicate_single_record_reaches_refinement_with_common_sa_and_end_time() {
            // Construct a coarse-dt record (dt = 25.0s -> dt/64 = 0.39s, comparable to T1)
            // on a high-P-Delta frame so Newmark K_eff loses stability/convergence at factor=1
            // and adjudicate_single_record genuinely exercises factor >= 2 while holding
            // sa_raw_base and common_end_time_s constant across refinement factors!
            let mut cfg_m = SmfDesignConfig::new(4, DesignVariant::Baseline);
            cfg_m.pdelta_factor = 6.0;
            cfg_m.beam_dp = 0.002;
            cfg_m.col_dp = 0.002;
            let m = SmfModel2D::build(try_design_3bay_smf(&cfg_m).unwrap()).unwrap();
            let dt = 25.0;
            let accel = vec![0.0, 1.0, -2.0, 1.5, -1.0, 0.0];
            let rec = GroundMotionRecord {
                record_id: "adj_coarse_rec".to_string(),
                event_id: "ev_adj".to_string(),
                regime: "synthetic".to_string(),
                dt_s: dt,
                accel_ms2: accel,
            };
            let t1 = m.modal().periods[0];
            let expected_end_time =
                (default_time_history_intervals(rec.accel_ms2.len(), rec.dt_s, t1).unwrap() as f64)
                    * rec.dt_s;
            let res = adjudicate_single_record(
                "4st_baseline_modal",
                &m,
                &rec,
                DampingMode::Modal { zeta: 0.05 },
            )
            .unwrap();
            assert!(res.sa_raw_base_ms2.is_finite() && res.sa_raw_base_ms2 > 0.0);
            assert!((res.common_end_time_s - expected_end_time).abs() < 1e-12);
            assert_eq!(res.sa_raw_by_factor_ms2[0].0, 1);
            assert!((res.sa_raw_by_factor_ms2[0].1 - res.sa_raw_base_ms2).abs() < 1e-12);
            assert!(
                res.dt_refine_factor >= 2 && res.sa_raw_by_factor_ms2.len() >= 2,
                "Adjudication test must genuinely exercise factor >= 2 (got fac={}, attempts={:?}, status={:?})",
                res.dt_refine_factor,
                res.attempts_by_factor,
                res.status
            );

            // Also verify ordinary smooth record resolves cleanly
            let smooth_accel: Vec<f64> = (0..80)
                .map(|i| {
                    let t = (i as f64) * 0.02;
                    let env = (std::f64::consts::PI * (i as f64) / 79.0).sin();
                    3.0 * env * (2.0 * std::f64::consts::PI * 0.9 * t).sin()
                })
                .collect();
            let rec_smooth = GroundMotionRecord {
                record_id: "adj_smooth_rec".to_string(),
                event_id: "ev_adj2".to_string(),
                regime: "synthetic".to_string(),
                dt_s: 0.02,
                accel_ms2: smooth_accel,
            };
            let res_s = adjudicate_single_record(
                "4st_baseline_modal",
                &m,
                &rec_smooth,
                DampingMode::Modal { zeta: 0.05 },
            )
            .unwrap();
            assert!(matches!(
                res_s.status,
                RecordBracketStatus::Collapsed { .. } | RecordBracketStatus::RightCensored { .. }
            ));
        }
    }
}

#[cfg(not(target_arch = "wasm32"))]
fn main() {
    native_cli::main();
}
