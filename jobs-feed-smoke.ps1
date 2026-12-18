param(
  [Parameter(Mandatory = $true)]
  [string]$ProjectUrl,
  [Parameter(Mandatory = $true)]
  [string]$Origin
)

$ErrorActionPreference = 'Stop'

try {
  $projectUri = [Uri]$ProjectUrl
  $originUri = [Uri]$Origin
} catch {
  throw 'ProjectUrl and Origin must be valid absolute URLs.'
}

if ($projectUri.Scheme -ne 'https' -or $projectUri.Host -notlike '*.supabase.co') {
  throw 'ProjectUrl must be the HTTPS URL of the Supabase project.'
}
if ($originUri.AbsolutePath -ne '/' -or $originUri.Query -or $originUri.Fragment) {
  throw 'Origin must contain only the website origin (scheme and host), not a path or query.'
}

$endpoint = $projectUri.AbsoluteUri.TrimEnd('/') + '/functions/v1/jobs-feed'
$response = Invoke-RestMethod -Method Get -Uri $endpoint -Headers @{ Origin = $originUri.GetLeftPart([UriPartial]::Authority) } -TimeoutSec 30

$jobs = @($response.jobs)
if ($jobs.Count -eq 0) {
  throw 'The job feed did not return a non-empty jobs array.'
}

$seenIds = @{}
foreach ($job in $jobs) {
  if ([string]::IsNullOrWhiteSpace([string]$job.id) -or
      [string]::IsNullOrWhiteSpace([string]$job.position) -or
      [string]::IsNullOrWhiteSpace([string]$job.company)) {
    throw 'The job feed contains a listing without an ID, position, or company.'
  }
  if ($seenIds.ContainsKey([string]$job.id)) {
    throw 'The job feed contains duplicate listing IDs.'
  }
  $seenIds[[string]$job.id] = $true
}

$sources = @($jobs | ForEach-Object { [string]$_.sourceName } | Sort-Object -Unique)
foreach ($requiredSource in @('RemoteOK', 'Jobicy')) {
  if ($sources -notcontains $requiredSource) {
    throw "The job feed did not include listings from $requiredSource."
  }
}

Write-Output ("PASS: job feed returned {0} valid, unique listings from {1} sources." -f $jobs.Count, $sources.Count)
