$ErrorActionPreference = "Stop"

param(
  [string]$Message = "sync: update project files"
)

git add .

$hasChanges = git diff --cached --name-only
if ([string]::IsNullOrWhiteSpace($hasChanges)) {
  Write-Host "No changes to commit."
  exit 0
}

git commit -m $Message
git push
