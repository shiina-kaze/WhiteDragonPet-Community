param(
    [switch]$Installer,
    [switch]$SkipAssets,
    [string]$Dotnet = 'dotnet.exe',
    [string]$ISCC = 'ISCC.exe'
)
$ErrorActionPreference = 'Stop'
$env:DOTNET_CLI_TELEMETRY_OPTOUT = '1'
$env:PYTHONUTF8 = '1'
function Invoke-Checked([string]$Tool, [string[]]$Arguments) {
    & $Tool @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Tool exited with $LASTEXITCODE" }
}
Push-Location (Split-Path $PSScriptRoot -Parent)
try {
    $work = Join-Path (Get-Location) '验收\win'
    [void][IO.Directory]::CreateDirectory($work)
    if (-not $SkipAssets) {
        Invoke-Checked 'npm.cmd' @('ci','--prefix','分层骨骼','--no-audit','--no-fund')
        foreach ($step in 'layers','partners','claude','bundle') {
            Invoke-Checked 'node' @("分层骨骼/$step.mjs")
        }
        Invoke-Checked 'python' @('-B','分层骨骼/packs.py')
    }
    Invoke-Checked $dotnet @('restore','Windows','--locked-mode')
    # Publish to a fresh directory so the installer cannot pick up files from earlier builds.
    $output = Join-Path $work ('app-' + [Guid]::NewGuid().ToString('N'))
    Invoke-Checked $dotnet @('publish','Windows','--no-restore','-c','Release','-o',$output)
    Invoke-Checked 'python' @('-B','Windows/assets.py',$output)
    $python = "$work\edge\Scripts\python.exe"
    if (!(Test-Path -LiteralPath $python)) { Invoke-Checked 'python' @('-m','venv',"$work\edge") }
    Invoke-Checked $python @('-m','pip','install','--disable-pip-version-check','-r','分层骨骼/edge-requirements.txt')
    Invoke-Checked $python @('-m','PyInstaller','--log-level','ERROR','--noconfirm','--onedir','--name','EdgeSpeech',
        '--distpath',$output,'--workpath',"$work\build",'--specpath',$work,'分层骨骼/edge-speech.py')
    $sdkRoot = Split-Path (Get-Command $Dotnet).Source -Parent
    $runtime = Join-Path $output 'Licenses\Dotnet'
    [void][IO.Directory]::CreateDirectory($runtime)
    Copy-Item -LiteralPath "$sdkRoot\LICENSE.txt","$sdkRoot\ThirdPartyNotices.txt" -Destination $runtime
    Invoke-Checked $python @('Windows/licenses.py',"$output\Licenses")
    Copy-Item -LiteralPath "$PSScriptRoot\codex-reminder.ps1" -Destination $output
    Write-Host "Host: $output\WhiteDragonPet.exe"
    if ($Installer) {
        $bootstrap = "$work\MicrosoftEdgeWebview2Setup.exe"
        if (!(Test-Path -LiteralPath $bootstrap)) {
            Invoke-WebRequest -UseBasicParsing -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $bootstrap
        }
        $sig = Get-AuthenticodeSignature -LiteralPath $bootstrap
        if ($sig.Status -ne 'Valid' -or $sig.SignerCertificate.Subject -notlike 'CN=Microsoft Corporation,*') {
            throw 'Invalid WebView2 bootstrapper signature'
        }
        $lang = "$work\ChineseSimplified.isl"
        if (!(Test-Path -LiteralPath $lang)) {
            Invoke-WebRequest -UseBasicParsing -Uri 'https://raw.githubusercontent.com/jrsoftware/issrc/is-6_7_4/Files/Languages/Unofficial/ChineseSimplified.isl' -OutFile $lang
        }
        if ((Get-FileHash -LiteralPath $lang).Hash -ne '7D544B9BB1D142CFA11F2E5D3CC8ABE2E55F8E066C5124E3772675AA236E1278') {
            throw 'Unexpected Inno Setup language file'
        }
        Invoke-Checked $ISCC @('/Q',"/DAppDir=$output","/DWork=$work","$PSScriptRoot\setup.iss")
        $name = 'PetStudio-3.0.0-win-x64-Setup.exe'
        $hash = (Get-FileHash -LiteralPath "release-win\$name" -Algorithm SHA256).Hash.ToLowerInvariant()
        "$hash  $name" | Set-Content -Encoding Ascii -LiteralPath 'release-win\SHA256SUMS-win.txt'
        Write-Host "$hash  $name"
    }
}
finally { Pop-Location }
