import json
import math
import struct
from pathlib import Path


def build_parts():
    parts = []

    def add_tube(name, points, radii, segments=18, scale_y=0.72, scale_z=1.05, color=(0.82, 0.62, 0.49, 1.0), metallic=0.04, roughness=0.72):
        source_points, source_radii = points, radii
        points, radii = [], []
        samples_per_segment = 8
        for i in range(len(source_points) - 1):
            p0 = source_points[max(0, i - 1)]
            p1 = source_points[i]
            p2 = source_points[i + 1]
            p3 = source_points[min(len(source_points) - 1, i + 2)]
            r0 = source_radii[max(0, i - 1)]
            r1 = source_radii[i]
            r2 = source_radii[i + 1]
            r3 = source_radii[min(len(source_radii) - 1, i + 2)]
            for sample in range(samples_per_segment):
                t = sample / samples_per_segment
                t2, t3 = t * t, t * t * t
                points.append(tuple(
                    0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * t +
                           (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t2 +
                           (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t3)
                    for k in range(3)
                ))
                radii.append(0.5 * ((2 * r1) + (-r0 + r2) * t +
                                    (2 * r0 - 5 * r1 + 4 * r2 - r3) * t2 +
                                    (-r0 + 3 * r1 - 3 * r2 + r3) * t3))
        points.append(source_points[-1])
        radii.append(source_radii[-1])

        tangents = []
        for i, point in enumerate(points):
            before = points[max(0, i - 1)]
            after = points[min(len(points) - 1, i + 1)]
            tangent = tuple(after[k] - before[k] for k in range(3))
            length = math.sqrt(sum(value * value for value in tangent)) or 1.0
            tangents.append(tuple(value / length for value in tangent))

        vertices, normals, uvs, indices = [], [], [], []
        for i, (point, radius) in enumerate(zip(points, radii)):
            tangent = tangents[i]
            basis = (
                tangent[1] * 0.0 - tangent[2],
                tangent[2] * 0.0 - tangent[0] * 0.0,
                tangent[0],
            )
            length = math.sqrt(sum(value * value for value in basis))
            if length < 1e-4:
                basis = (tangent[1], -tangent[0], 0.0)
                length = math.sqrt(sum(value * value for value in basis)) or 1.0
            basis = tuple(value / length for value in basis)
            normal_basis = (
                basis[1] * tangent[2] - basis[2] * tangent[1],
                basis[2] * tangent[0] - basis[0] * tangent[2],
                basis[0] * tangent[1] - basis[1] * tangent[0],
            )

            for j in range(segments + 1):
                u = j / segments
                angle = u * math.pi * 2
                ca, sa = math.cos(angle), math.sin(angle)
                dx = (basis[0] * ca + normal_basis[0] * sa) * radius
                dy = (basis[1] * ca + normal_basis[1] * sa) * radius * scale_y
                dz = (basis[2] * ca + normal_basis[2] * sa) * radius * scale_z
                vertices.append((point[0] + dx, point[1] + dy, point[2] + dz))
                nlen = math.sqrt(dx * dx + dy * dy + dz * dz) or 1.0
                normals.append((dx / nlen, dy / nlen, dz / nlen))
                uvs.append((u, i / max(1, len(points) - 1)))

        stride = segments + 1
        for i in range(len(points) - 1):
            for j in range(segments):
                a, b = i * stride + j, (i + 1) * stride + j
                c, d = (i + 1) * stride + j + 1, i * stride + j + 1
                indices.extend((a, b, d, b, c, d))
        parts.append(dict(name=name, verts=vertices, normals=normals, uvs=uvs, indices=indices, color=color, metallic=metallic, roughness=roughness))

    def add_sphere(name, center, rx, ry, rz, seg_u=20, seg_v=14, color=(0.82, 0.62, 0.49, 1.0), metallic=0.04, roughness=0.72):
        vertices, normals, uvs, indices = [], [], [], []
        for i in range(seg_v + 1):
            v = i / seg_v
            phi = v * math.pi
            sp, cp = math.sin(phi), math.cos(phi)
            for j in range(seg_u + 1):
                u = j / seg_u
                theta = u * math.pi * 2
                st, ct = math.sin(theta), math.cos(theta)
                nx, ny, nz = sp * ct, cp, sp * st
                vertices.append((center[0] + nx * rx, center[1] + ny * ry, center[2] + nz * rz))
                length = math.sqrt((nx / rx) ** 2 + (ny / ry) ** 2 + (nz / rz) ** 2) or 1.0
                normals.append(((nx / rx) / length, (ny / ry) / length, (nz / rz) / length))
                uvs.append((u, v))
        stride = seg_u + 1
        for i in range(seg_v):
            for j in range(seg_u):
                a, b = i * stride + j, (i + 1) * stride + j
                c, d = (i + 1) * stride + j + 1, i * stride + j + 1
                indices.extend((a, d, b, b, d, c))
        parts.append(dict(name=name, verts=vertices, normals=normals, uvs=uvs, indices=indices, color=color, metallic=metallic, roughness=roughness))

    add_sphere("Pedestal_Base", (0, -0.95, 0), 2.1, 0.08, 2.1, 48, 8, (0.12, 0.15, 0.20, 1), 0.35, 0.55)
    points = [(-1.65, -0.35, 0), (-1.1, -0.30, 0), (-0.35, -0.14, 0), (0.55, -0.30, 0), (1.28, -0.40, 0)]
    radii = [0.56, 0.54, 0.52, 0.50, 0.44]
    add_tube("Epidermis_Foot", points, radii, scale_y=0.9, color=(0.79, 0.61, 0.45, 1), roughness=0.82)
    add_sphere("Epidermis_Heel", (-1.68, -0.34, 0), 0.58, 0.46, 0.52, color=(0.72, 0.58, 0.36, 1), roughness=0.90)
    add_tube("Epidermis_Ankle", [(-1.35, -0.15, 0), (-1.45, 0.55, 0), (-1.55, 1.35, 0)], [0.46, 0.40, 0.36], scale_y=1, scale_z=0.95, color=(0.81, 0.63, 0.50, 1), roughness=0.75)
    toes = [
        ((1.72, -0.43, 0.36), 0.20, 0.15, 0.18), ((1.78, -0.46, 0.12), 0.16, 0.12, 0.14),
        ((1.72, -0.47, -0.10), 0.14, 0.11, 0.13), ((1.62, -0.48, -0.31), 0.12, 0.10, 0.11),
        ((1.48, -0.50, -0.48), 0.10, 0.09, 0.10),
    ]
    for index, (center, rx, ry, rz) in enumerate(toes, 1):
        add_sphere(f"Epidermis_Toe_{index}", center, rx, ry, rz, color=(0.80, 0.62, 0.48, 1), roughness=0.78)
    add_tube("Dermis_Shell", points, [r * 0.90 for r in radii], color=(0.72, 0.28, 0.28, 1), roughness=0.58)
    add_tube("Subcutis_Shell", points, [r * 0.80 for r in radii], color=(0.85, 0.70, 0.39, 1), roughness=0.80)
    add_tube("Muscles_Arch", [(-1.55, -0.35, 0), (-0.4, -0.24, 0), (1.05, -0.38, 0)], [0.30, 0.26, 0.22], color=(0.56, 0.12, 0.13, 1), roughness=0.62)
    add_tube("Tendon_Achilles", [(-1.72, -0.18, 0), (-1.62, 0.45, 0), (-1.52, 1.25, 0)], [0.11, 0.09, 0.08], color=(0.90, 0.86, 0.78, 1), roughness=0.45)
    add_sphere("Bone_Calcaneus", (-1.52, -0.35, 0), 0.36, 0.24, 0.26, color=(0.92, 0.89, 0.82, 1), roughness=0.42)
    add_sphere("Bone_Talus", (-1.05, -0.05, 0), 0.26, 0.20, 0.24, color=(0.92, 0.89, 0.82, 1), roughness=0.42)
    add_tube("Bone_Tibia", [(-1.28, 0.05, 0.04), (-1.45, 1.35, 0.04)], [0.17, 0.15], color=(0.92, 0.89, 0.82, 1), roughness=0.42)
    for index, z in enumerate([0.32, 0.12, -0.08, -0.28, -0.44], 1):
        add_tube(f"Bone_Ray_{index}", [(-0.45, -0.20, z * 0.6), (0.65, -0.34, z * 0.9), (1.55, -0.45, z)], [0.065, 0.055, 0.045], color=(0.92, 0.89, 0.82, 1), roughness=0.42)
    return parts


def export_glb(parts, output):
    binary = bytearray()
    accessors, views, meshes, nodes, materials = [], [], [], [], []

    def add_buffer(data, fmt, target, count, kind, extra=None):
        offset = len(binary)
        raw = struct.pack(fmt, *data)
        binary.extend(raw)
        binary.extend(b"\0" * ((4 - len(binary) % 4) % 4))
        view_index = len(views)
        views.append({"buffer": 0, "byteOffset": offset, "byteLength": len(raw), "target": target})
        accessor_index = len(accessors)
        accessor = {"bufferView": view_index, "componentType": 5125 if target == 34963 else 5126, "count": count, "type": kind}
        if extra:
            accessor.update(extra)
        accessors.append(accessor)
        return accessor_index

    for part in parts:
        positions = [value for vertex in part["verts"] for value in vertex]
        normals = [value for normal in part["normals"] for value in normal]
        uvs = [value for uv in part["uvs"] for value in uv]
        mesh_index = len(meshes)
        primitive = {
            "attributes": {
                "POSITION": add_buffer(positions, f"<{len(positions)}f", 34962, len(part["verts"]), "VEC3", {
                    "min": [min(vertex[axis] for vertex in part["verts"]) for axis in range(3)],
                    "max": [max(vertex[axis] for vertex in part["verts"]) for axis in range(3)],
                }),
                "NORMAL": add_buffer(normals, f"<{len(normals)}f", 34962, len(part["normals"]), "VEC3"),
                "TEXCOORD_0": add_buffer(uvs, f"<{len(uvs)}f", 34962, len(part["uvs"]), "VEC2"),
            },
            "indices": add_buffer(part["indices"], f"<{len(part['indices'])}I", 34963, len(part["indices"]), "SCALAR"),
            "material": mesh_index,
        }
        meshes.append({"name": part["name"], "primitives": [primitive]})
        nodes.append({"name": part["name"], "mesh": mesh_index})
        materials.append({
            "name": part["name"] + "_Mat",
            "pbrMetallicRoughness": {
                "baseColorFactor": list(part["color"]),
                "metallicFactor": part["metallic"],
                "roughnessFactor": part["roughness"],
            },
            "doubleSided": True,
        })

    document = {
        "asset": {"version": "2.0", "generator": "PodiatryFootAtlasGLB"},
        "scene": 0,
        "scenes": [{"name": "FootAtlasScene", "nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": materials,
        "buffers": [{"byteLength": len(binary)}],
        "bufferViews": views,
        "accessors": accessors,
    }
    json_chunk = json.dumps(document, separators=(",", ":")).encode("utf-8")
    json_chunk += b" " * ((4 - len(json_chunk) % 4) % 4)
    binary_chunk = bytes(binary)
    total_length = 12 + 8 + len(json_chunk) + 8 + len(binary_chunk)
    glb = (
        struct.pack("<III", 0x46546C67, 2, total_length)
        + struct.pack("<II", len(json_chunk), 0x4E4F534A) + json_chunk
        + struct.pack("<II", len(binary_chunk), 0x004E4942) + binary_chunk
    )
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(glb)


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    target = root / "assets" / "foot_atlas_layers.glb"
    export_glb(build_parts(), target)
    print(f"Wrote {target}")
