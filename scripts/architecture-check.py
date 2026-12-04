#!/usr/bin/env python3
"""
Architecture conformance check (run in CI): the layering rules of the modular monolith,
checked from the project references of every .csproj under src/Backend.

  python3 scripts/architecture-check.py

Rules
  1. A module's Domain references only BuildingBlocks.Abstractions.
  2. A module's Contracts reference nothing.
  3. A module's Application references its own Domain and Contracts, building blocks, and other
     modules' Contracts; never Infrastructure, Api or a host.
  4. A module's Infrastructure and Api reference other modules only through their Contracts.
  5. Building blocks never reference a module or a host.
  6. Nothing references a host.
  7. There are no reference cycles.
Exits 1 with the list of violations.
"""
import pathlib
import re
import sys
import xml.etree.ElementTree as ET

ROOT = pathlib.Path(__file__).resolve().parent.parent
BACKEND = ROOT / "src" / "Backend"


def describe(path):
    """(kind, module, layer) of a project: kind is module, building-block or host."""
    parts = path.relative_to(BACKEND).parts
    name = path.stem
    if parts[0] == "Modules":
        module = parts[1]
        layer = name.split(".")[-1]
        return "module", module, layer
    if parts[0] == "BuildingBlocks":
        return "building-block", None, name.split(".")[-1]
    return "host", None, name


projects = {p.resolve(): p for p in BACKEND.rglob("*.csproj") if "obj" not in p.parts and "bin" not in p.parts}
references = {}
for path in projects:
    tree = ET.parse(path)
    refs = []
    for ref in tree.iter("ProjectReference"):
        include = ref.get("Include", "").replace("\\", "/")
        refs.append((path.parent / include).resolve())
    references[path] = refs

violations = []


def name(p):
    return p.stem


for project, refs in references.items():
    kind, module, layer = describe(project)
    for ref in refs:
        if ref not in references:
            violations.append(f"{name(project)} references a missing project {ref}")
            continue
        rkind, rmodule, rlayer = describe(ref)
        rule = None
        if rkind == "host":
            rule = "6: nothing references a host"
        elif kind == "building-block" and rkind == "module":
            rule = "5: building blocks never reference a module"
        elif kind == "module":
            same = rmodule == module
            if layer == "Domain" and not (rkind == "building-block" and rlayer == "Abstractions"):
                rule = "1: Domain references only BuildingBlocks.Abstractions"
            elif layer == "Contracts":
                rule = "2: Contracts reference nothing"
            elif layer == "Application" and rkind == "module" and (rlayer in ("Infrastructure", "Api") or (not same and rlayer != "Contracts")):
                rule = "3: Application references its Domain/Contracts, building blocks and other modules' Contracts only"
            elif layer in ("Infrastructure", "Api") and rkind == "module" and not same and rlayer != "Contracts":
                rule = "4: other modules only through their Contracts"
        if rule:
            violations.append(f"{name(project)} -> {name(ref)}  (rule {rule})")

# 7: cycles
state = {}


def visit(node, stack):
    state[node] = "visiting"
    for ref in references.get(node, []):
        if state.get(ref) == "visiting":
            cycle = stack[stack.index(ref):] + [ref] if ref in stack else [node, ref]
            violations.append("cycle: " + " -> ".join(name(p) for p in cycle) + "  (rule 7)")
        elif ref not in state and ref in references:
            visit(ref, stack + [ref])
    state[node] = "done"


for project in references:
    if project not in state:
        visit(project, [project])

# Every project is in the solution.
solution = (ROOT / "Dekovino.sln").read_text(encoding="utf-8-sig")
listed = {pathlib.Path(m.replace("\\", "/")).name for m in re.findall(r'"([^"]+\.csproj)"', solution)}
for project in references:
    if project.name not in listed:
        violations.append(f"{name(project)} is not in Dekovino.sln")

print(f"{len(references)} projects, {sum(len(r) for r in references.values())} references checked")
for v in violations:
    print("VIOLATION", v)
sys.exit(1 if violations else 0)
