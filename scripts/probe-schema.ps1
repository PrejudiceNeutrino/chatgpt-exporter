# Windows PowerShell with the Open XML SDK installed. Pass a custom SDK DLL
# path if Word isn't installed in the default location.
param(
    [Parameter(Mandatory = $true)][string]$Path,
    [string]$Sdk = "$env:ProgramFiles\Microsoft Office\root\vfs\Windows\assembly\GAC_MSIL\DocumentFormat.OpenXml\2.8.1.0__8FB06CB64D019A17\DocumentFormat.OpenXml.dll"
)

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName WindowsBase
Add-Type -Path $Sdk
$file = [DocumentFormat.OpenXml.Packaging.WordprocessingDocument]::Open((Resolve-Path -LiteralPath $Path).Path, $false)
try {
    $validator = [DocumentFormat.OpenXml.Validation.OpenXmlValidator]::new([DocumentFormat.OpenXml.FileFormatVersions]::Office2013)
    $issues = @($validator.Validate($file))
    if ($issues.Count) {
        $issues | Select-Object -Property Description, @{Name='Path'; Expression={$_.Path.XPath}} | Format-List
        throw "$($issues.Count) Open XML validation errors in $Path."
    }
    Write-Output "No Open XML SDK validation errors in $Path (Office 2013 schema)."
} finally {
    $file.Dispose()
}
