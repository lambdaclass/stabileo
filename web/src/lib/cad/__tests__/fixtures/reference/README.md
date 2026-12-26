# Reference drawings

Original synthetic plans, drawn for Stabileo's tests and released with the repository under its
licence (AGPL-3.0). Every coordinate is written by hand in
[`web/scripts/cad-reference/Program.cs`](../../../../../../scripts/cad-reference/Program.cs); what
the drawings hold is written down, again by hand, in [`truth.ts`](truth.ts), and the tests compare a
reader's output with that, never with another reader's.

They are written by [ACadSharp](https://github.com/DomCR/ACadSharp) 3.8.67 (MIT), a DWG/DXF
library independent of LibreDWG, the decoder Stabileo ships. A file one library writes and the
other reads is a check of both.

| File | Format | Drawn in | Header says |
|---|---|---|---|
| `house-AC1015.dwg` | DWG 2000 | m | m |
| `house-AC1018.dwg` | DWG 2004 | m | m |
| `house-AC1024.dwg` | DWG 2010 | m | m |
| `house-AC1032.dwg` | DWG 2018 | m | m |
| `house-AC1018.dxf` | DXF 2004, ANSI_1252 text | m | m |
| `house-mm-AC1018.dwg` | DWG 2004 | mm | mm |
| `house-in-AC1032.dwg` | DWG 2018 | inches | inches |
| `house-lying-mm-AC1018.dwg` | DWG 2004 | m | mm (wrong on purpose) |
| `house-in-block-AC1032.dwg` | DWG 2018, the whole house inside one block, turned 30° | m | m |
| `two-storeys-AC1032.dwg` | DWG 2018, two storeys side by side, stair and void | m | m |
| `two-storeys-AC1018.dxf` | DXF 2004 | m | m |

## Regenerating

```bash
cd web/scripts/cad-reference
dotnet run -c Release -- ../../src/lib/cad/__tests__/fixtures/reference
```

Needs the .NET SDK 10 or later (`nix develop .#connect` provides one). The header dates and
fingerprints are pinned, so the DXF files come out byte for byte the same; the DWG writer still
draws a few internal identifiers at random, about 60 bytes per file, which change nothing a reader
returns. The tests check geometry, not bytes.

## SHA-256

```
ba67de374b4b7227b8e19aa4b4cee1b117b7cae95a0ff2768c13a588c3f40bab  house-AC1015.dwg
16128a2586055573134410332ee24cf7bbce78c77280b2ee315e4cc1174879a2  house-AC1018.dwg
6a066661aa1df641c8738d959f5070e5f2e3f3829a3ce1aaf3374d83758ce2f8  house-AC1018.dxf
83506dfd507f130e03645b5bab70d5ce08b13ee1eb4fa33a51fb2c8fb67de838  house-AC1024.dwg
44e15a61f8afc85f5f30e6f70420e0ead41a5ad2285cdf88e54b3743c7e3c38e  house-AC1032.dwg
ee2049233fe7a4490fa62695e30296826a4ab626038be33016fe63efec16d98f  house-in-AC1032.dwg
b183e6243f5f6878b2cb96e88abeded2792791d44704822b7141be569df113ff  house-in-block-AC1032.dwg
253d545a726af3df4d82e0795b5b23cb8e762e6f3b9a8d5ae31e14a0c109f5d3  house-lying-mm-AC1018.dwg
71ab8e1f739f9580e1edd6cba01497a6c97d4342d9129c2a0a1987d1a7e50f35  house-mm-AC1018.dwg
1ac4816270e9f301a35827614f3264a88afe79a5ab53ded8a57bd58c61184a01  two-storeys-AC1018.dxf
cb3750bd33c0a47173824288232aad1d780ab034a6ac5e730e9ffd4cb5727c1d  two-storeys-AC1032.dwg
```
