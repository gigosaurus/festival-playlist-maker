#!/usr/bin/env bash
# Deploy the current commit to a server over SSH.
#
#   scripts/deploy.sh user@host
#
# The deploy job in .github/workflows/ci.yml uses this script. You can also run it manually.
# Before the first deploy, run scripts/setup-server.sh on the server.
# The README tells you how (section "Deploy to a server").
#
# Environment:
#   DEPLOY_TARGET     user@host (instead of the argument)
#   DEPLOY_PATH       directory on the server       (default: the directory that
#                     setup-server.sh recorded on the server, else
#                     /opt/festival-playlist-maker)
#   DEPLOY_SSH_PORT   SSH port                      (default 22)
#   DEPLOY_SSH_KEY    private key file to use       (default: your SSH agent/config)
#   KEEP_RELEASES     old releases and database backups to keep (default 5)
#   ALLOW_DIRTY=1     deploy even with uncommitted changes (they are NOT included)
set -euo pipefail

target="${1:-${DEPLOY_TARGET:-}}"
deploy_path="${DEPLOY_PATH:-}"
port="${DEPLOY_SSH_PORT:-22}"
keep="${KEEP_RELEASES:-5}"

die() { echo "error: $*" >&2; exit 1; }

[[ -n "$target" ]] || die "Usage: scripts/deploy.sh user@host. You can also set DEPLOY_TARGET."
[[ "$keep" =~ ^[0-9]+$ && "$keep" -ge 1 ]] || die "KEEP_RELEASES must be a number of 1 or more."

cd "$(git rev-parse --show-toplevel)"

if [[ -n "$(git status --porcelain --untracked-files=no)" && "${ALLOW_DIRTY:-}" != 1 ]]; then
  die "There are uncommitted changes. The deploy uses only the last commit. Commit the changes, or set ALLOW_DIRTY=1."
fi

revision="$(git rev-parse --short=12 HEAD)"
release_id="$(date -u +%Y%m%d%H%M%S)-$revision"

ssh_opts=(-p "$port" -o BatchMode=yes -o ConnectTimeout=15)
if [[ -n "${DEPLOY_SSH_KEY:-}" ]]; then
  ssh_opts+=(-i "$DEPLOY_SSH_KEY" -o IdentitiesOnly=yes)
fi

# setup-server.sh records the deploy directory in this file in the home
# directory of the deploy user. Thus, you give the directory one time only.
# shellcheck disable=SC2088  # the remote shell expands ~
PATH_FILE='~/.config/festival-playlist-maker/deploy-path'

if [[ -z "$deploy_path" ]]; then
  # shellcheck disable=SC2029
  deploy_path="$(ssh "${ssh_opts[@]}" "$target" "cat $PATH_FILE 2>/dev/null || true")" \
    || die "Cannot connect to $target over SSH."
  if [[ -n "$deploy_path" ]]; then
    echo "==> Using the deploy directory that setup-server.sh recorded: $deploy_path"
  else
    deploy_path=/opt/festival-playlist-maker
    echo "==> DEPLOY_PATH is not set, and the server has no recorded deploy directory. Using $deploy_path."
  fi
fi
[[ "$deploy_path" = /* ]] || die "The deploy directory must be an absolute path, not \"$deploy_path\"."

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
tarball="$tmp/$release_id.tar.gz"

echo "==> Making the package for $revision"
git archive --format=tar.gz -o "$tarball" HEAD

q_path="$(printf '%q' "$deploy_path")"

echo "==> Uploading to $target:$deploy_path"
q_tar="$(printf '%q' "$deploy_path/releases/$release_id.tar.gz")"
# The arguments expand on this computer. printf %q quotes them for the remote shell.
# The file goes through ssh, not scp, so the server does not need an SFTP subsystem.
missing="$(printf '%q' "error: $deploy_path does not exist on the server. Run setup-server.sh on the server, or set DEPLOY_PATH to the --path that you gave to setup-server.sh.")"
# shellcheck disable=SC2029
ssh "${ssh_opts[@]}" "$target" "test -d $q_path || { echo $missing >&2; exit 3; }; mkdir -p $q_path/releases && cat > $q_tar" < "$tarball"

echo "==> Starting the release on $target"
# shellcheck disable=SC2029
ssh "${ssh_opts[@]}" "$target" \
  "bash -s -- $q_path $(printf '%q' "$release_id") $(printf '%q' "$revision") $keep" \
  < scripts/remote-activate.sh

echo "==> Deployed $revision"
