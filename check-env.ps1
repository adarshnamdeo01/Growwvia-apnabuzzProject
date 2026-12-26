$raw = [System.IO.File]::ReadAllBytes('.env.vercel-check')
$text = [System.Text.Encoding]::UTF8.GetString($raw)
if ($text.Length -gt 0 -and [int][char]$text[0] -eq 0xFEFF) { $text = $text.Substring(1) }
foreach ($line in ($text -split "`n")) {
    $t = $line.Trim()
    if ($t -match '^MONGODB_URI=(.*)$') {
        $v = $Matches[1].Trim('"').Trim("'")
        Write-Output ("VALUE=" + $v)
        Write-Output ("STARTS_OK=" + $v.StartsWith('mongodb+srv://'))
        Write-Output ("LEN=" + $v.Length)
        $codes = ($v.Substring(0, [Math]::Min(14, $v.Length)).ToCharArray() | ForEach-Object { [int]$_ }) -join ','
        Write-Output ("FIRSTCODES=" + $codes)
    }
}
