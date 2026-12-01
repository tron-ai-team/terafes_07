# Generates a spoken WAV file for the live voice-answer check (Windows SAPI).
# Usage: powershell.exe -NoProfile -ExecutionPolicy Bypass -File scripts/make-voice-sample.ps1 -OutFile target/verify/answer.wav -Text "..."
param(
    [string]$OutFile = "target/verify/answer.wav",
    [string]$Text = "I led the migration of a Spring Boot monolith to modular services. I owned the rollback plan and cut p95 latency by thirty eight percent."
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Speech

$directory = Split-Path -Parent $OutFile
if ($directory -and -not (Test-Path $directory)) {
    New-Item -ItemType Directory -Path $directory -Force | Out-Null
}

$synth = New-Object System.Speech.Synthesis.SpeechSynthesizer
$synth.Rate = 0
$synth.SetOutputToWaveFile((Resolve-Path -LiteralPath $directory).Path + "\" + (Split-Path -Leaf $OutFile))
$synth.Speak($Text)
$synth.Dispose()

Write-Output "wrote $OutFile"
