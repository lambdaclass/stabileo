using ACadSharp;
using ACadSharp.Entities;
using ACadSharp.IO;
using ACadSharp.Tables;
using ACadSharp.Types.Units;
using CSMath;

var outDir = args.Length > 0 ? args[0] : "out";
Directory.CreateDirectory(outDir);

var versions = new[] { ACadVersion.AC1015, ACadVersion.AC1018, ACadVersion.AC1024, ACadVersion.AC1032 };
foreach (var v in versions) Write(House(1.0, UnitsType.Meters), $"house-{v}.dwg", v);
Write(House(1.0, UnitsType.Meters), "house-AC1018.dxf", ACadVersion.AC1018);
Write(House(1000.0, UnitsType.Millimeters), "house-mm-AC1018.dwg", ACadVersion.AC1018);
Write(House(1.0 / 0.0254, UnitsType.Inches), "house-in-AC1032.dwg", ACadVersion.AC1032);
Write(House(1.0, UnitsType.Millimeters), "house-lying-mm-AC1018.dwg", ACadVersion.AC1018);
Write(HouseInBlock(), "house-in-block-AC1032.dwg", ACadVersion.AC1032);
Write(TwoStoreys(), "two-storeys-AC1032.dwg", ACadVersion.AC1032);
Write(TwoStoreys(), "two-storeys-AC1018.dxf", ACadVersion.AC1018);

void Write(CadDocument doc, string name, ACadVersion version)
{
    doc.Header.Version = version;
    var stamp = new DateTime(2026, 12, 25, 12, 0, 0, DateTimeKind.Utc);
    doc.Header.CreateDateTime = stamp;
    doc.Header.UpdateDateTime = stamp;
    doc.Header.UniversalCreateDateTime = stamp;
    doc.Header.UniversalUpdateDateTime = stamp;
    doc.Header.TotalEditingTime = TimeSpan.Zero;
    doc.Header.UserElapsedTimeSpan = TimeSpan.Zero;
    var n = 0;
    foreach (var f in typeof(ACadSharp.Header.CadHeader).GetFields(System.Reflection.BindingFlags.Instance | System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public))
        if (f.FieldType == typeof(Guid)) f.SetValue(doc.Header, new Guid($"5ab1e0c0-0000-4000-8000-{++n:D12}"));
    var path = Path.Combine(outDir, name);
    if (name.EndsWith(".dxf")) DxfWriter.Write(path, doc, false);
    else DwgWriter.Write(path, doc);
    Console.WriteLine($"{name} {new FileInfo(path).Length}");
}

static Layer L(CadDocument doc, string name, bool frozen = false)
{
    if (doc.Layers.TryGetValue(name, out var found)) return found;
    var layer = new Layer(name);
    if (frozen) layer.Flags |= LayerFlags.Frozen;
    doc.Layers.Add(layer);
    return layer;
}

static Line Ln(Layer layer, double x1, double y1, double x2, double y2) =>
    new Line(new XYZ(x1, y1, 0), new XYZ(x2, y2, 0)) { Layer = layer };

static LwPolyline Rect(Layer layer, double x0, double y0, double x1, double y1)
{
    var p = new LwPolyline { Layer = layer, IsClosed = true };
    p.Vertices.Add(new LwPolyline.Vertex(new XY(x0, y0)));
    p.Vertices.Add(new LwPolyline.Vertex(new XY(x1, y0)));
    p.Vertices.Add(new LwPolyline.Vertex(new XY(x1, y1)));
    p.Vertices.Add(new LwPolyline.Vertex(new XY(x0, y1)));
    return p;
}

static TextEntity Txt(Layer layer, double x, double y, string value, double h) =>
    new TextEntity { Layer = layer, InsertPoint = new XYZ(x, y, 0), Value = value, Height = h };

static double Rad(double deg) => deg * Math.PI / 180.0;

