#!/usr/bin/env bash
# Trusted-base gate for the StructLean libraries and certificate verifiers. Run from anywhere
# after `lake build`. Fails on:
# * an unpinned toolchain or Mathlib (exact Lean release, Mathlib tag or commit matching
#   lake-manifest.json, and Mathlib's own toolchain equal to ours);
# * a .lean file outside every [[lean_lib]] and [[lean_exe]], or a target missing from
#   defaultTargets;
# * skipKernelTC, trustCompiler or moreLeanArgs in lakefile.toml;
# * in source with comments and string literals (raw ones included) removed: sorry, admit,
#   native_decide, decide +native, axiom, implemented_by, extern, csimp, unsafe, and anywhere
#   ofReduceBool, ofReduceNat, trustCompiler or skipKernelTC (debug.skipKernelTC included);
# * a compiled StructLean that does not import every [[lean_lib]];
# * any constant of StructLean, any library module or any verifier that depends on an axiom
#   beyond propext, Classical.choice and Quot.sound, or is an axiom, or is unsafe, or carries
#   @[implemented_by]/@[extern] (scripts/AxiomScan.lean, over every module found on disk).
set -euo pipefail
cd "$(dirname "$0")/.."
unset STRUCTLEAN_LIBS

toml_names() {
	awk -v kind="$1" '$0 == "[[" kind "]]" { f = 1; next } /^\[/ { f = 0 } f && /^name = / { gsub(/^name = "|"$/, ""); print; f = 0 }' lakefile.toml
}
toml_roots() {
	awk '$0 == "[[lean_exe]]" { f = 1; next } /^\[/ { f = 0 } f && /^root = / { gsub(/^root = "|"$/, ""); print; f = 0 }' lakefile.toml
}

