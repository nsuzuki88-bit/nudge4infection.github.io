#!/usr/bin/env bash
# BCW×COM-B のオフライン版 ZIP（download/bcw-offline.zip）を作る。
# 実行: bash tools/build-offline.sh   （リポジトリ直下で）
set -euo pipefail
cd "$(dirname "$0")/.."
NAME=BCW-COM-B-offline
TMP=$(mktemp -d)
mkdir -p "$TMP/$NAME/manual"
cp bcw.html bcw-data.js bcw-logic.js LICENSE.txt "$TMP/$NAME/"
cp -r vendor "$TMP/$NAME/"
rm -f "$TMP/$NAME/vendor/README.md"
cp manual/bcw-manual.docx "$TMP/$NAME/manual/"
cp tools/offline-README.txt "$TMP/$NAME/README.txt"
mkdir -p download
rm -f download/bcw-offline.zip
# -X: 余分な属性を付けない／-D: フォルダ項目を入れない（中身の日時は固定しない）
(cd "$TMP" && zip -qrXD "$OLDPWD/download/bcw-offline.zip" "$NAME")
rm -rf "$TMP"
echo "wrote download/bcw-offline.zip"
