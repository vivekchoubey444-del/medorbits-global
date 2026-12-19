#!/usr/bin/env bash

# =============================================================================
# MEDORBITS GLOBAL
# Local AI Code Generator Installer
# Version: 1.0.0
# =============================================================================

set -Eeuo pipefail

PROJECT_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || pwd)"
TOOLS_DIR="$PROJECT_ROOT/tools"
VENV_DIR="$PROJECT_ROOT/.venv-ai"
MODEL="${OLLAMA_MODEL:-qwen2.5-coder:7b}"
OLLAMA_URL="http://127.0.0.1:11434"

log() {
    printf '\n[MEDORBITS] %s\n' "$1"
}

fail() {
    printf '\n[ERROR] %s\n' "$1" >&2
    exit 1
}

command_exists() {
    command -v "$1" >/dev/null 2>&1
}

OS="$(uname -s)"

log "Starting local AI installation"
log "Project: $PROJECT_ROOT"

# ---------------------------------------------------------------------------
# 1. Verify prerequisites
# ---------------------------------------------------------------------------

command_exists python3 || fail "Python 3 is required."
command_exists git || fail "Git is required."

PYTHON_VERSION="$(python3 -c 'import sys; print("%d.%d" % sys.version_info[:2])')"

log "Python version: $PYTHON_VERSION"

python3 -c '
import sys
if sys.version_info < (3, 10):
    raise SystemExit("Python 3.10 or newer is required.")
'

# ---------------------------------------------------------------------------
# 2. Create project directories
# ---------------------------------------------------------------------------

mkdir -p \
    "$TOOLS_DIR" \
    "$PROJECT_ROOT/logs/ai" \
    "$PROJECT_ROOT/data/ai" \
    "$PROJECT_ROOT/.github"

# ---------------------------------------------------------------------------
# 3. Install Ollama
# ---------------------------------------------------------------------------

if ! command_exists ollama; then

    log "Installing Ollama"

    case "$OS" in
        Linux)
            command_exists curl || fail "curl is required."
            curl -fsSL https://ollama.com/install.sh | sh
            ;;

        Darwin)
            if command_exists brew; then
                brew install ollama
            else
                fail "Install Homebrew first: https://brew.sh"
            fi
            ;;

        *)
            fail "Unsupported operating system: $OS"
            ;;
    esac
else
    log "Ollama is already installed"
fi

# ---------------------------------------------------------------------------
# 4. Start Ollama server
# ---------------------------------------------------------------------------

if ! curl -fsS "$OLLAMA_URL/api/tags" >/dev/null 2>&1; then

    log "Starting Ollama server"

    if command_exists systemctl && [ "$OS" = "Linux" ]; then
        if systemctl is-active --quiet ollama; then
            :
        elif command_exists sudo; then
            sudo systemctl start ollama || true
        fi
    fi

    if ! curl -fsS "$OLLAMA_URL/api/tags" >/dev/null 2>&1; then
        nohup ollama serve \
            > "$PROJECT_ROOT/logs/ai/ollama.log" 2>&1 &

        for attempt in $(seq 1 30); do
            if curl -fsS "$OLLAMA_URL/api/tags" >/dev/null 2>&1; then
                break
            fi
            sleep 2
        done
    fi
fi

curl -fsS "$OLLAMA_URL/api/tags" >/dev/null \
    || fail "Ollama server did not start. Check logs/ai/ollama.log."

# ---------------------------------------------------------------------------
# 5. Download coding model
# ---------------------------------------------------------------------------

log "Downloading model: $MODEL"

ollama pull "$MODEL"

# ---------------------------------------------------------------------------
# 6. Create isolated Python environment
# ---------------------------------------------------------------------------

log "Creating Python virtual environment"

if [ ! -d "$VENV_DIR" ]; then
    python3 -m venv "$VENV_DIR"
fi

# shellcheck disable=SC1091
source "$VENV_DIR/bin/activate"

python -m pip install --upgrade pip

# ---------------------------------------------------------------------------
# 7. Install Python dependencies
# ---------------------------------------------------------------------------

python -m pip install --upgrade \
    requests \
    python-dotenv

# ---------------------------------------------------------------------------
# 8. Create local AI configuration
# ---------------------------------------------------------------------------

CONFIG_FILE="$PROJECT_ROOT/.env.ai.local"

if [ ! -f "$CONFIG_FILE" ]; then
    cat > "$CONFIG_FILE" <<EOF
OLLAMA_URL=http://127.0.0.1:11434/api/generate
OLLAMA_MODEL=$MODEL
AI_MODE=local
AI_API_KEY=
AI_TIMEOUT=600
EOF

    chmod 600 "$CONFIG_FILE"
fi

# ---------------------------------------------------------------------------
# 9. Verify model availability
# ---------------------------------------------------------------------------

log "Checking installed models"

ollama list

# ---------------------------------------------------------------------------
# 10. Verify generation
# ---------------------------------------------------------------------------

log "Testing local model"

python - <<PY
import json
import urllib.request

url = "$OLLAMA_URL/api/generate"

payload = {
    "model": "$MODEL",
    "prompt": "Write a Python function named health_check that returns True. Return code only.",
    "stream": False
}

request = urllib.request.Request(
    url,
    data=json.dumps(payload).encode(),
    headers={"Content-Type": "application/json"}
)

with urllib.request.urlopen(request, timeout=600) as response:
    result = json.loads(response.read().decode())

if not result.get("response", "").strip():
    raise SystemExit("Model returned an empty response.")

print("Local AI generation successful.")
PY

# ---------------------------------------------------------------------------
# 11. Add local configuration to Git ignore
# ---------------------------------------------------------------------------

GITIGNORE="$PROJECT_ROOT/.gitignore"

touch "$GITIGNORE"

for entry in ".venv-ai/" ".env.ai.local" "logs/ai/" "*.ai-tmp" "*.py.bak"; do
    if ! grep -Fxq "$entry" "$GITIGNORE"; then
        printf '%s\n' "$entry" >> "$GITIGNORE"
    fi
done

# ---------------------------------------------------------------------------
# 12. Installation summary
# ---------------------------------------------------------------------------

log "INSTALLATION COMPLETED"

printf '\n'
printf '%s\n' \
    "Project: $PROJECT_ROOT" \
    "Model: $MODEL" \
    "Python environment: $VENV_DIR" \
    "Ollama URL: $OLLAMA_URL" \
    "Configuration: $CONFIG_FILE" \
    "Logs: logs/ai/ollama.log"

printf '\n'
printf '%s\n' \
    "Next: Run your AI code generator using the project's Python environment."
