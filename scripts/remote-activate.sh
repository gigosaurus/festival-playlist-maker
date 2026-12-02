#!/usr/bin/env bash
# Start a release on the server. deploy.sh sends this script to the server
# through SSH. Do not run it on your computer.
#
#   bash -s -- DEPLOY_PATH RELEASE_ID REVISION KEEP_RELEASES < remote-activate.sh
#
# The script:
#   1. Extracts the uploaded package into releases/RELEASE_ID.
#   2. Builds the image festival-playlist-maker:REVISION.
#   3. Makes a backup of the database, if the application runs.
#   4. Points the "current" link to the release and starts the container.
#   5. Checks that the application answers. If it does not answer, it starts
#      the previous release again.
#   6. Removes old releases, their images and old database backups.
set -euo pipefail

deploy_path="$1"
release_id="$2"
revision="$3"
keep="$4"

die() { echo "error: $*" >&2; exit 1; }

cd "$deploy_path"
release_dir="$deploy_path/releases/$release_id"
tarball="$release_dir.tar.gz"
env_file="$deploy_path/.env"

[[ -f "$tarball" ]] || die "The package $tarball does not exist."
[[ -f "$env_file" ]] || die "$env_file does not exist. Run setup-server.sh, then add the settings to $env_file."
grep -Eq '^SPOTIFY_REDIRECT_URI=.+' "$env_file" \
  || die "SPOTIFY_REDIRECT_URI in $env_file has no value. Set it to the HTTPS address of the application."
docker compose version > /dev/null 2>&1 || die "Docker Compose is not available to $(id -un). Run setup-server.sh to check the server."

# Only one deploy at a time can change the releases and the container.
if command -v flock > /dev/null; then
  exec 9> "$deploy_path/.deploy.lock"
  flock --nonblock 9 || die "A different deploy runs on this server. Try again when it is complete."
fi

# The project name in compose.yaml is fixed, so each release uses the same
# container and the same database volume.
compose() {
  local dir="$1" tag="$2"
  shift 2
  IMAGE_TAG="$tag" docker compose --project-directory "$dir" --env-file "$env_file" \
    -f "$dir/compose.yaml" "$@"
}

app_answers() {
  local dir="$1" tag="$2"
  compose "$dir" "$tag" exec -T app node -e \
    'fetch(`http://127.0.0.1:${process.env.PORT}/`).then((r) => process.exit(r.ok ? 0 : 1), () => process.exit(1))' \
    > /dev/null 2>&1
}

wait_until_app_answers() {
  local dir="$1" tag="$2"
  for _ in $(seq 60); do
    if app_answers "$dir" "$tag"; then
      return 0
    fi
    sleep 1
  done
  return 1
}

echo "--> Extracting the release $release_id"
mkdir -p "$release_dir"
tar -xzf "$tarball" -C "$release_dir"
rm -f "$tarball"
echo "$revision" > "$release_dir/REVISION"

echo "--> Building the image festival-playlist-maker:$revision"
compose "$release_dir" "$revision" build --pull

previous_dir=""
previous_revision=""
if [[ -L current ]]; then
  previous_dir="$(readlink -f current)"
  previous_revision="$(cat "$previous_dir/REVISION" 2>/dev/null || true)"
fi

# The new release can change the database schema when it starts. The backup
# lets you return to the database of the previous release.
backup=""
if [[ -n "$(compose "$release_dir" "$revision" ps --quiet --status running app)" ]]; then
  backup="/data/backups/$release_id.sqlite"
  echo "--> Making a backup of the database: $backup (on the database volume)"
  compose "$release_dir" "$revision" exec -T app node -e '
    const fs = require("node:fs");
    const { DatabaseSync, backup } = require("node:sqlite");
    fs.mkdirSync("/data/backups", { recursive: true });
    const database = new DatabaseSync(process.env.DATABASE_PATH, { readOnly: true });
    backup(database, process.argv[1]).finally(() => database.close());
  ' "$backup"
else
  echo "--> The application does not run, so there is no database backup."
fi

echo "--> Starting the release"
ln -sfn "releases/$release_id" current.new
mv -T current.new current
compose "$release_dir" "$revision" up --detach --remove-orphans

echo "--> Checking that the application answers"
if ! wait_until_app_answers "$release_dir" "$revision"; then
  echo "error: The application did not answer in 60 seconds. The last lines of the log:" >&2
  compose "$release_dir" "$revision" logs --tail 50 app >&2 || true
  if [[ -n "$previous_dir" && -n "$previous_revision" && -d "$previous_dir" ]]; then
    echo "--> Starting the previous release $(basename "$previous_dir") again" >&2
    ln -sfn "releases/$(basename "$previous_dir")" current.new
    mv -T current.new current
    compose "$previous_dir" "$previous_revision" up --detach --remove-orphans
    if [[ -n "$backup" ]]; then
      echo "If the new release changed the database schema, the previous release can fail." >&2
      echo "The database before the deploy is $backup on the database volume." >&2
    fi
  fi
  exit 1
fi

echo "--> Removing old releases"
# The release names start with the UTC time, so the sort order is the deploy order.
mapfile -t releases < <(find releases -mindepth 1 -maxdepth 1 -type d -printf '%f\n' | sort -r)
kept_revisions=()
for i in "${!releases[@]}"; do
  dir="releases/${releases[$i]}"
  if (( i <= keep )); then
    kept_revisions+=("$(cat "$dir/REVISION" 2>/dev/null || true)")
  fi
done
for i in "${!releases[@]}"; do
  (( i > keep )) || continue
  dir="releases/${releases[$i]}"
  old_revision="$(cat "$dir/REVISION" 2>/dev/null || true)"
  rm -rf "$dir"
  if [[ -n "$old_revision" && ! " ${kept_revisions[*]} " =~ " $old_revision " ]]; then
    docker image rm "festival-playlist-maker:$old_revision" > /dev/null 2>&1 || true
  fi
done

echo "--> Removing old database backups"
# The backups are /data/backups/RELEASE_ID.sqlite on the database volume.
# The release IDs start with the UTC time, so a reverse sort puts the newest first.
# The script keeps the newest KEEP_RELEASES backups and removes the others.
mapfile -t backups < <(compose "$release_dir" "$revision" exec -T app \
  find /data/backups -maxdepth 1 -type f -name '*.sqlite' | sort -r)
for old_backup in "${backups[@]:keep}"; do
  echo "    Removing $old_backup"
  compose "$release_dir" "$revision" exec -T app rm -- "$old_backup"
done

echo "--> The release $release_id runs"
