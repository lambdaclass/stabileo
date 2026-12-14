use std::{env, process::Command};

fn main() {
    let compiler = Command::new(env::var_os("RUSTC").unwrap()).arg("--version").output().unwrap();
    assert!(compiler.status.success());
    let version = std::str::from_utf8(&compiler.stdout).unwrap().trim();
    println!("cargo:rustc-env=FEHER_TOOLCHAIN={version}, {}", env::var("TARGET").unwrap());
}
