param(
  [string]$ProjectPath = (Join-Path $PSScriptRoot "..\ProjectNavigatorAddin.csproj"),
  [string]$Configuration = "Release",
  [string]$Platform = "AnyCPU",
  [string]$OutputDir = "dist",
  [ValidateSet("Public", "Internal")]
  [string]$Flavor = "Public",
  [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"

$RepoRoot = Resolve-Path (Join-Path $PSScriptRoot "..")
$RepoRootPath = [System.IO.Path]::GetFullPath($RepoRoot.Path)
$IsInternalFlavor = $Flavor -ieq "Internal"
$AddInBaseName = if ($IsInternalFlavor) { "ProjectNavigatorAddinInternal" } else { "ProjectNavigatorAddin" }
$MsiBaseName = if ($IsInternalFlavor) { "ProjectNavigator-Internal" } else { "ProjectNavigator" }
$OutputRoot = Join-Path $RepoRootPath $OutputDir
$StageRoot = Join-Path $OutputRoot $(if ($IsInternalFlavor) { "msi-staging-internal" } else { "msi-staging" })
$PayloadRoot = Join-Path $StageRoot $AddInBaseName
$BuildRoot = Join-Path $OutputRoot $(if ($IsInternalFlavor) { "msi-build-internal" } else { "msi-build" })
$GeneratedWxs = Join-Path $BuildRoot "$AddInBaseName.Files.wxs"
$ProductWxs = Join-Path $RepoRootPath $(if ($IsInternalFlavor) { "installer\ProjectNavigator.Internal.Product.wxs" } else { "installer\ProjectNavigator.Product.wxs" })
$LicenseRtf = Join-Path $RepoRootPath "installer\ProjectNavigator.Public.EULA.rtf"
$MsiVersion = "1.0.0.0"
$AssemblyInfoPath = Join-Path $RepoRootPath "Properties\AssemblyInfo.cs"
if (Test-Path -LiteralPath $AssemblyInfoPath) {
  $assemblyInfo = Get-Content -Raw -LiteralPath $AssemblyInfoPath
  if ($assemblyInfo -match 'AssemblyVersion\("([0-9]+)\.([0-9]+)\.([0-9]+)\.([0-9]+)"\)') {
    $MsiVersion = "$($Matches[1]).$($Matches[2]).$($Matches[3]).$($Matches[4])"
  }
}
$MsiPath = Join-Path $OutputRoot "$MsiBaseName-$MsiVersion.msi"

function Assert-UnderRepo {
  param([string]$Path)
  $fullPath = [System.IO.Path]::GetFullPath($Path)
  if (-not $fullPath.StartsWith($RepoRootPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Refusing to modify path outside repository: $fullPath"
  }
  return $fullPath
}

function Reset-Directory {
  param([string]$Path)
  $fullPath = Assert-UnderRepo $Path
  if (Test-Path -LiteralPath $fullPath) {
    Remove-Item -LiteralPath $fullPath -Recurse -Force
  }
  New-Item -ItemType Directory -Force -Path $fullPath | Out-Null
}

function Resolve-MSBuild {
  $candidates = @(
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\Community\MSBuild\Current\Bin\MSBuild.exe",
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\Professional\MSBuild\Current\Bin\MSBuild.exe",
    "${env:ProgramFiles}\Microsoft Visual Studio\2022\Enterprise\MSBuild\Current\Bin\MSBuild.exe",
    "${env:ProgramFiles(x86)}\Microsoft Visual Studio\2019\Community\MSBuild\Current\Bin\MSBuild.exe"
  )
  foreach ($candidate in $candidates) {
    if ($candidate -and (Test-Path -LiteralPath $candidate)) {
      return $candidate
    }
  }
  $command = Get-Command MSBuild.exe -ErrorAction SilentlyContinue
  if ($command) {
    return $command.Source
  }
  throw "MSBuild.exe was not found. Install Visual Studio with Office/VSTO tooling."
}

function Convert-ToWixId {
  param(
    [string]$Prefix,
    [string]$Value
  )
  $sha1 = [System.Security.Cryptography.SHA1]::Create()
  $hashBytes = $sha1.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Value))
  $hash = -join ($hashBytes[0..5] | ForEach-Object { $_.ToString("x2") })
  $clean = ($Value -replace '[^A-Za-z0-9_]', '_').Trim("_")
  if ([string]::IsNullOrWhiteSpace($clean)) {
    $clean = "root"
  }
  $maxCleanLength = [Math]::Min($clean.Length, 48)
  $clean = $clean.Substring(0, $maxCleanLength)
  if ($clean -match '^[0-9]') {
    $clean = "_$clean"
  }
  return "$Prefix`_$clean`_$hash"
}

function Escape-Xml {
  param([string]$Value)
  return [System.Security.SecurityElement]::Escape($Value)
}

function Get-RelativePathCompat {
  param(
    [string]$Root,
    [string]$FullPath
  )
  $rootPath = [System.IO.Path]::GetFullPath($Root).TrimEnd('\', '/')
  $itemPath = [System.IO.Path]::GetFullPath($FullPath)
  if (-not $itemPath.StartsWith($rootPath, [System.StringComparison]::OrdinalIgnoreCase)) {
    throw "Path is outside root: $itemPath"
  }
  return $itemPath.Substring($rootPath.Length).TrimStart('\', '/')
}

function Copy-Payload {
  param(
    [string]$SourceRoot,
    [string]$DestinationRoot
  )
  Get-ChildItem -LiteralPath $SourceRoot -Recurse -File | ForEach-Object {
    if ($_.Extension -ieq ".pdb") {
      return
    }

    $relative = Get-RelativePathCompat -Root $SourceRoot -FullPath $_.FullName
    $normalized = $relative.Replace("/", "\")
    $destination = Join-Path $DestinationRoot $normalized
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $destination) | Out-Null
    Copy-Item -LiteralPath $_.FullName -Destination $destination -Force
  }

  Copy-Item -LiteralPath (Join-Path $RepoRootPath "THIRD-PARTY-NOTICES.txt") -Destination (Join-Path $DestinationRoot "THIRD-PARTY-NOTICES.txt") -Force
}

function Assert-Payload {
  param([string]$DestinationRoot)

  $required = @(
    "$AddInBaseName.dll",
    "$AddInBaseName.dll.manifest",
    "$AddInBaseName.vsto",
    "Microsoft.Web.WebView2.Core.dll",
    "Microsoft.Web.WebView2.WinForms.dll",
    "WebApp\index.html",
    "WebApp\styles.css",
    "WebApp\js\app.js",
    "data\logo_projnav2.png",
    "THIRD-PARTY-NOTICES.txt"
  )

  foreach ($relativePath in $required) {
    if (-not (Test-Path -LiteralPath (Join-Path $DestinationRoot $relativePath))) {
      throw "Required MSI payload file is missing: $relativePath"
    }
  }
}

function Write-WixPayloadFragment {
  param(
    [string]$DestinationRoot,
    [string]$OutputPath
  )

  $componentIds = New-Object System.Collections.Generic.List[string]
  $builder = New-Object System.Text.StringBuilder
  [void]$builder.AppendLine('<?xml version="1.0" encoding="utf-8"?>')
  [void]$builder.AppendLine('<Wix xmlns="http://wixtoolset.org/schemas/v4/wxs">')
  [void]$builder.AppendLine('  <Fragment>')
  [void]$builder.AppendLine('    <DirectoryRef Id="INSTALLFOLDER">')

  function Write-Directory {
    param(
      [string]$CurrentPath,
      [string]$RelativePath,
      [int]$IndentLevel
    )

    $indent = " " * $IndentLevel
    Get-ChildItem -LiteralPath $CurrentPath -File | Sort-Object Name | ForEach-Object {
      $fileRelativePath = if ($RelativePath) { Join-Path $RelativePath $_.Name } else { $_.Name }
      $fileRelativePath = $fileRelativePath.Replace("/", "\")
      $componentId = Convert-ToWixId "cmp" $fileRelativePath
      $componentIds.Add($componentId)
      $source = '$(var.PayloadRoot)\' + $fileRelativePath
      [void]$builder.AppendLine("$indent<Component Id=`"$componentId`" Guid=`"*`">")
      [void]$builder.AppendLine("$indent  <File Source=`"$(Escape-Xml $source)`" KeyPath=`"yes`" />")
      [void]$builder.AppendLine("$indent</Component>")
    }

    Get-ChildItem -LiteralPath $CurrentPath -Directory | Sort-Object Name | ForEach-Object {
      $dirRelativePath = if ($RelativePath) { Join-Path $RelativePath $_.Name } else { $_.Name }
      $dirRelativePath = $dirRelativePath.Replace("/", "\")
      $dirId = Convert-ToWixId "dir" $dirRelativePath
      [void]$builder.AppendLine("$indent<Directory Id=`"$dirId`" Name=`"$(Escape-Xml $_.Name)`">")
      Write-Directory -CurrentPath $_.FullName -RelativePath $dirRelativePath -IndentLevel ($IndentLevel + 2)
      [void]$builder.AppendLine("$indent</Directory>")
    }
  }

  Write-Directory -CurrentPath $DestinationRoot -RelativePath "" -IndentLevel 6
  [void]$builder.AppendLine('    </DirectoryRef>')
  [void]$builder.AppendLine('  </Fragment>')
  [void]$builder.AppendLine('  <Fragment>')
  [void]$builder.AppendLine('    <ComponentGroup Id="ProjectNavigatorPayload">')
  $componentIds | Sort-Object | ForEach-Object {
    [void]$builder.AppendLine("      <ComponentRef Id=`"$_`" />")
  }
  [void]$builder.AppendLine('    </ComponentGroup>')
  [void]$builder.AppendLine('  </Fragment>')
  [void]$builder.AppendLine('</Wix>')

  Set-Content -LiteralPath $OutputPath -Value $builder.ToString() -Encoding UTF8
}

if (-not (Test-Path -LiteralPath $ProductWxs)) {
  throw "WiX product source not found: $ProductWxs"
}
if (-not $IsInternalFlavor -and -not (Test-Path -LiteralPath $LicenseRtf)) {
  throw "WiX public EULA source not found: $LicenseRtf"
}

$ProjectPath = [System.IO.Path]::GetFullPath($ProjectPath)
$ProjectDirectory = Split-Path -Parent $ProjectPath
$BuildOutput = Join-Path $ProjectDirectory "bin\$Configuration"

if (-not $SkipBuild) {
  $msbuild = Resolve-MSBuild
  $msbuildArgs = @(
    $ProjectPath,
    "/t:Restore,Clean,Build",
    "/p:Configuration=$Configuration",
    "/p:Platform=$Platform",
    "/p:AssemblyName=$AddInBaseName",
    "/p:DefineConstants=VSTO40%3BUseOfficeInterop%3BTRACE%3BPROJECT_NAVIGATOR_PUBLIC_LICENSE_SERVER"
  )
  if ($IsInternalFlavor) {
    $msbuildArgs[$msbuildArgs.Length - 1] = "/p:DefineConstants=VSTO40%3BUseOfficeInterop%3BTRACE%3BPROJECT_NAVIGATOR_INTERNAL_PERPETUAL_LICENSE"
  }

  & $msbuild @msbuildArgs
  if ($LASTEXITCODE -ne 0) {
    throw "MSBuild failed with exit code $LASTEXITCODE."
  }
}

if (-not (Test-Path -LiteralPath (Join-Path $BuildOutput "$AddInBaseName.vsto"))) {
  throw "VSTO build output not found: $BuildOutput"
}

Reset-Directory $StageRoot
Reset-Directory $BuildRoot
New-Item -ItemType Directory -Force -Path $PayloadRoot | Out-Null

Copy-Payload -SourceRoot $BuildOutput -DestinationRoot $PayloadRoot
Assert-Payload -DestinationRoot $PayloadRoot
Write-WixPayloadFragment -DestinationRoot $PayloadRoot -OutputPath $GeneratedWxs

$wix = Get-Command wix -ErrorAction Stop
$wixBuildArgs = @(
  "build",
  $ProductWxs,
  $GeneratedWxs,
  "-arch",
  "x64",
  "-d",
  "ProductVersion=$MsiVersion",
  "-d",
  "PayloadRoot=$PayloadRoot",
  "-o",
  $MsiPath
)
if (-not $IsInternalFlavor) {
  $wixBuildArgs += "-ext"
  $wixBuildArgs += "WixToolset.UI.wixext"
  $wixBuildArgs += "-d"
  $wixBuildArgs += "LicenseRtf=$LicenseRtf"
}

& $wix.Source @wixBuildArgs
if ($LASTEXITCODE -ne 0) {
  throw "WiX build failed with exit code $LASTEXITCODE."
}

Write-Output "MSI generated: $MsiPath"