// Every coordinate is in metres and written by hand; `s` turns metres into the drawing's unit.
static CadDocument House(double s, UnitsType units)
{
    var doc = new CadDocument();
    doc.Header.InsUnits = units;
    var walls = L(doc, "A-MUROS");
    var doors = L(doc, "A-PUERTAS");
    var windows = L(doc, "A-VENTANAS");
    var text = L(doc, "A-TEXTO");
    var columns = L(doc, "S-COLUMNAS");
    var furniture = L(doc, "A-MOBILIARIO");
    var hidden = L(doc, "A-OCULTA", frozen: true);
    var legend = L(doc, "A-LEYENDA");
    var notes = L(doc, "A-NOTAS");
    var zero = doc.Layers["0"];
    var ms = doc.ModelSpace;

    void W(double x1, double y1, double x2, double y2) => ms.Entities.Add(Ln(walls, x1 * s, y1 * s, x2 * s, y2 * s));
    // South wall: entrance 2.0–3.0, window 7.0–8.2.
    W(0, 0, 2, 0); W(3, 0, 7, 0); W(8.2, 0, 10, 0);
    W(0.2, 0.2, 2, 0.2); W(3, 0.2, 7, 0.2); W(8.2, 0.2, 9.8, 0.2);
    W(2, 0, 2, 0.2); W(3, 0, 3, 0.2); W(7, 0, 7, 0.2); W(8.2, 0, 8.2, 0.2);
    // East wall: window 2.0–3.5.
    W(10, 0, 10, 2); W(10, 3.5, 10, 6);
    W(9.8, 0.2, 9.8, 2); W(9.8, 3.5, 9.8, 5.8);
    W(9.8, 2, 10, 2); W(9.8, 3.5, 10, 3.5);
    // North wall: window 1.5–2.7.
    W(0, 6, 1.5, 6); W(2.7, 6, 10, 6);
    W(0.2, 5.8, 1.5, 5.8); W(2.7, 5.8, 9.8, 5.8);
    W(1.5, 5.8, 1.5, 6); W(2.7, 5.8, 2.7, 6);
    // West wall.
    W(0, 0, 0, 6); W(0.2, 0.2, 0.2, 5.8);

    // A door: hinge at the origin, the leaf open along +x, the swing from the leaf to +y. 0.8 m drawn.
    var door80 = new BlockRecord("PUERTA 80");
    door80.Entities.Add(Ln(zero, 0, 0, 0.8 * s, 0));
    door80.Entities.Add(new Arc { Layer = zero, Center = XYZ.Zero, Radius = 0.8 * s, StartAngle = 0, EndAngle = Rad(90) });
    doc.BlockRecords.Add(door80);

    // The interior wall x = 6.0, 0.15 thick, door 2.0–2.9, drawn about its own centre (6, 3) on layer 0.
    var core = new BlockRecord("NUCLEO");
    void C(double x1, double y1, double x2, double y2) => core.Entities.Add(Ln(zero, x1 * s, y1 * s, x2 * s, y2 * s));
    C(-0.075, -2.8, -0.075, -1.0); C(-0.075, -0.1, -0.075, 2.8);
    C(0.075, -2.8, 0.075, -1.0); C(0.075, -0.1, 0.075, 2.8);
    C(-0.075, -1.0, 0.075, -1.0); C(-0.075, -0.1, 0.075, -0.1);
    core.Entities.Add(new Insert(door80) { Layer = doors, InsertPoint = new XYZ(0.075 * s, -1.0 * s, 0), XScale = 1.125, YScale = 1.125, ZScale = 1.125 });
    doc.BlockRecords.Add(core);
    ms.Entities.Add(new Insert(core) { Layer = walls, InsertPoint = new XYZ(6 * s, 3 * s, 0) });

    // Entrance door 2.0–3.0 on the façade: a leaf, no swing.
    var dDoor = new BlockRecord("D-DOOR");
    dDoor.Entities.Add(Rect(zero, 0, 0, 1.0 * s, 0.05 * s));
    doc.BlockRecords.Add(dDoor);
    ms.Entities.Add(new Insert(dDoor) { Layer = doors, InsertPoint = new XYZ(2 * s, 0, 0) });

    // A window drawn 1.0 m wide across a 0.2 m wall.
    var window = new BlockRecord("VENTANA");
    window.Entities.Add(Ln(zero, 0, 0, 1.0 * s, 0));
    window.Entities.Add(Ln(zero, 0, 0.1 * s, 1.0 * s, 0.1 * s));
    window.Entities.Add(Ln(zero, 0, 0.2 * s, 1.0 * s, 0.2 * s));
    doc.BlockRecords.Add(window);
    var window150 = new BlockRecord("WINDOW-150");
    window150.Entities.Add(Ln(zero, 0, 0, 1.5 * s, 0));
    window150.Entities.Add(Ln(zero, 0, 0.1 * s, 1.5 * s, 0.1 * s));
    window150.Entities.Add(Ln(zero, 0, 0.2 * s, 1.5 * s, 0.2 * s));
    doc.BlockRecords.Add(window150);
    // South 7.0–8.2: stretched to 1.2 m. East 2.0–3.5: turned 90°. North 1.5–2.7: mirrored.
    ms.Entities.Add(new Insert(window) { Layer = windows, InsertPoint = new XYZ(7 * s, 0, 0), XScale = 1.2, YScale = 1, ZScale = 1 });
    ms.Entities.Add(new Insert(window150) { Layer = windows, InsertPoint = new XYZ(10 * s, 2 * s, 0), Rotation = Rad(90) });
    ms.Entities.Add(new Insert(window) { Layer = windows, InsertPoint = new XYZ(2.7 * s, 5.8 * s, 0), XScale = -1.2, YScale = 1, ZScale = 1 });

    // Four 0.30 × 0.30 columns from one array insert, 9.7 m by 5.7 m apart.
    var col = new BlockRecord("COL30");
    col.Entities.Add(Rect(zero, -0.15 * s, -0.15 * s, 0.15 * s, 0.15 * s));
    doc.BlockRecords.Add(col);
    ms.Entities.Add(new Insert(col) { Layer = columns, InsertPoint = new XYZ(0.15 * s, 0.15 * s, 0), ColumnCount = 2, ColumnSpacing = 9.7 * s, RowCount = 2, RowSpacing = 5.7 * s });

    // Furniture: a round table with four chairs, and a bed.
    var table = new BlockRecord("MESA REDONDA");
    table.Entities.Add(new Circle { Layer = zero, Center = XYZ.Zero, Radius = 0.5 * s });
    foreach (var (cx, cy) in new[] { (0.75, 0.0), (-0.75, 0.0), (0.0, 0.75), (0.0, -0.75) })
        table.Entities.Add(new Circle { Layer = zero, Center = new XYZ(cx * s, cy * s, 0), Radius = 0.2 * s });
    doc.BlockRecords.Add(table);
    ms.Entities.Add(new Insert(table) { Layer = furniture, InsertPoint = new XYZ(3 * s, 3 * s, 0) });
    var bed = new BlockRecord("CAMA");
    bed.Entities.Add(Rect(zero, -0.7 * s, -0.95 * s, 0.7 * s, 0.95 * s));
    doc.BlockRecords.Add(bed);
    ms.Entities.Add(new Insert(bed) { Layer = furniture, InsertPoint = new XYZ(8 * s, 4.5 * s, 0) });

    ms.Entities.Add(Txt(text, 2.5 * s, 4.5 * s, "ESTAR", 0.25 * s));
    ms.Entities.Add(Txt(text, 7.5 * s, 1.5 * s, "DORMITORIO", 0.25 * s));
    ms.Entities.Add(Ln(hidden, 0.2 * s, 3 * s, 5.925 * s, 3 * s));
    ms.Entities.Add(new Insert(window) { Layer = legend, InsertPoint = new XYZ(20 * s, -5 * s, 0) });
    ms.Entities.Add(Txt(legend, 20 * s, -4 * s, "REFERENCIAS", 0.25 * s));
    ms.Entities.Add(Txt(notes, 0, -2 * s, "Ñandú: baño, sí", 0.25 * s));
    return doc;
}

