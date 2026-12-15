const e=`stabileo-model 1
# Validation model 5: a triangular lattice tower, 57.6 m, held by eighteen guys to three anchors.
# Z up: the source model is Y up, and (x, y, z) becomes (x, -z, y). SI units.
# The guys work in tension only, and the combinations are sums of the cases, each solved with
# its own active set, as in the source. Self-weight is on the tower members only, not the guys.
# The wind is a uniform global load per metre of every member, guys included.
name "Validación 05 · Torre arriostrada"
mode pro
axes zUpStrongAxis

# Materials
material 1 name="Acero" e=205000 nu=0.3 rho=76.8195 alpha=0.000012

# Sections: A, Iy, Iz, J and the shear areas, as declared
section 1 name="Tubo 3½" declared=true Sch 40" a=0.001335481157 iy=1.186259523e-6 iz=1.186259523e-6 j=2.372519047e-6 shearAreas={"basis":"declared","asY":0.0007157416026,"asZ":0.0007157416026}
section 2 name="Tubo 2" declared=true Sch 40" a=0.0006580631877 iy=2.609770931e-7 iz=2.609770931e-7 j=5.219541863e-7 shearAreas={"basis":"declared","asY":0.0003541488256,"asZ":0.0003541488256}
section 3 name="Tubo 1½" declared=true Sch 40" a=0.0004832248483 iy=1.21955813e-7 iz=1.21955813e-7 j=2.439116259e-7 shearAreas={"basis":"declared","asY":0.000264247685,"asZ":0.000264247685}
section 4 name="Barra Ø25,4" declared=true a=0.0005067074932 iy=2.043171289e-8 iz=2.043171289e-8 j=4.086342579e-8 shearAreas={"basis":"declared","asY":0.0004509696478,"asZ":0.0004509696478}

# Nodes: id x y z
node 1 -1.2 -0.6928 0
node 2 1.2 -0.6928 0
node 3 0 1.3857 0
node 4 -1.2 -0.6928 37.199999
node 5 1.2 -0.6928 37.199999
node 6 0 1.3857 37.199999
node 7 0 1.3857 1.2
node 8 0 1.3857 2.4
node 9 0 1.3857 3.6
node 10 0 1.3857 4.8
node 11 0 1.3857 6
node 12 0 1.3857 7.2
node 13 0 1.3857 8.4
node 14 0 1.3857 9.6
node 15 0 1.3857 10.8
node 16 0 1.3857 12
node 17 0 1.3857 13.200001
node 18 0 1.3857 14.399999
node 19 0 1.3857 15.6
node 20 0 1.3857 16.8
node 21 0 1.3857 17.999999
node 22 0 1.3857 19.2
node 23 0 1.3857 20.4
node 24 0 1.3857 21.600001
node 25 0 1.3857 22.8
node 26 0 1.3857 24
node 27 0 1.3857 25.200001
node 28 0 1.3857 26.400001
node 29 0 1.3857 27.600002
node 30 0 1.3857 28.799999
node 31 0 1.3857 29.999999
node 32 0 1.3857 31.2
node 33 0 1.3857 32.4
node 34 0 1.3857 33.600001
node 35 0 1.3857 34.800001
node 36 0 1.3857 35.999999
node 37 -1.2 -0.6928 1.2
node 38 -1.2 -0.6928 2.4
node 39 -1.2 -0.6928 3.6
node 40 -1.2 -0.6928 4.8
node 41 -1.2 -0.6928 6
node 42 -1.2 -0.6928 7.2
node 43 -1.2 -0.6928 8.4
node 44 -1.2 -0.6928 9.6
node 45 -1.2 -0.6928 10.8
node 46 -1.2 -0.6928 12
node 47 -1.2 -0.6928 13.200001
node 48 -1.2 -0.6928 14.399999
node 49 -1.2 -0.6928 15.6
node 50 -1.2 -0.6928 16.8
node 51 -1.2 -0.6928 17.999999
node 52 -1.2 -0.6928 19.2
node 53 -1.2 -0.6928 20.4
node 54 -1.2 -0.6928 21.600001
node 55 -1.2 -0.6928 22.8
node 56 -1.2 -0.6928 24
node 57 -1.2 -0.6928 25.200001
node 58 -1.2 -0.6928 26.400001
node 59 -1.2 -0.6928 27.600002
node 60 -1.2 -0.6928 28.799999
node 61 -1.2 -0.6928 29.999999
node 62 -1.2 -0.6928 31.2
node 63 -1.2 -0.6928 32.4
node 64 -1.2 -0.6928 33.600001
node 65 -1.2 -0.6928 34.800001
node 66 -1.2 -0.6928 35.999999
node 67 1.2 -0.6928 1.2
node 68 1.2 -0.6928 2.4
node 69 1.2 -0.6928 3.6
node 70 1.2 -0.6928 4.8
node 71 1.2 -0.6928 6
node 72 1.2 -0.6928 7.2
node 73 1.2 -0.6928 8.4
node 74 1.2 -0.6928 9.6
node 75 1.2 -0.6928 10.8
node 76 1.2 -0.6928 12
node 77 1.2 -0.6928 13.200001
node 78 1.2 -0.6928 14.399999
node 79 1.2 -0.6928 15.6
node 80 1.2 -0.6928 16.8
node 81 1.2 -0.6928 17.999999
node 82 1.2 -0.6928 19.2
node 83 1.2 -0.6928 20.4
node 84 1.2 -0.6928 21.600001
node 85 1.2 -0.6928 22.8
node 86 1.2 -0.6928 24
node 87 1.2 -0.6928 25.200001
node 88 1.2 -0.6928 26.400001
node 89 1.2 -0.6928 27.600002
node 90 1.2 -0.6928 28.799999
node 91 1.2 -0.6928 29.999999
node 92 1.2 -0.6928 31.2
node 93 1.2 -0.6928 32.4
node 94 1.2 -0.6928 33.600001
node 95 1.2 -0.6928 34.800001
node 96 1.2 -0.6928 35.999999
node 97 -1.2 -0.6928 50.400001
node 98 1.2 -0.6928 50.400001
node 99 0 1.3857 50.400001
node 100 -1.2 -0.6928 57.599998
node 101 1.2 -0.6928 57.599998
node 102 0 1.3857 57.599998
node 103 -1.2 -0.6928 38.4
node 104 -1.2 -0.6928 39.6
node 105 -1.2 -0.6928 40.800001
node 106 -1.2 -0.6928 42.000001
node 107 -1.2 -0.6928 43.200001
node 108 -1.2 -0.6928 44.399999
node 109 -1.2 -0.6928 45.599999
node 110 -1.2 -0.6928 46.8
node 111 -1.2 -0.6928 48
node 112 -1.2 -0.6928 49.200001
node 113 0 1.3857 38.4
node 114 0 1.3857 39.6
node 115 0 1.3857 40.800001
node 116 0 1.3857 42.000001
node 117 0 1.3857 43.200001
node 118 0 1.3857 44.399999
node 119 0 1.3857 45.599999
node 120 0 1.3857 46.8
node 121 0 1.3857 48
node 122 0 1.3857 49.200001
node 123 1.2 -0.6928 38.4
node 124 1.2 -0.6928 39.6
node 125 1.2 -0.6928 40.800001
node 126 1.2 -0.6928 42.000001
node 127 1.2 -0.6928 43.200001
node 128 1.2 -0.6928 44.399999
node 129 1.2 -0.6928 45.599999
node 130 1.2 -0.6928 46.8
node 131 1.2 -0.6928 48
node 132 1.2 -0.6928 49.200001
node 133 1.2 -0.6928 51.599999
node 134 1.2 -0.6928 52.800002
node 135 1.2 -0.6928 54
node 136 1.2 -0.6928 55.200003
node 137 1.2 -0.6928 56.4
node 138 0 1.3857 51.599999
node 139 0 1.3857 52.800002
node 140 0 1.3857 54
node 141 0 1.3857 55.200003
node 142 0 1.3857 56.4
node 143 -1.2 -0.6928 51.599999
node 144 -1.2 -0.6928 52.800002
node 145 -1.2 -0.6928 54
node 146 -1.2 -0.6928 55.200003
node 147 -1.2 -0.6928 56.4
node 148 0 15.79 0
node 149 -13.674 -7.895 0
node 150 13.674 -7.895 0

# Members: id type nodeI nodeJ
member 1 frame 3 7 materialId=1 sectionId=1
member 2 frame 2 67 materialId=1 sectionId=1
member 3 frame 7 8 materialId=1 sectionId=1
member 4 frame 8 9 materialId=1 sectionId=1
member 5 frame 9 10 materialId=1 sectionId=1
member 6 frame 10 11 materialId=1 sectionId=1
member 7 frame 11 12 materialId=1 sectionId=1
member 8 frame 12 13 materialId=1 sectionId=1
member 9 frame 13 14 materialId=1 sectionId=1
member 10 frame 14 15 materialId=1 sectionId=1
member 11 frame 15 16 materialId=1 sectionId=1
member 12 frame 16 17 materialId=1 sectionId=1
member 13 frame 17 18 materialId=1 sectionId=1
member 14 frame 18 19 materialId=1 sectionId=1
member 15 frame 19 20 materialId=1 sectionId=1
member 16 frame 20 21 materialId=1 sectionId=1
member 17 frame 21 22 materialId=1 sectionId=1
member 18 frame 22 23 materialId=1 sectionId=1
member 19 frame 23 24 materialId=1 sectionId=1
member 20 frame 24 25 materialId=1 sectionId=1
member 21 frame 25 26 materialId=1 sectionId=1
member 22 frame 26 27 materialId=1 sectionId=1
member 23 frame 27 28 materialId=1 sectionId=1
member 24 frame 28 29 materialId=1 sectionId=1
member 25 frame 29 30 materialId=1 sectionId=1
member 26 frame 30 31 materialId=1 sectionId=1
member 27 frame 31 32 materialId=1 sectionId=1
member 28 frame 32 33 materialId=1 sectionId=1
member 29 frame 33 34 materialId=1 sectionId=1
member 30 frame 34 35 materialId=1 sectionId=1
member 31 frame 35 36 materialId=1 sectionId=1
member 32 frame 36 6 materialId=1 sectionId=1
member 33 frame 67 68 materialId=1 sectionId=1
member 34 frame 68 69 materialId=1 sectionId=1
member 35 frame 69 70 materialId=1 sectionId=1
member 36 frame 70 71 materialId=1 sectionId=1
member 37 frame 71 72 materialId=1 sectionId=1
member 38 frame 72 73 materialId=1 sectionId=1
member 39 frame 73 74 materialId=1 sectionId=1
member 40 frame 74 75 materialId=1 sectionId=1
member 41 frame 75 76 materialId=1 sectionId=1
member 42 frame 76 77 materialId=1 sectionId=1
member 43 frame 77 78 materialId=1 sectionId=1
member 44 frame 78 79 materialId=1 sectionId=1
member 45 frame 79 80 materialId=1 sectionId=1
member 46 frame 80 81 materialId=1 sectionId=1
member 47 frame 81 82 materialId=1 sectionId=1
member 48 frame 82 83 materialId=1 sectionId=1
member 49 frame 83 84 materialId=1 sectionId=1
member 50 frame 84 85 materialId=1 sectionId=1
member 51 frame 85 86 materialId=1 sectionId=1
member 52 frame 86 87 materialId=1 sectionId=1
member 53 frame 87 88 materialId=1 sectionId=1
member 54 frame 88 89 materialId=1 sectionId=1
member 55 frame 89 90 materialId=1 sectionId=1
member 56 frame 90 91 materialId=1 sectionId=1
member 57 frame 91 92 materialId=1 sectionId=1
member 58 frame 92 93 materialId=1 sectionId=1
member 59 frame 93 94 materialId=1 sectionId=1
member 60 frame 94 95 materialId=1 sectionId=1
member 61 frame 95 96 materialId=1 sectionId=1
member 62 frame 96 5 materialId=1 sectionId=1
member 63 frame 6 113 materialId=1 sectionId=1
member 64 frame 5 123 materialId=1 sectionId=1
member 65 frame 99 138 materialId=1 sectionId=1
member 66 frame 98 133 materialId=1 sectionId=1
member 67 frame 113 114 materialId=1 sectionId=1
member 68 frame 114 115 materialId=1 sectionId=1
member 69 frame 115 116 materialId=1 sectionId=1
member 70 frame 116 117 materialId=1 sectionId=1
member 71 frame 117 118 materialId=1 sectionId=1
member 72 frame 118 119 materialId=1 sectionId=1
member 73 frame 119 120 materialId=1 sectionId=1
member 74 frame 120 121 materialId=1 sectionId=1
member 75 frame 121 122 materialId=1 sectionId=1
member 76 frame 122 99 materialId=1 sectionId=1
member 77 frame 123 124 materialId=1 sectionId=1
member 78 frame 124 125 materialId=1 sectionId=1
member 79 frame 125 126 materialId=1 sectionId=1
member 80 frame 126 127 materialId=1 sectionId=1
member 81 frame 127 128 materialId=1 sectionId=1
member 82 frame 128 129 materialId=1 sectionId=1
member 83 frame 129 130 materialId=1 sectionId=1
member 84 frame 130 131 materialId=1 sectionId=1
member 85 frame 131 132 materialId=1 sectionId=1
member 86 frame 132 98 materialId=1 sectionId=1
member 87 frame 133 134 materialId=1 sectionId=1
member 88 frame 134 135 materialId=1 sectionId=1
member 89 frame 135 136 materialId=1 sectionId=1
member 90 frame 136 137 materialId=1 sectionId=1
member 91 frame 137 101 materialId=1 sectionId=1
member 92 frame 138 139 materialId=1 sectionId=1
member 93 frame 139 140 materialId=1 sectionId=1
member 94 frame 140 141 materialId=1 sectionId=1
member 95 frame 141 142 materialId=1 sectionId=1
member 96 frame 142 102 materialId=1 sectionId=1
member 97 frame 147 100 materialId=1 sectionId=1
member 98 frame 1 7 materialId=1 sectionId=2
member 99 frame 7 38 materialId=1 sectionId=2
member 100 frame 38 9 materialId=1 sectionId=2
member 101 frame 9 40 materialId=1 sectionId=2
member 102 frame 40 11 materialId=1 sectionId=2
member 103 frame 11 42 materialId=1 sectionId=2
member 104 frame 42 13 materialId=1 sectionId=2
member 105 frame 13 44 materialId=1 sectionId=2
member 106 frame 44 15 materialId=1 sectionId=2
member 107 frame 15 46 materialId=1 sectionId=2
member 108 frame 46 17 materialId=1 sectionId=2
member 109 frame 17 48 materialId=1 sectionId=2
member 110 frame 48 19 materialId=1 sectionId=2
member 111 frame 19 50 materialId=1 sectionId=2
member 112 frame 50 21 materialId=1 sectionId=2
member 113 frame 21 52 materialId=1 sectionId=2
member 114 frame 52 23 materialId=1 sectionId=2
member 115 frame 23 54 materialId=1 sectionId=2
member 116 frame 54 25 materialId=1 sectionId=2
member 117 frame 25 56 materialId=1 sectionId=2
member 118 frame 56 27 materialId=1 sectionId=2
member 119 frame 27 58 materialId=1 sectionId=2
member 120 frame 58 29 materialId=1 sectionId=2
member 121 frame 29 60 materialId=1 sectionId=2
member 122 frame 60 31 materialId=1 sectionId=2
member 123 frame 31 62 materialId=1 sectionId=2
member 124 frame 62 33 materialId=1 sectionId=2
member 125 frame 33 64 materialId=1 sectionId=2
member 126 frame 64 35 materialId=1 sectionId=2
member 127 frame 35 66 materialId=1 sectionId=2
member 128 frame 66 6 materialId=1 sectionId=2
member 129 frame 6 103 materialId=1 sectionId=2
member 130 frame 103 114 materialId=1 sectionId=2
member 131 frame 114 105 materialId=1 sectionId=2
member 132 frame 105 116 materialId=1 sectionId=2
member 133 frame 116 107 materialId=1 sectionId=2
member 134 frame 107 118 materialId=1 sectionId=2
member 135 frame 118 109 materialId=1 sectionId=2
member 136 frame 109 120 materialId=1 sectionId=2
member 137 frame 120 111 materialId=1 sectionId=2
member 138 frame 111 122 materialId=1 sectionId=2
member 139 frame 122 97 materialId=1 sectionId=2
member 140 frame 97 138 materialId=1 sectionId=2
member 141 frame 138 144 materialId=1 sectionId=2
member 142 frame 144 140 materialId=1 sectionId=2
member 143 frame 140 146 materialId=1 sectionId=2
member 144 frame 146 142 materialId=1 sectionId=2
member 145 frame 142 100 materialId=1 sectionId=2
member 146 frame 2 37 materialId=1 sectionId=2
member 147 frame 37 68 materialId=1 sectionId=2
member 148 frame 68 39 materialId=1 sectionId=2
member 149 frame 39 70 materialId=1 sectionId=2
member 150 frame 70 41 materialId=1 sectionId=2
member 151 frame 41 72 materialId=1 sectionId=2
member 152 frame 72 43 materialId=1 sectionId=2
member 153 frame 43 74 materialId=1 sectionId=2
member 154 frame 74 45 materialId=1 sectionId=2
member 155 frame 45 76 materialId=1 sectionId=2
member 156 frame 76 47 materialId=1 sectionId=2
member 157 frame 47 78 materialId=1 sectionId=2
member 158 frame 78 49 materialId=1 sectionId=2
member 159 frame 49 80 materialId=1 sectionId=2
member 160 frame 80 51 materialId=1 sectionId=2
member 161 frame 51 82 materialId=1 sectionId=2
member 162 frame 82 53 materialId=1 sectionId=2
member 163 frame 53 84 materialId=1 sectionId=2
member 164 frame 84 55 materialId=1 sectionId=2
member 165 frame 55 86 materialId=1 sectionId=2
member 166 frame 86 57 materialId=1 sectionId=2
member 167 frame 57 88 materialId=1 sectionId=2
member 168 frame 88 59 materialId=1 sectionId=2
member 169 frame 59 90 materialId=1 sectionId=2
member 170 frame 90 61 materialId=1 sectionId=2
member 171 frame 61 92 materialId=1 sectionId=2
member 172 frame 92 63 materialId=1 sectionId=2
member 173 frame 63 94 materialId=1 sectionId=2
member 174 frame 94 65 materialId=1 sectionId=2
member 175 frame 65 96 materialId=1 sectionId=2
member 176 frame 96 4 materialId=1 sectionId=2
member 177 frame 4 123 materialId=1 sectionId=2
member 178 frame 123 104 materialId=1 sectionId=2
member 179 frame 104 125 materialId=1 sectionId=2
member 180 frame 125 106 materialId=1 sectionId=2
member 181 frame 106 127 materialId=1 sectionId=2
member 182 frame 127 108 materialId=1 sectionId=2
member 183 frame 108 129 materialId=1 sectionId=2
member 184 frame 129 110 materialId=1 sectionId=2
member 185 frame 110 131 materialId=1 sectionId=2
member 186 frame 131 112 materialId=1 sectionId=2
member 187 frame 112 98 materialId=1 sectionId=2
member 188 frame 98 143 materialId=1 sectionId=2
member 189 frame 143 134 materialId=1 sectionId=2
member 190 frame 134 145 materialId=1 sectionId=2
member 191 frame 145 136 materialId=1 sectionId=2
member 192 frame 136 147 materialId=1 sectionId=2
member 193 frame 147 101 materialId=1 sectionId=2
member 194 frame 3 67 materialId=1 sectionId=2
member 195 frame 67 8 materialId=1 sectionId=2
member 196 frame 8 69 materialId=1 sectionId=2
member 197 frame 69 10 materialId=1 sectionId=2
member 198 frame 10 71 materialId=1 sectionId=2
member 199 frame 71 12 materialId=1 sectionId=2
member 200 frame 12 73 materialId=1 sectionId=2
member 201 frame 73 14 materialId=1 sectionId=2
member 202 frame 14 75 materialId=1 sectionId=2
member 203 frame 75 16 materialId=1 sectionId=2
member 204 frame 16 77 materialId=1 sectionId=2
member 205 frame 77 18 materialId=1 sectionId=2 rollAngle=360
member 206 frame 18 79 materialId=1 sectionId=2
member 207 frame 79 20 materialId=1 sectionId=2
member 208 frame 20 81 materialId=1 sectionId=2 rollAngle=360
member 209 frame 81 22 materialId=1 sectionId=2
member 210 frame 22 83 materialId=1 sectionId=2
member 211 frame 83 24 materialId=1 sectionId=2
member 212 frame 24 85 materialId=1 sectionId=2 rollAngle=360
member 213 frame 85 26 materialId=1 sectionId=2
member 214 frame 26 87 materialId=1 sectionId=2
member 215 frame 87 28 materialId=1 sectionId=2
member 216 frame 28 89 materialId=1 sectionId=2
member 217 frame 89 30 materialId=1 sectionId=2 rollAngle=360
member 218 frame 30 91 materialId=1 sectionId=2
member 219 frame 91 32 materialId=1 sectionId=2
member 220 frame 32 93 materialId=1 sectionId=2
member 221 frame 93 34 materialId=1 sectionId=2
member 222 frame 34 95 materialId=1 sectionId=2
member 223 frame 95 36 materialId=1 sectionId=2 rollAngle=360
member 224 frame 36 5 materialId=1 sectionId=2
member 225 frame 5 113 materialId=1 sectionId=2
member 226 frame 113 124 materialId=1 sectionId=2
member 227 frame 124 115 materialId=1 sectionId=2
member 228 frame 115 126 materialId=1 sectionId=2
member 229 frame 126 117 materialId=1 sectionId=2
member 230 frame 117 128 materialId=1 sectionId=2 rollAngle=360
member 231 frame 128 119 materialId=1 sectionId=2
member 232 frame 119 130 materialId=1 sectionId=2
member 233 frame 130 121 materialId=1 sectionId=2
member 234 frame 121 132 materialId=1 sectionId=2
member 235 frame 132 99 materialId=1 sectionId=2
member 236 frame 99 133 materialId=1 sectionId=2 rollAngle=360
member 237 frame 133 139 materialId=1 sectionId=2 rollAngle=360
member 238 frame 139 135 materialId=1 sectionId=2 rollAngle=360
member 239 frame 135 141 materialId=1 sectionId=2 rollAngle=360
member 240 frame 141 137 materialId=1 sectionId=2 rollAngle=360
member 241 frame 137 102 materialId=1 sectionId=2 rollAngle=360
member 242 frame 37 7 materialId=1 sectionId=3
member 243 frame 38 8 materialId=1 sectionId=3
member 244 frame 39 9 materialId=1 sectionId=3
member 245 frame 40 10 materialId=1 sectionId=3
member 246 frame 41 11 materialId=1 sectionId=3
member 247 frame 7 67 materialId=1 sectionId=3
member 248 frame 8 68 materialId=1 sectionId=3
member 249 frame 9 69 materialId=1 sectionId=3
member 250 frame 10 70 materialId=1 sectionId=3
member 251 frame 11 71 materialId=1 sectionId=3
member 252 frame 37 67 materialId=1 sectionId=3
member 253 frame 38 68 materialId=1 sectionId=3
member 254 frame 39 69 materialId=1 sectionId=3
member 255 frame 40 70 materialId=1 sectionId=3
member 256 frame 41 71 materialId=1 sectionId=3
member 257 frame 42 12 materialId=1 sectionId=3
member 258 frame 43 13 materialId=1 sectionId=3
member 259 frame 44 14 materialId=1 sectionId=3
member 260 frame 45 15 materialId=1 sectionId=3
member 261 frame 46 16 materialId=1 sectionId=3
member 262 frame 12 72 materialId=1 sectionId=3
member 263 frame 13 73 materialId=1 sectionId=3
member 264 frame 14 74 materialId=1 sectionId=3
member 265 frame 15 75 materialId=1 sectionId=3
member 266 frame 16 76 materialId=1 sectionId=3
member 267 frame 42 72 materialId=1 sectionId=3
member 268 frame 43 73 materialId=1 sectionId=3
member 269 frame 44 74 materialId=1 sectionId=3
member 270 frame 45 75 materialId=1 sectionId=3
member 271 frame 46 76 materialId=1 sectionId=3
member 272 frame 47 17 materialId=1 sectionId=3
member 273 frame 48 18 materialId=1 sectionId=3
member 274 frame 49 19 materialId=1 sectionId=3
member 275 frame 50 20 materialId=1 sectionId=3
member 276 frame 51 21 materialId=1 sectionId=3
member 277 frame 17 77 materialId=1 sectionId=3
member 278 frame 18 78 materialId=1 sectionId=3
member 279 frame 19 79 materialId=1 sectionId=3
member 280 frame 20 80 materialId=1 sectionId=3
member 281 frame 21 81 materialId=1 sectionId=3
member 282 frame 47 77 materialId=1 sectionId=3
member 283 frame 48 78 materialId=1 sectionId=3
member 284 frame 49 79 materialId=1 sectionId=3
member 285 frame 50 80 materialId=1 sectionId=3
member 286 frame 51 81 materialId=1 sectionId=3
member 287 frame 52 22 materialId=1 sectionId=3
member 288 frame 53 23 materialId=1 sectionId=3
member 289 frame 54 24 materialId=1 sectionId=3
member 290 frame 55 25 materialId=1 sectionId=3
member 291 frame 56 26 materialId=1 sectionId=3
member 292 frame 22 82 materialId=1 sectionId=3
member 293 frame 23 83 materialId=1 sectionId=3
member 294 frame 24 84 materialId=1 sectionId=3
member 295 frame 25 85 materialId=1 sectionId=3
member 296 frame 26 86 materialId=1 sectionId=3
member 297 frame 52 82 materialId=1 sectionId=3
member 298 frame 53 83 materialId=1 sectionId=3
member 299 frame 54 84 materialId=1 sectionId=3
member 300 frame 55 85 materialId=1 sectionId=3
member 301 frame 56 86 materialId=1 sectionId=3
member 302 frame 57 27 materialId=1 sectionId=3
member 303 frame 58 28 materialId=1 sectionId=3
member 304 frame 59 29 materialId=1 sectionId=3
member 305 frame 60 30 materialId=1 sectionId=3
member 306 frame 61 31 materialId=1 sectionId=3
member 307 frame 27 87 materialId=1 sectionId=3
member 308 frame 28 88 materialId=1 sectionId=3
member 309 frame 29 89 materialId=1 sectionId=3
member 310 frame 30 90 materialId=1 sectionId=3
member 311 frame 31 91 materialId=1 sectionId=3
member 312 frame 57 87 materialId=1 sectionId=3
member 313 frame 58 88 materialId=1 sectionId=3
member 314 frame 59 89 materialId=1 sectionId=3
member 315 frame 60 90 materialId=1 sectionId=3
member 316 frame 61 91 materialId=1 sectionId=3
member 317 frame 62 32 materialId=1 sectionId=3
member 318 frame 63 33 materialId=1 sectionId=3
member 319 frame 64 34 materialId=1 sectionId=3
member 320 frame 65 35 materialId=1 sectionId=3
member 321 frame 66 36 materialId=1 sectionId=3
member 322 frame 32 92 materialId=1 sectionId=3
member 323 frame 33 93 materialId=1 sectionId=3
member 324 frame 34 94 materialId=1 sectionId=3
member 325 frame 35 95 materialId=1 sectionId=3
member 326 frame 36 96 materialId=1 sectionId=3
member 327 frame 62 92 materialId=1 sectionId=3
member 328 frame 63 93 materialId=1 sectionId=3
member 329 frame 64 94 materialId=1 sectionId=3
member 330 frame 65 95 materialId=1 sectionId=3
member 331 frame 66 96 materialId=1 sectionId=3
member 332 frame 4 6 materialId=1 sectionId=3
member 333 frame 103 113 materialId=1 sectionId=3
member 334 frame 104 114 materialId=1 sectionId=3
member 335 frame 105 115 materialId=1 sectionId=3
member 336 frame 106 116 materialId=1 sectionId=3
member 337 frame 6 5 materialId=1 sectionId=3
member 338 frame 113 123 materialId=1 sectionId=3
member 339 frame 114 124 materialId=1 sectionId=3
member 340 frame 115 125 materialId=1 sectionId=3
member 341 frame 116 126 materialId=1 sectionId=3
member 342 frame 4 5 materialId=1 sectionId=3
member 343 frame 103 123 materialId=1 sectionId=3
member 344 frame 104 124 materialId=1 sectionId=3
member 345 frame 105 125 materialId=1 sectionId=3
member 346 frame 106 126 materialId=1 sectionId=3
member 347 frame 107 117 materialId=1 sectionId=3
member 348 frame 108 118 materialId=1 sectionId=3
member 349 frame 109 119 materialId=1 sectionId=3
member 350 frame 110 120 materialId=1 sectionId=3
member 351 frame 111 121 materialId=1 sectionId=3
member 352 frame 117 127 materialId=1 sectionId=3
member 353 frame 118 128 materialId=1 sectionId=3
member 354 frame 119 129 materialId=1 sectionId=3
member 355 frame 120 130 materialId=1 sectionId=3
member 356 frame 121 131 materialId=1 sectionId=3
member 357 frame 107 127 materialId=1 sectionId=3
member 358 frame 108 128 materialId=1 sectionId=3
member 359 frame 109 129 materialId=1 sectionId=3
member 360 frame 110 130 materialId=1 sectionId=3
member 361 frame 111 131 materialId=1 sectionId=3
member 362 frame 112 122 materialId=1 sectionId=3
member 363 frame 97 99 materialId=1 sectionId=3
member 364 frame 143 138 materialId=1 sectionId=3
member 365 frame 144 139 materialId=1 sectionId=3
member 366 frame 145 140 materialId=1 sectionId=3
member 367 frame 122 132 materialId=1 sectionId=3
member 368 frame 99 98 materialId=1 sectionId=3
member 369 frame 138 133 materialId=1 sectionId=3
member 370 frame 139 134 materialId=1 sectionId=3
member 371 frame 140 135 materialId=1 sectionId=3
member 372 frame 112 132 materialId=1 sectionId=3
member 373 frame 97 98 materialId=1 sectionId=3
member 374 frame 143 133 materialId=1 sectionId=3
member 375 frame 144 134 materialId=1 sectionId=3
member 376 frame 145 135 materialId=1 sectionId=3
member 377 frame 146 141 materialId=1 sectionId=3
member 378 frame 147 142 materialId=1 sectionId=3
member 379 frame 100 102 materialId=1 sectionId=3
member 380 frame 141 136 materialId=1 sectionId=3
member 381 frame 142 137 materialId=1 sectionId=3
member 382 frame 102 101 materialId=1 sectionId=3
member 383 frame 146 136 materialId=1 sectionId=3
member 384 frame 147 137 materialId=1 sectionId=3
member 385 frame 100 101 materialId=1 sectionId=3
member 386 frame 149 103 materialId=1 sectionId=4 behaviour="tensionOnly"
member 387 frame 148 113 materialId=1 sectionId=4 behaviour="tensionOnly"
member 388 frame 150 123 materialId=1 sectionId=4 behaviour="tensionOnly"
member 389 frame 149 63 materialId=1 sectionId=4 behaviour="tensionOnly"
member 390 frame 150 93 materialId=1 sectionId=4 behaviour="tensionOnly"
member 391 frame 148 33 materialId=1 sectionId=4 behaviour="tensionOnly"
member 392 frame 149 58 materialId=1 sectionId=4 behaviour="tensionOnly"
member 393 frame 150 88 materialId=1 sectionId=4 behaviour="tensionOnly"
member 394 frame 148 28 materialId=1 sectionId=4 behaviour="tensionOnly"
member 395 frame 149 53 materialId=1 sectionId=4 behaviour="tensionOnly"
member 396 frame 150 83 materialId=1 sectionId=4 behaviour="tensionOnly"
member 397 frame 148 23 materialId=1 sectionId=4 behaviour="tensionOnly"
member 398 frame 149 48 materialId=1 sectionId=4 behaviour="tensionOnly"
member 399 frame 150 78 materialId=1 sectionId=4 behaviour="tensionOnly"
member 400 frame 148 18 materialId=1 sectionId=4 behaviour="tensionOnly"
member 401 frame 149 43 materialId=1 sectionId=4 behaviour="tensionOnly"
member 402 frame 150 73 materialId=1 sectionId=4 behaviour="tensionOnly"
member 403 frame 148 13 materialId=1 sectionId=4 behaviour="tensionOnly"
member 404 frame 1 37 materialId=1 sectionId=1
member 405 frame 37 38 materialId=1 sectionId=1
member 406 frame 38 39 materialId=1 sectionId=1
member 407 frame 39 40 materialId=1 sectionId=1
member 408 frame 40 41 materialId=1 sectionId=1
member 409 frame 41 42 materialId=1 sectionId=1
member 410 frame 42 43 materialId=1 sectionId=1
member 411 frame 43 44 materialId=1 sectionId=1
member 412 frame 44 45 materialId=1 sectionId=1
member 413 frame 45 46 materialId=1 sectionId=1
member 414 frame 46 47 materialId=1 sectionId=1
member 415 frame 47 48 materialId=1 sectionId=1
member 416 frame 48 49 materialId=1 sectionId=1
member 417 frame 49 50 materialId=1 sectionId=1
member 418 frame 50 51 materialId=1 sectionId=1
member 419 frame 51 52 materialId=1 sectionId=1
member 420 frame 52 53 materialId=1 sectionId=1
member 421 frame 53 54 materialId=1 sectionId=1
member 422 frame 54 55 materialId=1 sectionId=1
member 423 frame 55 56 materialId=1 sectionId=1
member 424 frame 56 57 materialId=1 sectionId=1
member 425 frame 57 58 materialId=1 sectionId=1
member 426 frame 58 59 materialId=1 sectionId=1
member 427 frame 59 60 materialId=1 sectionId=1
member 428 frame 60 61 materialId=1 sectionId=1
member 429 frame 61 62 materialId=1 sectionId=1
member 430 frame 62 63 materialId=1 sectionId=1
member 431 frame 63 64 materialId=1 sectionId=1
member 432 frame 64 65 materialId=1 sectionId=1
member 433 frame 65 66 materialId=1 sectionId=1
member 434 frame 66 4 materialId=1 sectionId=1
member 435 frame 4 103 materialId=1 sectionId=1
member 436 frame 103 104 materialId=1 sectionId=1
member 437 frame 104 105 materialId=1 sectionId=1
member 438 frame 105 106 materialId=1 sectionId=1
member 439 frame 106 107 materialId=1 sectionId=1
member 440 frame 107 108 materialId=1 sectionId=1
member 441 frame 108 109 materialId=1 sectionId=1
member 442 frame 109 110 materialId=1 sectionId=1
member 443 frame 110 111 materialId=1 sectionId=1
member 444 frame 111 112 materialId=1 sectionId=1
member 445 frame 112 97 materialId=1 sectionId=1
member 446 frame 97 143 materialId=1 sectionId=1
member 447 frame 143 144 materialId=1 sectionId=1
member 448 frame 144 145 materialId=1 sectionId=1
member 449 frame 145 146 materialId=1 sectionId=1
member 450 frame 146 147 materialId=1 sectionId=1

# Supports: id node type
support 1 1 pinned3d
support 2 2 pinned3d
support 3 3 pinned3d
support 4 148 fixed3d
support 5 149 fixed3d
support 6 150 fixed3d

# Load cases: id type name
case 1 D "DEAD LOAD"
case 2 W "WIND - X"
case 3 W "WIND - Z"

# Combinations: id name case*factor ...
combination 1001 "COMBINATION 1" 1*1.4 2*1.6
combination 1002 "COMBINATION 2" 1*1.4 3*1.6

# Loads: type id fields
load nodal3d 1 nodeId=97 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 2 nodeId=98 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 3 nodeId=103 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 4 nodeId=104 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 5 nodeId=105 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 6 nodeId=106 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 7 nodeId=107 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 8 nodeId=108 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 9 nodeId=109 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 10 nodeId=110 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 11 nodeId=111 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 12 nodeId=112 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 13 nodeId=123 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 14 nodeId=124 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 15 nodeId=125 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 16 nodeId=126 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 17 nodeId=127 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 18 nodeId=128 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 19 nodeId=129 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 20 nodeId=130 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 21 nodeId=131 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load nodal3d 22 nodeId=132 fx=0 fy=0 fz=-2 mx=0 my=0 mz=0 caseId=1
load distributed3d 23 elementId=1 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 24 elementId=404 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 25 elementId=2 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 26 elementId=3 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 27 elementId=4 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 28 elementId=5 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 29 elementId=6 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 30 elementId=7 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 31 elementId=8 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 32 elementId=9 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 33 elementId=10 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 34 elementId=11 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 35 elementId=12 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 36 elementId=13 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 37 elementId=14 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 38 elementId=15 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 39 elementId=16 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 40 elementId=17 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 41 elementId=18 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 42 elementId=19 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 43 elementId=20 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 44 elementId=21 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 45 elementId=22 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 46 elementId=23 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 47 elementId=24 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 48 elementId=25 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 49 elementId=26 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 50 elementId=27 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 51 elementId=28 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 52 elementId=29 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 53 elementId=30 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 54 elementId=31 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 55 elementId=32 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 56 elementId=405 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 57 elementId=406 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 58 elementId=407 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 59 elementId=408 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 60 elementId=409 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 61 elementId=410 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 62 elementId=411 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 63 elementId=412 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 64 elementId=413 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 65 elementId=414 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 66 elementId=415 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 67 elementId=416 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 68 elementId=417 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 69 elementId=418 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 70 elementId=419 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 71 elementId=420 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 72 elementId=421 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 73 elementId=422 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 74 elementId=423 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 75 elementId=424 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 76 elementId=425 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 77 elementId=426 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 78 elementId=427 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 79 elementId=428 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 80 elementId=429 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 81 elementId=430 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 82 elementId=431 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 83 elementId=432 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 84 elementId=433 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 85 elementId=434 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 86 elementId=33 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 87 elementId=34 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 88 elementId=35 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 89 elementId=36 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 90 elementId=37 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 91 elementId=38 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 92 elementId=39 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 93 elementId=40 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 94 elementId=41 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 95 elementId=42 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 96 elementId=43 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 97 elementId=44 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 98 elementId=45 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 99 elementId=46 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 100 elementId=47 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 101 elementId=48 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 102 elementId=49 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 103 elementId=50 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 104 elementId=51 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 105 elementId=52 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 106 elementId=53 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 107 elementId=54 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 108 elementId=55 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 109 elementId=56 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 110 elementId=57 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 111 elementId=58 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 112 elementId=59 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 113 elementId=60 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 114 elementId=61 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 115 elementId=62 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 116 elementId=63 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 117 elementId=435 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 118 elementId=64 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 119 elementId=65 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 120 elementId=446 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 121 elementId=66 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 122 elementId=436 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 123 elementId=437 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 124 elementId=438 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 125 elementId=439 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 126 elementId=440 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 127 elementId=441 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 128 elementId=442 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 129 elementId=443 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 130 elementId=444 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 131 elementId=445 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 132 elementId=67 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 133 elementId=68 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 134 elementId=69 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 135 elementId=70 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 136 elementId=71 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 137 elementId=72 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 138 elementId=73 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 139 elementId=74 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 140 elementId=75 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 141 elementId=76 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 142 elementId=77 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 143 elementId=78 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 144 elementId=79 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 145 elementId=80 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 146 elementId=81 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 147 elementId=82 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 148 elementId=83 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 149 elementId=84 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 150 elementId=85 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 151 elementId=86 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 152 elementId=87 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 153 elementId=88 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 154 elementId=89 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 155 elementId=90 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 156 elementId=91 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 157 elementId=92 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 158 elementId=93 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 159 elementId=94 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 160 elementId=95 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 161 elementId=96 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 162 elementId=447 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 163 elementId=448 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 164 elementId=449 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 165 elementId=450 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 166 elementId=97 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 167 elementId=98 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 168 elementId=99 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 169 elementId=100 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 170 elementId=101 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 171 elementId=102 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 172 elementId=103 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 173 elementId=104 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 174 elementId=105 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 175 elementId=106 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 176 elementId=107 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 177 elementId=108 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 178 elementId=109 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 179 elementId=110 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 180 elementId=111 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 181 elementId=112 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 182 elementId=113 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 183 elementId=114 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 184 elementId=115 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 185 elementId=116 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 186 elementId=117 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 187 elementId=118 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 188 elementId=119 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 189 elementId=120 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 190 elementId=121 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 191 elementId=122 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 192 elementId=123 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 193 elementId=124 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 194 elementId=125 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 195 elementId=126 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 196 elementId=127 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 197 elementId=128 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 198 elementId=129 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 199 elementId=130 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 200 elementId=131 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 201 elementId=132 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 202 elementId=133 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 203 elementId=134 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 204 elementId=135 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 205 elementId=136 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 206 elementId=137 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 207 elementId=138 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 208 elementId=139 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 209 elementId=140 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 210 elementId=141 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 211 elementId=142 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 212 elementId=143 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 213 elementId=144 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 214 elementId=145 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 215 elementId=194 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 216 elementId=195 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 217 elementId=196 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 218 elementId=197 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 219 elementId=198 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 220 elementId=199 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 221 elementId=200 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 222 elementId=201 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 223 elementId=202 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 224 elementId=203 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 225 elementId=204 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 226 elementId=205 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 227 elementId=206 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 228 elementId=207 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 229 elementId=208 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 230 elementId=209 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 231 elementId=210 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 232 elementId=211 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 233 elementId=212 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 234 elementId=213 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 235 elementId=214 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 236 elementId=215 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 237 elementId=216 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 238 elementId=217 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 239 elementId=218 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 240 elementId=219 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 241 elementId=220 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 242 elementId=221 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 243 elementId=222 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 244 elementId=223 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 245 elementId=224 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 246 elementId=225 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 247 elementId=226 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 248 elementId=227 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 249 elementId=228 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 250 elementId=229 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 251 elementId=230 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 252 elementId=231 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 253 elementId=232 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 254 elementId=233 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 255 elementId=234 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 256 elementId=235 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 257 elementId=236 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 258 elementId=237 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 259 elementId=238 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 260 elementId=239 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 261 elementId=240 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 262 elementId=241 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 263 elementId=146 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 264 elementId=147 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 265 elementId=148 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 266 elementId=149 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 267 elementId=150 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 268 elementId=151 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 269 elementId=152 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 270 elementId=153 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 271 elementId=154 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 272 elementId=155 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 273 elementId=156 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 274 elementId=157 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 275 elementId=158 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 276 elementId=159 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 277 elementId=160 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 278 elementId=161 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 279 elementId=162 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 280 elementId=163 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 281 elementId=164 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 282 elementId=165 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 283 elementId=166 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 284 elementId=167 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 285 elementId=168 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 286 elementId=169 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 287 elementId=170 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 288 elementId=171 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 289 elementId=172 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 290 elementId=173 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 291 elementId=174 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 292 elementId=175 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 293 elementId=176 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 294 elementId=177 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 295 elementId=178 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 296 elementId=179 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 297 elementId=180 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 298 elementId=181 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 299 elementId=182 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 300 elementId=183 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 301 elementId=184 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 302 elementId=185 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 303 elementId=186 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 304 elementId=187 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 305 elementId=188 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 306 elementId=189 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 307 elementId=190 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 308 elementId=191 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 309 elementId=192 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 310 elementId=193 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 311 elementId=242 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 312 elementId=243 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 313 elementId=244 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 314 elementId=245 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 315 elementId=246 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 316 elementId=247 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 317 elementId=248 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 318 elementId=249 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 319 elementId=250 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 320 elementId=251 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 321 elementId=257 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 322 elementId=258 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 323 elementId=259 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 324 elementId=260 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 325 elementId=261 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 326 elementId=262 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 327 elementId=263 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 328 elementId=264 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 329 elementId=265 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 330 elementId=266 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 331 elementId=272 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 332 elementId=273 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 333 elementId=274 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 334 elementId=275 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 335 elementId=276 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 336 elementId=277 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 337 elementId=278 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 338 elementId=279 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 339 elementId=280 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 340 elementId=281 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 341 elementId=287 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 342 elementId=288 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 343 elementId=289 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 344 elementId=290 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 345 elementId=291 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 346 elementId=292 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 347 elementId=293 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 348 elementId=294 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 349 elementId=295 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 350 elementId=296 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 351 elementId=302 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 352 elementId=303 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 353 elementId=304 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 354 elementId=305 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 355 elementId=306 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 356 elementId=307 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 357 elementId=308 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 358 elementId=309 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 359 elementId=310 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 360 elementId=311 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 361 elementId=317 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 362 elementId=318 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 363 elementId=319 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 364 elementId=320 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 365 elementId=321 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 366 elementId=322 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 367 elementId=323 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 368 elementId=324 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 369 elementId=325 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 370 elementId=326 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 371 elementId=332 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 372 elementId=333 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 373 elementId=334 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 374 elementId=335 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 375 elementId=336 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 376 elementId=337 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 377 elementId=338 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 378 elementId=339 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 379 elementId=340 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 380 elementId=341 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 381 elementId=347 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 382 elementId=348 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 383 elementId=349 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 384 elementId=350 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 385 elementId=351 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 386 elementId=352 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 387 elementId=353 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 388 elementId=354 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 389 elementId=355 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 390 elementId=356 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 391 elementId=362 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 392 elementId=363 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 393 elementId=364 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 394 elementId=365 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 395 elementId=366 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 396 elementId=367 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 397 elementId=368 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 398 elementId=369 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 399 elementId=370 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 400 elementId=371 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 401 elementId=377 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 402 elementId=378 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 403 elementId=379 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 404 elementId=380 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 405 elementId=381 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 406 elementId=382 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 407 elementId=252 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 408 elementId=253 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 409 elementId=254 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 410 elementId=255 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 411 elementId=256 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 412 elementId=267 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 413 elementId=268 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 414 elementId=269 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 415 elementId=270 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 416 elementId=271 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 417 elementId=282 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 418 elementId=283 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 419 elementId=284 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 420 elementId=285 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 421 elementId=286 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 422 elementId=297 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 423 elementId=298 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 424 elementId=299 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 425 elementId=300 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 426 elementId=301 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 427 elementId=312 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 428 elementId=313 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 429 elementId=314 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 430 elementId=315 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 431 elementId=316 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 432 elementId=327 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 433 elementId=328 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 434 elementId=329 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 435 elementId=330 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 436 elementId=331 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 437 elementId=342 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 438 elementId=343 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 439 elementId=344 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 440 elementId=345 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 441 elementId=346 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 442 elementId=357 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 443 elementId=358 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 444 elementId=359 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 445 elementId=360 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 446 elementId=361 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 447 elementId=372 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 448 elementId=373 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 449 elementId=374 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 450 elementId=375 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 451 elementId=376 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 452 elementId=383 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 453 elementId=384 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 454 elementId=385 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 455 elementId=386 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 456 elementId=388 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 457 elementId=387 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 458 elementId=389 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 459 elementId=390 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 460 elementId=391 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 461 elementId=392 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 462 elementId=393 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 463 elementId=394 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 464 elementId=395 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 465 elementId=396 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 466 elementId=397 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 467 elementId=398 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 468 elementId=399 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 469 elementId=400 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 470 elementId=401 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 471 elementId=402 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 472 elementId=403 qYI=0 qYJ=0 qZI=0 qZJ=0 qXI=0.0425 qXJ=0.0425 frame="global" caseId=2
load distributed3d 473 elementId=1 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 474 elementId=404 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 475 elementId=2 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 476 elementId=3 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 477 elementId=4 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 478 elementId=5 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 479 elementId=6 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 480 elementId=7 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 481 elementId=8 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 482 elementId=9 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 483 elementId=10 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 484 elementId=11 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 485 elementId=12 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 486 elementId=13 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 487 elementId=14 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 488 elementId=15 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 489 elementId=16 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 490 elementId=17 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 491 elementId=18 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 492 elementId=19 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 493 elementId=20 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 494 elementId=21 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 495 elementId=22 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 496 elementId=23 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 497 elementId=24 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 498 elementId=25 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 499 elementId=26 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 500 elementId=27 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 501 elementId=28 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 502 elementId=29 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 503 elementId=30 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 504 elementId=31 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 505 elementId=32 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 506 elementId=405 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 507 elementId=406 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 508 elementId=407 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 509 elementId=408 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 510 elementId=409 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 511 elementId=410 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 512 elementId=411 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 513 elementId=412 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 514 elementId=413 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 515 elementId=414 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 516 elementId=415 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 517 elementId=416 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 518 elementId=417 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 519 elementId=418 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 520 elementId=419 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 521 elementId=420 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 522 elementId=421 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 523 elementId=422 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 524 elementId=423 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 525 elementId=424 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 526 elementId=425 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 527 elementId=426 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 528 elementId=427 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 529 elementId=428 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 530 elementId=429 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 531 elementId=430 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 532 elementId=431 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 533 elementId=432 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 534 elementId=433 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 535 elementId=434 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 536 elementId=33 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 537 elementId=34 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 538 elementId=35 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 539 elementId=36 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 540 elementId=37 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 541 elementId=38 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 542 elementId=39 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 543 elementId=40 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 544 elementId=41 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 545 elementId=42 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 546 elementId=43 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 547 elementId=44 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 548 elementId=45 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 549 elementId=46 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 550 elementId=47 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 551 elementId=48 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 552 elementId=49 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 553 elementId=50 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 554 elementId=51 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 555 elementId=52 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 556 elementId=53 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 557 elementId=54 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 558 elementId=55 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 559 elementId=56 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 560 elementId=57 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 561 elementId=58 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 562 elementId=59 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 563 elementId=60 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 564 elementId=61 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 565 elementId=62 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 566 elementId=63 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 567 elementId=435 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 568 elementId=64 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 569 elementId=65 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 570 elementId=446 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 571 elementId=66 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 572 elementId=436 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 573 elementId=437 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 574 elementId=438 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 575 elementId=439 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 576 elementId=440 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 577 elementId=441 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 578 elementId=442 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 579 elementId=443 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 580 elementId=444 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 581 elementId=445 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 582 elementId=67 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 583 elementId=68 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 584 elementId=69 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 585 elementId=70 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 586 elementId=71 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 587 elementId=72 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 588 elementId=73 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 589 elementId=74 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 590 elementId=75 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 591 elementId=76 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 592 elementId=77 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 593 elementId=78 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 594 elementId=79 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 595 elementId=80 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 596 elementId=81 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 597 elementId=82 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 598 elementId=83 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 599 elementId=84 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 600 elementId=85 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 601 elementId=86 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 602 elementId=87 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 603 elementId=88 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 604 elementId=89 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 605 elementId=90 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 606 elementId=91 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 607 elementId=92 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 608 elementId=93 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 609 elementId=94 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 610 elementId=95 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 611 elementId=96 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 612 elementId=447 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 613 elementId=448 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 614 elementId=449 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 615 elementId=450 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 616 elementId=97 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 617 elementId=98 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 618 elementId=99 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 619 elementId=100 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 620 elementId=101 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 621 elementId=102 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 622 elementId=103 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 623 elementId=104 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 624 elementId=105 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 625 elementId=106 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 626 elementId=107 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 627 elementId=108 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 628 elementId=109 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 629 elementId=110 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 630 elementId=111 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 631 elementId=112 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 632 elementId=113 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 633 elementId=114 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 634 elementId=115 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 635 elementId=116 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 636 elementId=117 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 637 elementId=118 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 638 elementId=119 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 639 elementId=120 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 640 elementId=121 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 641 elementId=122 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 642 elementId=123 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 643 elementId=124 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 644 elementId=125 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 645 elementId=126 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 646 elementId=127 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 647 elementId=128 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 648 elementId=129 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 649 elementId=130 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 650 elementId=131 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 651 elementId=132 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 652 elementId=133 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 653 elementId=134 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 654 elementId=135 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 655 elementId=136 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 656 elementId=137 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 657 elementId=138 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 658 elementId=139 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 659 elementId=140 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 660 elementId=141 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 661 elementId=142 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 662 elementId=143 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 663 elementId=144 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 664 elementId=145 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 665 elementId=194 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 666 elementId=195 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 667 elementId=196 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 668 elementId=197 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 669 elementId=198 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 670 elementId=199 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 671 elementId=200 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 672 elementId=201 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 673 elementId=202 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 674 elementId=203 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 675 elementId=204 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 676 elementId=205 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 677 elementId=206 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 678 elementId=207 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 679 elementId=208 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 680 elementId=209 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 681 elementId=210 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 682 elementId=211 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 683 elementId=212 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 684 elementId=213 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 685 elementId=214 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 686 elementId=215 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 687 elementId=216 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 688 elementId=217 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 689 elementId=218 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 690 elementId=219 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 691 elementId=220 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 692 elementId=221 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 693 elementId=222 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 694 elementId=223 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 695 elementId=224 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 696 elementId=225 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 697 elementId=226 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 698 elementId=227 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 699 elementId=228 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 700 elementId=229 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 701 elementId=230 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 702 elementId=231 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 703 elementId=232 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 704 elementId=233 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 705 elementId=234 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 706 elementId=235 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 707 elementId=236 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 708 elementId=237 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 709 elementId=238 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 710 elementId=239 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 711 elementId=240 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 712 elementId=241 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 713 elementId=146 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 714 elementId=147 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 715 elementId=148 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 716 elementId=149 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 717 elementId=150 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 718 elementId=151 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 719 elementId=152 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 720 elementId=153 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 721 elementId=154 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 722 elementId=155 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 723 elementId=156 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 724 elementId=157 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 725 elementId=158 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 726 elementId=159 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 727 elementId=160 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 728 elementId=161 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 729 elementId=162 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 730 elementId=163 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 731 elementId=164 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 732 elementId=165 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 733 elementId=166 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 734 elementId=167 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 735 elementId=168 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 736 elementId=169 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 737 elementId=170 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 738 elementId=171 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 739 elementId=172 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 740 elementId=173 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 741 elementId=174 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 742 elementId=175 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 743 elementId=176 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 744 elementId=177 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 745 elementId=178 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 746 elementId=179 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 747 elementId=180 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 748 elementId=181 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 749 elementId=182 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 750 elementId=183 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 751 elementId=184 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 752 elementId=185 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 753 elementId=186 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 754 elementId=187 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 755 elementId=188 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 756 elementId=189 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 757 elementId=190 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 758 elementId=191 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 759 elementId=192 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 760 elementId=193 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 761 elementId=242 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 762 elementId=243 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 763 elementId=244 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 764 elementId=245 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 765 elementId=246 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 766 elementId=247 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 767 elementId=248 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 768 elementId=249 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 769 elementId=250 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 770 elementId=251 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 771 elementId=257 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 772 elementId=258 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 773 elementId=259 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 774 elementId=260 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 775 elementId=261 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 776 elementId=262 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 777 elementId=263 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 778 elementId=264 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 779 elementId=265 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 780 elementId=266 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 781 elementId=272 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 782 elementId=273 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 783 elementId=274 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 784 elementId=275 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 785 elementId=276 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 786 elementId=277 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 787 elementId=278 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 788 elementId=279 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 789 elementId=280 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 790 elementId=281 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 791 elementId=287 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 792 elementId=288 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 793 elementId=289 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 794 elementId=290 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 795 elementId=291 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 796 elementId=292 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 797 elementId=293 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 798 elementId=294 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 799 elementId=295 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 800 elementId=296 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 801 elementId=302 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 802 elementId=303 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 803 elementId=304 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 804 elementId=305 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 805 elementId=306 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 806 elementId=307 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 807 elementId=308 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 808 elementId=309 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 809 elementId=310 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 810 elementId=311 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 811 elementId=317 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 812 elementId=318 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 813 elementId=319 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 814 elementId=320 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 815 elementId=321 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 816 elementId=322 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 817 elementId=323 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 818 elementId=324 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 819 elementId=325 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 820 elementId=326 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 821 elementId=332 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 822 elementId=333 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 823 elementId=334 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 824 elementId=335 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 825 elementId=336 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 826 elementId=337 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 827 elementId=338 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 828 elementId=339 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 829 elementId=340 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 830 elementId=341 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 831 elementId=347 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 832 elementId=348 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 833 elementId=349 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 834 elementId=350 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 835 elementId=351 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 836 elementId=352 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 837 elementId=353 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 838 elementId=354 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 839 elementId=355 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 840 elementId=356 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 841 elementId=362 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 842 elementId=363 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 843 elementId=364 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 844 elementId=365 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 845 elementId=366 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 846 elementId=367 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 847 elementId=368 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 848 elementId=369 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 849 elementId=370 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 850 elementId=371 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 851 elementId=377 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 852 elementId=378 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 853 elementId=379 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 854 elementId=380 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 855 elementId=381 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 856 elementId=382 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 857 elementId=252 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 858 elementId=253 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 859 elementId=254 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 860 elementId=255 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 861 elementId=256 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 862 elementId=267 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 863 elementId=268 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 864 elementId=269 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 865 elementId=270 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 866 elementId=271 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 867 elementId=282 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 868 elementId=283 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 869 elementId=284 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 870 elementId=285 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 871 elementId=286 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 872 elementId=297 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 873 elementId=298 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 874 elementId=299 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 875 elementId=300 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 876 elementId=301 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 877 elementId=312 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 878 elementId=313 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 879 elementId=314 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 880 elementId=315 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 881 elementId=316 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 882 elementId=327 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 883 elementId=328 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 884 elementId=329 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 885 elementId=330 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 886 elementId=331 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 887 elementId=342 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 888 elementId=343 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 889 elementId=344 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 890 elementId=345 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 891 elementId=346 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 892 elementId=357 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 893 elementId=358 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 894 elementId=359 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 895 elementId=360 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 896 elementId=361 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 897 elementId=372 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 898 elementId=373 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 899 elementId=374 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 900 elementId=375 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 901 elementId=376 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 902 elementId=383 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 903 elementId=384 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 904 elementId=385 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 905 elementId=386 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 906 elementId=388 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 907 elementId=387 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 908 elementId=389 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 909 elementId=390 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 910 elementId=391 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 911 elementId=392 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 912 elementId=393 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 913 elementId=394 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 914 elementId=395 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 915 elementId=396 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 916 elementId=397 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 917 elementId=398 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 918 elementId=399 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 919 elementId=400 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 920 elementId=401 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 921 elementId=402 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3
load distributed3d 922 elementId=403 qYI=-0.0425 qYJ=-0.0425 qZI=0 qZJ=0 qXI=0 qXJ=0 frame="global" caseId=3

# Project settings
analysis {"selfWeight":[{"caseId":1,"direction":"Z","factor":-1,"elements":[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,30,31,32,33,34,35,36,37,38,39,40,41,42,43,44,45,46,47,48,49,50,51,52,53,54,55,56,57,58,59,60,61,62,63,64,65,66,67,68,69,70,71,72,73,74,75,76,77,78,79,80,81,82,83,84,85,86,87,88,89,90,91,92,93,94,95,96,97,98,99,100,101,102,103,104,105,106,107,108,109,110,111,112,113,114,115,116,117,118,119,120,121,122,123,124,125,126,127,128,129,130,131,132,133,134,135,136,137,138,139,140,141,142,143,144,145,146,147,148,149,150,151,152,153,154,155,156,157,158,159,160,161,162,163,164,165,166,167,168,169,170,171,172,173,174,175,176,177,178,179,180,181,182,183,184,185,186,187,188,189,190,191,192,193,194,195,196,197,198,199,200,201,202,203,204,205,206,207,208,209,210,211,212,213,214,215,216,217,218,219,220,221,222,223,224,225,226,227,228,229,230,231,232,233,234,235,236,237,238,239,240,241,242,243,244,245,246,247,248,249,250,251,252,253,254,255,256,257,258,259,260,261,262,263,264,265,266,267,268,269,270,271,272,273,274,275,276,277,278,279,280,281,282,283,284,285,286,287,288,289,290,291,292,293,294,295,296,297,298,299,300,301,302,303,304,305,306,307,308,309,310,311,312,313,314,315,316,317,318,319,320,321,322,323,324,325,326,327,328,329,330,331,332,333,334,335,336,337,338,339,340,341,342,343,344,345,346,347,348,349,350,351,352,353,354,355,356,357,358,359,360,361,362,363,364,365,366,367,368,369,370,371,372,373,374,375,376,377,378,379,380,381,382,383,384,385,404,405,406,407,408,409,410,411,412,413,414,415,416,417,418,419,420,421,422,423,424,425,426,427,428,429,430,431,432,433,434,435,436,437,438,439,440,441,442,443,444,445,446,447,448,449,450]}],"combinationMethod":"superpose"}
`;export{e as default};
