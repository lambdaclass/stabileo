"""Assemble a solve_json input for planar trusses. Use SI geometry and kN."""


def solver_input(nodes, edges, areas_m2, vertical_kn, roller=10):
    if (
        not 0 < roller < len(nodes)
        or len(vertical_kn) != len(nodes)
        or len(edges) != len(areas_m2)
    ):
        raise ValueError("Invalid truss model dimensions")
    model = {
        "nodes": {
            str(i): {"id": i, "x": x, "z": z} for i, (x, z) in enumerate(nodes, 1)
        },
        "elements": {
            str(i): {
                "id": i,
                "type": "truss",
                "nodeI": int(a) + 1,
                "nodeJ": int(b) + 1,
                "materialId": 1,
                "sectionId": i,
            }
            for i, (a, b) in enumerate(edges, 1)
        },
        "sections": {
            str(i): {"id": i, "a": a, "iz": 1e-4} for i, a in enumerate(areas_m2, 1)
        },
        "materials": {"1": {"id": 1, "e": 200000.0, "nu": 0.3}},
        "supports": {
            "1": {"id": 1, "nodeId": 1, "type": "pinned"},
            "2": {"id": 2, "nodeId": roller + 1, "type": "rollerX"},
        },
    }
    model["loads"] = [
        {"type": "nodal", "data": {"nodeId": i, "fx": 0, "fz": p, "my": 0}}
        for i, p in enumerate(vertical_kn, 1)
    ]
    return model
