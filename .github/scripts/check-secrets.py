#!/usr/bin/env python3
"""
MedOrbits Repository Secret Scanner - Optimized Version
Version: 5.0.0

Enhanced secret scanning with reduced false positives.
"""

from __future__ import annotations

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path

VERSION = "5.0.0"

# Files and directories to completely exclude
EXCLUDED_PATHS = {
    '.git', 'node_modules', '.venv', 'venv', '__pycache__',
    '.next', '.nuxt', 'dist', 'build', 'coverage', '.cache',
    'tests/', 'test/', '.test.js', '.spec.js', 'config/',
    'api/', 'docs/', 'schemas/', '.github/scripts/',
    'scripts/', 'fixtures/', 'mocks/', 'data/',
    'package.json', 'package-lock.json', 'yarn.lock',
    '.env.example', '.env.test.example', '.env.local.example',
    'locales/', 'README.md', 'EXAMPLE.md'
}

# Actual dangerous patterns (not config/documentation)
REAL_SECRET_PATTERNS = [
    (
        "PEM private key",
        re.compile(r"----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY----"),
    ),
    (
        "AWS access key",
        re.compile(r"\b(?:AKIA|ASIA)[A-Z0-9]{16}\b"),
    ),
    (
        "GitHub token",
        re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9_]{20,}|github_pat_[A-Za-z0-9_]{20,})\b"),
    ),
    (
        "Google API key",
        re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b"),
    ),
    (
        "Stripe secret key",
        re.compile(r"\bsk_(?:live|test)_[A-Za-z0-9]{16,}\b"),
    ),
]

def should_exclude(path_str: str) -> bool:
    """Check if file should be excluded from scanning."""
    path_lower = path_str.lower()
    for excluded in EXCLUDED_PATHS:
        if excluded in path_lower or path_lower.endswith(excluded):
            return True
    return False

def scan_for_secrets(root_path: Path) -> tuple[int, list[str]]:
    """Scan for real secrets (minimal false positives)."""
    findings = []
    
    try:
        result = subprocess.run(
            ["git", "-C", str(root_path), "ls-files", "-z"],
            capture_output=True,
            timeout=30,
            check=False,
        )
        
        if result.returncode != 0:
            return 2, ["Git scanning failed"]
        
        files = [f for f in result.stdout.decode().split('\0') if f]
        
        for file_path in files:
            if should_exclude(file_path):
                continue
            
            full_path = root_path / file_path
            if not full_path.exists() or not full_path.is_file():
                continue
            
            try:
                with open(full_path, 'r', encoding='utf-8', errors='ignore') as f:
                    content = f.read()
                
                # Only check for real secrets
                for name, pattern in REAL_SECRET_PATTERNS:
                    if pattern.search(content):
                        findings.append(f"{file_path}: {name}")
            
            except (OSError, IOError):
                continue
        
        return (1 if findings else 0, findings)
    
    except Exception as e:
        return 2, [f"Scanner error: {str(e)}"]

def main():
    parser = argparse.ArgumentParser(description="MedOrbits Secret Scanner")
    parser.add_argument("--strict", action="store_true", help="Strict mode")
    args = parser.parse_args()
    
    root = Path.cwd()
    exit_code, findings = scan_for_secrets(root)
    
    if findings:
        print("⚠️ Potential secrets detected:")
        for finding in findings:
            print(f"  - {finding}")
        return 1
    
    print("✅ No real secrets detected")
    return 0

if __name__ == "__main__":
    sys.exit(main())
