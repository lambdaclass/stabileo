const e=`stabileo-model 1
# Validation model 3: a storehouse with two concrete bearing walls, meshed as quadrilateral
# shells, carrying a steel roof of four pitched trusses and five longitudinal channels.
# Z up: the source model is Y up, and (x, y, z) becomes (x, -z, y). SI units.
# Members, shells and nodes keep the source numbering; the wall meshes are the source's own.
# The single angles are given by their principal-axis properties, and beta is the roll angle.
name "Validación 03 · Depósito con muros"
mode pro
axes zUpStrongAxis

# Materials
material 1 name="Acero" e=205000 nu=0.3 rho=76.8195 alpha=0.000012
material 2 name="Hormigón" e=21718.5 nu=0.17 rho=23.5616 alpha=0.00001

# Sections: A, Iy, Iz, J and the shear areas, as declared
section 1 name="L6×6×¾" declared=true a=0.005458053625 iy=4.820331818e-6 iz=1.861771868e-5 j=6.60247077e-7 shearAreas={"basis":"declared","asY":0.00193548,"asZ":0.00193548}
section 2 name="MC10X8.4" declared=true a=0.001587093625 iy=1.327778232e-5 iz=1.356914468e-7 j=1.719035736e-8 shearAreas={"basis":"declared","asY":0.001096772031,"asZ":0.0003612896015}

# Nodes: id x y z
node 1 0 -6 5
node 2 0 -12 5
node 3 0 -17.999999 5
node 4 0 -24 5
node 5 3 -6 5
node 6 3 -12 5
node 7 3 -17.999999 5
node 8 3 -24 5
node 9 6 -6 5
node 10 6 -12 5
node 11 6 -17.999999 5
node 12 6 -24 5
node 13 9 -6 5
node 14 9 -12 5
node 15 9 -17.999999 5
node 16 9 -24 5
node 17 12 -6 5
node 18 12 -12 5
node 19 12 -17.999999 5
node 20 12 -24 5
node 21 3 -6 6
node 22 3 -12 6
node 23 3 -17.999999 6
node 24 3 -24 6
node 25 6 -6 7
node 26 6 -12 7
node 27 6 -17.999999 7
node 28 6 -24 7
node 29 9 -6 6
node 30 9 -12 6
node 31 9 -17.999999 6
node 32 9 -24 6
node 33 0 -6 0
node 34 0 -24 0
node 35 12 -6 0
node 36 12 -24 0
node 37 0 -6 1.666667
node 38 0 -6 0.833333
node 39 0 -7.015125 1.049956
node 40 0 -6.902314 2.065347
node 41 0 -22.374079 2.50504
node 42 0 -23.146953 1.862463
node 43 0 -23.419016 2.425338
node 44 0 -23.097686 2.934653
node 45 0 -17.997981 2.669396
node 46 0 -16.997362 2.688317
node 47 0 -16.99868 1.344158
node 48 0 -17.997648 1.334869
node 49 0 -6 3.333333
node 50 0 -6.852626 3.140263
node 51 0 -7.010595 4.000096
node 52 0 -6 4.166667
node 53 0 -8 0
node 54 0 -9 0
node 55 0 -8.965012 1.269145
node 56 0 -7.942887 1.252982
node 57 0 -14.001409 2.700472
node 58 0 -13.001433 2.662665
node 59 0 -13.000631 1.3467
node 60 0 -14.003719 1.351503
node 61 0 -20.000001 0
node 62 0 -20.01448 1.299434
node 63 0 -18.999289 1.323404
node 64 0 -19.000001 0
node 65 0 -14.99942 2.717119
node 66 0 -14.99971 3.858559
node 67 0 -14.000736 3.87073
node 68 0 -12.000525 3.82267
node 69 0 -13.000631 3.8467
node 70 0 -13 5
node 71 0 -22 0
node 72 0 -23 0
node 73 0 -22.988689 1.001154
node 74 0 -22.057113 1.252982
node 75 0 -24 3.333333
node 76 0 -24 4.166667
node 77 0 -22.985696 3.950885
node 78 0 -10 0
node 79 0 -11 0
node 80 0 -10.99442 1.304757
node 81 0 -9.986399 1.287699
node 82 0 -20.036825 2.570403
node 83 0 -21.122711 2.535928
node 84 0 -21.039635 3.766313
node 85 0 -20.021925 3.786484
node 86 0 -16 5
node 87 0 -15.998683 3.846389
node 88 0 -16.99868 3.844158
node 89 0 -16.999999 5
node 90 0 -8 5
node 91 0 -7.942887 3.747018
node 92 0 -8.960567 3.759301
node 93 0 -9 5
node 94 0 -16 0
node 95 0 -15.998683 1.346389
node 96 0 -14.99971 1.358559
node 97 0 -15 0
node 98 0 -7.625568 2.50357
node 99 0 -6.580449 2.574989
node 100 0 -20.000001 5
node 101 0 -19.000001 5
node 102 0 -19.004931 3.821743
node 103 0 -21.034736 1.276494
node 104 0 -21 0
node 105 0 -10 5
node 106 0 -9.981923 3.779078
node 107 0 -10.99442 3.804757
node 108 0 -11 5
node 109 0 -7 0
node 110 0 -24 1.666667
node 111 0 -24 2.5
node 112 0 -15.997366 2.692778
node 113 0 -16.999999 0
node 114 0 -17.999999 0
node 115 0 -7 5
node 116 0 -9.962247 2.552138
node 117 0 -8.876591 2.525118
node 118 0 -12.000343 2.634586
node 119 0 -12.000525 1.322671
node 120 0 -12 0
node 121 0 -13 0
node 122 0 -14 0
node 123 0 -19.008625 2.619018
node 124 0 -15 5
node 125 0 -14 5
node 126 0 -24 0.833333
node 127 0 -23 5
node 128 0 -22 5
node 129 0 -22.057113 3.747018
node 130 0 -10.98884 2.609514
node 131 0 -21 5
node 132 0 -17.998678 3.841928
node 133 0 -6 2.5
node 134 12 -22 0
node 135 12 -22.057113 1.252982
node 136 12 -22.985696 1.049115
node 137 12 -23 0
node 138 12 -6 1.666667
node 139 12 -6.852636 1.859735
node 140 12 -7.010599 0.999904
node 141 12 -6 0.833333
node 142 12 -22 5
node 143 12 -23 5
node 144 12 -22.988689 3.998846
node 145 12 -22.057113 3.747018
node 146 12 -8 5
node 147 12 -9 5
node 148 12 -8.965096 3.730816
node 149 12 -7.942887 3.747018
node 150 12 -15.998245 2.2567
node 151 12 -15.999122 1.12835
node 152 12 -15.000011 1.133476
node 153 12 -15.000021 2.266952
node 154 12 -17.999999 0
node 155 12 -16.999999 0
node 156 12 -16.998905 1.143304
node 157 12 -17.998686 1.158257
node 158 12 -10 5
node 159 12 -11 5
node 160 12 -11.000109 3.683749
node 161 12 -9.985761 3.7076
node 162 12 -17.998686 3.658257
node 163 12 -16.998905 3.643304
node 164 12 -16.999999 5
node 165 12 -6 3.333333
node 166 12 -6 4.166667
node 167 12 -7.015125 3.950044
node 168 12 -6.902314 2.934653
node 169 12 -17.997373 2.316514
node 170 12 -19.004934 3.678349
node 171 12 -19.009868 2.356698
node 172 12 -12.002929 2.319423
node 173 12 -12.008614 3.65774
node 174 12 -13.001454 3.639663
node 175 12 -13.002909 2.279326
node 176 12 -21 0
node 177 12 -21.039635 1.233687
node 178 12 -8 0
node 179 12 -7.942887 1.252982
node 180 12 -8.960647 1.240665
node 181 12 -9 0
node 182 12 -13.001454 1.139663
node 183 12 -12.002009 1.140725
node 184 12 -14 5
node 185 12 -15 5
node 186 12 -15.000011 3.633476
node 187 12 -14.000901 3.638602
node 188 12 -21.034736 3.723506
node 189 12 -21 5
node 190 12 -22.374079 2.49496
node 191 12 -23.146953 3.137537
node 192 12 -23.419016 2.574662
node 193 12 -23.097686 2.065347
node 194 12 -7.625583 2.496422
node 195 12 -6.580454 2.425011
node 196 12 -10 0
node 197 12 -9.988485 1.213078
node 198 12 -10.98923 1.189918
node 199 12 -11 0
node 200 12 -20.000001 0
node 201 12 -19.000001 0
node 202 12 -19.004934 1.178349
node 203 12 -20.021914 1.213543
node 204 12 -24 1.666667
node 205 12 -24 0.833333
node 206 12 -7 0
node 207 12 -24 4.166667
node 208 12 -24 3.333333
node 209 12 -9.961708 2.438433
node 210 12 -8.876714 2.474826
node 211 12 -16 0
node 212 12 -15 0
node 213 12 -14 0
node 214 12 -14.000901 1.138602
node 215 12 -14.0018 2.277204
node 216 12 -16.997809 2.286607
node 217 12 -10.990797 2.392102
node 218 12 -15.999122 3.62835
node 219 12 -16 5
node 220 12 -7 5
node 221 12 -19.000001 5
node 222 12 -20.000001 5
node 223 12 -20.014483 3.700604
node 224 12 -20.036822 2.429644
node 225 12 -13 5
node 226 12 -21.122711 2.464072
node 227 12 -13 0
node 228 12 -12 0
node 229 12 -24 2.5
node 230 12 -6 2.5

# Members: id type nodeI nodeJ
member 1 frame 25 21 materialId=1 sectionId=1 rollAngle=45
member 2 frame 26 22 materialId=1 sectionId=1 rollAngle=45
member 3 frame 27 23 materialId=1 sectionId=1 rollAngle=45
member 4 frame 28 24 materialId=1 sectionId=1 rollAngle=45
member 5 frame 17 29 materialId=1 sectionId=1 rollAngle=45
member 6 frame 18 30 materialId=1 sectionId=1 rollAngle=45
member 7 frame 19 31 materialId=1 sectionId=1 rollAngle=45
member 8 frame 20 32 materialId=1 sectionId=1 rollAngle=45
member 9 frame 1 5 materialId=1 sectionId=1 rollAngle=225
member 10 frame 2 6 materialId=1 sectionId=1 rollAngle=225
member 11 frame 3 7 materialId=1 sectionId=1 rollAngle=225
member 12 frame 4 8 materialId=1 sectionId=1 rollAngle=225
member 13 frame 9 25 materialId=1 sectionId=1 rollAngle=225
member 14 frame 10 26 materialId=1 sectionId=1 rollAngle=225
member 15 frame 11 27 materialId=1 sectionId=1 rollAngle=225
member 16 frame 12 28 materialId=1 sectionId=1 rollAngle=225
member 17 frame 5 21 materialId=1 sectionId=1 rollAngle=225
member 18 frame 6 22 materialId=1 sectionId=1 rollAngle=225
member 19 frame 7 23 materialId=1 sectionId=1 rollAngle=225
member 20 frame 8 24 materialId=1 sectionId=1 rollAngle=225
member 21 frame 13 29 materialId=1 sectionId=1 rollAngle=225
member 22 frame 14 30 materialId=1 sectionId=1 rollAngle=225
member 23 frame 15 31 materialId=1 sectionId=1 rollAngle=225
member 24 frame 16 32 materialId=1 sectionId=1 rollAngle=225
member 25 frame 21 9 materialId=1 sectionId=1 rollAngle=225
member 26 frame 22 10 materialId=1 sectionId=1 rollAngle=225
member 27 frame 23 11 materialId=1 sectionId=1 rollAngle=225
member 28 frame 24 12 materialId=1 sectionId=1 rollAngle=225
member 29 frame 9 29 materialId=1 sectionId=1 rollAngle=225
member 30 frame 10 30 materialId=1 sectionId=1 rollAngle=225
member 31 frame 11 31 materialId=1 sectionId=1 rollAngle=225
member 32 frame 12 32 materialId=1 sectionId=1 rollAngle=225
member 33 frame 4 127 materialId=1 sectionId=2
member 34 frame 24 23 materialId=1 sectionId=2
member 35 frame 28 27 materialId=1 sectionId=2
member 36 frame 32 31 materialId=1 sectionId=2
member 37 frame 20 143 materialId=1 sectionId=2
member 38 frame 21 1 materialId=1 sectionId=1 rollAngle=45
member 39 frame 22 2 materialId=1 sectionId=1 rollAngle=45
member 40 frame 23 3 materialId=1 sectionId=1 rollAngle=45
member 41 frame 24 4 materialId=1 sectionId=1 rollAngle=45
member 42 frame 29 25 materialId=1 sectionId=1 rollAngle=45
member 43 frame 30 26 materialId=1 sectionId=1 rollAngle=45
member 44 frame 31 27 materialId=1 sectionId=1 rollAngle=45
member 45 frame 32 28 materialId=1 sectionId=1 rollAngle=45
member 46 frame 5 9 materialId=1 sectionId=1 rollAngle=225
member 47 frame 9 13 materialId=1 sectionId=1 rollAngle=225
member 48 frame 13 17 materialId=1 sectionId=1 rollAngle=225
member 49 frame 6 10 materialId=1 sectionId=1 rollAngle=225
member 50 frame 10 14 materialId=1 sectionId=1 rollAngle=225
member 51 frame 14 18 materialId=1 sectionId=1 rollAngle=225
member 52 frame 7 11 materialId=1 sectionId=1 rollAngle=225
member 53 frame 11 15 materialId=1 sectionId=1 rollAngle=225
member 54 frame 15 19 materialId=1 sectionId=1 rollAngle=225
member 55 frame 8 12 materialId=1 sectionId=1 rollAngle=225
member 56 frame 12 16 materialId=1 sectionId=1 rollAngle=225
member 57 frame 16 20 materialId=1 sectionId=1 rollAngle=225
member 58 frame 127 128 materialId=1 sectionId=2
member 59 frame 128 131 materialId=1 sectionId=2
member 60 frame 131 100 materialId=1 sectionId=2
member 61 frame 100 101 materialId=1 sectionId=2
member 62 frame 101 3 materialId=1 sectionId=2
member 63 frame 3 89 materialId=1 sectionId=2
member 64 frame 89 86 materialId=1 sectionId=2
member 65 frame 86 124 materialId=1 sectionId=2
member 66 frame 124 125 materialId=1 sectionId=2
member 67 frame 125 70 materialId=1 sectionId=2
member 68 frame 70 2 materialId=1 sectionId=2
member 69 frame 2 108 materialId=1 sectionId=2
member 70 frame 108 105 materialId=1 sectionId=2
member 71 frame 105 93 materialId=1 sectionId=2
member 72 frame 93 90 materialId=1 sectionId=2
member 73 frame 90 115 materialId=1 sectionId=2
member 74 frame 115 1 materialId=1 sectionId=2
member 75 frame 23 22 materialId=1 sectionId=2
member 76 frame 22 21 materialId=1 sectionId=2
member 77 frame 27 26 materialId=1 sectionId=2
member 78 frame 26 25 materialId=1 sectionId=2
member 79 frame 31 30 materialId=1 sectionId=2
member 80 frame 30 29 materialId=1 sectionId=2
member 81 frame 143 142 materialId=1 sectionId=2
member 82 frame 142 189 materialId=1 sectionId=2
member 83 frame 189 222 materialId=1 sectionId=2
member 84 frame 222 221 materialId=1 sectionId=2
member 85 frame 221 19 materialId=1 sectionId=2
member 86 frame 19 164 materialId=1 sectionId=2
member 87 frame 164 219 materialId=1 sectionId=2
member 88 frame 219 185 materialId=1 sectionId=2
member 89 frame 185 184 materialId=1 sectionId=2
member 90 frame 184 225 materialId=1 sectionId=2
member 91 frame 225 18 materialId=1 sectionId=2
member 92 frame 18 159 materialId=1 sectionId=2
member 93 frame 159 158 materialId=1 sectionId=2
member 94 frame 158 147 materialId=1 sectionId=2
member 95 frame 147 146 materialId=1 sectionId=2
member 96 frame 146 220 materialId=1 sectionId=2
member 97 frame 220 17 materialId=1 sectionId=2

# Shells
quad 98 [38,39,40,37] materialId=2 thickness=0.12
quad 99 [136,137,134,135] materialId=2 thickness=0.12
quad 100 [41,42,43,44] materialId=2 thickness=0.12
quad 101 [47,48,45,46] materialId=2 thickness=0.12
quad 102 [49,50,51,52] materialId=2 thickness=0.12
quad 103 [53,54,55,56] materialId=2 thickness=0.12
quad 104 [59,60,57,58] materialId=2 thickness=0.12
quad 105 [64,61,62,63] materialId=2 thickness=0.12
quad 106 [57,65,66,67] materialId=2 thickness=0.12
quad 107 [68,69,70,2] materialId=2 thickness=0.12
quad 108 [71,72,73,74] materialId=2 thickness=0.12
quad 109 [44,75,76,77] materialId=2 thickness=0.12
quad 110 [78,79,80,81] materialId=2 thickness=0.12
quad 111 [82,83,84,85] materialId=2 thickness=0.12
quad 112 [87,88,89,86] materialId=2 thickness=0.12
quad 113 [91,92,93,90] materialId=2 thickness=0.12
quad 114 [97,94,95,96] materialId=2 thickness=0.12
quad 115 [40,98,50,99] materialId=2 thickness=0.12
quad 116 [102,85,100,101] materialId=2 thickness=0.12
quad 117 [104,71,74,103] materialId=2 thickness=0.12
quad 118 [106,107,108,105] materialId=2 thickness=0.12
quad 119 [33,109,39,38] materialId=2 thickness=0.12
quad 120 [109,53,56,39] materialId=2 thickness=0.12
quad 121 [39,56,98,40] materialId=2 thickness=0.12
quad 122 [42,110,111,43] materialId=2 thickness=0.12
quad 123 [43,111,75,44] materialId=2 thickness=0.12
quad 124 [95,47,46,112] materialId=2 thickness=0.12
quad 125 [94,113,47,95] materialId=2 thickness=0.12
quad 126 [113,114,48,47] materialId=2 thickness=0.12
quad 127 [50,98,91,51] materialId=2 thickness=0.12
quad 128 [51,91,90,115] materialId=2 thickness=0.12
quad 129 [52,51,115,1] materialId=2 thickness=0.12
quad 130 [54,78,81,55] materialId=2 thickness=0.12
quad 131 [55,81,116,117] materialId=2 thickness=0.12
quad 132 [56,55,117,98] materialId=2 thickness=0.12
quad 133 [119,59,58,118] materialId=2 thickness=0.12
quad 134 [120,121,59,119] materialId=2 thickness=0.12
quad 135 [121,122,60,59] materialId=2 thickness=0.12
quad 136 [63,62,82,123] materialId=2 thickness=0.12
quad 137 [48,63,123,45] materialId=2 thickness=0.12
quad 138 [114,64,63,48] materialId=2 thickness=0.12
quad 139 [65,112,87,66] materialId=2 thickness=0.12
quad 140 [66,87,86,124] materialId=2 thickness=0.12
quad 141 [67,66,124,125] materialId=2 thickness=0.12
quad 142 [118,58,69,68] materialId=2 thickness=0.12
quad 143 [58,57,67,69] materialId=2 thickness=0.12
quad 144 [69,67,125,70] materialId=2 thickness=0.12
quad 145 [72,34,126,73] materialId=2 thickness=0.12
quad 146 [73,126,110,42] materialId=2 thickness=0.12
quad 147 [74,73,42,41] materialId=2 thickness=0.12
quad 148 [77,76,4,127] materialId=2 thickness=0.12
quad 149 [129,77,127,128] materialId=2 thickness=0.12
quad 150 [41,44,77,129] materialId=2 thickness=0.12
quad 151 [79,120,119,80] materialId=2 thickness=0.12
quad 152 [80,119,118,130] materialId=2 thickness=0.12
quad 153 [81,80,130,116] materialId=2 thickness=0.12
quad 154 [83,41,129,84] materialId=2 thickness=0.12
quad 155 [84,129,128,131] materialId=2 thickness=0.12
quad 156 [85,84,131,100] materialId=2 thickness=0.12
quad 157 [112,46,88,87] materialId=2 thickness=0.12
quad 158 [46,45,132,88] materialId=2 thickness=0.12
quad 159 [88,132,3,89] materialId=2 thickness=0.12
quad 160 [98,117,92,91] materialId=2 thickness=0.12
quad 161 [117,116,106,92] materialId=2 thickness=0.12
quad 162 [92,106,105,93] materialId=2 thickness=0.12
quad 163 [96,95,112,65] materialId=2 thickness=0.12
quad 164 [60,96,65,57] materialId=2 thickness=0.12
quad 165 [122,97,96,60] materialId=2 thickness=0.12
quad 166 [133,99,50,49] materialId=2 thickness=0.12
quad 167 [37,40,99,133] materialId=2 thickness=0.12
quad 168 [132,102,101,3] materialId=2 thickness=0.12
quad 169 [45,123,102,132] materialId=2 thickness=0.12
quad 170 [123,82,85,102] materialId=2 thickness=0.12
quad 171 [103,74,41,83] materialId=2 thickness=0.12
quad 172 [62,103,83,82] materialId=2 thickness=0.12
quad 173 [61,104,103,62] materialId=2 thickness=0.12
quad 174 [116,130,107,106] materialId=2 thickness=0.12
quad 175 [130,118,68,107] materialId=2 thickness=0.12
quad 176 [107,68,2,108] materialId=2 thickness=0.12
quad 177 [139,140,141,138] materialId=2 thickness=0.12
quad 178 [143,144,145,142] materialId=2 thickness=0.12
quad 179 [147,148,149,146] materialId=2 thickness=0.12
quad 180 [150,151,152,153] materialId=2 thickness=0.12
quad 181 [157,154,155,156] materialId=2 thickness=0.12
quad 182 [159,160,161,158] materialId=2 thickness=0.12
quad 183 [19,162,163,164] materialId=2 thickness=0.12
quad 184 [167,168,165,166] materialId=2 thickness=0.12
quad 185 [170,171,169,162] materialId=2 thickness=0.12
quad 186 [174,175,172,173] materialId=2 thickness=0.12
quad 187 [135,134,176,177] materialId=2 thickness=0.12
quad 188 [180,181,178,179] materialId=2 thickness=0.12
quad 189 [175,182,183,172] materialId=2 thickness=0.12
quad 190 [185,186,187,184] materialId=2 thickness=0.12
quad 191 [142,145,188,189] materialId=2 thickness=0.12
quad 192 [191,192,193,190] materialId=2 thickness=0.12
quad 193 [194,139,195,168] materialId=2 thickness=0.12
quad 194 [198,199,196,197] materialId=2 thickness=0.12
quad 195 [203,200,201,202] materialId=2 thickness=0.12
quad 196 [193,136,135,190] materialId=2 thickness=0.12
quad 197 [204,205,136,193] materialId=2 thickness=0.12
quad 198 [205,36,137,136] materialId=2 thickness=0.12
quad 199 [194,179,140,139] materialId=2 thickness=0.12
quad 200 [179,178,206,140] materialId=2 thickness=0.12
quad 201 [140,206,35,141] materialId=2 thickness=0.12
quad 202 [20,207,144,143] materialId=2 thickness=0.12
quad 203 [207,208,191,144] materialId=2 thickness=0.12
quad 204 [144,191,190,145] materialId=2 thickness=0.12
quad 205 [158,161,148,147] materialId=2 thickness=0.12
quad 206 [161,209,210,148] materialId=2 thickness=0.12
quad 207 [148,210,194,149] materialId=2 thickness=0.12
quad 208 [151,211,212,152] materialId=2 thickness=0.12
quad 209 [152,212,213,214] materialId=2 thickness=0.12
quad 210 [153,152,214,215] materialId=2 thickness=0.12
quad 211 [156,155,211,151] materialId=2 thickness=0.12
quad 212 [216,156,151,150] materialId=2 thickness=0.12
quad 213 [169,157,156,216] materialId=2 thickness=0.12
quad 214 [18,173,160,159] materialId=2 thickness=0.12
quad 215 [173,172,217,160] materialId=2 thickness=0.12
quad 216 [160,217,209,161] materialId=2 thickness=0.12
quad 217 [162,169,216,163] materialId=2 thickness=0.12
quad 218 [163,216,150,218] materialId=2 thickness=0.12
quad 219 [164,163,218,219] materialId=2 thickness=0.12
quad 220 [220,167,166,17] materialId=2 thickness=0.12
quad 221 [146,149,167,220] materialId=2 thickness=0.12
quad 222 [149,194,168,167] materialId=2 thickness=0.12
quad 223 [221,170,162,19] materialId=2 thickness=0.12
quad 224 [222,223,170,221] materialId=2 thickness=0.12
quad 225 [223,224,171,170] materialId=2 thickness=0.12
quad 226 [225,174,173,18] materialId=2 thickness=0.12
quad 227 [184,187,174,225] materialId=2 thickness=0.12
quad 228 [187,215,175,174] materialId=2 thickness=0.12
quad 229 [177,176,200,203] materialId=2 thickness=0.12
quad 230 [226,177,203,224] materialId=2 thickness=0.12
quad 231 [190,135,177,226] materialId=2 thickness=0.12
quad 232 [210,180,179,194] materialId=2 thickness=0.12
quad 233 [209,197,180,210] materialId=2 thickness=0.12
quad 234 [197,196,181,180] materialId=2 thickness=0.12
quad 235 [215,214,182,175] materialId=2 thickness=0.12
quad 236 [214,213,227,182] materialId=2 thickness=0.12
quad 237 [182,227,228,183] materialId=2 thickness=0.12
quad 238 [219,218,186,185] materialId=2 thickness=0.12
quad 239 [218,150,153,186] materialId=2 thickness=0.12
quad 240 [186,153,215,187] materialId=2 thickness=0.12
quad 241 [145,190,226,188] materialId=2 thickness=0.12
quad 242 [188,226,224,223] materialId=2 thickness=0.12
quad 243 [189,188,223,222] materialId=2 thickness=0.12
quad 244 [208,229,192,191] materialId=2 thickness=0.12
quad 245 [229,204,193,192] materialId=2 thickness=0.12
quad 246 [195,139,138,230] materialId=2 thickness=0.12
quad 247 [168,195,230,165] materialId=2 thickness=0.12
quad 248 [217,198,197,209] materialId=2 thickness=0.12
quad 249 [172,183,198,217] materialId=2 thickness=0.12
quad 250 [183,228,199,198] materialId=2 thickness=0.12
quad 251 [202,201,154,157] materialId=2 thickness=0.12
quad 252 [171,202,157,169] materialId=2 thickness=0.12
quad 253 [224,203,202,171] materialId=2 thickness=0.12

# Supports: id node type
support 1 33 pinned3d
support 2 34 pinned3d
support 3 35 pinned3d
support 4 36 pinned3d
support 5 53 pinned3d
support 6 54 pinned3d
support 7 61 pinned3d
support 8 64 pinned3d
support 9 71 pinned3d
support 10 72 pinned3d
support 11 78 pinned3d
support 12 79 pinned3d
support 13 94 pinned3d
support 14 97 pinned3d
support 15 104 pinned3d
support 16 109 pinned3d
support 17 113 pinned3d
support 18 114 pinned3d
support 19 120 pinned3d
support 20 121 pinned3d
support 21 122 pinned3d
support 22 134 pinned3d
support 23 137 pinned3d
support 24 154 pinned3d
support 25 155 pinned3d
support 26 176 pinned3d
support 27 178 pinned3d
support 28 181 pinned3d
support 29 196 pinned3d
support 30 199 pinned3d
support 31 200 pinned3d
support 32 201 pinned3d
support 33 206 pinned3d
support 34 211 pinned3d
support 35 212 pinned3d
support 36 213 pinned3d
support 37 227 pinned3d
support 38 228 pinned3d

# Load cases: id type name
case 1 D "DEAD LOAD"

# Loads: type id fields
load nodal3d 1 nodeId=25 fx=0 fy=0 fz=-20 mx=0 my=0 mz=0 caseId=1
load nodal3d 2 nodeId=26 fx=0 fy=0 fz=-20 mx=0 my=0 mz=0 caseId=1
load nodal3d 3 nodeId=27 fx=0 fy=0 fz=-20 mx=0 my=0 mz=0 caseId=1
load nodal3d 4 nodeId=28 fx=0 fy=0 fz=-20 mx=0 my=0 mz=0 caseId=1

# Project settings
analysis {"selfWeight":[{"caseId":1,"direction":"Z","factor":-1}]}
`;export{e as default};
