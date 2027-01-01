# Chạy mọi kiểm tra trước khi phát hành. Dừng ở lỗi đầu tiên.
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$buildDir = if ($env:CARGO_TARGET_DIR) { $env:CARGO_TARGET_DIR } else { 'target' }
foreach ($step in @(
    @('node', 'tests/home.test.mjs'),
    @('node', 'tests/math.test.mjs'),
    @('node', 'tests/overview.test.mjs'),
    @('node', 'tests/sky.test.mjs'),
    @('node', 'tests/youtube.test.mjs'),
    @('node', 'tests/talk.test.mjs'),
    @('node', 'tests/tree.test.mjs'),
    @('node', 'tests/wires.test.mjs'),
    @('node', 'tests/licences.mjs', '--check'),
    @('cargo', 'test', '--release', '--locked'),
    @('cargo', 'build', '--release', '--locked'),
    @('node', 'tests/live.mjs', (Join-Path $buildDir 'release/shifter.exe'))
)) {
    & $step[0] $step[1..($step.Length - 1)]
    if ($LASTEXITCODE) { Write-Error "Hỏng ở: $step" }
}
if (Get-Command cargo-audit -ErrorAction SilentlyContinue) { cargo audit; if ($LASTEXITCODE) { Write-Error 'Thư viện có lỗ hổng' } }
else { Write-Warning 'Chưa cài cargo-audit nên chưa quét lỗ hổng thư viện.' }
Write-Host 'Mọi kiểm tra đều đạt.'
