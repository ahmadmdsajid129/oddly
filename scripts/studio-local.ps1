param(
  [string] $OllamaPath,
  [switch] $ModelOnly
)

$ErrorActionPreference = "Stop"
$root = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$storage = Join-Path $root ".local-studio"
$studioUrl = "http://127.0.0.1:3138/studio/engine"
$ollamaUrl = "http://127.0.0.1:11435"
$model = "qwen2.5-coder:1.5b"
$started = $null

if (-not $OllamaPath) {
  $portable = Join-Path $storage "ollama/ollama.exe"
  $installed = Join-Path $env:LOCALAPPDATA "Programs/Ollama/ollama.exe"
  $command = Get-Command ollama -CommandType Application -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $portable) { $OllamaPath = $portable }
  elseif ($command) { $OllamaPath = $command.Source }
  elseif (Test-Path -LiteralPath $installed) { $OllamaPath = $installed }
  else { throw "Install the free Windows Ollama app, or place portable ollama.exe in .local-studio/ollama." }
}
$exe = (Resolve-Path -LiteralPath $OllamaPath).Path
New-Item -ItemType Directory -Path $storage -Force | Out-Null

$env:OLLAMA_HOST = "127.0.0.1:11435"
$env:OLLAMA_NO_CLOUD = "1"
$env:OLLAMA_MODELS = Join-Path $storage "models"
$env:OLLAMA_NUM_PARALLEL = "1"
$env:OLLAMA_MAX_LOADED_MODELS = "1"
$env:CUDA_VISIBLE_DEVICES = "-1"
$env:HIP_VISIBLE_DEVICES = "-1"
$env:OLLAMA_VULKAN = "0"
$env:STUDIO_LOCAL_OLLAMA = "1"

try {
  $server = $null
  try { $server = Invoke-RestMethod "$ollamaUrl/api/version" -TimeoutSec 2 } catch {}
  if (-not $server) {
    $started = Start-Process -FilePath $exe -ArgumentList "serve" -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $storage "ollama-out.log") -RedirectStandardError (Join-Path $storage "ollama-error.log")
    for ($poll = 0; $poll -lt 30; $poll++) {
      try { $server = Invoke-RestMethod "$ollamaUrl/api/version" -TimeoutSec 2; break } catch {}
      if ($started.HasExited) { break }
      Start-Sleep -Seconds 1
    }
  }
  if (-not $server.version) { throw "Ollama did not start. See .local-studio/ollama-error.log." }
  $existing = (Invoke-RestMethod "$ollamaUrl/api/tags" -TimeoutSec 5).models
  if ($model -notin $existing.name) {
    Write-Host "Downloading $model to this workspace. This is needed once."
    & $exe pull $model
    if ($LASTEXITCODE -ne 0) { throw "The local model download failed." }
  }
  if ($ModelOnly) { return }

  Push-Location $root
  try {
    Write-Host "Local Game Studio: $studioUrl"
    Write-Host "Generate with local Ollama, then Export JSON. Press Ctrl+C to close Studio."
    pnpm --filter @oddly/admin exec next dev --hostname 127.0.0.1 --port 3138
    if ($LASTEXITCODE -ne 0) { throw "Local Game Studio did not start." }
  } finally { Pop-Location }
} finally {
  if ($started -and -not $started.HasExited) {
    Stop-Process -Id $started.Id -ErrorAction SilentlyContinue
  }
}