// The same house drawn inside one block, laid turned 30° about its base point (0, 0) at (100, 50).
static CadDocument HouseInBlock()
{
    var inner = House(1.0, UnitsType.Meters);
    var doc = new CadDocument();
    doc.Header.InsUnits = UnitsType.Meters;
    var map = new Dictionary<string, Layer>();
    foreach (var l in inner.Layers) if (l.Name != "0") map[l.Name] = L(doc, l.Name, l.Flags.HasFlag(LayerFlags.Frozen));
    var plan = new BlockRecord("PLANO");
    var blocks = new Dictionary<string, BlockRecord>();
    BlockRecord Copy(BlockRecord src)
    {
        if (blocks.TryGetValue(src.Name, out var done)) return done;
        var b = new BlockRecord(src.Name);
        blocks[src.Name] = b;
        foreach (var e in src.Entities) b.Entities.Add(CopyEntity(e));
        doc.BlockRecords.Add(b);
        return b;
    }
    Entity CopyEntity(Entity e)
    {
        var layer = e.Layer.Name == "0" ? doc.Layers["0"] : map[e.Layer.Name];
        switch (e)
        {
            case Insert ins:
                return new Insert(Copy(ins.Block)) { Layer = layer, InsertPoint = ins.InsertPoint, XScale = ins.XScale, YScale = ins.YScale, ZScale = ins.ZScale, Rotation = ins.Rotation, ColumnCount = ins.ColumnCount, RowCount = ins.RowCount, ColumnSpacing = ins.ColumnSpacing, RowSpacing = ins.RowSpacing };
            case Line ln: return new Line(ln.StartPoint, ln.EndPoint) { Layer = layer };
            case Arc a: return new Arc { Layer = layer, Center = a.Center, Radius = a.Radius, StartAngle = a.StartAngle, EndAngle = a.EndAngle };
            case Circle c: return new Circle { Layer = layer, Center = c.Center, Radius = c.Radius };
            case LwPolyline p:
                var q = new LwPolyline { Layer = layer, IsClosed = p.IsClosed };
                foreach (var v in p.Vertices) q.Vertices.Add(new LwPolyline.Vertex(v.Location));
                return q;
            case TextEntity t: return new TextEntity { Layer = layer, InsertPoint = t.InsertPoint, Value = t.Value, Height = t.Height };
            default: throw new InvalidOperationException(e.ObjectName);
        }
    }
    foreach (var e in inner.ModelSpace.Entities) plan.Entities.Add(CopyEntity(e));
    doc.BlockRecords.Add(plan);
    doc.ModelSpace.Entities.Add(new Insert(plan) { Layer = doc.Layers["0"], InsertPoint = new XYZ(100, 50, 0), Rotation = Rad(30) });
    return doc;
}

