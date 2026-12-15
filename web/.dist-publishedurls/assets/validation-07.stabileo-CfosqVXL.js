const e=`stabileo-model 1
# Validation model 7: a four-storey concrete frame with irregular floors, loaded by floor areas.
# Z up: the source model is Y up, and (x, y, z) becomes (x, -z, y). SI units, exact factors.
# The floor loads are the source model's area loads, already spread to the beams as trapezoids;
# they were stated along the physical beams and are cut here at each analytical member.
# The two reference cases are case 1 and case 2 themselves, which add nothing else to them.
# Each floor is a rigid diaphragm; its master is the floor's lowest-numbered node.
name "Validación 07 · Edificio con cargas de losa"
mode pro
axes zUpStrongAxis

# Materials
material 1 name="Hormigón" e=21718.5 nu=0.17 rho=23.5616 alpha=0.00001

# Sections: A, Iy (strong), Iz (weak), J and the shear areas, as declared
section 1 name="400×400" declared=true a=0.1600000049 iy=0.002133333404 iz=0.002133333404 j=0.003605333605 shearAreas={"basis":"declared","asY":0.1360000056,"asZ":0.1360000056}
section 2 name="200×400" declared=true a=0.08000000243 iy=0.001066666702 iz=0.0002666666755 j=0.0007324167097 shearAreas={"basis":"declared","asY":0.06800000281,"asZ":0.06800000281}

# Nodes: id x y z
node 1 0 0 0
node 2 6.5 0 0
node 3 13 0 0
node 4 0 -4.5 0
node 5 6.5 -4.5 0
node 6 13 -4.5 0
node 7 0 -9 0
node 8 6.5 -9 0
node 9 0 0 3.5
node 10 6.5 0 3.5
node 11 13 0 3.5
node 12 0 -4.5 3.5
node 13 6.5 -4.5 3.5
node 14 13 -4.5 3.5
node 15 0 -9 3.5
node 16 6.5 -9 3.5
node 17 0 0 6.38
node 18 6.5 0 6.38
node 19 0 0 9.26
node 20 6.5 0 9.26
node 21 0 0 12.14
node 22 6.5 0 12.14
node 23 13 0 6.38
node 24 13 0 9.26
node 25 13 0 12.14
node 26 0 -4.5 6.38
node 27 6.5 -4.5 6.38
node 28 0 -4.5 9.26
node 29 6.5 -4.5 9.26
node 30 0 -4.5 12.14
node 31 6.5 -4.5 12.14
node 32 13 -4.5 6.38
node 33 13 -4.5 9.26
node 34 13 -4.5 12.14
node 35 0 -9 6.38
node 36 6.5 -9 6.38
node 37 0 -9 9.26
node 38 6.5 -9 9.26
node 39 0 -9 12.14
node 40 6.5 -9 12.14

# Members: id type nodeI nodeJ
member 1 frame 7 15 materialId=1 sectionId=1
member 2 frame 8 16 materialId=1 sectionId=1
member 3 frame 6 14 materialId=1 sectionId=1
member 4 frame 3 11 materialId=1 sectionId=1
member 5 frame 5 13 materialId=1 sectionId=1
member 6 frame 2 10 materialId=1 sectionId=1
member 7 frame 4 12 materialId=1 sectionId=1
member 8 frame 1 9 materialId=1 sectionId=1
member 9 frame 16 14 materialId=1 sectionId=2
member 10 frame 14 11 materialId=1 sectionId=2
member 11 frame 11 10 materialId=1 sectionId=2
member 12 frame 9 12 materialId=1 sectionId=2
member 13 frame 15 16 materialId=1 sectionId=2
member 14 frame 12 13 materialId=1 sectionId=2
member 15 frame 16 13 materialId=1 sectionId=2
member 16 frame 36 32 materialId=1 sectionId=2
member 17 frame 38 33 materialId=1 sectionId=2
member 18 frame 40 34 materialId=1 sectionId=2
member 19 frame 32 23 materialId=1 sectionId=2
member 20 frame 33 24 materialId=1 sectionId=2
member 21 frame 34 25 materialId=1 sectionId=2
member 22 frame 23 18 materialId=1 sectionId=2
member 23 frame 24 20 materialId=1 sectionId=2
member 24 frame 25 22 materialId=1 sectionId=2
member 25 frame 17 26 materialId=1 sectionId=2
member 26 frame 19 28 materialId=1 sectionId=2
member 27 frame 21 30 materialId=1 sectionId=2
member 28 frame 35 36 materialId=1 sectionId=2
member 29 frame 37 38 materialId=1 sectionId=2
member 30 frame 39 40 materialId=1 sectionId=2
member 31 frame 26 27 materialId=1 sectionId=2
member 32 frame 28 29 materialId=1 sectionId=2
member 33 frame 30 31 materialId=1 sectionId=2
member 34 frame 36 27 materialId=1 sectionId=2
member 35 frame 38 29 materialId=1 sectionId=2
member 36 frame 40 31 materialId=1 sectionId=2
member 37 frame 15 35 materialId=1 sectionId=1
member 38 frame 35 37 materialId=1 sectionId=1
member 39 frame 37 39 materialId=1 sectionId=1
member 40 frame 16 36 materialId=1 sectionId=1
member 41 frame 36 38 materialId=1 sectionId=1
member 42 frame 38 40 materialId=1 sectionId=1
member 43 frame 14 32 materialId=1 sectionId=1
member 44 frame 32 33 materialId=1 sectionId=1
member 45 frame 33 34 materialId=1 sectionId=1
member 46 frame 11 23 materialId=1 sectionId=1
member 47 frame 23 24 materialId=1 sectionId=1
member 48 frame 24 25 materialId=1 sectionId=1
member 49 frame 13 27 materialId=1 sectionId=1
member 50 frame 27 29 materialId=1 sectionId=1
member 51 frame 29 31 materialId=1 sectionId=1
member 52 frame 10 18 materialId=1 sectionId=1
member 53 frame 18 20 materialId=1 sectionId=1
member 54 frame 20 22 materialId=1 sectionId=1
member 55 frame 12 26 materialId=1 sectionId=1
member 56 frame 26 28 materialId=1 sectionId=1
member 57 frame 28 30 materialId=1 sectionId=1
member 58 frame 9 17 materialId=1 sectionId=1
member 59 frame 17 19 materialId=1 sectionId=1
member 60 frame 19 21 materialId=1 sectionId=1
member 61 frame 10 9 materialId=1 sectionId=2
member 62 frame 12 15 materialId=1 sectionId=2
member 63 frame 13 14 materialId=1 sectionId=2
member 64 frame 13 10 materialId=1 sectionId=2
member 65 frame 18 17 materialId=1 sectionId=2
member 66 frame 20 19 materialId=1 sectionId=2
member 67 frame 22 21 materialId=1 sectionId=2
member 68 frame 26 35 materialId=1 sectionId=2
member 69 frame 28 37 materialId=1 sectionId=2
member 70 frame 30 39 materialId=1 sectionId=2
member 71 frame 27 32 materialId=1 sectionId=2
member 72 frame 29 33 materialId=1 sectionId=2
member 73 frame 31 34 materialId=1 sectionId=2
member 74 frame 27 18 materialId=1 sectionId=2
member 75 frame 29 20 materialId=1 sectionId=2
member 76 frame 31 22 materialId=1 sectionId=2

# Supports: id node type
support 1 1 fixed3d
support 2 2 fixed3d
support 3 3 fixed3d
support 4 4 fixed3d
support 5 5 fixed3d
support 6 6 fixed3d
support 7 7 fixed3d
support 8 8 fixed3d

# Load cases: id type name
case 1 D "LOAD CASE 1"
case 2 L "LOAD CASE 2"

# Combinations: id name case*factor ...
combination 1001 "COMBINATION 1" 1*1.4 2*1.6

# Loads: type id fields
load distributed3d 1 elementId=11 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 2 elementId=13 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 3 elementId=14 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 4 elementId=22 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 5 elementId=23 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 6 elementId=28 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 7 elementId=29 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 8 elementId=31 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 9 elementId=32 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 10 elementId=14 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 11 elementId=31 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 12 elementId=32 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 13 elementId=11 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 14 elementId=13 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 15 elementId=14 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 16 elementId=22 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 17 elementId=23 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 18 elementId=28 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 19 elementId=29 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 20 elementId=31 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 21 elementId=32 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 22 elementId=14 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 23 elementId=31 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 24 elementId=32 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 25 elementId=11 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 26 elementId=13 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 27 elementId=14 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 28 elementId=22 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 29 elementId=23 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 30 elementId=28 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 31 elementId=29 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 32 elementId=31 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 33 elementId=32 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 34 elementId=14 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 35 elementId=31 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 36 elementId=32 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 37 elementId=10 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 38 elementId=12 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 39 elementId=15 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 40 elementId=19 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 41 elementId=20 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 42 elementId=25 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 43 elementId=26 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 44 elementId=34 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 45 elementId=35 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 46 elementId=10 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 47 elementId=12 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 48 elementId=15 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 49 elementId=19 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 50 elementId=20 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 51 elementId=25 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 52 elementId=26 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 53 elementId=34 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 54 elementId=35 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 55 elementId=62 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 56 elementId=64 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 57 elementId=68 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 58 elementId=69 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 59 elementId=74 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 60 elementId=75 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 61 elementId=64 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 62 elementId=74 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 63 elementId=75 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.25 frame="global" caseId=1
load distributed3d 64 elementId=62 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 65 elementId=64 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 66 elementId=68 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 67 elementId=69 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 68 elementId=74 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 69 elementId=75 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 70 elementId=64 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 71 elementId=74 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 72 elementId=75 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 73 elementId=15 qYI=0 qYJ=0 qZI=-3.09431 qZJ=0 a=2.95286 frame="global" caseId=1
load distributed3d 74 elementId=34 qYI=0 qYJ=0 qZI=-3.09431 qZJ=0 a=2.95286 frame="global" caseId=1
load distributed3d 75 elementId=35 qYI=0 qYJ=0 qZI=-3.09431 qZJ=0 a=2.95286 frame="global" caseId=1
load distributed3d 76 elementId=15 qYI=0 qYJ=0 qZI=0 qZJ=-3.09431 b=2.95286 frame="global" caseId=1
load distributed3d 77 elementId=34 qYI=0 qYJ=0 qZI=0 qZJ=-3.09431 b=2.95286 frame="global" caseId=1
load distributed3d 78 elementId=35 qYI=0 qYJ=0 qZI=0 qZJ=-3.09431 b=2.95286 frame="global" caseId=1
load distributed3d 79 elementId=9 qYI=0 qYJ=0 qZI=-2e-6 qZJ=-3.09431 b=2.95286 frame="global" caseId=1
load distributed3d 80 elementId=16 qYI=0 qYJ=0 qZI=-2e-6 qZJ=-3.09431 b=2.95286 frame="global" caseId=1
load distributed3d 81 elementId=17 qYI=0 qYJ=0 qZI=-2e-6 qZJ=-3.09431 b=2.95286 frame="global" caseId=1
load distributed3d 82 elementId=9 qYI=0 qYJ=0 qZI=-3.09431 qZJ=-2e-6 a=2.95286 b=7.90569 frame="global" caseId=1
load distributed3d 83 elementId=16 qYI=0 qYJ=0 qZI=-3.09431 qZJ=-2e-6 a=2.95286 b=7.90569 frame="global" caseId=1
load distributed3d 84 elementId=17 qYI=0 qYJ=0 qZI=-3.09431 qZJ=-2e-6 a=2.95286 b=7.90569 frame="global" caseId=1
load distributed3d 85 elementId=63 qYI=0 qYJ=0 qZI=-3.09431 qZJ=0 a=1.54713 frame="global" caseId=1
load distributed3d 86 elementId=71 qYI=0 qYJ=0 qZI=-3.09431 qZJ=0 a=1.54713 frame="global" caseId=1
load distributed3d 87 elementId=72 qYI=0 qYJ=0 qZI=-3.09431 qZJ=0 a=1.54713 frame="global" caseId=1
load distributed3d 88 elementId=63 qYI=0 qYJ=0 qZI=0 qZJ=-3.09431 b=1.54713 frame="global" caseId=1
load distributed3d 89 elementId=71 qYI=0 qYJ=0 qZI=0 qZJ=-3.09431 b=1.54713 frame="global" caseId=1
load distributed3d 90 elementId=72 qYI=0 qYJ=0 qZI=0 qZJ=-3.09431 b=1.54713 frame="global" caseId=1
load distributed3d 91 elementId=61 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 92 elementId=63 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 93 elementId=65 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 94 elementId=66 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 95 elementId=71 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 96 elementId=72 qYI=0 qYJ=0 qZI=0 qZJ=-4.5 b=2.24997 frame="global" caseId=1
load distributed3d 97 elementId=61 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 98 elementId=63 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 99 elementId=65 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 100 elementId=66 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 101 elementId=71 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 102 elementId=72 qYI=0 qYJ=0 qZI=-4.5 qZJ=-4.5 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 103 elementId=61 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 104 elementId=63 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 105 elementId=65 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 106 elementId=66 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 107 elementId=71 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 108 elementId=72 qYI=0 qYJ=0 qZI=-4.5 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 109 elementId=70 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.25 frame="global" caseId=1
load distributed3d 110 elementId=76 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.25 frame="global" caseId=1
load distributed3d 111 elementId=76 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.25 frame="global" caseId=1
load distributed3d 112 elementId=70 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 113 elementId=76 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 114 elementId=76 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 115 elementId=24 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.24997 frame="global" caseId=1
load distributed3d 116 elementId=30 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.24997 frame="global" caseId=1
load distributed3d 117 elementId=33 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.24997 frame="global" caseId=1
load distributed3d 118 elementId=33 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.24997 frame="global" caseId=1
load distributed3d 119 elementId=24 qYI=0 qYJ=0 qZI=-2.25 qZJ=-2.25 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 120 elementId=30 qYI=0 qYJ=0 qZI=-2.25 qZJ=-2.25 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 121 elementId=33 qYI=0 qYJ=0 qZI=-2.25 qZJ=-2.25 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 122 elementId=33 qYI=0 qYJ=0 qZI=-2.25 qZJ=-2.25 a=2.24997 b=4.25003 frame="global" caseId=1
load distributed3d 123 elementId=24 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 124 elementId=30 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 125 elementId=33 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 126 elementId=33 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=4.25002 frame="global" caseId=1
load distributed3d 127 elementId=21 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.25 frame="global" caseId=1
load distributed3d 128 elementId=27 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.25 frame="global" caseId=1
load distributed3d 129 elementId=36 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.25 frame="global" caseId=1
load distributed3d 130 elementId=21 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 131 elementId=27 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 132 elementId=36 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=2.25 frame="global" caseId=1
load distributed3d 133 elementId=36 qYI=0 qYJ=0 qZI=-1.54715 qZJ=0 a=2.95286 frame="global" caseId=1
load distributed3d 134 elementId=36 qYI=0 qYJ=0 qZI=0 qZJ=-1.54715 b=2.95286 frame="global" caseId=1
load distributed3d 135 elementId=18 qYI=0 qYJ=0 qZI=-1e-6 qZJ=-1.54715 b=2.95286 frame="global" caseId=1
load distributed3d 136 elementId=18 qYI=0 qYJ=0 qZI=-1.54715 qZJ=-9.999999999e-7 a=2.95286 b=7.90569 frame="global" caseId=1
load distributed3d 137 elementId=73 qYI=0 qYJ=0 qZI=-1.54715 qZJ=0 a=1.54713 frame="global" caseId=1
load distributed3d 138 elementId=73 qYI=0 qYJ=0 qZI=0 qZJ=-1.54715 b=1.54713 frame="global" caseId=1
load distributed3d 139 elementId=67 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.24997 frame="global" caseId=1
load distributed3d 140 elementId=73 qYI=0 qYJ=0 qZI=0 qZJ=-2.25 b=2.24997 frame="global" caseId=1
load distributed3d 141 elementId=67 qYI=0 qYJ=0 qZI=-2.25 qZJ=-2.25 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 142 elementId=73 qYI=0 qYJ=0 qZI=-2.25 qZJ=-2.25 a=2.24997 b=4.25 frame="global" caseId=1
load distributed3d 143 elementId=67 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 144 elementId=73 qYI=0 qYJ=0 qZI=-2.25 qZJ=0 a=4.25 frame="global" caseId=1
load distributed3d 145 elementId=11 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 146 elementId=13 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 147 elementId=14 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 148 elementId=22 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 149 elementId=23 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 150 elementId=24 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 151 elementId=28 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 152 elementId=29 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 153 elementId=30 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 154 elementId=31 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 155 elementId=32 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 156 elementId=33 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 157 elementId=14 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 158 elementId=31 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 159 elementId=32 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 160 elementId=33 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 161 elementId=11 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 162 elementId=13 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 163 elementId=14 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 164 elementId=22 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 165 elementId=23 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 166 elementId=24 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 167 elementId=28 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 168 elementId=29 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 169 elementId=30 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 170 elementId=31 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 171 elementId=32 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 172 elementId=33 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 173 elementId=14 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 174 elementId=31 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 175 elementId=32 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 176 elementId=33 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25003 frame="global" caseId=2
load distributed3d 177 elementId=11 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 178 elementId=13 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 179 elementId=14 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 180 elementId=22 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 181 elementId=23 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 182 elementId=24 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 183 elementId=28 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 184 elementId=29 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 185 elementId=30 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 186 elementId=31 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 187 elementId=32 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 188 elementId=33 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 189 elementId=14 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 190 elementId=31 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 191 elementId=32 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 192 elementId=33 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25002 frame="global" caseId=2
load distributed3d 193 elementId=10 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 194 elementId=12 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 195 elementId=15 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 196 elementId=19 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 197 elementId=20 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 198 elementId=21 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 199 elementId=25 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 200 elementId=26 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 201 elementId=27 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 202 elementId=34 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 203 elementId=35 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 204 elementId=36 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 205 elementId=10 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 206 elementId=12 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 207 elementId=15 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 208 elementId=19 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 209 elementId=20 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 210 elementId=21 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 211 elementId=25 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 212 elementId=26 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 213 elementId=27 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 214 elementId=34 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 215 elementId=35 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 216 elementId=36 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 217 elementId=62 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 218 elementId=64 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 219 elementId=68 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 220 elementId=69 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 221 elementId=70 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 222 elementId=74 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 223 elementId=75 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 224 elementId=76 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 225 elementId=64 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 226 elementId=74 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 227 elementId=75 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 228 elementId=76 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.25 frame="global" caseId=2
load distributed3d 229 elementId=62 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 230 elementId=64 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 231 elementId=68 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 232 elementId=69 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 233 elementId=70 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 234 elementId=74 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 235 elementId=75 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 236 elementId=76 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 237 elementId=64 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 238 elementId=74 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 239 elementId=75 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 240 elementId=76 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=2.25 frame="global" caseId=2
load distributed3d 241 elementId=15 qYI=0 qYJ=0 qZI=-3.86788 qZJ=4.440892099e-16 a=2.95286 frame="global" caseId=2
load distributed3d 242 elementId=34 qYI=0 qYJ=0 qZI=-3.86788 qZJ=4.440892099e-16 a=2.95286 frame="global" caseId=2
load distributed3d 243 elementId=35 qYI=0 qYJ=0 qZI=-3.86788 qZJ=4.440892099e-16 a=2.95286 frame="global" caseId=2
load distributed3d 244 elementId=36 qYI=0 qYJ=0 qZI=-3.86788 qZJ=4.440892099e-16 a=2.95286 frame="global" caseId=2
load distributed3d 245 elementId=15 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 246 elementId=34 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 247 elementId=35 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 248 elementId=36 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 249 elementId=9 qYI=0 qYJ=0 qZI=-2.5e-6 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 250 elementId=16 qYI=0 qYJ=0 qZI=-2.5e-6 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 251 elementId=17 qYI=0 qYJ=0 qZI=-2.5e-6 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 252 elementId=18 qYI=0 qYJ=0 qZI=-2.5e-6 qZJ=-3.86788 b=2.95286 frame="global" caseId=2
load distributed3d 253 elementId=9 qYI=0 qYJ=0 qZI=-3.86788 qZJ=-2.5e-6 a=2.95286 b=7.90569 frame="global" caseId=2
load distributed3d 254 elementId=16 qYI=0 qYJ=0 qZI=-3.86788 qZJ=-2.5e-6 a=2.95286 b=7.90569 frame="global" caseId=2
load distributed3d 255 elementId=17 qYI=0 qYJ=0 qZI=-3.86788 qZJ=-2.5e-6 a=2.95286 b=7.90569 frame="global" caseId=2
load distributed3d 256 elementId=18 qYI=0 qYJ=0 qZI=-3.86788 qZJ=-2.5e-6 a=2.95286 b=7.90569 frame="global" caseId=2
load distributed3d 257 elementId=63 qYI=0 qYJ=0 qZI=-3.86788 qZJ=0 a=1.54713 frame="global" caseId=2
load distributed3d 258 elementId=71 qYI=0 qYJ=0 qZI=-3.86788 qZJ=0 a=1.54713 frame="global" caseId=2
load distributed3d 259 elementId=72 qYI=0 qYJ=0 qZI=-3.86788 qZJ=0 a=1.54713 frame="global" caseId=2
load distributed3d 260 elementId=73 qYI=0 qYJ=0 qZI=-3.86788 qZJ=0 a=1.54713 frame="global" caseId=2
load distributed3d 261 elementId=63 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=1.54713 frame="global" caseId=2
load distributed3d 262 elementId=71 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=1.54713 frame="global" caseId=2
load distributed3d 263 elementId=72 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=1.54713 frame="global" caseId=2
load distributed3d 264 elementId=73 qYI=0 qYJ=0 qZI=0 qZJ=-3.86788 b=1.54713 frame="global" caseId=2
load distributed3d 265 elementId=61 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 266 elementId=63 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 267 elementId=65 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 268 elementId=66 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 269 elementId=67 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 270 elementId=71 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 271 elementId=72 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 272 elementId=73 qYI=0 qYJ=0 qZI=0 qZJ=-5.625 b=2.24997 frame="global" caseId=2
load distributed3d 273 elementId=61 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 274 elementId=63 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 275 elementId=65 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 276 elementId=66 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 277 elementId=67 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 278 elementId=71 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 279 elementId=72 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 280 elementId=73 qYI=0 qYJ=0 qZI=-5.625 qZJ=-5.625 a=2.24997 b=4.25 frame="global" caseId=2
load distributed3d 281 elementId=61 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 282 elementId=63 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 283 elementId=65 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 284 elementId=66 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 285 elementId=67 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 286 elementId=71 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 287 elementId=72 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2
load distributed3d 288 elementId=73 qYI=0 qYJ=0 qZI=-5.625 qZJ=0 a=4.25 frame="global" caseId=2

# Constraints: one rigid diaphragm per floor
constraint {"type":"diaphragm","masterNode":9,"slaveNodes":[10,11,12,13,14,15,16],"plane":"XY"}
constraint {"type":"diaphragm","masterNode":17,"slaveNodes":[18,23,26,27,32,35,36],"plane":"XY"}
constraint {"type":"diaphragm","masterNode":19,"slaveNodes":[20,24,28,29,33,37,38],"plane":"XY"}
constraint {"type":"diaphragm","masterNode":21,"slaveNodes":[22,25,30,31,34,39,40],"plane":"XY"}

# Project settings
analysis {"selfWeight":[{"caseId":1,"direction":"Z","factor":-1}]}
`;export{e as default};
