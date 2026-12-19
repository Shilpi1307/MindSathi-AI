param(
    [string]$ProjectId = "geminisprint26del-4638",
    [string]$Region = "asia-south1",
    [string]$ServiceAccountName = "mindsathi-run-sa",
    [string]$ArtifactRepo = "mindsathi-repo",
    [string]$SecretName = "gemini-api-key",
    [string]$EnvFilePath = "$PSScriptRoot\..\.env"
)

$ErrorActionPreference = "Stop"

# Resolve gcloud binary (supports current shell before PATH refresh)
$GcloudCmd = "gcloud"
if (-not (Get-Command $GcloudCmd -ErrorAction SilentlyContinue)) {
    $Candidate = "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd"
    if (Test-Path $Candidate) {
        $GcloudCmd = $Candidate
    } else {
        throw "gcloud CLI not found. Install Google.CloudSDK via winget first."
    }
}

Write-Host "==> [1/7] Checking active gcloud authentication..." -ForegroundColor Cyan
$Accounts = & $GcloudCmd auth list --limit=10 --format=json | ConvertFrom-Json
$ActiveAccount = $Accounts | Where-Object { $_.status -eq "ACTIVE" }
if (-not $ActiveAccount) {
    Write-Host "No active gcloud account found. Launching browser login (sign in with your hackathon GCP account)..." -ForegroundColor Yellow
    & $GcloudCmd auth login --update-adc --quiet
} else {
    Write-Host "Authenticated as: $($ActiveAccount.account)" -ForegroundColor Green
}

Write-Host "==> [2/7] Configuring project ($ProjectId) and region ($Region)..." -ForegroundColor Cyan
& $GcloudCmd config set core/project $ProjectId --quiet
& $GcloudCmd config set run/region $Region --quiet
& $GcloudCmd config set artifacts/location $Region --quiet
& $GcloudCmd auth application-default set-quota-project $ProjectId --quiet
$ProjectInfo = & $GcloudCmd projects describe $ProjectId --format="json(projectId,projectNumber,name,lifecycleState)" | ConvertFrom-Json
$ProjectNumber = $ProjectInfo.projectNumber
Write-Host "Project verified: $($ProjectInfo.name) ($ProjectId / #$ProjectNumber) [$($ProjectInfo.lifecycleState)]" -ForegroundColor Green

Write-Host "==> [3/7] Enabling required Google Cloud APIs (idempotent)..." -ForegroundColor Cyan
$RequiredApis = @(
    "aiplatform.googleapis.com",
    "run.googleapis.com",
    "cloudbuild.googleapis.com",
    "artifactregistry.googleapis.com",
    "firestore.googleapis.com",
    "secretmanager.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com"
)
& $GcloudCmd services enable @RequiredApis --project=$ProjectId --quiet

Write-Host "==> [4/7] Ensuring runtime Service Account & checking sandbox IAM boundaries..." -ForegroundColor Cyan
$SaEmail = "$ServiceAccountName@$ProjectId.iam.gserviceaccount.com"
$ExistingSa = & $GcloudCmd iam service-accounts list --project=$ProjectId --filter="email:$SaEmail" --limit=5 --format=json | ConvertFrom-Json
if (-not $ExistingSa -or $ExistingSa.Count -eq 0) {
    & $GcloudCmd iam service-accounts create $ServiceAccountName `
        --display-name="MindSathi Cloud Run Runtime SA" `
        --description="Least-privilege runtime identity for MindSathi AI on Cloud Run" `
        --project=$ProjectId `
        --quiet
} else {
    Write-Host "Service account $SaEmail already exists." -ForegroundColor Green
}