toolchain=$(tr -d '[:space:]' < lean-toolchain)
if ! [[ $toolchain =~ ^leanprover/lean4:v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
	echo "error: lean-toolchain '$toolchain' is not an exact release" >&2
	exit 1
fi
lake_rev=$(sed -n '/name = "mathlib"/,/^\[/s/^rev = "\(.*\)"/\1/p' lakefile.toml)
manifest_rev=$(jq -r '.packages[] | select(.name == "mathlib") | .inputRev' lake-manifest.json)
manifest_commit=$(jq -r '.packages[] | select(.name == "mathlib") | .rev' lake-manifest.json)
if ! [[ $lake_rev =~ ^(v[0-9]+\.[0-9]+\.[0-9]+|[0-9a-f]{40})$ ]]; then
	echo "error: Mathlib rev '$lake_rev' in lakefile.toml is not a release tag or commit" >&2
	exit 1
fi
if [ "$lake_rev" != "$manifest_rev" ] || ! [[ $manifest_commit =~ ^[0-9a-f]{40}$ ]] ||
	{ [[ $lake_rev =~ ^[0-9a-f]{40}$ ]] && [ "$lake_rev" != "$manifest_commit" ]; }; then
	echo "error: lake-manifest.json (inputRev $manifest_rev, rev $manifest_commit) does not pin lakefile's $lake_rev" >&2
	exit 1
fi
if [ -f .lake/packages/mathlib/lean-toolchain ]; then
	ml_toolchain=$(tr -d '[:space:]' < .lake/packages/mathlib/lean-toolchain)
	if [ "$ml_toolchain" != "$toolchain" ]; then
		echo "error: Mathlib wants $ml_toolchain, lean-toolchain says $toolchain" >&2
		exit 1
	fi
fi
echo "pins ok: $toolchain, mathlib $lake_rev ($manifest_commit)"

mapfile -t libs < <(toml_names lean_lib | grep -vxF StructLean)
mapfile -t exes < <(toml_names lean_exe)
mapfile -t exe_roots < <(toml_roots)
mapfile -t defaults < <(sed -n '/^defaultTargets = \[/,/^\]/s/^ *"\(.*\)",\{0,1\}$/\1/p' lakefile.toml)
mapfile -t files < <(find . -name '*.lean' -not -path './.lake/*' -not -path './scripts/*' | sed 's|^\./||' | sort)

lib_modules=()
problems=()
for f in "${files[@]}"; do
	module=${f%.lean}
	module=${module//\//.}
	top=${module%%.*}
	if [ "$module" = StructLean ] || printf '%s\n' "${exe_roots[@]}" | grep -qxF "$module"; then
		continue
	fi
	if printf '%s\n' "${libs[@]}" | grep -qxF "$top"; then
		lib_modules+=("$module")
	else
		problems+=("$f belongs to no [[lean_lib]] or [[lean_exe]]")
	fi
done
for target in StructLean "${libs[@]}" "${exes[@]}"; do
	printf '%s\n' "${defaults[@]}" | grep -qxF "$target" || problems+=("defaultTargets lacks $target")
done
if [ ${#problems[@]} -gt 0 ]; then
	printf 'error: %s\n' "${problems[@]}" >&2
	exit 1
fi
echo "targets ok: ${#libs[@]} libraries (${#lib_modules[@]} modules), ${#exes[@]} verifiers, all in defaultTargets"

if grep -nE 'skipKernelTC|trustCompiler|moreLeanArgs|weakLeanArgs' lakefile.toml >&2; then
	echo "error: lakefile.toml passes Lean options that skip or weaken kernel checking" >&2
	exit 1
fi

if ! awk '
	FNR == 1 { depth = 0; instr = 0; raw = -1 }
	{
		line = $0; out = ""; n = length(line); i = 1
		while (i <= n) {
			c = substr(line, i, 1); two = substr(line, i, 2)
			if (raw >= 0) {
				if (c == "\"" && substr(line, i + 1, raw) == hashes(raw)) { i += raw + 1; raw = -1 }
				else i++
			} else if (instr) {
				if (c == "\\") { i += 2; continue }
				if (c == "\"") instr = 0
				i++
			} else if (depth > 0) {
				if (two == "/-") { depth++; i += 2 }
				else if (two == "-/") { depth--; i += 2 }
				else i++
			} else if (two == "/-") { depth = 1; i += 2; out = out " " }
			else if (two == "--") break
			else if (c == "r" && (i == 1 || substr(line, i - 1, 1) !~ /[[:alnum:]_.!?\047]/) && match(substr(line, i + 1), /^#*"/)) { raw = RLENGTH - 1; i += RLENGTH + 1; out = out " " }
			else if (c == "\"") { instr = 1; i++; out = out " " }
			else if (c == "\047" && substr(line, i + 2, 1) == "\047" && substr(line, i + 1, 1) != "\\" && (i == 1 || substr(line, i - 1, 1) !~ /[[:alnum:]_.!?\047]/)) { i += 3; out = out " " }
			else if (c == "\047" && substr(line, i + 1, 1) == "\\" && substr(line, i + 3, 1) == "\047") { i += 4; out = out " " }
			else { out = out c; i++ }
		}
		if (match(out, /(^|[^[:alnum:]_.])(sorry|admit|native_decide|axiom|implemented_by|extern|csimp|unsafe)([^[:alnum:]_!?\047]|$)|decide[[:space:]]*\+native|ofReduceBool|ofReduceNat|trustCompiler|skipKernelTC/)) {
			print FILENAME ":" FNR ": " $0; bad = 1
		}
	}
	function hashes(n,   h) { h = ""; while (n-- > 0) h = h "#"; return h }
	END { exit bad }
' "${files[@]}"; then
	echo "error: forbidden escape hatch in Lean source (comments and strings excluded)" >&2
	exit 1
fi
echo "source ok: ${#files[@]} files, no sorry/admit/native_decide/axiom/implemented_by/extern/csimp/unsafe/skipKernelTC"

lake build +StructLean "${lib_modules[@]/#/+}" "${exe_roots[@]/#/+}"

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
scan() {
	local name=$1
	shift
	{
		printf 'import %s\n' "$@"
		sed '/^import /d' scripts/AxiomScan.lean
	} > "$tmp/$name.lean"
	echo "scan $name:"
	lake env lean "$tmp/$name.lean"
}
STRUCTLEAN_LIBS="${libs[*]}" scan Libraries StructLean "${lib_modules[@]}"
for root in "${exe_roots[@]}"; do
	scan "$root" "$root"
done
echo "axioms ok"
