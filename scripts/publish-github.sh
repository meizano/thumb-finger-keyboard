#!/usr/bin/env bash
set -euo pipefail

# Publishes this PhalanxXR workspace as the new 'main' branch of
# https://github.com/meizano/thumb-finger-keyboard while preserving
# the previous remote 'main' as an alternate branch ('legacy-v1').
# Note: A full snapshot of the previous repo is also preserved in
# ./forks/thumb-finger-keyboard-legacy/ inside 'main'.

REPO_URL="${1:-https://github.com/meizano/thumb-finger-keyboard.git}"
LEGACY_BRANCH="${2:-legacy-v1}"

if [ ! -d ".git" ]; then
  git init -b main
fi

if git remote get-url origin >/dev/null 2>&1; then
  git remote set-url origin "$REPO_URL"
else
  git remote add origin "$REPO_URL"
fi

echo "==> Fetching previous 'main' from $REPO_URL..."
git fetch origin main

echo "==> Preserving previous 'main' on GitHub branch '$LEGACY_BRANCH'..."
git push origin "origin/main:refs/heads/${LEGACY_BRANCH}"

echo "==> Staging and committing PhalanxXR + alternate fork directory..."
git add -A
if ! git diff --cached --quiet; then
  git commit -m "feat: PhalanxXR multi-stack AR/XR keyboard + preserved legacy fork"
fi

echo "==> Pushing new 'main' branch to $REPO_URL..."
git push --force-with-lease origin main

echo "Done! 'main' now hosts PhalanxXR (with ./forks/thumb-finger-keyboard-legacy/) and '${LEGACY_BRANCH}' preserves the previous Git history."
