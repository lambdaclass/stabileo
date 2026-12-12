### Security
#### Move pin-project-lite off a yanked release (2026-12-03)

Lock the Rust `pin-project-lite` crate to 0.2.19 in the workspace and in every research lockfile the supply-chain check audits. 0.2.7 through 0.2.18, including the 0.2.17 these lockfiles held, were yanked from crates.io, so `cargo deny` and `cargo audit` failed. The research experiment bundled into the web app (feher-sipos-varkonyi-2026) moves to 0.2.19 too, and the third-party notices record the new version. No other crate changes, and no engine result changes.