$RuntimeSaForCloudRun = $SaEmail
$RuntimeRoles = @(
    "roles/aiplatform.user",
    "roles/datastore.user",
    "roles/logging.logWriter"
)
foreach ($Role in $RuntimeRoles) {
    $ErrorActionPreference = "Continue"
    $Out = & $GcloudCmd projects add-iam-policy-binding $ProjectId `
        --member="serviceAccount:$SaEmail" `
        --role=$Role `
        --quiet 2>&1
    $Exit = $LASTEXITCODE
    $ErrorActionPreference = "Stop"
    if ($Exit -ne 0) {
        Write-Host "Notice: Organizer sandbox restricts projects:setIamPolicy for participants. Cloud Run will use pre-authorized runtime SA ($ProjectNumber-compute@developer.gserviceaccount.com)." -ForegroundColor Yellow
        $RuntimeSaForCloudRun = "$ProjectNumber-compute@developer.gserviceaccount.com"
        break
    }
}

Write-Host "==> [5/7] Checking/Creating Firestore Native database in $Region..." -ForegroundColor Cyan
$Dbs = & $GcloudCmd firestore databases list --project=$ProjectId --limit=10 --format=json | ConvertFrom-Json
$DefaultDb = $Dbs | Where-Object { $_.name -match "/databases/\(default\)$" }
if (-not $DefaultDb) {
    & $GcloudCmd firestore databases create `
        --database="(default)" `
        --location=$Region `
        --type=firestore-native `
        --edition=standard `
        --project=$ProjectId `
        --quiet
} else {
    Write-Host "Firestore (default) database already exists in $($DefaultDb.locationId)." -ForegroundColor Green
}

Write-Host "==> [6/7] Ensuring Artifact Registry Docker repository ($ArtifactRepo)..." -ForegroundColor Cyan
$Repos = & $GcloudCmd artifacts repositories list --location=$Region --project=$ProjectId --limit=20 --format=json | ConvertFrom-Json
$MatchingRepo = $Repos | Where-Object { $_.name -match "/repositories/$ArtifactRepo$" }
if (-not $MatchingRepo) {
    & $GcloudCmd artifacts repositories create $ArtifactRepo `
        --location=$Region `
        --repository-format=docker `
        --description="MindSathi AI Cloud Run container images" `
        --project=$ProjectId `
        --quiet
} else {
    Write-Host "Artifact Registry repository $ArtifactRepo already exists." -ForegroundColor Green
}

Write-Host "==> [7/7] Ensuring Secret Manager fallback secret ($SecretName)..." -ForegroundColor Cyan
$Secrets = & $GcloudCmd secrets list --project=$ProjectId --filter="name:$SecretName" --limit=5 --format=json | ConvertFrom-Json
if (-not $Secrets -or $Secrets.Count -eq 0) {
    & $GcloudCmd secrets create $SecretName `
        --replication-policy=automatic `
        --project=$ProjectId `
        --quiet
} else {
    Write-Host "Secret $SecretName already exists." -ForegroundColor Green
}

& $GcloudCmd secrets add-iam-policy-binding $SecretName `
    --member="serviceAccount:$SaEmail" `
    --role="roles/secretmanager.secretAccessor" `
    --project=$ProjectId `
    --quiet | Out-Null

if (Test-Path $EnvFilePath) {
    $KeyLine = Get-Content $EnvFilePath | Where-Object { $_ -match "^GEMINI_API_KEY=.+" -and $_ -notmatch "replace_with_your_api_key" } | Select-Object -First 1
    if ($KeyLine) {
        $RawKey = ($KeyLine -replace "^GEMINI_API_KEY=", "").Trim()
        if ($RawKey) {
            $TempSecretFile = [IO.Path]::GetTempFileName()
            try {
                [IO.File]::WriteAllText($TempSecretFile, $RawKey, [Text.UTF8Encoding]::new($false))
                & $GcloudCmd secrets versions add $SecretName --data-file=$TempSecretFile --project=$ProjectId --quiet
                Write-Host "Uploaded latest GEMINI_API_KEY version to Secret Manager (without trailing newline)." -ForegroundColor Green
            } finally {
                Remove-Item $TempSecretFile -Force -ErrorAction SilentlyContinue
            }
        }
    }
}

Write-Host "==> Verifying Cloud Logging access..." -ForegroundColor Cyan
& $GcloudCmd logging read "severity>=DEFAULT" --project=$ProjectId --limit=3 --format="json(timestamp,severity,resource.type)"

Write-Host "Phase 2 Bootstrap complete! Active Cloud Run runtime identity: $RuntimeSaForCloudRun" -ForegroundColor Green
