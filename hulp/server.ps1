# Kleine webserver om de app op deze computer te bekijken.
# Alleen bereikbaar vanaf deze computer zelf. Stoppen: Ctrl+C.
param([int]$Poort = 8123)

$map = (Split-Path -Parent $PSScriptRoot).TrimEnd('\') + '\'
$soorten = @{
  '.html' = 'text/html; charset=utf-8'; '.js' = 'text/javascript; charset=utf-8'
  '.css' = 'text/css; charset=utf-8'; '.json' = 'application/json; charset=utf-8'
  '.webmanifest' = 'application/manifest+json; charset=utf-8'
  '.png' = 'image/png'; '.svg' = 'image/svg+xml'
}
$server = New-Object System.Net.HttpListener
$server.Prefixes.Add("http://localhost:$Poort/")
$server.Start()
Write-Host "Open http://localhost:$Poort/ in je browser"
try {
  while ($server.IsListening) {
    $taak = $server.GetContextAsync()
    while (-not $taak.Wait(200)) { }
    $context = $taak.Result
    $antwoord = $context.Response
    try {
      $pad = [Uri]::UnescapeDataString($context.Request.Url.AbsolutePath).TrimStart('/')
      if ($pad -eq '' -or $pad.EndsWith('/')) { $pad += 'index.html' }
      $bestand = [IO.Path]::GetFullPath((Join-Path $map $pad))
      $soort = $soorten[[IO.Path]::GetExtension($bestand).ToLower()]
      # Alleen bekende bestandssoorten binnen de projectmap.
      if ($soort -and $bestand.StartsWith($map) -and [IO.File]::Exists($bestand)) {
        $inhoud = [IO.File]::ReadAllBytes($bestand)
        $antwoord.ContentType = $soort
        $antwoord.Headers.Add('Cache-Control', 'no-store')
        $antwoord.OutputStream.Write($inhoud, 0, $inhoud.Length)
      } else { $antwoord.StatusCode = 404 }
    } catch { Write-Host "Fout: $_" } finally { try { $antwoord.Close() } catch { } }
  }
} finally { $server.Stop() }
