#!/bin/zsh
# PermissionRequest only. Store just the session ID and signal by the file's modification time.
set -eu
umask 077
dir="$HOME/Library/Application Support/WhiteDragonPet"
id=$(/usr/bin/plutil -extract session_id raw -o - -)
[[ "$id" =~ '^[a-fA-F0-9-]{36}$' ]] || exit 0
mkdir -p "$dir"
tmp=$(mktemp "$dir/request.XXXXXX")
printf '%s\n' "$id" > "$tmp"
mv -f "$tmp" "$dir/permission-event"