// Two storeys side by side, 8 × 6 m each, the upper one 15 m to the right: a straight stair in the
// lower one, its well a void in the upper one, six columns in each.
static CadDocument TwoStoreys()
{
    var doc = new CadDocument();
    doc.Header.InsUnits = UnitsType.Meters;
    var walls = L(doc, "MUROS");
    var stair = L(doc, "ESCALERA");
    var voids = L(doc, "HUECOS");
    var columns = L(doc, "COLUMNAS");
    var text = L(doc, "TEXTOS");
    var doors = L(doc, "PUERTAS");
    var zero = doc.Layers["0"];
    var ms = doc.ModelSpace;
    var col = new BlockRecord("C25");
    col.Entities.Add(Rect(zero, -0.125, -0.125, 0.125, 0.125));
    doc.BlockRecords.Add(col);
    var door = new BlockRecord("PUERTA");
    door.Entities.Add(Ln(zero, 0, 0, 0.9, 0));
    door.Entities.Add(new Arc { Layer = zero, Center = XYZ.Zero, Radius = 0.9, StartAngle = 0, EndAngle = Rad(90) });
    doc.BlockRecords.Add(door);

    foreach (var (dx, title, upper) in new[] { (0.0, "PLANTA BAJA", false), (15.0, "PLANTA ALTA", true) })
    {
        void W(double x1, double y1, double x2, double y2) => ms.Entities.Add(Ln(walls, x1 + dx, y1, x2 + dx, y2));
        // Outer walls 0.2 thick, outer faces 0..8 × 0..6; the lower storey's door 1.0–1.9 on the south wall.
        if (upper) { W(0, 0, 8, 0); W(0.2, 0.2, 7.8, 0.2); }
        else { W(0, 0, 1.0, 0); W(1.9, 0, 8, 0); W(0.2, 0.2, 1.0, 0.2); W(1.9, 0.2, 7.8, 0.2); W(1.0, 0, 1.0, 0.2); W(1.9, 0, 1.9, 0.2); }
        W(8, 0, 8, 6); W(7.8, 0.2, 7.8, 5.8);
        W(0, 6, 8, 6); W(0.2, 5.8, 7.8, 5.8);
        W(0, 0, 0, 6); W(0.2, 0.2, 0.2, 5.8);
        if (!upper) ms.Entities.Add(new Insert(door) { Layer = doors, InsertPoint = new XYZ(1.0 + dx, 0.2, 0), Rotation = 0 });
        foreach (var (cx, cy) in new[] { (0.1, 0.1), (4.0, 0.1), (7.9, 0.1), (0.1, 5.9), (4.0, 5.9), (7.9, 5.9) })
            ms.Entities.Add(new Insert(col) { Layer = columns, InsertPoint = new XYZ(cx + dx, cy, 0) });
        // The stair well 5.0–6.2 × 1.5–4.5: twelve treads 0.25 apart below, a void above.
        if (!upper)
        {
            ms.Entities.Add(Ln(stair, 5.0 + dx, 1.5, 5.0 + dx, 4.5));
            ms.Entities.Add(Ln(stair, 6.2 + dx, 1.5, 6.2 + dx, 4.5));
            for (var k = 0; k <= 12; k++) ms.Entities.Add(Ln(stair, 5.0 + dx, 1.5 + 0.25 * k, 6.2 + dx, 1.5 + 0.25 * k));
        }
        else ms.Entities.Add(Rect(voids, 5.0 + dx, 1.5, 6.2 + dx, 4.5));
        ms.Entities.Add(Txt(text, 2.0 + dx, 3.0, upper ? "DORMITORIO" : "ESTAR", 0.25));
        ms.Entities.Add(Txt(text, 2.5 + dx, -1.0, title, 0.4));
    }
    return doc;
}
