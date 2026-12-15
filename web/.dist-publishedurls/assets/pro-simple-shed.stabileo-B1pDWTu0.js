const e=`stabileo-model 1
# Four portal frames at 6 m: steel columns carrying pitched roof trusses of angles,
# channel purlins with sag rods, square-tube eave struts and tension-only crossed bracing in the end bays.
# Wind acts on the walls and the roof.
name "Galpón simple"
mode pro
axes zUpStrongAxis

node 1 0 0 0
node 2 0 0 5
node 3 0 0 6
node 4 16 0 0
node 5 16 0 5
node 6 16 0 6
node 7 2 0 6.4
node 8 2 0 5
node 9 4 0 6.8
node 10 4 0 5
node 11 6 0 7.2
node 12 6 0 5
node 13 8 0 7.6
node 14 8 0 5
node 15 10 0 7.2
node 16 10 0 5
node 17 12 0 6.8
node 18 12 0 5
node 19 14 0 6.4
node 20 14 0 5
node 21 0 6 0
node 22 0 6 5
node 23 0 6 6
node 24 16 6 0
node 25 16 6 5
node 26 16 6 6
node 27 2 6 6.4
node 28 2 6 5
node 29 4 6 6.8
node 30 4 6 5
node 31 6 6 7.2
node 32 6 6 5
node 33 8 6 7.6
node 34 8 6 5
node 35 10 6 7.2
node 36 10 6 5
node 37 12 6 6.8
node 38 12 6 5
node 39 14 6 6.4
node 40 14 6 5
node 41 0 12 0
node 42 0 12 5
node 43 0 12 6
node 44 16 12 0
node 45 16 12 5
node 46 16 12 6
node 47 2 12 6.4
node 48 2 12 5
node 49 4 12 6.8
node 50 4 12 5
node 51 6 12 7.2
node 52 6 12 5
node 53 8 12 7.6
node 54 8 12 5
node 55 10 12 7.2
node 56 10 12 5
node 57 12 12 6.8
node 58 12 12 5
node 59 14 12 6.4
node 60 14 12 5
node 61 0 18 0
node 62 0 18 5
node 63 0 18 6
node 64 16 18 0
node 65 16 18 5
node 66 16 18 6
node 67 2 18 6.4
node 68 2 18 5
node 69 4 18 6.8
node 70 4 18 5
node 71 6 18 7.2
node 72 6 18 5
node 73 8 18 7.6
node 74 8 18 5
node 75 10 18 7.2
node 76 10 18 5
node 77 12 18 6.8
node 78 12 18 5
node 79 14 18 6.4
node 80 14 18 5

material 1 name="Acero F-24" e=200000 nu=0.3 rho=77 alpha=0.000012 fy=240 fu=370 gradeId="iram-f24"
section 1 name="IPE 300" profileFamily="IPE" shape="I" a=0.00538 iy=0.00008356 iz=0.00000604 b=0.15 h=0.3 tw=0.0071 tf=0.0107
section 2 name="L 76.2x76.2x9.5" profileFamily="L" shape="L" a=0.001364 iy=7.19991e-7 iz=7.19991e-7 b=0.0762 h=0.0762 t=0.0095
section 3 name="L 50.8x50.8x7.9" profileFamily="L" shape="L" a=0.000749 iy=1.70472e-7 iz=1.70472e-7 b=0.0508 h=0.0508 t=0.0079
section 4 name="UPN 120" profileFamily="UPN" shape="U" a=0.0017 iy=0.00000364 iz=4.32e-7 b=0.055 h=0.12 tw=0.007 tf=0.009
section 5 name="HF SHS 100x100x5" profileFamily="HFSHS" shape="RHS" a=0.00187 iy=0.00000279 iz=0.00000279 j=0.00000439 b=0.1 h=0.1 t=0.005
member 1 frame 1 2 materialId=1 sectionId=1
member 2 frame 2 3 materialId=1 sectionId=1
member 3 frame 4 5 materialId=1 sectionId=1
member 4 frame 5 6 materialId=1 sectionId=1
member 5 frame 3 7 materialId=1 sectionId=2 rollAngle=90
member 6 frame 2 8 materialId=1 sectionId=2 rollAngle=90
member 7 truss 8 7 materialId=1 sectionId=3
member 8 truss 2 7 materialId=1 sectionId=3
member 9 frame 7 9 materialId=1 sectionId=2 rollAngle=90
member 10 frame 8 10 materialId=1 sectionId=2 rollAngle=90
member 11 truss 10 9 materialId=1 sectionId=3
member 12 truss 8 9 materialId=1 sectionId=3
member 13 frame 9 11 materialId=1 sectionId=2 rollAngle=90
member 14 frame 10 12 materialId=1 sectionId=2 rollAngle=90
member 15 truss 12 11 materialId=1 sectionId=3
member 16 truss 10 11 materialId=1 sectionId=3
member 17 frame 11 13 materialId=1 sectionId=2 rollAngle=90
member 18 frame 12 14 materialId=1 sectionId=2 rollAngle=90
member 19 truss 14 13 materialId=1 sectionId=3
member 20 truss 12 13 materialId=1 sectionId=3
member 21 frame 13 15 materialId=1 sectionId=2 rollAngle=90
member 22 frame 14 16 materialId=1 sectionId=2 rollAngle=90
member 23 truss 16 15 materialId=1 sectionId=3
member 24 truss 16 13 materialId=1 sectionId=3
member 25 frame 15 17 materialId=1 sectionId=2 rollAngle=90
member 26 frame 16 18 materialId=1 sectionId=2 rollAngle=90
member 27 truss 18 17 materialId=1 sectionId=3
member 28 truss 18 15 materialId=1 sectionId=3
member 29 frame 17 19 materialId=1 sectionId=2 rollAngle=90
member 30 frame 18 20 materialId=1 sectionId=2 rollAngle=90
member 31 truss 20 19 materialId=1 sectionId=3
member 32 truss 20 17 materialId=1 sectionId=3
member 33 frame 19 6 materialId=1 sectionId=2 rollAngle=90
member 34 frame 20 5 materialId=1 sectionId=2 rollAngle=90
member 35 truss 5 19 materialId=1 sectionId=3
member 36 frame 21 22 materialId=1 sectionId=1
member 37 frame 22 23 materialId=1 sectionId=1
member 38 frame 24 25 materialId=1 sectionId=1
member 39 frame 25 26 materialId=1 sectionId=1
member 40 frame 23 27 materialId=1 sectionId=2 rollAngle=90
member 41 frame 22 28 materialId=1 sectionId=2 rollAngle=90
member 42 truss 28 27 materialId=1 sectionId=3
member 43 truss 22 27 materialId=1 sectionId=3
member 44 frame 27 29 materialId=1 sectionId=2 rollAngle=90
member 45 frame 28 30 materialId=1 sectionId=2 rollAngle=90
member 46 truss 30 29 materialId=1 sectionId=3
member 47 truss 28 29 materialId=1 sectionId=3
member 48 frame 29 31 materialId=1 sectionId=2 rollAngle=90
member 49 frame 30 32 materialId=1 sectionId=2 rollAngle=90
member 50 truss 32 31 materialId=1 sectionId=3
member 51 truss 30 31 materialId=1 sectionId=3
member 52 frame 31 33 materialId=1 sectionId=2 rollAngle=90
member 53 frame 32 34 materialId=1 sectionId=2 rollAngle=90
member 54 truss 34 33 materialId=1 sectionId=3
member 55 truss 32 33 materialId=1 sectionId=3
member 56 frame 33 35 materialId=1 sectionId=2 rollAngle=90
member 57 frame 34 36 materialId=1 sectionId=2 rollAngle=90
member 58 truss 36 35 materialId=1 sectionId=3
member 59 truss 36 33 materialId=1 sectionId=3
member 60 frame 35 37 materialId=1 sectionId=2 rollAngle=90
member 61 frame 36 38 materialId=1 sectionId=2 rollAngle=90
member 62 truss 38 37 materialId=1 sectionId=3
member 63 truss 38 35 materialId=1 sectionId=3
member 64 frame 37 39 materialId=1 sectionId=2 rollAngle=90
member 65 frame 38 40 materialId=1 sectionId=2 rollAngle=90
member 66 truss 40 39 materialId=1 sectionId=3
member 67 truss 40 37 materialId=1 sectionId=3
member 68 frame 39 26 materialId=1 sectionId=2 rollAngle=90
member 69 frame 40 25 materialId=1 sectionId=2 rollAngle=90
member 70 truss 25 39 materialId=1 sectionId=3
member 71 frame 41 42 materialId=1 sectionId=1
member 72 frame 42 43 materialId=1 sectionId=1
member 73 frame 44 45 materialId=1 sectionId=1
member 74 frame 45 46 materialId=1 sectionId=1
member 75 frame 43 47 materialId=1 sectionId=2 rollAngle=90
member 76 frame 42 48 materialId=1 sectionId=2 rollAngle=90
member 77 truss 48 47 materialId=1 sectionId=3
member 78 truss 42 47 materialId=1 sectionId=3
member 79 frame 47 49 materialId=1 sectionId=2 rollAngle=90
member 80 frame 48 50 materialId=1 sectionId=2 rollAngle=90
member 81 truss 50 49 materialId=1 sectionId=3
member 82 truss 48 49 materialId=1 sectionId=3
member 83 frame 49 51 materialId=1 sectionId=2 rollAngle=90
member 84 frame 50 52 materialId=1 sectionId=2 rollAngle=90
member 85 truss 52 51 materialId=1 sectionId=3
member 86 truss 50 51 materialId=1 sectionId=3
member 87 frame 51 53 materialId=1 sectionId=2 rollAngle=90
member 88 frame 52 54 materialId=1 sectionId=2 rollAngle=90
member 89 truss 54 53 materialId=1 sectionId=3
member 90 truss 52 53 materialId=1 sectionId=3
member 91 frame 53 55 materialId=1 sectionId=2 rollAngle=90
member 92 frame 54 56 materialId=1 sectionId=2 rollAngle=90
member 93 truss 56 55 materialId=1 sectionId=3
member 94 truss 56 53 materialId=1 sectionId=3
member 95 frame 55 57 materialId=1 sectionId=2 rollAngle=90
member 96 frame 56 58 materialId=1 sectionId=2 rollAngle=90
member 97 truss 58 57 materialId=1 sectionId=3
member 98 truss 58 55 materialId=1 sectionId=3
member 99 frame 57 59 materialId=1 sectionId=2 rollAngle=90
member 100 frame 58 60 materialId=1 sectionId=2 rollAngle=90
member 101 truss 60 59 materialId=1 sectionId=3
member 102 truss 60 57 materialId=1 sectionId=3
member 103 frame 59 46 materialId=1 sectionId=2 rollAngle=90
member 104 frame 60 45 materialId=1 sectionId=2 rollAngle=90
member 105 truss 45 59 materialId=1 sectionId=3
member 106 frame 61 62 materialId=1 sectionId=1
member 107 frame 62 63 materialId=1 sectionId=1
member 108 frame 64 65 materialId=1 sectionId=1
member 109 frame 65 66 materialId=1 sectionId=1
member 110 frame 63 67 materialId=1 sectionId=2 rollAngle=90
member 111 frame 62 68 materialId=1 sectionId=2 rollAngle=90
member 112 truss 68 67 materialId=1 sectionId=3
member 113 truss 62 67 materialId=1 sectionId=3
member 114 frame 67 69 materialId=1 sectionId=2 rollAngle=90
member 115 frame 68 70 materialId=1 sectionId=2 rollAngle=90
member 116 truss 70 69 materialId=1 sectionId=3
member 117 truss 68 69 materialId=1 sectionId=3
member 118 frame 69 71 materialId=1 sectionId=2 rollAngle=90
member 119 frame 70 72 materialId=1 sectionId=2 rollAngle=90
member 120 truss 72 71 materialId=1 sectionId=3
member 121 truss 70 71 materialId=1 sectionId=3
member 122 frame 71 73 materialId=1 sectionId=2 rollAngle=90
member 123 frame 72 74 materialId=1 sectionId=2 rollAngle=90
member 124 truss 74 73 materialId=1 sectionId=3
member 125 truss 72 73 materialId=1 sectionId=3
member 126 frame 73 75 materialId=1 sectionId=2 rollAngle=90
member 127 frame 74 76 materialId=1 sectionId=2 rollAngle=90
member 128 truss 76 75 materialId=1 sectionId=3
member 129 truss 76 73 materialId=1 sectionId=3
member 130 frame 75 77 materialId=1 sectionId=2 rollAngle=90
member 131 frame 76 78 materialId=1 sectionId=2 rollAngle=90
member 132 truss 78 77 materialId=1 sectionId=3
member 133 truss 78 75 materialId=1 sectionId=3
member 134 frame 77 79 materialId=1 sectionId=2 rollAngle=90
member 135 frame 78 80 materialId=1 sectionId=2 rollAngle=90
member 136 truss 80 79 materialId=1 sectionId=3
member 137 truss 80 77 materialId=1 sectionId=3
member 138 frame 79 66 materialId=1 sectionId=2 rollAngle=90
member 139 frame 80 65 materialId=1 sectionId=2 rollAngle=90
member 140 truss 65 79 materialId=1 sectionId=3
member 141 frame 3 23 materialId=1 sectionId=4 bracing={"Ly":3}
member 142 frame 23 43 materialId=1 sectionId=4 bracing={"Ly":3}
member 143 frame 43 63 materialId=1 sectionId=4 bracing={"Ly":3}
member 144 frame 7 27 materialId=1 sectionId=4 bracing={"Ly":3}
member 145 frame 27 47 materialId=1 sectionId=4 bracing={"Ly":3}
member 146 frame 47 67 materialId=1 sectionId=4 bracing={"Ly":3}
member 147 frame 9 29 materialId=1 sectionId=4 bracing={"Ly":3}
member 148 frame 29 49 materialId=1 sectionId=4 bracing={"Ly":3}
member 149 frame 49 69 materialId=1 sectionId=4 bracing={"Ly":3}
member 150 frame 11 31 materialId=1 sectionId=4 bracing={"Ly":3}
member 151 frame 31 51 materialId=1 sectionId=4 bracing={"Ly":3}
member 152 frame 51 71 materialId=1 sectionId=4 bracing={"Ly":3}
member 153 frame 13 33 materialId=1 sectionId=4 bracing={"Ly":3}
member 154 frame 33 53 materialId=1 sectionId=4 bracing={"Ly":3}
member 155 frame 53 73 materialId=1 sectionId=4 bracing={"Ly":3}
member 156 frame 15 35 materialId=1 sectionId=4 bracing={"Ly":3}
member 157 frame 35 55 materialId=1 sectionId=4 bracing={"Ly":3}
member 158 frame 55 75 materialId=1 sectionId=4 bracing={"Ly":3}
member 159 frame 17 37 materialId=1 sectionId=4 bracing={"Ly":3}
member 160 frame 37 57 materialId=1 sectionId=4 bracing={"Ly":3}
member 161 frame 57 77 materialId=1 sectionId=4 bracing={"Ly":3}
member 162 frame 19 39 materialId=1 sectionId=4 bracing={"Ly":3}
member 163 frame 39 59 materialId=1 sectionId=4 bracing={"Ly":3}
member 164 frame 59 79 materialId=1 sectionId=4 bracing={"Ly":3}
member 165 frame 6 26 materialId=1 sectionId=4 bracing={"Ly":3}
member 166 frame 26 46 materialId=1 sectionId=4 bracing={"Ly":3}
member 167 frame 46 66 materialId=1 sectionId=4 bracing={"Ly":3}
member 168 truss 3 29 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 169 truss 9 23 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 170 truss 9 33 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 171 truss 13 29 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 172 truss 13 37 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 173 truss 17 33 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 174 truss 17 26 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 175 truss 6 37 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 176 truss 1 22 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 177 truss 21 2 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 178 truss 4 25 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 179 truss 24 5 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 180 truss 43 69 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 181 truss 49 63 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 182 truss 49 73 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 183 truss 53 69 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 184 truss 53 77 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 185 truss 57 73 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 186 truss 57 66 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 187 truss 46 77 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 188 truss 41 62 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 189 truss 61 42 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 190 truss 44 65 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 191 truss 64 45 materialId=1 sectionId=3 behaviour="tensionOnly" kStrong=0.5 kWeak=0.5
member 192 frame 2 22 materialId=1 sectionId=5
member 193 frame 22 42 materialId=1 sectionId=5
member 194 frame 42 62 materialId=1 sectionId=5
member 195 frame 5 25 materialId=1 sectionId=5
member 196 frame 25 45 materialId=1 sectionId=5
member 197 frame 45 65 materialId=1 sectionId=5

case 1 D "Cargas permanentes"
case 2 Lr "Sobrecarga de cubierta"
case 3 W "Viento X"
support 1 1 pinned3d
support 2 4 pinned3d
support 3 21 pinned3d
support 4 24 pinned3d
support 5 41 pinned3d
support 6 44 pinned3d
support 7 61 pinned3d
support 8 64 pinned3d
analysis {"selfWeight":[{"caseId":1,"direction":"Z","factor":-1}]}

load distributed3d 1 elementId=1 qXI=2.1 qXJ=2.1 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 2 elementId=3 qXI=1.05 qXJ=1.05 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 3 elementId=36 qXI=4.2 qXJ=4.2 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 4 elementId=38 qXI=2.1 qXJ=2.1 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 5 elementId=71 qXI=4.2 qXJ=4.2 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 6 elementId=73 qXI=2.1 qXJ=2.1 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 7 elementId=106 qXI=2.1 qXJ=2.1 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 8 elementId=108 qXI=1.05 qXJ=1.05 qYI=0 qYJ=0 qZI=0 qZJ=0 frame="global" caseId=3
load distributed3d 9 elementId=141 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.1529705854 qZJ=-0.1529705854 frame="global" caseId=1
load distributed3d 10 elementId=141 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3 qZJ=-0.3 frame="global" caseId=2
load distributed3d 11 elementId=141 qXI=-0.1 qXJ=-0.1 qYI=0 qYJ=0 qZI=0.5 qZJ=0.5 frame="global" caseId=3
load distributed3d 12 elementId=142 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.1529705854 qZJ=-0.1529705854 frame="global" caseId=1
load distributed3d 13 elementId=142 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3 qZJ=-0.3 frame="global" caseId=2
load distributed3d 14 elementId=142 qXI=-0.1 qXJ=-0.1 qYI=0 qYJ=0 qZI=0.5 qZJ=0.5 frame="global" caseId=3
load distributed3d 15 elementId=143 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.1529705854 qZJ=-0.1529705854 frame="global" caseId=1
load distributed3d 16 elementId=143 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3 qZJ=-0.3 frame="global" caseId=2
load distributed3d 17 elementId=143 qXI=-0.1 qXJ=-0.1 qYI=0 qYJ=0 qZI=0.5 qZJ=0.5 frame="global" caseId=3
load distributed3d 18 elementId=144 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 19 elementId=144 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 20 elementId=144 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 21 elementId=145 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 22 elementId=145 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 23 elementId=145 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 24 elementId=146 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 25 elementId=146 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 26 elementId=146 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 27 elementId=147 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 28 elementId=147 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 29 elementId=147 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 30 elementId=148 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 31 elementId=148 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 32 elementId=148 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 33 elementId=149 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 34 elementId=149 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 35 elementId=149 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 36 elementId=150 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 37 elementId=150 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 38 elementId=150 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 39 elementId=151 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 40 elementId=151 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 41 elementId=151 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 42 elementId=152 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 43 elementId=152 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 44 elementId=152 qXI=-0.2 qXJ=-0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 45 elementId=153 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 46 elementId=153 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 47 elementId=153 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 48 elementId=154 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 49 elementId=154 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 50 elementId=154 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 51 elementId=155 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 52 elementId=155 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 53 elementId=155 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 54 elementId=156 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 55 elementId=156 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 56 elementId=156 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 57 elementId=157 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 58 elementId=157 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 59 elementId=157 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 60 elementId=158 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 61 elementId=158 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 62 elementId=158 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 63 elementId=159 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 64 elementId=159 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 65 elementId=159 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 66 elementId=160 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 67 elementId=160 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 68 elementId=160 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 69 elementId=161 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 70 elementId=161 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 71 elementId=161 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 72 elementId=162 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 73 elementId=162 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 74 elementId=162 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 75 elementId=163 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 76 elementId=163 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 77 elementId=163 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 78 elementId=164 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3059411708 qZJ=-0.3059411708 frame="global" caseId=1
load distributed3d 79 elementId=164 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.6 qZJ=-0.6 frame="global" caseId=2
load distributed3d 80 elementId=164 qXI=0.2 qXJ=0.2 qYI=0 qYJ=0 qZI=1 qZJ=1 frame="global" caseId=3
load distributed3d 81 elementId=165 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.1529705854 qZJ=-0.1529705854 frame="global" caseId=1
load distributed3d 82 elementId=165 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3 qZJ=-0.3 frame="global" caseId=2
load distributed3d 83 elementId=165 qXI=0.1 qXJ=0.1 qYI=0 qYJ=0 qZI=0.5 qZJ=0.5 frame="global" caseId=3
load distributed3d 84 elementId=166 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.1529705854 qZJ=-0.1529705854 frame="global" caseId=1
load distributed3d 85 elementId=166 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3 qZJ=-0.3 frame="global" caseId=2
load distributed3d 86 elementId=166 qXI=0.1 qXJ=0.1 qYI=0 qYJ=0 qZI=0.5 qZJ=0.5 frame="global" caseId=3
load distributed3d 87 elementId=167 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.1529705854 qZJ=-0.1529705854 frame="global" caseId=1
load distributed3d 88 elementId=167 qXI=0 qXJ=0 qYI=0 qYJ=0 qZI=-0.3 qZJ=-0.3 frame="global" caseId=2
load distributed3d 89 elementId=167 qXI=0.1 qXJ=0.1 qYI=0 qYJ=0 qZI=0.5 qZJ=0.5 frame="global" caseId=3
`;export{e as default};
