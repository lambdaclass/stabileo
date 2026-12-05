//! Stabileo Native Parallel Nonlinear Dynamic & 149-EQ IDA CLI (`stabileo_ida`).
//!
//! Native-only binary target (non-`wasm32`); `--features parallel` runs records on Rayon.
//! For WebAssembly builds, compile the `dedaliano-engine` library target (`--lib`).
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
        bracket_record_collapse, bracket_record_collapse_with_options, bracket_rel_width,
        compute_intensity_scale, default_time_history_intervals, design_3bay_smf,
        design_8st_omega_upper_base_w14x120, load_catalog_bin, parse_catalog_bytes,
        refine_accel_preserving_ramp, run_ida_suite, run_ida_suite_rel, sdof_sa_exact_checked,
        try_design_3bay_smf, AiscSection, ComplianceAudit, DampingMode, DesignVariant,
        GroundMotionRecord, IdaBracketConfig, IdaSuiteResult, MechanismTraceResult, PushoverResult,
        RecordBracketResult, RecordBracketStatus, SmfDesignConfig, SmfDesignSpec, SmfModel2D,
        SynchronizedRoofTrace, G_ACC, IMK_CONSTITUTIVE_VARIANT, MAX_CATALOG_BYTES,
        SA_CONVENTION_DISCRETE_SAMPLE_MAX,
    };
    #[cfg(feature = "parallel")]
    use rayon::prelude::*;
    use serde::{Deserialize, Serialize};
    use std::collections::BTreeMap;
    use std::env;
    use std::ffi::OsString;
    use std::fmt::Write as _;
    use std::fs::{self, File, OpenOptions, TryLockError};
    use std::io::{BufWriter, Read, Write};
    use std::path::{Component, Path, PathBuf};
    use std::str::FromStr;
    use std::sync::atomic::{AtomicU64, Ordering};
    use std::time::{Instant, SystemTime, UNIX_EPOCH};

    const PKG_VERSION: &str = env!("CARGO_PKG_VERSION");
    const CAMPAIGN_FORMAT_V2_FIXED7: &str = "flagship_c_v2_fixed7";
    const CAMPAIGN_FORMAT_V3_RELTOL1PCT: &str = "flagship_c_v3_reltol1pct";
    const DIGEST_ALG_NAME: &str = "stabileo-h128v1";
    /// Maximum JSON input/output document size enforced symmetrically by CLI readers and writers (128 MiB).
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

    /// Parent directory `sync_all` on Unix for crash-durable atomic publication.
    /// Propagates open/sync failures so multi-file V4 publication never commits a manifest
    /// before its companion directory entry is durably synced.
    fn sync_parent_dir(parent: &Path) -> Result<(), String> {
        #[cfg(unix)]
        {
            let dir = File::open(parent).map_err(|e| {
                format!("Failed opening parent directory {} for sync: {e}", parent.display())
            })?;
            dir.sync_all().map_err(|e| {
                format!("Failed syncing parent directory {}: {e}", parent.display())
            })?;
            Ok(())
        }
        #[cfg(not(unix))]
        {
            let _ = parent;
            Ok(())
        }
    }

    /// Outcome of strictly no-replace immutable companion publication.
    enum NoReplaceError {
        AlreadyExists,
        Other(String),
    }

    /// A fully written and `sync_all`'d temporary file staged in `dest`'s parent directory,
    /// ready for atomic rename or no-replace link publication. Cleans up its temp file
    /// automatically if dropped before commit.
    struct StagedAtomicFile {
        dest: PathBuf,
        parent: PathBuf,
        tmp_path: PathBuf,
        guard: OwnedFileGuard,
    }

    impl StagedAtomicFile {
        fn commit(self) -> Result<(), String> {
            self.commit_durable()
        }

        /// Atomically rename `self.tmp_path` onto `self.dest` and disarm temporary-file
        /// cleanup WITHOUT syncing the parent directory yet. Callers performing multi-file
        /// publication use this so companion rollback can be disarmed immediately once the
        /// referencing manifest is visible on disk.
        fn commit_rename_only(mut self) -> Result<PathBuf, String> {
            if let Err(e) = fs::rename(&self.tmp_path, &self.dest) {
                return Err(format!(
                    "Failed atomically replacing {} from {}: {e}",
                    self.dest.display(),
                    self.tmp_path.display()
                ));
            }
            self.guard.disarm();
            Ok(self.parent.clone())
        }

        fn commit_durable(self) -> Result<(), String> {
            let dest_display = self.dest.display().to_string();
            let parent = self.commit_rename_only()?;
            if let Err(e) = sync_parent_dir(&parent) {
                return Err(format!(
                    "COMMITTED_FILE_DIR_SYNC_UNCERTAIN: destination {dest_display} was atomically renamed onto disk and is already visible to readers (do NOT blindly re-run mutating commands), but parent-directory sync failed so crash durability is uncertain: {e}"
                ));
            }
            Ok(())
        }

        /// Copy Unix permission mode bits (`0o777`) from `existing` onto the staged temp file
        /// prior to atomic rename so in-place replacement (e.g., `append-cgl` on a `0600` file)
        /// never broadens file permissions.
        fn preserve_unix_mode_from(&self, existing: &Path) -> Result<(), String> {
            #[cfg(unix)]
            {
                use std::os::unix::fs::{MetadataExt, PermissionsExt};
                let mode = fs::symlink_metadata(existing)
                    .map_err(|e| format!("Failed reading permissions of {}: {e}", existing.display()))?
                    .mode()
                    & 0o777;
                fs::set_permissions(&self.tmp_path, fs::Permissions::from_mode(mode)).map_err(
                    |e| {
                        format!(
                            "Failed preserving Unix mode {:04o} on staged file {}: {e}",
                            mode,
                            self.tmp_path.display()
                        )
                    },
                )?;
            }
            #[cfg(not(unix))]
            {
                let _ = existing;
            }
            Ok(())
        }

        /// Publish `self.tmp_path` to `self.dest` with strict **no-replace** semantics
        /// (`hard_link` on Unix, `create_new` fallback otherwise) and durable parent-dir
        /// sync. Never overwrites a pre-existing `self.dest`. If parent-directory sync fails
        /// after creating `self.dest`, unlinks the newly created entry before returning `Err`.
        fn commit_no_replace_durable(mut self) -> Result<(), NoReplaceError> {
            #[cfg(unix)]
            {
                match fs::hard_link(&self.tmp_path, &self.dest) {
                    Ok(()) => {
                        let _ = fs::remove_file(&self.tmp_path);
                        self.guard.disarm();
                        if let Err(e) = sync_parent_dir(&self.parent) {
                            let _ = fs::remove_file(&self.dest);
                            return Err(NoReplaceError::Other(e));
                        }
                        return Ok(());
                    }
                    Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                        return Err(NoReplaceError::AlreadyExists);
                    }
                    Err(e) if e.kind() != std::io::ErrorKind::Unsupported => {
                        return Err(NoReplaceError::Other(format!(
                            "Failed no-replace hard-linking {} -> {}: {e}",
                            self.tmp_path.display(),
                            self.dest.display()
                        )));
                    }
                    Err(_) => {
                        // Fall through to create_new copy on filesystems without hard links
                    }
                }
            }

            let mut dst_file = match OpenOptions::new()
                .write(true)
                .create_new(true)
                .open(&self.dest)
            {
                Ok(f) => f,
                Err(e) if e.kind() == std::io::ErrorKind::AlreadyExists => {
                    return Err(NoReplaceError::AlreadyExists);
                }
                Err(e) => {
                    return Err(NoReplaceError::Other(format!(
                        "Failed no-replace creating {}: {e}",
                        self.dest.display()
                    )));
                }
            };
            let mut dest_guard = OwnedFileGuard::new(self.dest.clone());
            let mut src_file = File::open(&self.tmp_path).map_err(|e| {
                NoReplaceError::Other(format!(
                    "Failed reopening staged companion {}: {e}",
                    self.tmp_path.display()
                ))
            })?;
            std::io::copy(&mut src_file, &mut dst_file).map_err(|e| {
                NoReplaceError::Other(format!(
                    "Failed copying staged companion to {}: {e}",
                    self.dest.display()
                ))
            })?;
            dst_file.sync_all().map_err(|e| {
                NoReplaceError::Other(format!(
                    "Failed syncing immutable companion {}: {e}",
                    self.dest.display()
                ))
            })?;
            drop(dst_file);
            drop(src_file);
            sync_parent_dir(&self.parent).map_err(NoReplaceError::Other)?;
            dest_guard.disarm();
            // self.guard cleans up self.tmp_path on drop
            Ok(())
        }
    }

    /// Acquire a brand-new temporary file in `parent` using `create_new(true)` with bounded
    /// collision retries, arming cleanup ONLY after ownership is established so colliding
    /// pre-existing files are NEVER deleted.
    fn create_owned_temp_file_with_counter(
        parent: &Path,
        base_fname: &str,
        counter: &AtomicU64,
    ) -> Result<(File, PathBuf, OwnedFileGuard), String> {
        const MAX_TMP_ATTEMPTS: u32 = 64;
        let pid = std::process::id();
        for attempt in 0..MAX_TMP_ATTEMPTS {
            let seq = counter.fetch_add(1, Ordering::Relaxed);
            let tmp_path = if attempt == 0 {
                parent.join(format!(".{base_fname}.tmp.{pid}.{seq}"))
            } else {
                parent.join(format!(".{base_fname}.tmp.{pid}.{seq}.r{attempt}"))
            };
            let mut open_opts = OpenOptions::new();
            open_opts.write(true).create_new(true);
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                open_opts.mode(0o600);
            }
            match open_opts.open(&tmp_path) {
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

    fn create_owned_temp_file(
        parent: &Path,
        base_fname: &str,
    ) -> Result<(File, PathBuf, OwnedFileGuard), String> {
        create_owned_temp_file_with_counter(parent, base_fname, &TMP_COUNTER)
    }

    /// Streaming writer adapter that computes an exact `stabileo-h128v1` digest over all
    /// written bytes while enforcing an optional byte budget so writers cannot publish
    /// documents exceeding the bounded reader limit.
    struct HashingWriter<W: Write> {
        inner: W,
        hasher: StabileoHash128V1,
        bytes_written: u64,
        max_bytes: Option<u64>,
    }

    impl<W: Write> HashingWriter<W> {
        fn new(inner: W, max_bytes: Option<u64>) -> Self {
            Self {
                inner,
                hasher: StabileoHash128V1::new(),
                bytes_written: 0,
                max_bytes,
            }
        }

        fn finish(mut self) -> std::io::Result<(W, String, u64)> {
            self.inner.flush()?;
            Ok((self.inner, self.hasher.finish_hex(), self.bytes_written))
        }
    }

    impl<W: Write> Write for HashingWriter<W> {
        fn write(&mut self, buf: &[u8]) -> std::io::Result<usize> {
            if let Some(lim) = self.max_bytes {
                let next_total = self.bytes_written.checked_add(buf.len() as u64).ok_or_else(|| {
                    std::io::Error::other("Serialized JSON byte counter overflow")
                })?;
                if next_total > lim {
                    return Err(std::io::Error::other(format!(
                        "Serialized JSON exceeds symmetric MAX_JSON_BYTES budget ({lim} bytes)"
                    )));
                }
            }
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
    /// streaming UTF-8 JSON bytes through a buffered writer + `stabileo-h128v1` hasher with an
    /// explicit byte budget and calling `sync_all` before returning `(staged_handle, digest_hex)`.
    fn stage_temp_json_with_limit_inner<T: Serialize>(
        dest: &Path,
        value: &T,
        max_bytes: Option<u64>,
        allow_v4_companion: bool,
    ) -> Result<(StagedAtomicFile, String), String> {
        let fname = validate_output_path_inner(dest, "destination", allow_v4_companion)?;
        let parent = dest
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."))
            .to_path_buf();

        let (file, tmp_path, guard) = create_owned_temp_file(&parent, &fname)?;
        let mut hw = HashingWriter::new(BufWriter::new(file), max_bytes);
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

    /// Stage JSON enforcing an explicit byte budget (used by bounded-writer unit tests).
    #[cfg(test)]
    fn stage_temp_json_with_limit<T: Serialize>(
        dest: &Path,
        value: &T,
        max_bytes: Option<u64>,
    ) -> Result<(StagedAtomicFile, String), String> {
        stage_temp_json_with_limit_inner(dest, value, max_bytes, false)
    }

    /// Stage JSON enforcing the symmetric [`MAX_JSON_BYTES`] budget shared with bounded readers.
    fn stage_temp_json<T: Serialize>(
        dest: &Path,
        value: &T,
    ) -> Result<(StagedAtomicFile, String), String> {
        stage_temp_json_with_limit_inner(dest, value, Some(MAX_JSON_BYTES), false)
    }

    /// Internal staging helper exclusively for V4 no-replace immutable companions (`.v4pair-*`).
    fn stage_temp_json_v4_companion<T: Serialize>(
        dest: &Path,
        value: &T,
    ) -> Result<(StagedAtomicFile, String), String> {
        stage_temp_json_with_limit_inner(dest, value, Some(MAX_JSON_BYTES), true)
    }

    /// Stage `content` into a newly created temp file next to `dest`, syncing file data
    /// before returning the staged handle.
    #[cfg(test)]
    fn stage_temp_file_with_counter(
        dest: &Path,
        content: &str,
        counter: &AtomicU64,
    ) -> Result<StagedAtomicFile, String> {
        let fname = validate_output_path(dest, "destination")?;
        let parent = dest
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."))
            .to_path_buf();

        let (mut file, tmp_path, guard) = create_owned_temp_file_with_counter(&parent, &fname, counter)?;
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

    #[cfg(test)]
    fn stage_temp_file(dest: &Path, content: &str) -> Result<StagedAtomicFile, String> {
        stage_temp_file_with_counter(dest, content, &TMP_COUNTER)
    }

    /// Atomically publish a JSON document to `dest` while holding the destination's
    /// exclusive kernel-managed advisory sidecar lock so all CLI publishers coordinate safely.
    #[cfg(test)]
    fn publish_json_locked<T: Serialize>(dest: &Path, value: &T) -> Result<(), String> {
        let _lock = acquire_exclusive_lock(dest)?;
        let (staged, _) = stage_temp_json(dest, value)?;
        staged.commit()
    }

    /// Bounded UTF-8 file read returning `(content, stabileo_h128v1_hex, byte_len)`,
    /// rejecting inputs exceeding `max_bytes` before parsing.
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
        let digest = stabileo_h128v1_hex(&buf);
        let text = String::from_utf8(buf)
            .map_err(|e| format!("File {} is not valid UTF-8: {e}", path.display()))?;
        Ok((text, digest, byte_len))
    }

    /// Single bounded snapshot read of a binary ground-motion catalog: enforces
    /// [`MAX_CATALOG_BYTES`] on a single open file handle, computes `stabileo-h128v1` over
    /// those exact bytes, and parses from that exact same byte slice (no TOCTOU double-open).
    fn read_catalog_snapshot(path: &Path) -> Result<(Vec<GroundMotionRecord>, String, u64), String> {
        let file = File::open(path)
            .map_err(|e| format!("Failed opening catalog {}: {e}", path.display()))?;
        if let Ok(meta) = file.metadata() {
            if meta.len() > (MAX_CATALOG_BYTES as u64) {
                return Err(format!(
                    "Catalog {} size {} bytes exceeds MAX_CATALOG_BYTES={MAX_CATALOG_BYTES}",
                    path.display(),
                    meta.len()
                ));
            }
        }
        let mut bytes = Vec::new();
        let cap_hint = file
            .metadata()
            .ok()
            .map(|m| (m.len() as usize).min(MAX_CATALOG_BYTES))
            .unwrap_or(0);
        if cap_hint > 0 {
            bytes
                .try_reserve_exact(cap_hint)
                .map_err(|e| format!("Failed reserving {cap_hint} bytes for {}: {e}", path.display()))?;
        }
        let limit = (MAX_CATALOG_BYTES as u64).saturating_add(1);
        file.take(limit)
            .read_to_end(&mut bytes)
            .map_err(|e| format!("Failed reading catalog {}: {e}", path.display()))?;
        if bytes.len() > MAX_CATALOG_BYTES {
            return Err(format!(
                "Catalog {} exceeds MAX_CATALOG_BYTES={MAX_CATALOG_BYTES}",
                path.display()
            ));
        }
        let byte_len = bytes.len() as u64;
        let digest = stabileo_h128v1_hex(&bytes);
        let catalog = parse_catalog_bytes(&bytes)?;
        Ok((catalog, digest, byte_len))
    }

    /// Streaming `stabileo-h128v1` file digest using a fixed 8 KiB stack buffer, optionally
    /// enforcing a byte budget.
    fn hash_file_h128v1_streaming(
        path: &Path,
        max_bytes: Option<u64>,
    ) -> Result<(String, u64), String> {
        let mut file = File::open(path)
            .map_err(|e| format!("Failed opening {} for hashing: {e}", path.display()))?;
        let mut hasher = StabileoHash128V1::new();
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

    /// Validate that an output path is a regular UTF-8 file destination and cannot collide
    /// with internal sidecar lock, temporary, identity-probe, or reserved V4 immutable
    /// companion (`.v4pair-*`) filenames.
    fn validate_output_path_inner(
        path: &Path,
        label: &str,
        allow_v4_companion: bool,
    ) -> Result<String, String> {
        if fs::metadata(path).is_ok_and(|m| m.is_dir()) {
            return Err(format!(
                "Destination {label} ({}) is an existing directory",
                path.display()
            ));
        }
        let fname = path
            .file_name()
            .and_then(|s| s.to_str())
            .ok_or_else(|| {
                format!(
                    "Destination {label} ({}) must have a valid UTF-8 filename",
                    path.display()
                )
            })?;
        let lower = fname.to_ascii_lowercase();
        if lower.ends_with(".lock") {
            return Err(format!(
                "Destination {label} ({}) must not end with '.lock' (reserved for exclusive sidecar locks)",
                path.display()
            ));
        }
        if fname.starts_with(".stabileo-idprobe-") || (fname.starts_with('.') && fname.contains(".tmp.")) {
            return Err(format!(
                "Destination {label} ({}) collides with reserved internal staging filename syntax",
                path.display()
            ));
        }
        if !allow_v4_companion && lower.contains(".v4pair-") {
            return Err(format!(
                "Destination {label} ({}) collides with reserved immutable V4 companion generation syntax ('.v4pair-')",
                path.display()
            ));
        }
        Ok(fname.to_string())
    }

    fn validate_output_path(path: &Path, label: &str) -> Result<String, String> {
        validate_output_path_inner(path, label, false)
    }

    /// Reject symlink targets for in-place read-modify-write operations (`append-cgl`) so
    /// updating through `latest.json -> campaign.json` cannot silently break the symlink.
    fn reject_symlink_target(path: &Path, label: &str) -> Result<(), String> {
        if let Ok(meta) = fs::symlink_metadata(path) {
            if meta.file_type().is_symlink() {
                return Err(format!(
                    "Refusing {label} on symlink {} (specify the canonical regular file path directly so symlinks are not silently replaced)",
                    path.display()
                ));
            }
        }
        Ok(())
    }

    /// Compute the exclusive sidecar lock pathname for `target` after validating that
    /// `target` itself is not a reserved `.lock` / temp / non-UTF-8 destination.
    fn sidecar_lock_path(target: &Path) -> Result<PathBuf, String> {
        let fname = validate_output_path(target, "lock target")?;
        let parent = target
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        Ok(parent.join(format!(".{fname}.lock")))
    }

    /// Kernel-managed advisory exclusive lock guard on `.{fname}.lock`.
    ///
    /// Uses `File::try_lock()` (OS-level `flock` on Unix / `LockFileEx` on Windows) with
    /// post-lock inode verification so:
    /// - Cooperating `stabileo_ida` writers are strictly mutually excluded.
    /// - A crashed process (`SIGKILL`, OOM, power loss) automatically releases its kernel
    ///   advisory lock on exit, allowing subsequent writers to recover cleanly without manual
    ///   stale `.lock` removal.
    /// - On normal drop, the sidecar entry is unlinked WHILE STILL holding the kernel lock
    ///   before closing the file descriptor.
    struct ExclusiveLockGuard {
        path: PathBuf,
        file: Option<File>,
    }

    impl Drop for ExclusiveLockGuard {
        fn drop(&mut self) {
            if let Some(f) = self.file.take() {
                let _ = fs::remove_file(&self.path);
                drop(f);
            }
        }
    }

    /// Acquire an exclusive kernel-managed advisory sidecar lock next to `target`.
    ///
    /// Rejects any target aliasing its own sidecar lock (e.g., Unix hard link from
    /// `.campaign.json.lock` to `campaign.json`), rejects symlinks/non-regular sidecar
    /// entries, and NEVER truncates or mutates existing sidecar file contents (mutual
    /// exclusion relies strictly on the kernel advisory lock).
    fn acquire_exclusive_lock(target: &Path) -> Result<ExclusiveLockGuard, String> {
        let lock_path = sidecar_lock_path(target)?;
        ensure_distinct_paths(target, &lock_path, "lock target", "sidecar lock")?;
        for _attempt in 0..8 {
            if let Ok(m) = fs::symlink_metadata(&lock_path) {
                if m.file_type().is_symlink() || !m.is_file() {
                    return Err(format!(
                        "Refusing to acquire sidecar lock on non-regular/symlink entry {}",
                        lock_path.display()
                    ));
                }
            }
            let mut open_opts = OpenOptions::new();
            open_opts.read(true).write(true).create(true).truncate(false);
            #[cfg(unix)]
            {
                use std::os::unix::fs::OpenOptionsExt;
                open_opts.mode(0o600);
            }
            let f = open_opts
                .open(&lock_path)
                .map_err(|e| format!("Failed opening lock {}: {e}", lock_path.display()))?;
            match f.try_lock() {
                Ok(()) => {}
                Err(TryLockError::WouldBlock) => {
                    return Err(format!(
                        "Exclusive lock {} is already held by another cooperating writer",
                        lock_path.display()
                    ));
                }
                Err(TryLockError::Error(e)) => {
                    return Err(format!("Failed locking {}: {e}", lock_path.display()));
                }
            }

            // Standard POSIX flock+unlink race guard AND post-lock hard-link aliasing guard:
            // verify the locked fd still refers to the live regular entry at `lock_path` and
            // NEVER shares an inode with `target`.
            #[cfg(unix)]
            {
                use std::os::unix::fs::MetadataExt;
                let fd_meta = f.metadata().map_err(|e| {
                    format!("Failed stating locked fd for {}: {e}", lock_path.display())
                })?;
                if !fd_meta.is_file() {
                    return Err(format!(
                        "Refusing to hold sidecar lock on non-regular file {}",
                        lock_path.display()
                    ));
                }
                let path_meta = match fs::symlink_metadata(&lock_path) {
                    Ok(m) => m,
                    Err(_) => continue,
                };
                if path_meta.file_type().is_symlink()
                    || !path_meta.is_file()
                    || fd_meta.dev() != path_meta.dev()
                    || fd_meta.ino() != path_meta.ino()
                {
                    continue;
                }
                if let Ok(target_meta) = fs::symlink_metadata(target) {
                    if fd_meta.dev() == target_meta.dev() && fd_meta.ino() == target_meta.ino() {
                        return Err(format!(
                            "Refusing sidecar lock {}: aliases destination inode {}",
                            lock_path.display(),
                            target.display()
                        ));
                    }
                }
            }

            return Ok(ExclusiveLockGuard {
                path: lock_path,
                file: Some(f),
            });
        }
        Err(format!(
            "Failed stabilizing exclusive advisory lock {} after retries",
            lock_path.display()
        ))
    }

    /// Versioned custom dual-stream 128-bit content digest (`stabileo-h128v1`).
    ///
    /// Concatenates two 64-bit FNV-1a-style streams (the second XORing input bytes with
    /// `0x5a` and rotating left by 7 bits per byte). Distinct from standard FNV-1a-128 and
    /// therefore always labeled explicitly as `stabileo-h128v1`.
    struct StabileoHash128V1 {
        h1: u64,
        h2: u64,
    }

    impl StabileoHash128V1 {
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

    fn stabileo_h128v1_hex(bytes: &[u8]) -> String {
        let mut h = StabileoHash128V1::new();
        h.update_bytes(bytes);
        h.finish_hex()
    }

    /// Exact 128-bit content fingerprint (`stabileo-h128v1`) over the entire catalog:
    /// record order, IDs, event/regime grouping metadata, `dt_s` bits, sample lengths,
    /// and every sample bit.
    fn compute_catalog_fingerprint(catalog: &[GroundMotionRecord]) -> String {
        let mut h = StabileoHash128V1::new();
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

    /// Verify that two output destination paths are valid non-directory UTF-8 paths and
    /// genuinely distinct — including against each other's sidecar `.lock` paths — under the
    /// target filesystem's identity rules (catching symlinks, dangling symlinks, hard links,
    /// `.lock` collisions such as `foo` vs `.foo.lock`, and case-insensitive / Unicode
    /// collisions) WITHOUT creating or unlinking files at public destination paths `a` or `b`.
    fn ensure_distinct_output_pair(
        a: &Path,
        b: &Path,
        label_a: &str,
        label_b: &str,
    ) -> Result<(), String> {
        let _ = validate_output_path(a, label_a)?;
        let _ = validate_output_path(b, label_b)?;
        let lock_a = sidecar_lock_path(a)?;
        let lock_b = sidecar_lock_path(b)?;

        let check_pair = |p1: &Path, p2: &Path, l1: &str, l2: &str| -> Result<(), String> {
            ensure_distinct_paths(p1, p2, l1, l2)?;
            let k1 = normalize_path_key(p1)?;
            let k2 = normalize_path_key(p2)?;
            if let (Some(par1), Some(par2), Some(leaf1), Some(leaf2)) = (
                k1.parent(),
                k2.parent(),
                k1.file_name().and_then(|s| s.to_str()),
                k2.file_name().and_then(|s| s.to_str()),
            ) {
                if par1 == par2 && par1.exists() && probe_same_dir_leaf_collision(par1, leaf1, leaf2)?
                {
                    return Err(format!(
                        "Filesystem identity collision (e.g., case-insensitive/normalized leaf match): \
                         {l1} ({}) and {l2} ({}) resolve to the same destination entry",
                        p1.display(),
                        p2.display()
                    ));
                }
            }
            Ok(())
        };

        check_pair(a, b, label_a, label_b)?;
        check_pair(a, &lock_b, label_a, &format!("{label_b} sidecar lock"))?;
        check_pair(b, &lock_a, label_b, &format!("{label_a} sidecar lock"))?;
        check_pair(
            &lock_a,
            &lock_b,
            &format!("{label_a} sidecar lock"),
            &format!("{label_b} sidecar lock"),
        )?;
        Ok(())
    }

    /// Verify that an input file path (e.g., seismic catalog) is distinct from BOTH an output
    /// destination path AND its derived `.lock` sidecar path BEFORE acquiring any sidecar lock,
    /// preventing lock acquisition from truncating or unlinking a caller-supplied input file.
    fn ensure_input_distinct_from_output_and_sidecars(
        input: &Path,
        output: &Path,
        input_label: &str,
        output_label: &str,
    ) -> Result<(), String> {
        let _ = validate_output_path(output, output_label)?;
        let lock_path = sidecar_lock_path(output)?;
        let check = |p_out: &Path, l_out: &str| -> Result<(), String> {
            ensure_distinct_paths(input, p_out, input_label, l_out)?;
            let k1 = normalize_path_key(input)?;
            let k2 = normalize_path_key(p_out)?;
            if let (Some(par1), Some(par2), Some(leaf1), Some(leaf2)) = (
                k1.parent(),
                k2.parent(),
                k1.file_name().and_then(|s| s.to_str()),
                k2.file_name().and_then(|s| s.to_str()),
            ) {
                if par1 == par2 && par1.exists() && probe_same_dir_leaf_collision(par1, leaf1, leaf2)?
                {
                    return Err(format!(
                        "Filesystem identity collision: {input_label} ({}) and {l_out} ({}) resolve to the same entry",
                        input.display(),
                        p_out.display()
                    ));
                }
            }
            Ok(())
        };
        check(output, output_label)?;
        check(&lock_path, &format!("{output_label} sidecar lock"))?;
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
    fn preflight_records(
        rec_map: &BTreeMap<&str, &GroundMotionRecord>,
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

    /// Canonical 48-case frozen OpenSeesPy 3.8.0 unit-oracle inventory:
    /// 4 archetypes (with expected reference mode counts: 4 for 4-story, 6 for 8-story)
    /// x 2 damping modes x 6 `(eq_key, rid, sa_g)` runs = 48 distinct cases.
    const FROZEN_ORACLE_MODELS: &[(&str, usize)] = &[
        ("4st_baseline", 4),
        ("4st_omega_upper", 4),
        ("8st_baseline", 6),
        ("8st_omega_upper", 6),
    ];
    const FROZEN_ORACLE_DAMPINGS: &[&str] = &["modal", "rayleigh_tangent"];
    const FROZEN_ORACLE_EQ_CASES: &[(&str, &str, f64)] = &[
        ("izmit1999_A_YPT_HNN_Sa0.40g", "izmit1999_A_YPT_HNN", 0.40),
        ("izmit1999_A_YPT_HNN_Sa0.70g", "izmit1999_A_YPT_HNN", 0.70),
        ("laquila2009_IT_AQV_HNE_Sa0.40g", "laquila2009_IT_AQV_HNE", 0.40),
        ("laquila2009_IT_AQV_HNE_Sa0.70g", "laquila2009_IT_AQV_HNE", 0.70),
        ("pazarcik2023_TK_3138_HNN_Sa0.40g", "pazarcik2023_TK_3138_HNN", 0.40),
        ("pazarcik2023_TK_3138_HNN_Sa0.70g", "pazarcik2023_TK_3138_HNN", 0.70),
    ];

    /// Enforce completeness of the frozen 48-case oracle fixture (including exact expected
    /// reference mode counts per archetype) so omitting any failing row or truncating higher
    /// modal periods can never silently pass verification.
    fn validate_frozen_oracle_inventory(oracle: &OracleFile, failures: &mut Vec<String>) {
        let mut missing_cases: Vec<String> = Vec::new();
        for &(mkey, exp_modes) in FROZEN_ORACLE_MODELS {
            let Some(mval) = oracle.models.get(mkey) else {
                missing_cases.push(format!("{mkey} (entire model)"));
                continue;
            };
            for &dname in FROZEN_ORACLE_DAMPINGS {
                let Some(dcase) = mval.damping_cases.get(dname) else {
                    missing_cases.push(format!("{mkey}/{dname} (entire damping case)"));
                    continue;
                };
                if dcase.periods_s.len() != exp_modes {
                    failures.push(format!(
                        "Frozen oracle inventory mismatch at {mkey}/{dname}: expected {exp_modes} reference periods, found {}",
                        dcase.periods_s.len()
                    ));
                }
                for &(ekey, exp_rid, exp_sa_g) in FROZEN_ORACLE_EQ_CASES {
                    match dcase.eq_runs.get(ekey) {
                        None => {
                            missing_cases.push(format!("{mkey}/{dname}/{ekey}"));
                        }
                        Some(erun) => {
                            if erun.rid != exp_rid {
                                failures.push(format!(
                                    "Frozen oracle inventory mismatch at {mkey}/{dname}/{ekey}: expected rid '{exp_rid}', found '{}'",
                                    erun.rid
                                ));
                            }
                            if (erun.sa_g - exp_sa_g).abs() > 1e-9 {
                                failures.push(format!(
                                    "Frozen oracle inventory mismatch at {mkey}/{dname}/{ekey}: expected sa_g={exp_sa_g}, found {}",
                                    erun.sa_g
                                ));
                            }
                        }
                    }
                }
            }
        }
        if !missing_cases.is_empty() {
            let expected_total = FROZEN_ORACLE_MODELS.len()
                * FROZEN_ORACLE_DAMPINGS.len()
                * FROZEN_ORACLE_EQ_CASES.len();
            let preview = missing_cases
                .iter()
                .take(5)
                .cloned()
                .collect::<Vec<_>>()
                .join(", ");
            failures.push(format!(
                "Incomplete frozen oracle inventory (expected {expected_total} canonical cases): missing {} item(s) [{preview}]",
                missing_cases.len()
            ));
        }
        for mkey in oracle.models.keys() {
            if !FROZEN_ORACLE_MODELS.iter().any(|&(k, _)| k == mkey.as_str()) {
                failures.push(format!("Unexpected extra model '{mkey}' in frozen oracle"));
            }
        }
        for (mkey, mval) in &oracle.models {
            for dname in mval.damping_cases.keys() {
                if !FROZEN_ORACLE_DAMPINGS.contains(&dname.as_str()) {
                    failures.push(format!(
                        "Unexpected extra damping case '{mkey}/{dname}' in frozen oracle"
                    ));
                }
            }
            for (dname, dcase) in &mval.damping_cases {
                for ekey in dcase.eq_runs.keys() {
                    if !FROZEN_ORACLE_EQ_CASES.iter().any(|&(k, _, _)| k == ekey.as_str()) {
                        failures.push(format!(
                            "Unexpected extra EQ row '{mkey}/{dname}/{ekey}' in frozen oracle"
                        ));
                    }
                }
            }
        }
    }

    /// Strict OpenSeesPy 3.8.0 oracle verification:
    /// reads and hashes the catalog from one bounded snapshot (no TOCTOU double-open),
    /// enforces the complete 48-case canonical inventory (4 models x 2 dampings x 6 EQ cases),
    /// reports pushover displacement coverage and enforces post-peak descending-branch parity,
    /// validates `sa_g` vs `sa_raw * scale / G_ACC` and row invariants, and returns `Err` on
    /// any tolerance, completeness, or invariant breach.
    fn cmd_verify_oracle(oracle_path: &Path, catalog_path: &Path) -> Result<(), String> {
        const PERIOD_TOL_PCT: f64 = 0.10;
        const SA_RAW_TOL_PCT: f64 = 0.10;
        const SA_G_CONSISTENCY_REL_TOL: f64 = 1e-4;
        const PUSHOVER_TOL_PCT: f64 = 0.50;
        const NONCOLL_IDR_TOL_PCT: f64 = 5.0;
        const NONCOLL_ROOF_TOL_PCT: f64 = 2.0;
        const ORACLE_COLLAPSE_IDR: f64 = 0.10;
        const MIN_REF_PUSHOVER_DRIFT: f64 = 0.01;
        const MIN_REF_PUSHOVER_COVERAGE_FRAC: f64 = 0.90;
        const REF_PUSHOVER_VMAX_SAMPLING_TOL_PCT: f64 = 1.0;

        let (raw, oracle_digest, oracle_bytes) =
            read_file_bounded_utf8(oracle_path, MAX_JSON_BYTES)?;
        let oracle: OracleFile =
            serde_json::from_str(&raw).map_err(|e| format!("Parse oracle: {e}"))?;
        if oracle.models.is_empty() {
            return Err("Oracle file contains zero models".into());
        }
        let (catalog, catalog_digest, catalog_bytes) = read_catalog_snapshot(catalog_path)?;
        let rec_map = build_unique_record_map(&catalog)?;

        println!("=============================================================================");
        println!("STABILEO v{PKG_VERSION} vs OPENSEESPY 3.8.0 UNIT-TEST ORACLE VERIFICATION");
        println!("  Constitutive variant : {IMK_CONSTITUTIVE_VARIANT}");
        println!("  Sa convention        : {SA_CONVENTION_DISCRETE_SAMPLE_MAX}");
        println!(
            "  Oracle fixture       : {} ({oracle_bytes} B, {DIGEST_ALG_NAME}={oracle_digest})",
            oracle_path.display()
        );
        println!(
            "  Catalog binary       : {} ({catalog_bytes} B, {DIGEST_ALG_NAME}={catalog_digest})",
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
                // Enforce oracle-defined pushover coverage and pointwise curve accuracy:
                // - When the oracle supplies a reference curve (`pushover_roof_m`, `pushover_Vbase_N`),
                //   require Stabileo to pass the oracle's peak-strength drift AND cover at least
                //   `MIN_REF_PUSHOVER_COVERAGE_FRAC` (90%) of the oracle's full displacement domain,
                //   plus match the reference curve pointwise along the covered domain.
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
                            let ref_peak_u = ref_u[ref_peak_idx];
                            let ref_peak_drift = ref_peak_u / h_tot;
                            let ref_has_descending = ref_u
                                .iter()
                                .zip(ref_v.iter())
                                .skip(ref_peak_idx + 1)
                                .any(|(&ur, &vr)| ur > ref_peak_u + 1e-12 && vr < ref_peak_v);
                            let po_u_end = po.roof_disp_m.last().copied().unwrap_or(0.0);
                            let po_coverage = (po_u_end / ref_u_end).min(1.0);
                            let covered_ref_domain = po.achieved_roof_drift >= ref_peak_drift
                                && po_u_end >= ref_u_end * MIN_REF_PUSHOVER_COVERAGE_FRAC;
                            if !covered_ref_domain {
                                failures.push(format!(
                                    "{mkey}/{dname}: pushover coverage {:.1}% ({:.4} drift vs oracle end {:.4}, peak {:.4}) below required {:.0}% descending-branch coverage",
                                    100.0 * po_coverage,
                                    po.achieved_roof_drift,
                                    ref_end_drift,
                                    ref_peak_drift,
                                    100.0 * MIN_REF_PUSHOVER_COVERAGE_FRAC
                                ));
                            }
                            // Verify pointwise pushover curve parity along covered reference points,
                            // counting a point toward descending-branch coverage ONLY when that
                            // same compared point satisfies the descending-ordinate predicate.
                            let mut max_curve_err_pct = 0.0_f64;
                            let mut compared_pts = 0usize;
                            let mut compared_descending_pts = 0usize;
                            for (&ur, &vr) in ref_u.iter().zip(ref_v.iter()) {
                                if ur > po_u_end + 1e-9 {
                                    break;
                                }
                                compared_pts += 1;
                                if ur > ref_peak_u + 1e-12 && vr < ref_peak_v {
                                    compared_descending_pts += 1;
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
                            if ref_has_descending && compared_descending_pts == 0 {
                                failures.push(format!(
                                    "{mkey}/{dname}: pushover compared 0 post-peak descending reference ordinates (achieved u={po_u_end:.4} m vs ref peak {ref_peak_u:.4} m)"
                                ));
                            }
                            if max_curve_err_pct > 2.0 {
                                failures.push(format!(
                                    "{mkey}/{dname}: pushover curve pointwise error {max_curve_err_pct:.3}% > 2.0% ({compared_pts}/{} pts, coverage {:.1}%)",
                                    ref_u.len(),
                                    100.0 * po_coverage
                                ));
                            }
                            println!(
                                "    [pushover coverage] drift={:.4}/{:.4} ({:.1}% of ref curve, {compared_pts}/{} pts, max_curve_err={max_curve_err_pct:.3}%)",
                                po.achieved_roof_drift,
                                ref_end_drift,
                                100.0 * po_coverage,
                                ref_u.len()
                            );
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

        validate_frozen_oracle_inventory(&oracle, &mut failures);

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
        /// `true` iff energy telemetry overflowed during this trace (so work totals are partial).
        energy_telemetry_overflowed: bool,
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
        ensure_input_distinct_from_output_and_sidecars(catalog_path, out_path, "catalog", "out_path")?;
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
                            energy_telemetry_overflowed: tr.energy_telemetry_overflowed,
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
            "sa_convention".into(),
            serde_json::json!(SA_CONVENTION_DISCRETE_SAMPLE_MAX),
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
        let doc_constit = meta
            .get("constitutive_variant")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                format!(
                    "{}: missing required string meta.constitutive_variant (expected '{IMK_CONSTITUTIVE_VARIANT}')",
                    json_path.display()
                )
            })?;
        if doc_constit != IMK_CONSTITUTIVE_VARIANT {
            return Err(format!(
                "{}: incompatible meta.constitutive_variant '{doc_constit}' (expected '{IMK_CONSTITUTIVE_VARIANT}')",
                json_path.display()
            ));
        }
        let doc_sa_conv = meta
            .get("sa_convention")
            .and_then(|v| v.as_str())
            .ok_or_else(|| {
                format!(
                    "{}: missing required string meta.sa_convention (expected '{SA_CONVENTION_DISCRETE_SAMPLE_MAX}')",
                    json_path.display()
                )
            })?;
        if doc_sa_conv != SA_CONVENTION_DISCRETE_SAMPLE_MAX {
            return Err(format!(
                "{}: incompatible meta.sa_convention '{doc_sa_conv}' (expected '{SA_CONVENTION_DISCRETE_SAMPLE_MAX}')",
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
                let s_constit = suite
                    .get("constitutive_variant")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| {
                        format!(
                            "{section}.{k} missing required string constitutive_variant (expected '{IMK_CONSTITUTIVE_VARIANT}')"
                        )
                    })?;
                if s_constit != IMK_CONSTITUTIVE_VARIANT {
                    return Err(format!(
                        "{section}.{k} incompatible constitutive_variant '{s_constit}' (expected '{IMK_CONSTITUTIVE_VARIANT}')"
                    ));
                }
                let s_sa_conv = suite
                    .get("sa_convention")
                    .and_then(|v| v.as_str())
                    .ok_or_else(|| {
                        format!(
                            "{section}.{k} missing required string sa_convention (expected '{SA_CONVENTION_DISCRETE_SAMPLE_MAX}')"
                        )
                    })?;
                if s_sa_conv != SA_CONVENTION_DISCRETE_SAMPLE_MAX {
                    return Err(format!(
                        "{section}.{k} incompatible sa_convention '{s_sa_conv}' (expected '{SA_CONVENTION_DISCRETE_SAMPLE_MAX}')"
                    ));
                }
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

    /// Snapshot of a regular file's OS inode identity (on Unix) for best-effort external-edit detection.
    #[derive(Clone, Copy, Debug, PartialEq, Eq)]
    struct FileInodeIdentity {
        #[cfg(unix)]
        dev: u64,
        #[cfg(unix)]
        ino: u64,
    }

    fn capture_regular_file_identity(path: &Path) -> Result<FileInodeIdentity, String> {
        let meta = fs::symlink_metadata(path)
            .map_err(|e| format!("Failed stating {}: {e}", path.display()))?;
        if meta.file_type().is_symlink() {
            return Err(format!(
                "Refusing in-place update on symlink {}",
                path.display()
            ));
        }
        if !meta.is_file() {
            return Err(format!(
                "Refusing in-place update on non-regular special file {} (e.g., FIFO/socket/device/directory)",
                path.display()
            ));
        }
        #[cfg(unix)]
        {
            use std::os::unix::fs::MetadataExt;
            Ok(FileInodeIdentity {
                dev: meta.dev(),
                ino: meta.ino(),
            })
        }
        #[cfg(not(unix))]
        {
            Ok(FileInodeIdentity {})
        }
    }

    /// Append/replace Chao-Goel-Lee suites in an existing V2 fixed-7 campaign JSON:
    /// - Rejects symlink and non-regular special files (FIFOs, sockets, devices) upfront
    ///   BEFORE acquiring the lock so a FIFO target cannot block indefinitely under lock.
    /// - Acquires the kernel-managed advisory exclusive lock on `.{fname}.lock`, rejecting
    ///   any target aliasing its own sidecar lock and never truncating pre-existing bytes.
    /// - Reads under the symmetric [`MAX_JSON_BYTES`] budget, validates campaign format,
    ///   constitutive variant + `sa_convention` (campaign- and suite-level), generation, solver
    ///   config, `stabileo-h128v1` catalog fingerprint, per-record/regime identity, and totals.
    /// - Preserves destination Unix mode bits and stages/fsyncs before pre-commit inode+digest
    ///   verification; distinguishes post-rename directory-sync uncertainty cleanly.
    fn cmd_append_cgl(catalog_path: &Path, json_path: &Path) -> Result<(), String> {
        reject_symlink_target(json_path, "append-cgl target")?;
        let _ = capture_regular_file_identity(json_path)?;
        ensure_input_distinct_from_output_and_sidecars(
            catalog_path,
            json_path,
            "catalog",
            "json_path",
        )?;
        let t_start = Instant::now();
        let catalog = load_catalog_bin(catalog_path)?;
        let _ = build_unique_record_map(&catalog)?;
        let catalog_fp = compute_catalog_fingerprint(&catalog);

        let _lock_guard = acquire_exclusive_lock(json_path)?;
        let initial_inode = capture_regular_file_identity(json_path)?;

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

        // Stage and fsync the full replacement file BEFORE the best-effort pre-commit
        // inode + digest guard (mutual exclusion among cooperating writers is guaranteed by
        // `_lock_guard`; this check catches out-of-band external edits prior to rename).
        let (staged, _) = stage_temp_json(json_path, &doc)?;
        staged.preserve_unix_mode_from(json_path)?;
        verify_unchanged_before_commit(json_path, initial_inode, &initial_doc_hash)?;
        staged.commit()?;
        println!(
            "Upserted 8 Chao-Goel-Lee suites ({added_runs} TH runs in {:.1}s); stored IDA total = {stored_ida_runs} (gen {next_gen}).",
            t_start.elapsed().as_secs_f64()
        );
        Ok(())
    }

    fn verify_unchanged_before_commit(
        path: &Path,
        expected_inode: FileInodeIdentity,
        expected_hash: &str,
    ) -> Result<(), String> {
        let current_inode = capture_regular_file_identity(path)?;
        if current_inode != expected_inode {
            return Err(format!(
                "Concurrent modification conflict on {}: destination inode changed ({:?} -> {:?}); aborting commit",
                path.display(),
                expected_inode,
                current_inode
            ));
        }
        let (current_hash, _) = hash_file_h128v1_streaming(path, Some(MAX_JSON_BYTES))?;
        if current_hash != expected_hash {
            return Err(format!(
                "Concurrent modification conflict on {}: {DIGEST_ALG_NAME} digest changed from {expected_hash} to {current_hash}; aborting commit",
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
    /// (including `t1_est`, `p_floor_n`, `k_elf`, `v_base_n`, `delivered_base_shear_n`, numeric
    /// section properties `w_kgm/area/ix/zx/d/mp`, and exact [`DampingMode`] bits)
    /// that can affect dynamics, mass, modal periods, or [`ComplianceAudit`].
    fn exact_physical_cache_key(spec: &SmfDesignSpec, dmode: DampingMode) -> String {
        let mut key = String::with_capacity(512);
        let _ = write!(
            key,
            "{}|{}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{:016x}|{}|B:",
            spec.n_stories,
            spec.n_bays,
            spec.l_bay.to_bits(),
            spec.h_story.to_bits(),
            spec.m_floor_kg.to_bits(),
            spec.p_floor_n.to_bits(),
            spec.t1_est.to_bits(),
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
        ensure_input_distinct_from_output_and_sidecars(catalog_path, out_path, "catalog", "out_path")?;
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
            "sa_convention".into(),
            serde_json::json!(SA_CONVENTION_DISCRETE_SAMPLE_MAX),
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

    #[derive(Clone, Serialize)]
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
        /// Post-update relative force residual on the exact collapse-crossing substep.
        force_res_at_coll: Option<f64>,
        /// Peak post-update relative force residual over all accepted substeps of the collapse run.
        max_force_res_in_coll_run: Option<f64>,
        /// Number of adjudication attempts whose energy telemetry overflowed.
        energy_telemetry_overflowed_attempts: usize,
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
        /// Path to the immutable generation-named companion static file, resolved relative to
        /// `out_supp`'s parent directory (exact basename when in the same directory, relative
        /// path such as `../other_dir/static.<gen>.json` when published across directories).
        static_supplement_file: String,
        /// Convenience latest-pointer static path relative to `out_supp`'s parent directory,
        /// updated only after manifest commit.
        static_supplement_alias: String,
        /// Versioned digest algorithm name (`stabileo-h128v1`).
        static_supplement_digest_alg: String,
        /// `stabileo-h128v1` digest of the exact serialized companion static supplement JSON bytes.
        static_supplement_h128v1: String,
        /// Constitutive hinge model variant identifier.
        constitutive_variant: String,
        /// Spectral acceleration evaluation convention.
        sa_convention: String,
        adjudicated_cases: Vec<AdjudicatedRecordResult>,
        worst_eres_20st_baseline_audit: serde_json::Value,
        mode2_only_ablation: IdaSuiteResult,
        synchronized_roof_traces: BTreeMap<String, BTreeMap<String, SynchronizedRoofTrace>>,
    }

    /// Build the immutable generation-named companion path next to `out_static` so prior
    /// manifests continue resolving to their original static bytes even across updates or
    /// failed replacement attempts.
    fn immutable_companion_path(out_static: &Path, pair_gen: &str) -> Result<PathBuf, String> {
        let fname = validate_output_path(out_static, "out_static")?;
        let parent = out_static
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        let p_fname = Path::new(&fname);
        let stem = p_fname
            .file_stem()
            .and_then(|s| s.to_str())
            .ok_or_else(|| format!("Invalid UTF-8 file stem for {}", out_static.display()))?;
        Ok(match p_fname.extension().and_then(|s| s.to_str()) {
            Some(ext) if !ext.is_empty() => parent.join(format!("{stem}.{pair_gen}.{ext}")),
            _ => parent.join(format!("{stem}.{pair_gen}")),
        })
    }

    /// Compute an exact, unambiguous UTF-8 path reference from `manifest_path`'s parent
    /// directory to `target_path` (returning the clean basename when both live in the same
    /// directory, or an exact relative path `../...` across distinct directories).
    fn manifest_relative_reference(manifest_path: &Path, target_path: &Path) -> Result<String, String> {
        let target_leaf = validate_output_path_inner(target_path, "manifest target", true)?;
        let manifest_parent = manifest_path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        let target_parent = target_path
            .parent()
            .filter(|p| !p.as_os_str().is_empty())
            .unwrap_or_else(|| Path::new("."));
        let canon_manifest_dir = fs::canonicalize(manifest_parent).map_err(|e| {
            format!(
                "Failed canonicalizing manifest directory {}: {e}",
                manifest_parent.display()
            )
        })?;
        let canon_target_dir = fs::canonicalize(target_parent).map_err(|e| {
            format!(
                "Failed canonicalizing companion directory {}: {e}",
                target_parent.display()
            )
        })?;
        if canon_manifest_dir == canon_target_dir {
            return Ok(target_leaf);
        }
        let m_comps: Vec<Component<'_>> = canon_manifest_dir.components().collect();
        let t_comps: Vec<Component<'_>> = canon_target_dir.components().collect();
        let mut common = 0usize;
        while common < m_comps.len() && common < t_comps.len() && m_comps[common] == t_comps[common] {
            common += 1;
        }
        let mut rel = PathBuf::new();
        for _ in common..m_comps.len() {
            rel.push("..");
        }
        for c in &t_comps[common..] {
            rel.push(c.as_os_str());
        }
        rel.push(&target_leaf);
        rel.to_str()
            .map(str::to_string)
            .ok_or_else(|| format!("Non-UTF-8 relative reference path {}", rel.display()))
    }

    /// Acquire exclusive kernel-managed advisory locks on two distinct destination paths in
    /// deterministic normalized-key order to prevent AB-BA deadlocks across concurrent CLI runs.
    fn acquire_pair_locks(
        a: &Path,
        b: &Path,
    ) -> Result<(ExclusiveLockGuard, ExclusiveLockGuard), String> {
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

    /// Crash-safe two-file supplement publication with strict no-replace immutable companion
    /// creation, propagated parent-directory durability syncs, cross-directory relative
    /// references, post-creation rollback on manifest failure, and structured post-commit
    /// alias failure reporting.
    fn publish_v4_supplement_pair_inner<S, M, F, H, D>(
        out_supp: &Path,
        out_static: &Path,
        static_payload: &S,
        build_manifest: F,
        before_manifest_commit: H,
        sync_manifest_dir: D,
    ) -> Result<(PathBuf, String), String>
    where
        S: Serialize,
        M: Serialize,
        F: Fn(String, String, String, String) -> M,
        H: FnOnce(&Path) -> Result<(), String>,
        D: Fn(&Path) -> Result<(), String>,
    {
        const MAX_GEN_ATTEMPTS: u32 = 16;

        // Stage the convenience alias temp file first to compute the exact digest via streaming
        let (staged_static_alias, static_digest) = stage_temp_json(out_static, static_payload)?;
        let alias_ref = manifest_relative_reference(out_supp, out_static)?;

        let mut before_hook = Some(before_manifest_commit);
        for attempt in 0..MAX_GEN_ATTEMPTS {
            let nanos = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_nanos())
                .unwrap_or(0);
            let seq = TMP_COUNTER.fetch_add(1, Ordering::Relaxed);
            let pair_gen = if attempt == 0 {
                format!(
                    "v4pair-{nanos}-{}-{}-{}",
                    std::process::id(),
                    seq,
                    &static_digest[..12]
                )
            } else {
                format!(
                    "v4pair-{nanos}-{}-{}-r{attempt}-{}",
                    std::process::id(),
                    seq,
                    &static_digest[..12]
                )
            };
            let imm_static_path = immutable_companion_path(out_static, &pair_gen)?;
            let imm_ref = manifest_relative_reference(out_supp, &imm_static_path)?;

            let (staged_imm_static, imm_digest) =
                stage_temp_json_v4_companion(&imm_static_path, static_payload)?;
            if imm_digest != static_digest {
                return Err(
                    "Non-deterministic static supplement serialization digest mismatch".into(),
                );
            }

            let manifest = build_manifest(
                pair_gen,
                imm_ref,
                alias_ref.clone(),
                static_digest.clone(),
            );
            let (staged_supp, _) = stage_temp_json(out_supp, &manifest)?;

            // Publish immutable companion first with STRICT NO-REPLACE semantics + durable dir sync;
            // never overwrite an existing generation and arm rollback ONLY after proving creation.
            match staged_imm_static.commit_no_replace_durable() {
                Ok(()) => {}
                Err(NoReplaceError::AlreadyExists) => continue,
                Err(NoReplaceError::Other(e)) => return Err(e),
            }
            let mut imm_rollback_guard = OwnedFileGuard::new(imm_static_path.clone());

            if let Some(hook) = before_hook.take() {
                hook(&imm_static_path)?;
            }

            // Switch the referencing manifest next:
            // - If rename itself fails, imm_rollback_guard cleans up our newly created companion
            //   and leaves prior out_static & out_supp completely intact.
            // - Once rename succeeds, the new manifest is ALREADY VISIBLE to readers, so disarm
            //   imm_rollback_guard IMMEDIATELY BEFORE syncing the parent directory; a subsequent
            //   directory-sync failure must NEVER unlink the companion of a live manifest.
            let manifest_parent = staged_supp.commit_rename_only()?;
            imm_rollback_guard.disarm();
            if let Err(e) = sync_manifest_dir(&manifest_parent) {
                return Err(format!(
                    "COMMITTED_MANIFEST_DIR_SYNC_UNCERTAIN: V4 manifest ({}) was renamed onto disk referencing immutable companion ({}, {DIGEST_ALG_NAME}={static_digest}); companion was preserved (NOT unlinked), but parent-directory sync failed so crash durability is uncertain: {e}",
                    out_supp.display(),
                    imm_static_path.display(),
                ));
            }

            // Update convenience alias last; if this fails, the manifest + immutable companion
            // are ALREADY durably committed, so report structured recovery guidance clearly.
            if let Err(e) = staged_static_alias.commit_durable() {
                return Err(format!(
                    "COMMITTED_GENERATION_ALIAS_UPDATE_FAILED: V4 manifest ({}) and immutable companion ({}, {DIGEST_ALG_NAME}={static_digest}) are durably committed (do NOT re-run simulations); updating convenience alias ({}) failed: {e}. Repair by copying or linking {} -> {}.",
                    out_supp.display(),
                    imm_static_path.display(),
                    out_static.display(),
                    imm_static_path.display(),
                    out_static.display(),
                ));
            }
            return Ok((imm_static_path, static_digest));
        }

        Err(format!(
            "Exhausted {MAX_GEN_ATTEMPTS} unique no-replace V4 companion generation attempts for {}",
            out_static.display()
        ))
    }

    fn publish_v4_supplement_pair_unlocked<S, M, F>(
        out_supp: &Path,
        out_static: &Path,
        static_payload: &S,
        build_manifest: F,
    ) -> Result<(PathBuf, String), String>
    where
        S: Serialize,
        M: Serialize,
        F: Fn(String, String, String, String) -> M,
    {
        publish_v4_supplement_pair_inner(
            out_supp,
            out_static,
            static_payload,
            build_manifest,
            |_| Ok(()),
            sync_parent_dir,
        )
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
        F: Fn(String, String, String, String) -> M,
    {
        ensure_distinct_output_pair(out_supp, out_static, "out_v4_supp", "out_static_supp")?;
        let _locks = acquire_pair_locks(out_supp, out_static)?;
        publish_v4_supplement_pair_unlocked(out_supp, out_static, static_payload, build_manifest)
    }

    #[cfg(test)]
    fn publish_v4_supplement_pair_with_hook<S, M, F, H>(
        out_supp: &Path,
        out_static: &Path,
        static_payload: &S,
        build_manifest: F,
        before_manifest_commit: H,
    ) -> Result<(PathBuf, String), String>
    where
        S: Serialize,
        M: Serialize,
        F: Fn(String, String, String, String) -> M,
        H: FnOnce(&Path) -> Result<(), String>,
    {
        ensure_distinct_output_pair(out_supp, out_static, "out_v4_supp", "out_static_supp")?;
        let _locks = acquire_pair_locks(out_supp, out_static)?;
        publish_v4_supplement_pair_inner(
            out_supp,
            out_static,
            static_payload,
            build_manifest,
            before_manifest_commit,
            sync_parent_dir,
        )
    }

    #[cfg(test)]
    fn publish_v4_supplement_pair_with_sync<S, M, F, D>(
        out_supp: &Path,
        out_static: &Path,
        static_payload: &S,
        build_manifest: F,
        sync_manifest_dir: D,
    ) -> Result<(PathBuf, String), String>
    where
        S: Serialize,
        M: Serialize,
        F: Fn(String, String, String, String) -> M,
        D: Fn(&Path) -> Result<(), String>,
    {
        ensure_distinct_output_pair(out_supp, out_static, "out_v4_supp", "out_static_supp")?;
        let _locks = acquire_pair_locks(out_supp, out_static)?;
        publish_v4_supplement_pair_inner(
            out_supp,
            out_static,
            static_payload,
            build_manifest,
            |_| Ok(()),
            sync_manifest_dir,
        )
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
        let sa_raw_base = sdof_sa_exact_checked(&rec.accel_ms2, rec.dt_s, t1, 0.05)
            .map_err(|e| format!("Record '{}': {e}", rec.record_id))?;
        if !sa_raw_base.is_finite() || sa_raw_base <= 0.0 {
            return Err(format!(
                "Record '{}': non-positive base spectral ordinate Sa_raw={sa_raw_base}",
                rec.record_id
            ));
        }
        let n_intervals_base = default_time_history_intervals(rec.accel_ms2.len(), rec.dt_s, t1)?;
        let common_end_time_s = (n_intervals_base as f64) * rec.dt_s;
        let mut attempts_by_factor = Vec::new();
        let mut sa_raw_by_factor_ms2 = Vec::new();
        let mut total_attempts = 0usize;
        let mut energy_telemetry_overflowed_attempts = 0usize;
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
            energy_telemetry_overflowed_attempts += br.n_energy_overflow_attempts;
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
                    Some(100.0 * bracket_rel_width(*sa_lo_g, *sa_hi_g)),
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
                    sa_hi_g.map(|hi| 100.0 * bracket_rel_width(*sa_lo_g, hi)),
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
            max_force_res_in_coll_run: br.last_coll_max_fres,
            energy_telemetry_overflowed_attempts,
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
        ensure_input_distinct_from_output_and_sidecars(
            cat_path,
            out_supp,
            "catalog",
            "out_v4_supp",
        )?;
        ensure_input_distinct_from_output_and_sidecars(
            cat_path,
            out_static,
            "catalog",
            "out_static_supp",
        )?;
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
        let bracket_20 = |rec: &GroundMotionRecord| {
            bracket_record_collapse(&m20b, rec, DampingMode::Modal { zeta: 0.05 }, &cfg_20)
        };
        #[cfg(feature = "parallel")]
        let per_rec_20: Result<Vec<_>, String> = catalog.par_iter().map(bracket_20).collect();
        #[cfg(not(feature = "parallel"))]
        let per_rec_20: Result<Vec<_>, String> = catalog.iter().map(bracket_20).collect();
        let per_rec_20 = per_rec_20?;
        let total_att_20: usize = per_rec_20.iter().map(|r| r.runs).sum();
        let total_e_ovf_20: usize = per_rec_20.iter().map(|r| r.n_energy_overflow_attempts).sum();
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
            "energy_telemetry_overflowed_attempts": total_e_ovf_20,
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
            |pair_gen, imm_ref, alias_ref, static_digest| V4SupplementOutput {
                pair_generation_id: pair_gen,
                static_supplement_file: imm_ref,
                static_supplement_alias: alias_ref,
                static_supplement_digest_alg: DIGEST_ALG_NAME.to_string(),
                static_supplement_h128v1: static_digest,
                constitutive_variant: IMK_CONSTITUTIVE_VARIANT.to_string(),
                sa_convention: SA_CONVENTION_DISCRETE_SAMPLE_MAX.to_string(),
                adjudicated_cases: adjudicated_cases.clone(),
                worst_eres_20st_baseline_audit: worst_eres_20st_baseline_audit.clone(),
                mode2_only_ablation: mode2_only_ablation.clone(),
                synchronized_roof_traces: synchronized_roof_traces.clone(),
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

            // P1 #15: Reference pushover curve extending well past achieved displacement (< 90% coverage) must fail
            let partial_cov_oracle = serde_json::json!({
                "models": {
                    "4st_baseline": {
                        "damping_cases": {
                            "modal": {
                                "periods_s": m4.modal().periods,
                                "pushover_Vmax_N": po.v_max_n,
                                "pushover_roof_m": [0.0, po.v_max_roof_disp_m, 2.00],
                                "pushover_Vbase_N": [0.0, po.v_max_n, 0.5 * po.v_max_n],
                                "eq_runs": { "r1": good_eq }
                            }
                        }
                    }
                }
            });
            let p_part_cov = dir.path().join("oracle_partial_cov.json");
            fs::write(&p_part_cov, serde_json::to_string(&partial_cov_oracle).unwrap()).unwrap();
            let err = cmd_verify_oracle(&p_part_cov, &cat).unwrap_err();
            assert!(
                err.contains("descending-branch coverage"),
                "P1 #15 expected coverage failure when ref curve exceeds achieved drift, got: {err}"
            );

            // R5 P1 #4 + R6 P1 #2: Sole descending reference point beyond achieved_end (even with
            // an intervening flat plateau point at Vmax) MUST FAIL because 0 descending ordinates
            // were compared!
            let po_u_end = po.roof_disp_m.last().copied().unwrap();
            let zero_post_peak_oracle = serde_json::json!({
                "models": {
                    "4st_baseline": {
                        "damping_cases": {
                            "modal": {
                                "periods_s": m4.modal().periods,
                                "pushover_Vmax_N": po.v_max_n,
                                "pushover_roof_m": [0.0, po.v_max_roof_disp_m, po.v_max_roof_disp_m + 1e-8, 1.05 * po_u_end],
                                "pushover_Vbase_N": [0.0, po.v_max_n, po.v_max_n, 0.0],
                                "eq_runs": { "r1": good_eq }
                            }
                        }
                    }
                }
            });
            let p_zero_pp = dir.path().join("oracle_zero_post_peak.json");
            fs::write(&p_zero_pp, serde_json::to_string(&zero_post_peak_oracle).unwrap()).unwrap();
            let err_zpp = cmd_verify_oracle(&p_zero_pp, &cat).unwrap_err();
            assert!(
                err_zpp.contains("compared 0 post-peak descending reference ordinates"),
                "R6 P1 #2 expected zero descending comparison failure, got: {err_zpp}"
            );

            // Pushover without reference curve failing converged_to_target must fail (8st_baseline stops at ~5.28% < 8%)
            let m8 = SmfModel2D::build(design_3bay_smf(8, "baseline").unwrap()).unwrap();
            let po8 = m8.run_pushover(0.005, 0.08).unwrap();
            let rec_vec = load_catalog_bin(&cat).unwrap();
            let (sa_raw_8, scale_8) =
                compute_intensity_scale(&rec_vec[0], m8.modal().periods[0], 0.05, 0.05 * G_ACC)
                    .unwrap();
            let th8 = m8
                .run_time_history(
                    &rec_vec[0].accel_ms2,
                    rec_vec[0].dt_s,
                    scale_8,
                    DampingMode::Modal { zeta: 0.05 },
                    0.10,
                    false,
                )
                .unwrap();
            let good_eq_8 = serde_json::json!({
                "rid": "rec1",
                "sa_g": 0.05,
                "sa_raw": sa_raw_8,
                "scale": scale_8,
                "collapsed": th8.collapsed,
                "coll_story": th8.coll_story,
                "peak_idrs": th8.peak_idrs,
                "roof_max_m": th8.roof_max_m
            });
            let no_curve_oracle = serde_json::json!({
                "models": {
                    "8st_baseline": {
                        "damping_cases": {
                            "modal": {
                                "periods_s": m8.modal().periods,
                                "pushover_Vmax_N": po8.v_max_n,
                                "eq_runs": { "r1": good_eq_8 }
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
            // P1 #24: Use an isolated deterministic AtomicU64 counter so parallel tests cannot
            // advance TMP_COUNTER between pre-creating the sentinel and staging the temp file.
            let dir = tempdir().unwrap();
            let p = dir.path().join("out.json");
            let pid = std::process::id();
            let local_counter = AtomicU64::new(0);
            let colliding_tmp = dir.path().join(format!(".out.json.tmp.{pid}.0"));
            fs::write(&colliding_tmp, "PREEXISTING_SENTINEL").unwrap();

            stage_temp_file_with_counter(&p, "{\"ok\":1}", &local_counter)
                .unwrap()
                .commit()
                .unwrap();
            assert!(
                local_counter.load(Ordering::Relaxed) >= 2,
                "Expected genuine collision retry past seq=0 (counter={})",
                local_counter.load(Ordering::Relaxed)
            );
            assert_eq!(fs::read_to_string(&p).unwrap(), "{\"ok\":1}");
            assert_eq!(
                fs::read_to_string(&colliding_tmp).unwrap(),
                "PREEXISTING_SENTINEL",
                "Staging must NEVER delete a pre-existing colliding temp file!"
            );

            // P0 #12: out_static=foo and out_supp=.foo.lock MUST be rejected before creating or deleting anything!
            let foo = dir.path().join("foo");
            let foo_lock = dir.path().join(".foo.lock");
            assert!(
                ensure_distinct_output_pair(&foo_lock, &foo, "out_v4_supp", "out_static_supp")
                    .is_err(),
                "P0 #12 must reject out_supp=.foo.lock paired with out_static=foo"
            );
            assert!(
                publish_v4_supplement_pair(
                    &foo_lock,
                    &foo,
                    &serde_json::json!({"a": 1}),
                    |gen, imm, alias, dig| serde_json::json!({"g": gen, "f": imm, "a": alias, "d": dig}),
                )
                .is_err()
            );
            assert!(!foo.exists() && !foo_lock.exists());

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

            // P1 #18: Symmetric JSON write budget rejects oversized output without committing
            let over_path = dir.path().join("over_limit.json");
            let big_payload = serde_json::json!({"data": "x".repeat(512)});
            assert!(
                stage_temp_json_with_limit(&over_path, &big_payload, Some(64)).is_err(),
                "P1 #18 writer must reject JSON exceeding symmetric byte budget"
            );
            assert!(!over_path.exists());
        }

        #[test]
        fn test_v4_pair_publication_immutable_companion_rollback_crossdir_and_no_replace() {
            let dir = tempdir().unwrap();
            let out_supp = dir.path().join("v4_supp.json");
            let out_static = dir.path().join("static_supp.json");
            fs::write(&out_static, "PRIOR_STATIC_BYTES").unwrap();

            // 1. Existing directory as dynamic destination fails upfront WITHOUT modifying out_static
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
                        "static_supplement_h128v1": dig,
                    })
                },
            )
            .unwrap_err();
            assert!(err.contains("directory"), "Unexpected error: {err}");
            assert_eq!(fs::read_to_string(&out_static).unwrap(), "PRIOR_STATIC_BYTES");

            // 2. P1 #24: Genuine rollback AFTER companion publication succeeds and manifest commit fails!
            let rollback_supp = dir.path().join("rollback_supp.json");
            let mut created_companion: Option<PathBuf> = None;
            let rb_err = publish_v4_supplement_pair_with_hook(
                &rollback_supp,
                &out_static,
                &serde_json::json!({"should_rollback": true}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_h128v1": dig,
                    })
                },
                |imm_path| {
                    assert!(
                        imm_path.exists(),
                        "Companion MUST already exist on disk before manifest commit hook"
                    );
                    created_companion = Some(imm_path.to_path_buf());
                    // Sabotage manifest commit by placing a directory at rollback_supp
                    fs::create_dir(&rollback_supp).unwrap();
                    Ok(())
                },
            )
            .unwrap_err();
            let comp_path = created_companion.expect("Hook must have run after companion creation");
            assert!(
                !comp_path.exists(),
                "P1 #24 rollback guard must unlink newly created companion after manifest commit fails ({rb_err})"
            );
            assert_eq!(
                fs::read_to_string(&out_static).unwrap(),
                "PRIOR_STATIC_BYTES",
                "Prior static alias must remain untouched after post-companion rollback"
            );

            // 3. P0 #13: commit_no_replace_durable refuses to overwrite OR delete a pre-existing companion!
            let existing_comp = dir.path().join("existing_companion.json");
            fs::write(&existing_comp, "EXISTING_GEN_1").unwrap();
            let staged_dup = stage_temp_file(&existing_comp, "OVERWRITE_ATTEMPT").unwrap();
            assert!(matches!(
                staged_dup.commit_no_replace_durable(),
                Err(NoReplaceError::AlreadyExists)
            ));
            assert_eq!(
                fs::read_to_string(&existing_comp).unwrap(),
                "EXISTING_GEN_1",
                "P0 #13 no-replace companion commit must NEVER overwrite or delete existing generation"
            );

            // 4. Two sequential publishes keep generation-1 immutable companion intact
            let (imm1, dig1) = publish_v4_supplement_pair(
                &out_supp,
                &out_static,
                &serde_json::json!({"gen": 1}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_h128v1": dig,
                    })
                },
            )
            .unwrap();
            let m1: serde_json::Value =
                serde_json::from_str(&fs::read_to_string(&out_supp).unwrap()).unwrap();
            assert_eq!(m1["static_supplement_h128v1"], dig1);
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
                        "static_supplement_h128v1": dig,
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
            assert_eq!(m2["static_supplement_h128v1"], dig2);
            assert_eq!(
                m2["static_supplement_file"].as_str().unwrap(),
                imm2.file_name().unwrap().to_str().unwrap()
            );
            assert_eq!(
                stabileo_h128v1_hex(&fs::read(&out_static).unwrap()),
                dig2,
                "Convenience alias must match latest generation digest"
            );

            // 5. P1 #19: Cross-directory V4 pair records unambiguous relative reference
            let dir_a = dir.path().join("manifests");
            let dir_b = dir.path().join("companions");
            fs::create_dir(&dir_a).unwrap();
            fs::create_dir(&dir_b).unwrap();
            let cross_supp = dir_a.join("manifest.json");
            let cross_static = dir_b.join("static.json");
            let (cross_imm, cross_dig) = publish_v4_supplement_pair(
                &cross_supp,
                &cross_static,
                &serde_json::json!({"cross": true}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_h128v1": dig,
                    })
                },
            )
            .unwrap();
            let mc: serde_json::Value =
                serde_json::from_str(&fs::read_to_string(&cross_supp).unwrap()).unwrap();
            let rel_ref = mc["static_supplement_file"].as_str().unwrap();
            let resolved = fs::canonicalize(dir_a.join(rel_ref)).unwrap();
            assert_eq!(
                resolved,
                fs::canonicalize(&cross_imm).unwrap(),
                "P1 #19 manifest relative path '{rel_ref}' must resolve from dir_a to companion in dir_b"
            );
            assert_eq!(stabileo_h128v1_hex(&fs::read(&resolved).unwrap()), cross_dig);

            // 6. P1 #23: Structured error when alias update fails AFTER manifest + companion committed
            let alias_fail_supp = dir.path().join("alias_fail_supp.json");
            let alias_fail_static = dir.path().join("alias_fail_static.json");
            let err_alias = publish_v4_supplement_pair_with_hook(
                &alias_fail_supp,
                &alias_fail_static,
                &serde_json::json!({"alias_test": true}),
                |gen, imm, alias, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen,
                        "static_supplement_file": imm,
                        "static_supplement_alias": alias,
                        "static_supplement_h128v1": dig,
                    })
                },
                |_imm_path| {
                    // Place a directory at alias_fail_static AFTER staging & companion creation
                    // so manifest commits cleanly and ONLY the final convenience alias rename fails!
                    fs::create_dir(&alias_fail_static).unwrap();
                    Ok(())
                },
            )
            .unwrap_err();
            assert!(
                err_alias.contains("COMMITTED_GENERATION_ALIAS_UPDATE_FAILED"),
                "P1 #23 expected structured post-commit alias error, got: {err_alias}"
            );
            assert!(
                alias_fail_supp.exists(),
                "Committed manifest must remain present when only alias update fails"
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
                    "constitutive_variant": IMK_CONSTITUTIVE_VARIANT,
                    "sa_convention": SA_CONVENTION_DISCRETE_SAMPLE_MAX,
                    "document_generation": 1,
                    "ida_n_bisect": 7,
                    "ida_rel_tol": null,
                    "n_records": 1,
                    "catalog_fingerprint": fp_a,
                },
                "core_matrix": {
                    "4st_baseline_modal": {
                        "constitutive_variant": IMK_CONSTITUTIVE_VARIANT,
                        "sa_convention": SA_CONVENTION_DISCRETE_SAMPLE_MAX,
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

            // R5 P1 #6: Absent or conflicting sa_convention rejected at meta and suite level
            let mut no_sa_meta = valid_doc.clone();
            no_sa_meta["meta"].as_object_mut().unwrap().remove("sa_convention");
            assert!(validate_append_cgl_document(&no_sa_meta, &cat_a, &fp_a, &doc_path).is_err());
            let mut bad_sa_meta = valid_doc.clone();
            bad_sa_meta["meta"]["sa_convention"] = serde_json::json!("continuous_inter_sample_max");
            assert!(validate_append_cgl_document(&bad_sa_meta, &cat_a, &fp_a, &doc_path).is_err());
            let mut no_sa_suite = valid_doc.clone();
            no_sa_suite["core_matrix"]["4st_baseline_modal"]
                .as_object_mut()
                .unwrap()
                .remove("sa_convention");
            assert!(validate_append_cgl_document(&no_sa_suite, &cat_a, &fp_a, &doc_path).is_err());
            let mut bad_sa_suite = valid_doc.clone();
            bad_sa_suite["core_matrix"]["4st_baseline_modal"]["sa_convention"] =
                serde_json::json!("continuous_inter_sample_max");
            assert!(validate_append_cgl_document(&bad_sa_suite, &cat_a, &fp_a, &doc_path).is_err());

            // P1 #17: Absent or conflicting constitutive_variant rejected at meta and suite level
            let mut no_constit_meta = valid_doc.clone();
            no_constit_meta["meta"]
                .as_object_mut()
                .unwrap()
                .remove("constitutive_variant");
            assert!(validate_append_cgl_document(&no_constit_meta, &cat_a, &fp_a, &doc_path).is_err());
            let mut bad_constit_meta = valid_doc.clone();
            bad_constit_meta["meta"]["constitutive_variant"] = serde_json::json!("other_imk");
            assert!(validate_append_cgl_document(&bad_constit_meta, &cat_a, &fp_a, &doc_path).is_err());
            let mut no_constit_suite = valid_doc.clone();
            no_constit_suite["core_matrix"]["4st_baseline_modal"]
                .as_object_mut()
                .unwrap()
                .remove("constitutive_variant");
            assert!(validate_append_cgl_document(&no_constit_suite, &cat_a, &fp_a, &doc_path).is_err());
            let mut bad_constit_suite = valid_doc.clone();
            bad_constit_suite["core_matrix"]["4st_baseline_modal"]["constitutive_variant"] =
                serde_json::json!("opensees_directional_retention");
            assert!(validate_append_cgl_document(&bad_constit_suite, &cat_a, &fp_a, &doc_path).is_err());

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

            // R6 P2 #6: Cross-section core_matrix + sensitivity_matrix total_runs overflow rejected
            // upfront for the exact overflow reason (all required metadata fields present)
            let mut cross_ovf = valid_doc.clone();
            cross_ovf["core_matrix"]["4st_baseline_modal"]["total_runs"] =
                serde_json::json!(u64::MAX);
            cross_ovf["sensitivity_matrix"] = serde_json::json!({
                "sens_1": {
                    "constitutive_variant": IMK_CONSTITUTIVE_VARIANT,
                    "sa_convention": SA_CONVENTION_DISCRETE_SAMPLE_MAX,
                    "total_runs": 1,
                    "per_record_ids": ["rec1"],
                    "regimes": { "regA": { "n_records": 1 } }
                }
            });
            let err_ovf =
                validate_append_cgl_document(&cross_ovf, &cat_a, &fp_a, &doc_path).unwrap_err();
            assert!(
                err_ovf.contains("combined core_matrix + sensitivity_matrix total_runs overflow"),
                "R6 P2 #6 expected cross-section overflow error, got: {err_ovf}"
            );

            // P1 #22: append-cgl rejects symlink target `latest.json -> campaign.json` without breaking symlink
            fs::write(&doc_path, serde_json::to_string(&valid_doc).unwrap()).unwrap();
            #[cfg(unix)]
            {
                let latest_link = dir.path().join("latest.json");
                std::os::unix::fs::symlink(&doc_path, &latest_link).unwrap();
                let err_sym = cmd_append_cgl(&cat_a_path, &latest_link).unwrap_err();
                assert!(
                    err_sym.contains("symlink"),
                    "P1 #22 append-cgl must reject symlink target, got: {err_sym}"
                );
                assert!(
                    fs::symlink_metadata(&latest_link)
                        .unwrap()
                        .file_type()
                        .is_symlink(),
                    "Rejected symlink must remain intact"
                );
            }

            // Shared kernel-advisory sidecar lock blocks other cooperating publishers, recovers
            // cleanly from a stale unlocked `.lock` file left by a crashed process (P1 #21),
            // and inode + streaming digest verification detects external edits (P0 #14).
            fs::write(&doc_path, "{\"v\":1}").unwrap();
            let ino1 = capture_regular_file_identity(&doc_path).unwrap();
            let (raw_txt, h1, _) = read_file_bounded_utf8(&doc_path, 1024).unwrap();
            assert_eq!(raw_txt, "{\"v\":1}");
            assert!(read_file_bounded_utf8(&doc_path, 3).is_err());
            assert!(hash_file_h128v1_streaming(&doc_path, Some(3)).is_err());

            // Simulate a stale `.campaign.json.lock` left behind after a process crash (unlocked!)
            let stale_lock = sidecar_lock_path(&doc_path).unwrap();
            fs::write(&stale_lock, "pid=999999\n").unwrap();
            let lock = acquire_exclusive_lock(&doc_path).unwrap();
            // Active kernel advisory lock blocks concurrent acquisition
            assert!(acquire_exclusive_lock(&doc_path).is_err());
            assert!(publish_json_locked(&doc_path, &serde_json::json!({"v": 99})).is_err());
            verify_unchanged_before_commit(&doc_path, ino1, &h1).unwrap();
            fs::write(&doc_path, "{\"v\":2}").unwrap();
            assert!(verify_unchanged_before_commit(&doc_path, ino1, &h1).is_err());
            drop(lock);
            assert!(!stale_lock.exists(), "Dropping active lock guard unlinks sidecar cleanly");
            // After guard drop, locked publisher succeeds cleanly
            publish_json_locked(&doc_path, &serde_json::json!({"v": 3})).unwrap();
            assert!(fs::read_to_string(&doc_path).unwrap().contains("\"v\": 3"));
        }

        #[test]
        fn test_frozen_48_case_oracle_completeness_invariant_rejects_47_of_47() {
            // P0 #11: Build a fast, complete 48-case synthetic oracle matching all 4 archetypes,
            // both damping modes, and all 6 expected (ekey, rid, sa_g) rows -> passes `cmd_verify_oracle`.
            // Then remove ONLY `4st_baseline/modal/laquila2009_IT_AQV_HNE_Sa0.70g` (leaving 47/47
            // individually passing rows!) -> MUST FAIL completeness!
            let dir = tempdir().unwrap();
            let cat_path = dir.path().join("cat48.bin");
            let s1 = [0.0, 0.25, -0.20, 0.10, 0.0];
            let s2 = [0.0, -0.30, 0.25, -0.10, 0.0];
            let s3 = [0.0, 0.20, 0.15, -0.25, 0.0];
            write_tiny_catalog(
                &cat_path,
                &[
                    ("izmit1999_A_YPT_HNN", "izmit1999", "crustal", 0.25, &s1),
                    ("laquila2009_IT_AQV_HNE", "laquila2009", "crustal", 0.25, &s2),
                    ("pazarcik2023_TK_3138_HNN", "pazarcik2023", "crustal", 0.25, &s3),
                ],
            );
            let (catalog, _, _) = read_catalog_snapshot(&cat_path).unwrap();
            let rec_map = build_unique_record_map(&catalog).unwrap();

            let mut models_json = serde_json::Map::new();
            for &(mkey, exp_modes) in FROZEN_ORACLE_MODELS {
                let (n, variant, raw_var) = parse_model_key(mkey).unwrap();
                let mut cfg = SmfDesignConfig::new(n, variant);
                cfg.variant_label = Some(raw_var.to_string());
                let model = SmfModel2D::build(try_design_3bay_smf(&cfg).unwrap()).unwrap();
                let po = model.run_pushover(0.005, 0.08).unwrap();
                let mut damp_json = serde_json::Map::new();
                for &dname in FROZEN_ORACLE_DAMPINGS {
                    let dmode = parse_oracle_damping(dname).unwrap();
                    let mut eq_json = serde_json::Map::new();
                    for &(ekey, rid, sa_g) in FROZEN_ORACLE_EQ_CASES {
                        let rec = rec_map[rid];
                        let (sa_raw, scale) = compute_intensity_scale(
                            rec,
                            model.modal().periods[0],
                            0.05,
                            sa_g * G_ACC,
                        )
                        .unwrap();
                        let th = model
                            .run_time_history(&rec.accel_ms2, rec.dt_s, scale, dmode, 0.10, false)
                            .unwrap();
                        eq_json.insert(
                            ekey.to_string(),
                            serde_json::json!({
                                "rid": rid,
                                "sa_g": sa_g,
                                "sa_raw": sa_raw,
                                "scale": scale,
                                "collapsed": th.collapsed,
                                "coll_story": th.coll_story,
                                "peak_idrs": th.peak_idrs,
                                "roof_max_m": th.roof_max_m,
                            }),
                        );
                    }
                    damp_json.insert(
                        dname.to_string(),
                        serde_json::json!({
                            "periods_s": &model.modal().periods[..exp_modes],
                            "pushover_Vmax_N": po.v_max_n,
                            "pushover_roof_m": po.roof_disp_m,
                            "pushover_Vbase_N": po.v_base_n,
                            "eq_runs": eq_json,
                        }),
                    );
                }
                models_json.insert(mkey.to_string(), serde_json::json!({ "damping_cases": damp_json }));
            }

            let full_oracle = serde_json::json!({ "models": models_json });
            let p_full = dir.path().join("oracle_48.json");
            fs::write(&p_full, serde_json::to_string(&full_oracle).unwrap()).unwrap();
            cmd_verify_oracle(&p_full, &cat_path).unwrap();

            // R5 P1 #5: Truncating periods_s to only [T1] while keeping all 48 EQ rows MUST FAIL!
            let mut oracle_t1_only = full_oracle.clone();
            let t1_only = oracle_t1_only["models"]["8st_baseline"]["damping_cases"]["modal"]
                ["periods_s"][0]
                .clone();
            oracle_t1_only["models"]["8st_baseline"]["damping_cases"]["modal"]["periods_s"] =
                serde_json::json!([t1_only]);
            let p_t1 = dir.path().join("oracle_t1_only.json");
            fs::write(&p_t1, serde_json::to_string(&oracle_t1_only).unwrap()).unwrap();
            let err_t1 = cmd_verify_oracle(&p_t1, &cat_path).unwrap_err();
            assert!(
                err_t1.contains("expected 6 reference periods, found 1"),
                "R5 P1 #5 truncating higher modes must fail inventory check, got: {err_t1}"
            );

            // Remove ONLY 4st_baseline/modal/laquila2009_IT_AQV_HNE_Sa0.70g -> 47/47 MUST FAIL!
            let mut oracle_47 = full_oracle;
            oracle_47["models"]["4st_baseline"]["damping_cases"]["modal"]["eq_runs"]
                .as_object_mut()
                .unwrap()
                .remove("laquila2009_IT_AQV_HNE_Sa0.70g");
            let p_47 = dir.path().join("oracle_47.json");
            fs::write(&p_47, serde_json::to_string(&oracle_47).unwrap()).unwrap();
            let err_47 = cmd_verify_oracle(&p_47, &cat_path).unwrap_err();
            assert!(
                err_47.contains("Incomplete frozen oracle inventory")
                    && err_47.contains("laquila2009_IT_AQV_HNE_Sa0.70g"),
                "P0 #11 removing 1 row leaving 47/47 must fail completeness, got: {err_47}"
            );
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

            let mut m_t1 = base.clone();
            m_t1.t1_est += 0.5;
            assert_ne!(
                k0,
                exact_physical_cache_key(&m_t1, dm),
                "R5 P2 #3 mutating t1_est must change exact_physical_cache_key"
            );

            let mut m_mp = base;
            m_mp.cols_int[0].mp *= 1.01;
            assert_ne!(k0, exact_physical_cache_key(&m_mp, dm));
        }

        #[test]
        fn test_round5_codex_manifest_dir_sync_preserves_companion_catalog_lock_guard_and_unix_mode() {
            let dir = tempdir().unwrap();

            // R5 P0 #1: If parent-directory sync fails AFTER manifest rename succeeds, the
            // already-visible manifest's companion MUST NOT be unlinked!
            let out_supp = dir.path().join("v4_syncfail_supp.json");
            let out_static = dir.path().join("v4_syncfail_static.json");
            let payload = serde_json::json!({"rows": [1, 2, 3]});
            let err_sync = publish_v4_supplement_pair_with_sync(
                &out_supp,
                &out_static,
                &payload,
                |gen_id, imm_ref, alias_ref, dig| {
                    serde_json::json!({
                        "pair_generation_id": gen_id,
                        "static_supplement_file": imm_ref,
                        "static_supplement_alias": alias_ref,
                        "static_supplement_h128v1": dig,
                    })
                },
                |_parent| Err("injected post-rename parent dir sync failure".into()),
            )
            .unwrap_err();
            assert!(
                err_sync.contains("COMMITTED_MANIFEST_DIR_SYNC_UNCERTAIN"),
                "R5 P0 #1 expected structured uncertain-durability error, got: {err_sync}"
            );
            assert!(out_supp.exists(), "Renamed manifest must exist");
            let man_doc: serde_json::Value =
                serde_json::from_str(&fs::read_to_string(&out_supp).unwrap()).unwrap();
            let comp_rel = man_doc["static_supplement_file"].as_str().unwrap();
            let comp_path = dir.path().join(comp_rel);
            assert!(
                comp_path.exists(),
                "R5 P0 #1 companion {} referenced by live manifest MUST NOT be deleted on post-rename dir sync failure!",
                comp_path.display()
            );

            // R5 P0 #2: Supplying a catalog at the derived `.{out}.lock` sidecar path MUST fail
            // BEFORE opening/truncating/unlinking the lock file, leaving the catalog byte-identical.
            let out_v3 = dir.path().join("out_v3.json");
            let cat_at_lock = sidecar_lock_path(&out_v3).unwrap();
            let sentinel_bytes = b"ORIGINAL_CATALOG_BYTES_MUST_SURVIVE";
            fs::write(&cat_at_lock, sentinel_bytes).unwrap();
            assert!(
                cmd_run_v3(&cat_at_lock, &out_v3).is_err(),
                "R5 P0 #2 cmd_run_v3 must reject catalog colliding with output sidecar lock"
            );
            assert!(
                cmd_run_suite(&cat_at_lock, &out_v3).is_err(),
                "R5 P0 #2 cmd_run_suite must reject catalog colliding with output sidecar lock"
            );
            assert!(
                cmd_run_v4_supplement(&cat_at_lock, &out_v3, &dir.path().join("other_static.json"))
                    .is_err(),
                "R5 P0 #2 cmd_run_v4_supplement must reject catalog colliding with output sidecar lock"
            );
            assert_eq!(
                fs::read(&cat_at_lock).unwrap(),
                sentinel_bytes,
                "R5 P0 #2 catalog at sidecar lock path was truncated or deleted!"
            );

            // R5 P1 #7: In-place staged replacement preserves restrictive 0o600 Unix permissions
            #[cfg(unix)]
            {
                use std::os::unix::fs::{MetadataExt, PermissionsExt};
                let priv_doc = dir.path().join("private_campaign.json");
                fs::write(&priv_doc, r#"{"old":1}"#).unwrap();
                fs::set_permissions(&priv_doc, fs::Permissions::from_mode(0o600)).unwrap();
                let (staged, _) = stage_temp_json(&priv_doc, &serde_json::json!({"new": 2})).unwrap();
                let staged_mode = fs::symlink_metadata(&staged.tmp_path).unwrap().mode() & 0o777;
                assert_eq!(
                    staged_mode, 0o600,
                    "R5 P1 #7 staging file must be created with restrictive 0o600 mode"
                );
                staged.preserve_unix_mode_from(&priv_doc).unwrap();
                staged.commit().unwrap();
                let final_mode = fs::symlink_metadata(&priv_doc).unwrap().mode() & 0o777;
                assert_eq!(
                    final_mode, 0o600,
                    "R5 P1 #7 replaced campaign file must keep 0o600 permissions (got {:04o})",
                    final_mode
                );

                // R6 P0 #1: Hard-linking `.campaign.json.lock` to `campaign.json` MUST be rejected
                // BEFORE any truncation or mutation, preserving campaign bytes verbatim!
                let camp = dir.path().join("hardlink_camp.json");
                let camp_bytes = b"{\"meta\":{\"important\":true}}";
                fs::write(&camp, camp_bytes).unwrap();
                let camp_lock = sidecar_lock_path(&camp).unwrap();
                if fs::hard_link(&camp, &camp_lock).is_ok() {
                    let cat_dummy = dir.path().join("dummy_cat.bin");
                    write_tiny_catalog(&cat_dummy, &[("rec1", "ev1", "regA", 0.01, &[0.0, 1.0, 0.0])]);
                    assert!(
                        acquire_exclusive_lock(&camp).is_err(),
                        "R6 P0 #1 lock acquisition must reject target hard-linked to its own sidecar lock"
                    );
                    assert!(
                        cmd_append_cgl(&cat_dummy, &camp).is_err(),
                        "R6 P0 #1 cmd_append_cgl must reject target hard-linked to its own sidecar lock"
                    );
                    assert_eq!(
                        fs::read(&camp).unwrap(),
                        camp_bytes,
                        "R6 P0 #1 campaign bytes were truncated or altered by lock acquisition!"
                    );
                }

                // R6 P1 #3: Public output validation reserves `.v4pair-*` companion filenames so
                // a subsequent CLI run cannot overwrite a prior manifest's immutable companion.
                assert!(
                    validate_output_path(&comp_path, "out_v4_supp").is_err(),
                    "R6 P1 #3 validate_output_path must reject reserved .v4pair- companion path {}",
                    comp_path.display()
                );

                // R6 P1 #6: Non-regular special file (directory / FIFO) rejected by capture_regular_file_identity
                let sub_dir = dir.path().join("not_a_regular_file");
                fs::create_dir(&sub_dir).unwrap();
                let err_nonreg = capture_regular_file_identity(&sub_dir).unwrap_err();
                assert!(
                    err_nonreg.contains("non-regular special file"),
                    "R6 P1 #6 expected non-regular special file rejection, got: {err_nonreg}"
                );
            }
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
