param(
    [string]$ProjectId = "geminisprint26del-4638",
    [string]$Region = "asia-south1",
    [string]$ServiceName = "mindsathi-ai",
    [string]$ArtifactRepo = "mindsathi-repo",
    [string]$SecretName = "gemini-api-key",
    [switch]$ConfirmDelete
)

$ErrorActionPreference = "Stop"

if (-not $ConfirmDelete) {
    Write-Warning "Dry-run safety gate: No cloud resources were deleted."
    Write-Host "Re-run with -ConfirmDelete ONLY after hackathon judging is complete:" -ForegroundColor Yellow
    Write-Host "  powershell -ExecutionPolicy Bypass -File scripts/teardown_gcp.ps1 -ProjectId $ProjectId -Region $Region -ConfirmDelete"
    exit 0
}

$GcloudCmd = "gcloud"
if (-not (Get-Command $GcloudCmd -ErrorAction SilentlyContinue)) {
    $Candidate = "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"
    if (Test-Path $Candidate) {
        $GcloudCmd = $Candidate
    } else {
        throw "gcloud CLI not found."
    }
}

Write-Host "==> [1/3] Deleting Cloud Run service '$ServiceName' in $Region..." -ForegroundColor Cyan
& $GcloudCmd run services delete $ServiceName --region=$Region --project=$ProjectId --quiet

Write-Host "==> [2/3] Deleting Artifact Registry repository '$ArtifactRepo' in $Region..." -ForegroundColor Cyan
& $GcloudCmd artifacts repositories delete $ArtifactRepo --location=$Region --project=$ProjectId --quiet

Write-Host "==> [3/3] Deleting Secret Manager secret '$SecretName'..." -ForegroundColor Cyan
& $GcloudCmd secrets delete $SecretName --project=$ProjectId --quiet

Write-Host "Teardown complete for Cloud Run, Artifact Registry, and Secret Manager." -ForegroundColor Green
Write-Host "Note: If you also wish to delete the Firestore (default) database after exporting data, run:" -ForegroundColor Yellow
Write-Host "  gcloud firestore databases delete --database='(default)' --project=$ProjectId"
