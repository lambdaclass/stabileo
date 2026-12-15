const e=`stabileo-model 1
# A four-storey concrete residential building, three by two bays of 6 m: columns 40 × 40 below and
# 35 × 35 above, 25 × 55 beams on every axis and 15 cm two-way slabs, a plate a bay.
name "Edificio de H.A. de 4 pisos"
mode pro
axes zUpStrongAxis

node 1 0 0 0
node 2 0 0 3.5
node 3 0 0 6.8
node 4 0 0 10.1
node 5 0 0 13.4
node 6 0 6 0
node 7 0 6 3.5
node 8 0 6 6.8
node 9 0 6 10.1
node 10 0 6 13.4
node 11 0 12 0
node 12 0 12 3.5
node 13 0 12 6.8
node 14 0 12 10.1
node 15 0 12 13.4
node 16 6 0 0
node 17 6 0 3.5
node 18 6 0 6.8
node 19 6 0 10.1
node 20 6 0 13.4
node 21 6 6 0
node 22 6 6 3.5
node 23 6 6 6.8
node 24 6 6 10.1
node 25 6 6 13.4
node 26 6 12 0
node 27 6 12 3.5
node 28 6 12 6.8
node 29 6 12 10.1
node 30 6 12 13.4
node 31 12 0 0
node 32 12 0 3.5
node 33 12 0 6.8
node 34 12 0 10.1
node 35 12 0 13.4
node 36 12 6 0
node 37 12 6 3.5
node 38 12 6 6.8
node 39 12 6 10.1
node 40 12 6 13.4
node 41 12 12 0
node 42 12 12 3.5
node 43 12 12 6.8
node 44 12 12 10.1
node 45 12 12 13.4
node 46 18 0 0
node 47 18 0 3.5
node 48 18 0 6.8
node 49 18 0 10.1
node 50 18 0 13.4
node 51 18 6 0
node 52 18 6 3.5
node 53 18 6 6.8
node 54 18 6 10.1
node 55 18 6 13.4
node 56 18 12 0
node 57 18 12 3.5
node 58 18 12 6.8
node 59 18 12 10.1
node 60 18 12 13.4

material 1 name="Hormigón H-25" e=23500 nu=0.2 rho=25 alpha=0.00001 fy=25
section 1 name="Col 40×40" shape="rect" b=0.4 h=0.4 a=0.16 iy=0.002133333333 iz=0.002133333333 j=0.003605333333
section 2 name="Col 35×35" shape="rect" b=0.35 h=0.35 a=0.1225 iy=0.001250520833 iz=0.001250520833 j=0.002113380208
section 3 name="Viga 25×55" shape="rect" b=0.25 h=0.55 a=0.1375 iy=0.003466145833 iz=0.0007161458333 j=0.002047188982
member 1 frame 1 2 materialId=1 sectionId=1
member 2 frame 2 3 materialId=1 sectionId=1
member 3 frame 3 4 materialId=1 sectionId=2
member 4 frame 4 5 materialId=1 sectionId=2
member 5 frame 6 7 materialId=1 sectionId=1
member 6 frame 7 8 materialId=1 sectionId=1
member 7 frame 8 9 materialId=1 sectionId=2
member 8 frame 9 10 materialId=1 sectionId=2
member 9 frame 11 12 materialId=1 sectionId=1
member 10 frame 12 13 materialId=1 sectionId=1
member 11 frame 13 14 materialId=1 sectionId=2
member 12 frame 14 15 materialId=1 sectionId=2
member 13 frame 16 17 materialId=1 sectionId=1
member 14 frame 17 18 materialId=1 sectionId=1
member 15 frame 18 19 materialId=1 sectionId=2
member 16 frame 19 20 materialId=1 sectionId=2
member 17 frame 21 22 materialId=1 sectionId=1
member 18 frame 22 23 materialId=1 sectionId=1
member 19 frame 23 24 materialId=1 sectionId=2
member 20 frame 24 25 materialId=1 sectionId=2
member 21 frame 26 27 materialId=1 sectionId=1
member 22 frame 27 28 materialId=1 sectionId=1
member 23 frame 28 29 materialId=1 sectionId=2
member 24 frame 29 30 materialId=1 sectionId=2
member 25 frame 31 32 materialId=1 sectionId=1
member 26 frame 32 33 materialId=1 sectionId=1
member 27 frame 33 34 materialId=1 sectionId=2
member 28 frame 34 35 materialId=1 sectionId=2
member 29 frame 36 37 materialId=1 sectionId=1
member 30 frame 37 38 materialId=1 sectionId=1
member 31 frame 38 39 materialId=1 sectionId=2
member 32 frame 39 40 materialId=1 sectionId=2
member 33 frame 41 42 materialId=1 sectionId=1
member 34 frame 42 43 materialId=1 sectionId=1
member 35 frame 43 44 materialId=1 sectionId=2
member 36 frame 44 45 materialId=1 sectionId=2
member 37 frame 46 47 materialId=1 sectionId=1
member 38 frame 47 48 materialId=1 sectionId=1
member 39 frame 48 49 materialId=1 sectionId=2
member 40 frame 49 50 materialId=1 sectionId=2
member 41 frame 51 52 materialId=1 sectionId=1
member 42 frame 52 53 materialId=1 sectionId=1
member 43 frame 53 54 materialId=1 sectionId=2
member 44 frame 54 55 materialId=1 sectionId=2
member 45 frame 56 57 materialId=1 sectionId=1
member 46 frame 57 58 materialId=1 sectionId=1
member 47 frame 58 59 materialId=1 sectionId=2
member 48 frame 59 60 materialId=1 sectionId=2
member 49 frame 2 17 materialId=1 sectionId=3
member 50 frame 17 32 materialId=1 sectionId=3
member 51 frame 32 47 materialId=1 sectionId=3
member 52 frame 7 22 materialId=1 sectionId=3
member 53 frame 22 37 materialId=1 sectionId=3
member 54 frame 37 52 materialId=1 sectionId=3
member 55 frame 12 27 materialId=1 sectionId=3
member 56 frame 27 42 materialId=1 sectionId=3
member 57 frame 42 57 materialId=1 sectionId=3
member 58 frame 2 7 materialId=1 sectionId=3
member 59 frame 7 12 materialId=1 sectionId=3
member 60 frame 17 22 materialId=1 sectionId=3
member 61 frame 22 27 materialId=1 sectionId=3
member 62 frame 32 37 materialId=1 sectionId=3
member 63 frame 37 42 materialId=1 sectionId=3
member 64 frame 47 52 materialId=1 sectionId=3
member 65 frame 52 57 materialId=1 sectionId=3
member 66 frame 3 18 materialId=1 sectionId=3
member 67 frame 18 33 materialId=1 sectionId=3
member 68 frame 33 48 materialId=1 sectionId=3
member 69 frame 8 23 materialId=1 sectionId=3
member 70 frame 23 38 materialId=1 sectionId=3
member 71 frame 38 53 materialId=1 sectionId=3
member 72 frame 13 28 materialId=1 sectionId=3
member 73 frame 28 43 materialId=1 sectionId=3
member 74 frame 43 58 materialId=1 sectionId=3
member 75 frame 3 8 materialId=1 sectionId=3
member 76 frame 8 13 materialId=1 sectionId=3
member 77 frame 18 23 materialId=1 sectionId=3
member 78 frame 23 28 materialId=1 sectionId=3
member 79 frame 33 38 materialId=1 sectionId=3
member 80 frame 38 43 materialId=1 sectionId=3
member 81 frame 48 53 materialId=1 sectionId=3
member 82 frame 53 58 materialId=1 sectionId=3
member 83 frame 4 19 materialId=1 sectionId=3
member 84 frame 19 34 materialId=1 sectionId=3
member 85 frame 34 49 materialId=1 sectionId=3
member 86 frame 9 24 materialId=1 sectionId=3
member 87 frame 24 39 materialId=1 sectionId=3
member 88 frame 39 54 materialId=1 sectionId=3
member 89 frame 14 29 materialId=1 sectionId=3
member 90 frame 29 44 materialId=1 sectionId=3
member 91 frame 44 59 materialId=1 sectionId=3
member 92 frame 4 9 materialId=1 sectionId=3
member 93 frame 9 14 materialId=1 sectionId=3
member 94 frame 19 24 materialId=1 sectionId=3
member 95 frame 24 29 materialId=1 sectionId=3
member 96 frame 34 39 materialId=1 sectionId=3
member 97 frame 39 44 materialId=1 sectionId=3
member 98 frame 49 54 materialId=1 sectionId=3
member 99 frame 54 59 materialId=1 sectionId=3
member 100 frame 5 20 materialId=1 sectionId=3
member 101 frame 20 35 materialId=1 sectionId=3
member 102 frame 35 50 materialId=1 sectionId=3
member 103 frame 10 25 materialId=1 sectionId=3
member 104 frame 25 40 materialId=1 sectionId=3
member 105 frame 40 55 materialId=1 sectionId=3
member 106 frame 15 30 materialId=1 sectionId=3
member 107 frame 30 45 materialId=1 sectionId=3
member 108 frame 45 60 materialId=1 sectionId=3
member 109 frame 5 10 materialId=1 sectionId=3
member 110 frame 10 15 materialId=1 sectionId=3
member 111 frame 20 25 materialId=1 sectionId=3
member 112 frame 25 30 materialId=1 sectionId=3
member 113 frame 35 40 materialId=1 sectionId=3
member 114 frame 40 45 materialId=1 sectionId=3
member 115 frame 50 55 materialId=1 sectionId=3
member 116 frame 55 60 materialId=1 sectionId=3

grid {"axes":[{"id":"ax-x1","name":"1","axis":"x","at":0},{"id":"ax-x2","name":"2","axis":"x","at":6},{"id":"ax-x3","name":"3","axis":"x","at":12},{"id":"ax-x4","name":"4","axis":"x","at":18},{"id":"ax-y1","name":"A","axis":"y","at":0},{"id":"ax-y2","name":"B","axis":"y","at":6},{"id":"ax-y3","name":"C","axis":"y","at":12}],"levels":[{"id":"lv-0","name":"PB","z":0},{"id":"lv-1","name":"1º piso","z":3.5},{"id":"lv-2","name":"2º piso","z":6.8},{"id":"lv-3","name":"3º piso","z":10.1},{"id":"lv-4","name":"Azotea","z":13.4}]}
support 1 1 fixed3d
support 2 6 fixed3d
support 3 11 fixed3d
support 4 16 fixed3d
support 5 21 fixed3d
support 6 26 fixed3d
support 7 31 fixed3d
support 8 36 fixed3d
support 9 41 fixed3d
support 10 46 fixed3d
support 11 51 fixed3d
support 12 56 fixed3d
group 1 physicalMember "Losa 1A–2B · 1º piso" members={"nodes":[2,17,22,7]} data={"kind":"slab","typology":"solid","levelFrom":"lv-1","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 2 physicalMember "Losa 2A–3B · 1º piso" members={"nodes":[17,32,37,22]} data={"kind":"slab","typology":"solid","levelFrom":"lv-1","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 3 physicalMember "Losa 3A–4B · 1º piso" members={"nodes":[32,47,52,37]} data={"kind":"slab","typology":"solid","levelFrom":"lv-1","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 4 physicalMember "Losa 1B–2C · 1º piso" members={"nodes":[7,22,27,12]} data={"kind":"slab","typology":"solid","levelFrom":"lv-1","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 5 physicalMember "Losa 2B–3C · 1º piso" members={"nodes":[22,37,42,27]} data={"kind":"slab","typology":"solid","levelFrom":"lv-1","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 6 physicalMember "Losa 3B–4C · 1º piso" members={"nodes":[37,52,57,42]} data={"kind":"slab","typology":"solid","levelFrom":"lv-1","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 7 physicalMember "Losa 1A–2B · 2º piso" members={"nodes":[3,18,23,8]} data={"kind":"slab","typology":"solid","levelFrom":"lv-2","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 8 physicalMember "Losa 2A–3B · 2º piso" members={"nodes":[18,33,38,23]} data={"kind":"slab","typology":"solid","levelFrom":"lv-2","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 9 physicalMember "Losa 3A–4B · 2º piso" members={"nodes":[33,48,53,38]} data={"kind":"slab","typology":"solid","levelFrom":"lv-2","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 10 physicalMember "Losa 1B–2C · 2º piso" members={"nodes":[8,23,28,13]} data={"kind":"slab","typology":"solid","levelFrom":"lv-2","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 11 physicalMember "Losa 2B–3C · 2º piso" members={"nodes":[23,38,43,28]} data={"kind":"slab","typology":"solid","levelFrom":"lv-2","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 12 physicalMember "Losa 3B–4C · 2º piso" members={"nodes":[38,53,58,43]} data={"kind":"slab","typology":"solid","levelFrom":"lv-2","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 13 physicalMember "Losa 1A–2B · 3º piso" members={"nodes":[4,19,24,9]} data={"kind":"slab","typology":"solid","levelFrom":"lv-3","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 14 physicalMember "Losa 2A–3B · 3º piso" members={"nodes":[19,34,39,24]} data={"kind":"slab","typology":"solid","levelFrom":"lv-3","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 15 physicalMember "Losa 3A–4B · 3º piso" members={"nodes":[34,49,54,39]} data={"kind":"slab","typology":"solid","levelFrom":"lv-3","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 16 physicalMember "Losa 1B–2C · 3º piso" members={"nodes":[9,24,29,14]} data={"kind":"slab","typology":"solid","levelFrom":"lv-3","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 17 physicalMember "Losa 2B–3C · 3º piso" members={"nodes":[24,39,44,29]} data={"kind":"slab","typology":"solid","levelFrom":"lv-3","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 18 physicalMember "Losa 3B–4C · 3º piso" members={"nodes":[39,54,59,44]} data={"kind":"slab","typology":"solid","levelFrom":"lv-3","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 19 physicalMember "Losa 1A–2B · Azotea" members={"nodes":[5,20,25,10]} data={"kind":"slab","typology":"solid","levelFrom":"lv-4","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 20 physicalMember "Losa 2A–3B · Azotea" members={"nodes":[20,35,40,25]} data={"kind":"slab","typology":"solid","levelFrom":"lv-4","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 21 physicalMember "Losa 3A–4B · Azotea" members={"nodes":[35,50,55,40]} data={"kind":"slab","typology":"solid","levelFrom":"lv-4","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 22 physicalMember "Losa 1B–2C · Azotea" members={"nodes":[10,25,30,15]} data={"kind":"slab","typology":"solid","levelFrom":"lv-4","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 23 physicalMember "Losa 2B–3C · Azotea" members={"nodes":[25,40,45,30]} data={"kind":"slab","typology":"solid","levelFrom":"lv-4","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
group 24 physicalMember "Losa 3B–4C · Azotea" members={"nodes":[40,55,60,45]} data={"kind":"slab","typology":"solid","levelFrom":"lv-4","provenance":"declared","surface":{"loops":[4],"materialId":1,"thickness":0.15,"mesh":{"size":1,"element":"quad","followMembers":true,"pattern":"rect","sizeV":1},"edgeSupports":[]}}
designData {"version":1,"placement":{"reference":"slabTop","edges":true}}
regulations {"version":2,"roles":{"basis":{"role":"basis","adapterId":"cirsoc101-2025-basis","nameKey":"regulations.name.cirsoc101","edition":"2025","maturity":"VALIDATED","jurisdiction":"","adoption":"unstated","settings":{"generateCombinations":true,"dialog":{"comboSet":"ultimate","comboSource":"regulation","bothSenses":true,"patternsInCompanions":false}},"configComplete":true,"state":"applied","appliedAtRevision":0,"refs":[]},"loads":{"role":"loads","adapterId":"cirsoc101-2025-loads","nameKey":"regulations.name.cirsoc101","edition":"2025","maturity":"VALIDATED","jurisdiction":"","adoption":"unstated","settings":{"occupancyKey":"vivienda","dead":[{"labelKey":"loads.dead.contrapiso_cemento","q":1.44},{"labelKey":"loads.dead.piso_baldosa_ceramica","q":0.28},{"labelKey":"loads.dead.cielo_acustico","q":0.05}],"tributaryWidth":3,"applyLiveReduction":true,"reductionElementKind":"interiorBeam","floorsSupported":1,"dialog":{"deadRows":[{"entryKey":"contrapiso_cemento","thickness":0.08,"onBattens":false,"q":0,"isPartition":false},{"entryKey":"piso_baldosa_ceramica","thickness":0,"onBattens":false,"q":0,"isPartition":false},{"entryKey":"cielo_acustico","thickness":0,"onBattens":false,"q":0,"isPartition":false}],"partitionLive":{"on":true,"q":0.75},"gravityMode":"panels","gravitySlab":"twoWay","gravitySpan":"x","gravityLoadEveryPanel":false,"roofCfg":{"enabled":false,"use":"maintenance","dead":null,"weight":null,"occupancyKey":"azotea_privada","slopeDeg":null},"livePatterns":"all","special":{"thermal":{"on":false,"dt":20,"grad":0},"soil":{"on":false,"gradeZ":0,"gamma":17.3,"k":0.5,"surcharge":0,"permanent":true,"sideOn":false,"sideX":0,"sideY":0},"fluid":{"on":false,"levelZ":3,"gamma":10,"insideOn":false,"insideX":0,"insideY":0}}}},"configComplete":true,"state":"applied","appliedAtRevision":0,"refs":[]},"wind":{"role":"wind","adapterId":"cirsoc102-2025","nameKey":"regulations.name.cirsoc102","edition":"2025","maturity":"VALIDATED","jurisdiction":"","adoption":"unstated","settings":{"basicSpeed":45,"exposure":"B","enclosure":"enclosed","siteAltitudeM":0,"kzt":1,"kztSurveyed":false,"roofSlopeDeg":0,"dynamics":{"n1Source":"approximate","system":"concreteMomentFrame","beta":0.02,"rigidG":"default"},"dialog":{"windDirs":["+x","-x","+y","-y"],"windCaseSet":"all","windService":{"enabled":false,"v50":0,"mri":10},"windStructure":{"kind":"building","roof":"pitched","blocked":false,"towerSection":"square","round":false,"solidity":0.2,"diagonal":true,"members":"flat","clearance":2,"chimney":"roundRough","width":0,"diameter":0,"areaX":0,"areaY":0}}},"configComplete":true,"state":"applied","appliedAtRevision":0,"refs":[]},"snow":{"role":"snow","adapterId":"cirsoc104-2005","nameKey":"regulations.name.cirsoc104","edition":"2005","maturity":"IMPLEMENTED_PROVISIONAL","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":false,"state":"applied","appliedAtRevision":0,"refs":[]},"seismic":{"role":"seismic","adapterId":null,"nameKey":"","edition":"","maturity":"UNSUPPORTED","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":false,"state":"unset","appliedAtRevision":null,"refs":[]},"thermal":{"role":"thermal","adapterId":"cirsoc101-2025-thermal","nameKey":"regulations.name.cirsoc101Thermal","edition":"2025","maturity":"VALIDATED","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":true,"state":"applied","appliedAtRevision":0,"refs":[]},"concrete":{"role":"concrete","adapterId":"cirsoc","nameKey":"regulations.name.cirsoc201","edition":"2025","maturity":"VALIDATED","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":true,"state":"applied","appliedAtRevision":0,"refs":[]},"steel":{"role":"steel","adapterId":null,"nameKey":"","edition":"","maturity":"UNSUPPORTED","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":false,"state":"unset","appliedAtRevision":null,"refs":[]},"masonry":{"role":"masonry","adapterId":null,"nameKey":"","edition":"","maturity":"UNSUPPORTED","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":false,"state":"unset","appliedAtRevision":null,"refs":[]},"timber":{"role":"timber","adapterId":null,"nameKey":"","edition":"","maturity":"UNSUPPORTED","jurisdiction":"","adoption":"unstated","settings":{},"configComplete":false,"state":"unset","appliedAtRevision":null,"refs":[]}}}

`;export{e as default};
