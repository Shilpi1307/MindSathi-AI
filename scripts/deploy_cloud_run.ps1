param(
    [string]$ProjectId = "geminisprint26del-4638",
    [string]$Region = "asia-south1",
    [string]$ServiceName = "mindsathi-ai",
    [string]$ArtifactRepo = "mindsathi-repo",
    [string]$Tag = "v0.2.0"
)

$ErrorActionPreference = "Stop"
$AppRoot = Resolve-Path "$PSScriptRoot\.."

$GcloudCmd = "gcloud"
if (-not (Get-Command $GcloudCmd -ErrorAction SilentlyContinue)) {
    $Candidate = "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"
    if (Test-Path $Candidate) {
        $GcloudCmd = $Candidate
    } else {
        throw "gcloud CLI not found."
    }
}

Write-Host "==> [1/3] Running mandatory pre-deploy secret scan..." -ForegroundColor Cyan
$Files = Get-ChildItem $AppRoot -Recurse -File | Where-Object {
    $_.FullName -notmatch "\\(__pycache__|\.pytest_cache|\.venv)\\" -and $_.Name -ne ".env"
}
$SecretHits = $Files | Select-String -Pattern "AIza[0-9A-Za-z\-_]{35}|BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY|""type""\s*:\s*""service_account""" -AllMatches
if ($SecretHits.Count -gt 0) {
    throw "Pre-deploy secret scan failed! Found $($SecretHits.Count) potential secret match(es)."
}
Write-Host "Secret scan clean ($($Files.Count) files checked, 0 hits)." -ForegroundColor Green

$ImageUri = "$Region-docker.pkg.dev/$ProjectId/$ArtifactRepo/${ServiceName}:$Tag"
Write-Host "==> [2/3] Building and pushing container image ($ImageUri)..." -ForegroundColor Cyan
& $GcloudCmd builds submit $AppRoot --tag=$ImageUri --project=$ProjectId --quiet

$ProjectInfo = & $GcloudCmd projects describe $ProjectId --format="json(projectNumber)" | ConvertFrom-Json
$RuntimeSa = "$($ProjectInfo.projectNumber)-compute@developer.gserviceaccount.com"

Write-Host "==> [3/3] Deploying $ServiceName to Cloud Run ($Region)..." -ForegroundColor Cyan
& $GcloudCmd run deploy $ServiceName `
    --image=$ImageUri `
    --region=$Region `
    --project=$ProjectId `
    --port=8080 `
    --memory=512Mi `
    --cpu=1 `
    --min-instances=0 `
    --max-instances=3 `
    --concurrency=40 `
    --timeout=60 `
    --no-invoker-iam-check `
    --service-account=$RuntimeSa `
    --set-env-vars="GOOGLE_CLOUD_PROJECT=$ProjectId,GOOGLE_CLOUD_LOCATION=global,GOOGLE_GENAI_USE_ENTERPRISE=true,GEMINI_MODEL=gemini-4-hydrogen,FIRESTORE_BACKEND=firestore" `
    --quiet

$LiveUrl = & $GcloudCmd run services describe $ServiceName --region=$Region --project=$ProjectId --format="value(status.url)"
Write-Host "Deployed successfully! Live URL: $LiveUrl" -ForegroundColor Green
