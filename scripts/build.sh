#!/usr/bin/env bash
set -euo pipefail

RUN=false
SKIP_TESTS=false
SKIP_INSTALL=false
CLEAN=false

usage() {
    cat <<EOF
Usage: ./scripts/build.sh [options]

Options:
  -run, --run               Launch Thoth IDE (Electron) after building
  -skiptests, --skiptests,
  --skip-tests              Skip workspace tests
  -skipinstall, --skip-install
                            Skip npm install even if node_modules is missing
  -clean, --clean           Clean previous build artifacts before building
  -h, --help                Show this help message
EOF
}

while [[ $# -gt 0 ]]; do
    case "$1" in
        -run|--run)
            RUN=true
            shift
            ;;
        -skiptests|--skiptests|--skip-tests)
            SKIP_TESTS=true
            shift
            ;;
        -skipinstall|--skipinstall|--skip-install)
            SKIP_INSTALL=true
            shift
            ;;
        -clean|--clean)
            CLEAN=true
            shift
            ;;
        -h|--help)
            usage
            exit 0
            ;;
        *)
            echo "[ERROR] Unknown argument: $1" >&2
            usage
            exit 1
            ;;
    esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
START_TIME=$(date +%s)

log_step() {
    printf "\n[%s] === %s ===\n" "$(date +%H:%M:%S)" "$1"
}

log_info() {
    printf "[%s] %s\n" "$(date +%H:%M:%S)" "$1"
}

run_cmd() {
    local label="$1"
    shift
    log_info "Executing: $*"
    "$@"
    log_info "$label completed successfully."
}

cd "$REPO_ROOT"

# Ensure Cygwin invokes Windows npm/node cleanly
if command -v npm.cmd >/dev/null 2>&1; then
    NPM_BIN="npm.cmd"
else
    NPM_BIN="npm"
fi

if command -v node.exe >/dev/null 2>&1; then
    NODE_BIN="node.exe"
else
    NODE_BIN="node"
fi

log_step "Thoth IDE Build Pipeline (Cygwin/Bash)"
log_info "Repository Root : $REPO_ROOT"
log_info "Switches        : run=$RUN | skiptests=$SKIP_TESTS | skipinstall=$SKIP_INSTALL | clean=$CLEAN"

log_step "Checking Prerequisites"
log_info "Node.js : $($NODE_BIN -v)"
log_info "npm     : $($NPM_BIN -v)"

if [[ "$CLEAN" == true ]]; then
    log_step "Cleaning Build Artifacts"
    run_cmd "Clean workspaces" "$NPM_BIN" run clean
fi

if [[ "$SKIP_INSTALL" == false && ! -d "$REPO_ROOT/node_modules" ]]; then
    log_step "Installing Dependencies"
    run_cmd "npm install" "$NPM_BIN" install --ignore-scripts
elif [[ "$SKIP_INSTALL" == true ]]; then
    log_info "Skipping dependency installation (-skipinstall)."
else
    log_info "node_modules present; skipping npm install."
fi

log_step "Wiring Thoth Crane/Ibis Icons"
ICON_SRC_DIR="$REPO_ROOT/apps/electron-app/resources/icons"
THEME_STYLE_DIR="$REPO_ROOT/packages/thoth-theme/src/browser/style"
if [[ -f "$ICON_SRC_DIR/thoth-icon.svg" ]]; then
    cp -f "$ICON_SRC_DIR/thoth-icon.svg" "$THEME_STYLE_DIR/thoth-icon.svg"
    log_info "Synced thoth-icon.svg to theme package."
fi

log_step "Building Thoth Workspace Packages"
run_cmd "Build packages" "$NPM_BIN" run build:packages

if [[ "$SKIP_TESTS" == false ]]; then
    log_step "Running Workspace Tests"
    run_cmd "Workspace tests" "$NPM_BIN" test --workspaces --if-present
else
    log_info "Skipping tests (-skiptests)."
fi

log_step "Building Electron Application Bundle"
run_cmd "Build Electron app" "$NPM_BIN" run build:app

BACKEND_ICON_DIR="$REPO_ROOT/apps/electron-app/lib/backend/resources/icons"
if [[ -d "$ICON_SRC_DIR" ]]; then
    mkdir -p "$BACKEND_ICON_DIR"
    cp -f "$ICON_SRC_DIR"/* "$BACKEND_ICON_DIR"/
    log_info "Copied Thoth icons (.svg, .png, .ico) to Electron backend resources."
fi

MEDIA_SRC_DIR="$REPO_ROOT/apps/electron-app/resources/media"
FRONTEND_MEDIA_DIR="$REPO_ROOT/apps/electron-app/lib/frontend/resources/media"
if [[ -d "$MEDIA_SRC_DIR" ]]; then
    mkdir -p "$FRONTEND_MEDIA_DIR"
    cp -f "$MEDIA_SRC_DIR"/* "$FRONTEND_MEDIA_DIR"/
    log_info "Copied Thoth media assets to Electron frontend resources."
fi

ELAPSED=$(( $(date +%s) - START_TIME ))
log_step "Build Succeeded in ${ELAPSED}s"

if [[ "$RUN" == true ]]; then
    log_step "Launching Thoth IDE (Electron)"
    run_cmd "Start Thoth IDE" "$NPM_BIN" start
fi
