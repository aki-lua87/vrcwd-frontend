#!/usr/bin/env bash
# Ubuntu 22.04 (amd64) でシステムにインストールせずに Chromium を起動する。
set -eu
cache="$HOME/.cache/wwms-playwright"
mkdir -p "$cache"
work=$(mktemp -d)
cd "$work"
apt-get download libnspr4 libnss3 libatk1.0-0 libatk-bridge2.0-0 libxcomposite1 libxdamage1 libatspi2.0-0 fonts-noto-color-emoji
for deb in ./*.deb; do
  dpkg-deb -x "$deb" "$cache"
  rm -- "$deb"
done
cd "$cache"
rmdir "$work"
