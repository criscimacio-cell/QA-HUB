# Read-only checks for Windows; installs nothing, changes nothing.
# Usage (PowerShell): powershell -ExecutionPolicy Bypass -File .\09_HARDWARE_CHECK.ps1 > hardware_report.txt
# The report may contain your machine name: review it before sharing.

function Section($name) { "`n=== $name ===" }
function Ver($cmd, $arg) {
  if (Get-Command $cmd -ErrorAction SilentlyContinue) { & $cmd $arg 2>&1 | Select-Object -First 1 }
  else { "${cmd}: not installed" }
}

Section "OS"
$os = Get-CimInstance Win32_OperatingSystem
"$($os.Caption) $($os.Version) $($os.OSArchitecture)"

Section "CPU"
Get-CimInstance Win32_Processor | ForEach-Object { "$($_.Name); cores=$($_.NumberOfCores); threads=$($_.NumberOfLogicalProcessors)" }

Section "RAM"
"Total GB: {0:N1}" -f ($os.TotalVisibleMemorySize / 1MB)
"Free GB:  {0:N1}" -f ($os.FreePhysicalMemory / 1MB)

Section "GPU"
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
  nvidia-smi --query-gpu=name,memory.total,driver_version --format=csv
} else {
  Get-CimInstance Win32_VideoController | ForEach-Object { "$($_.Name); driver=$($_.DriverVersion)" }
}

Section "Disk"
Get-PSDrive -PSProvider FileSystem | ForEach-Object { "{0}: used {1:N1} GB, free {2:N1} GB" -f $_.Name, ($_.Used/1GB), ($_.Free/1GB) }

Section "Tools"
Ver python --version
Ver node --version
Ver npm --version
Ver git --version
Ver uv --version
Ver ollama --version
Ver podman --version
Ver docker --version
Ver wsl --status

Section "Ollama models (if any)"
if (Get-Command ollama -ErrorAction SilentlyContinue) { ollama list } else { "ollama: not installed" }
