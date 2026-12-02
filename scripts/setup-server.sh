#!/usr/bin/env bash
# Prepare a server for scripts/deploy.sh. Run this script on the server, as
# the user that deploy.sh logs in as. Run it again at any time: it does not
# change a setting that exists.
#
#   bash setup-server.sh [--path DIRECTORY]
#
# The default directory is /opt/festival-playlist-maker. If the user cannot
# make the directory, the script uses sudo.
set -euo pipefail

deploy_path=/opt/festival-playlist-maker

die() { echo "error: $*" >&2; exit 1; }

while [[ $# -gt 0 ]]; do
  case "$1" in
    --path) [[ $# -ge 2 ]] || die "--path needs a directory."; deploy_path="$2"; shift 2 ;;
    --path=*) deploy_path="${1#--path=}"; shift ;;
    -h|--help) sed -n '2,10p' "$0"; exit 0 ;;
    *) die "Unknown argument: $1" ;;
  esac
done
[[ "$deploy_path" = /* ]] || die "The deploy directory must be an absolute path, not \"$deploy_path\"."

user="$(id -un)"

echo "==> Checking the programs"
for program in docker tar bash; do
  command -v "$program" > /dev/null || die "$program is not installed. Install it, then run this script again."
done
docker compose version > /dev/null 2>&1 \
  || die "The Docker Compose plugin is not installed. Install docker-compose-plugin, then run this script again."
docker info > /dev/null 2>&1 \
  || die "$user cannot use Docker. Add $user to the docker group (sudo usermod -aG docker $user), log in again, then run this script again."
command -v flock > /dev/null \
  || echo "warning: flock is not installed. Two deploys at the same time can then conflict." >&2

echo "==> Making the deploy directory $deploy_path"
if ! mkdir -p "$deploy_path/releases" 2> /dev/null; then
  sudo mkdir -p "$deploy_path/releases"
  sudo chown -R "$user": "$deploy_path"
fi
[[ -w "$deploy_path" ]] || die "$user cannot write to $deploy_path. Change the owner, or use a different --path."

env_file="$deploy_path/.env"
if [[ -f "$env_file" ]]; then
  echo "==> $env_file exists. The script does not change it."
else
  echo "==> Making $env_file"
  (
    umask 077
    cat > "$env_file" << 'EOF'
# The settings of Festival Playlist Maker. The README tells you each value.
SPOTIFY_CLIENT_ID=
ADMIN_SPOTIFY_USER_ID=
# The HTTPS address of the application, for example https://playlists.your-domain/log-in/callback.
SPOTIFY_REDIRECT_URI=
CLASHFINDER_USERNAME=
CLASHFINDER_PRIVATE_KEY=
MUSICBRAINZ_CONTACT=
SETLIST_FM_API_KEY=
DOWNLOAD_APP_KEY=
# The port on 127.0.0.1 for the reverse proxy. The default is 3000.
HOST_PORT=
EOF
  )
fi
chmod 600 "$env_file"

config_dir="$HOME/.config/festival-playlist-maker"
mkdir -p "$config_dir"
echo "$deploy_path" > "$config_dir/deploy-path"
echo "==> Recorded the deploy directory in $config_dir/deploy-path"

cat << EOF

The server is ready. Do these steps:
  1. Add the settings to $env_file.
  2. Set SPOTIFY_REDIRECT_URI to the HTTPS address of the application.
  3. Add the same redirect URI to the Spotify developer app.
  4. Configure the reverse proxy to send the requests to http://127.0.0.1:\${HOST_PORT:-3000}.
  5. On your computer, run: scripts/deploy.sh $user@<server>
EOF
