ROOT_CONNECTOR.py

MEDORBITS CENTRAL REPOSITORY & PROJECT CONNECTOR

Python 3.10+

Run from the MEDORBITS root directory:

python ROOT_CONNECTOR.py

from pathlib import Path
import os
import json
import subprocess
import hashlib
import datetime
import re

ROOT = Path(file).resolve().parent

OUTPUT = ROOT / "ROOT_SYSTEM"
OUTPUT.mkdir(exist_ok=True)

EXCLUDED = {
".git", "node_modules", "pycache",
".venv", "venv", "dist", "build",
".next", ".nuxt", "coverage",
".idea", ".pytest_cache"
}

REPO_MARKERS = {
".git", "package.json", "pyproject.toml",
"Cargo.toml", "go.mod", "pom.xml",
"composer.json"
}

def log(message):
print(f"[ROOT CONNECTOR] {message}")

def scan_directories():
directories = []
repositories = []

for current, dirs, files in os.walk(ROOT):
    dirs[:] = [
        d for d in dirs
        if d not in EXCLUDED
        and Path(current, d) != OUTPUT
    ]
    current_path = Path(current)
    if current_path == ROOT:
        continue
    relative = current_path.relative_to(ROOT).as_posix()
    directories.append(relative)
    markers = REPO_MARKERS.intersection(
        set(dirs) | set(files)
    )
    if markers:
        repositories.append({
            "name": current_path.name,
            "path": relative,
            "markers": sorted(markers),
            "git_repository": (
                (current_path / ".git").exists()
            )
        })
return directories, repositories

def scan_files():
result = []

for current, dirs, files in os.walk(ROOT):
    dirs[:] = [
        d for d in dirs
        if d not in EXCLUDED
        and Path(current, d) != OUTPUT
    ]
    for filename in files:
        path = Path(current) / filename
        if path == Path(__file__):
            continue
        try:
            stat = path.stat()
            result.append({
                "name": filename,
                "path": path.relative_to(ROOT).as_posix(),
                "extension": path.suffix.lower(),
                "size": stat.st_size,
                "is_symlink": path.is_symlink()
            })
        except (OSError, ValueError):
            continue
return result

def check_symlinks():
broken = []

for current, dirs, files in os.walk(ROOT):
    dirs[:] = [
        d for d in dirs
        if d not in EXCLUDED
        and Path(current, d) != OUTPUT
    ]
    for name in dirs + files:
        path = Path(current) / name
        if path.is_symlink() and not path.exists():
            broken.append(
                str(path.relative_to(ROOT))
            )
return broken

def detect_project_configs():
configs = [
"package.json",
"requirements.txt",
"pyproject.toml",
"Pipfile",
"Cargo.toml",
"go.mod",
"composer.json",
"tsconfig.json",
"vite.config.js",
"vite.config.ts",
"webpack.config.js",
"next.config.js",
"next.config.ts",
"Dockerfile",
"docker-compose.yml",
"docker-compose.yaml"
]

found = []
for config in configs:
    for path in ROOT.rglob(config):
        if any(part in EXCLUDED for part in path.parts):
            continue
        if OUTPUT in path.parents:
            continue
        found.append({
            "name": config,
            "path": path.relative_to(ROOT).as_posix()
        })
return found

def generate_workspace(repositories):
folders = [{"path": "."}]

for repo in repositories:
    path = repo["path"]
    if path != ".":
        folders.append({"path": path})
workspace = {
    "folders": folders,
    "settings": {
        "files.exclude": {
            "**/node_modules": True,
            "**/__pycache__": True,
            "**/.git": True
        },
        "search.exclude": {
            "**/node_modules": True,
            "**/dist": True,
            "**/build": True
        }
    }
}
destination = ROOT / "MEDORBITS.code-workspace"
destination.write_text(
    json.dumps(workspace, indent=4),
    encoding="utf-8"
)
log("VS Code workspace generated.")

def generate_inventory(directories, files):
lines = [
"# MEDORBITS PROJECT INVENTORY",
"",
f"Generated: {datetime.datetime.now().isoformat()}",
"",
"## DIRECTORIES",
""
]

for directory in sorted(directories):
    lines.append(f"- `{directory}`")
lines += ["", "## FILES", ""]
for file in sorted(files, key=lambda x: x["path"]):
    lines.append(
        f"- `{file['path']}` ({file['size']} bytes)"
    )
destination = OUTPUT / "PROJECT_INVENTORY.md"
destination.write_text(
    "\n".join(lines),
    encoding="utf-8"
)

def generate_dependency_report():
dependencies = []

for package in ROOT.rglob("package.json"):
    if any(part in EXCLUDED for part in package.parts):
        continue
    if OUTPUT in package.parents:
        continue
    try:
        data = json.loads(
            package.read_text(encoding="utf-8")
        )
        dependencies.append({
            "project": package.parent.relative_to(ROOT).as_posix(),
            "name": data.get("name"),
            "dependencies": data.get("dependencies", {}),
            "devDependencies": data.get("devDependencies", {})
        })
    except (OSError, json.JSONDecodeError):
        log(f"Invalid package.json: {package}")
return dependencies

def generate_hash(path):
digest = hashlib.sha256()

try:
    with open(path, "rb") as file:
        for chunk in iter(
            lambda: file.read(1024 * 1024), b""
        ):
            digest.update(chunk)
    return digest.hexdigest()
except OSError:
    return None

def generate_reports():
log("Starting full project scan...")

directories, repositories = scan_directories()
files = scan_files()
broken_links = check_symlinks()
configs = detect_project_configs()
dependencies = generate_dependency_report()
manifest = {
    "project": ROOT.name,
    "root": str(ROOT),
    "generated_at": datetime.datetime.now().isoformat(),
    "summary": {
        "directories": len(directories),
        "files": len(files),
        "repositories": len(repositories),
        "configurations": len(configs),
        "broken_symlinks": len(broken_links)
    },
    "repositories": repositories,
    "directories": directories,
    "files": files,
    "configurations": configs,
    "dependencies": dependencies,
    "broken_symlinks": broken_links
}
manifest_path = OUTPUT / "workspace-map.json"
manifest_path.write_text(
    json.dumps(manifest, indent=4),
    encoding="utf-8"
)
generate_inventory(directories, files)
generate_workspace(repositories)
log("Project scan completed.")
print("\n========== MEDORBITS REPORT ==========")
print("Root:", ROOT)
print("Directories:", len(directories))
print("Files:", len(files))
print("Repositories:", len(repositories))
print("Configurations:", len(configs))
print("Broken symlinks:", len(broken_links))
print("======================================")
print("\nGenerated files:")
print("ROOT_SYSTEM/workspace-map.json")
print("ROOT_SYSTEM/PROJECT_INVENTORY.md")
print("MEDORBITS.code-workspace")

if name == "main":
generate_reports()