$newScript = '<script>var __origFetch=window.fetch;var PROXY_BASE=window.location.hostname==="localhost"||window.location.hostname==="127.0.0.1"?"https://block-bite.netlify.app/.netlify/functions/auth-proxy":"/.netlify/functions/auth-proxy";window.fetch=function(url,opts){if(typeof url==="string"&&url.indexOf("identitytoolkit.googleapis.com")!==-1){url=PROXY_BASE+"/"+url.split("/accounts:")[1].split("?")[0]}return __origFetch.call(this,url,opts)}</script>'

Get-ChildItem ".\*.html" | ForEach-Object {
    $c = Get-Content -Path $_.FullName -Raw
    if ($c.Contains('var __origFetch')) {
        # Remove old __origFetch script tag and insert new one before firebase script
        $c = $c -replace '<script>var __origFetch=window\.fetch.*?</script>', ''
        # Insert new script before firebase-app-compat
        $c = $c -replace '(?=.*<script src="https://www\.gstatic\.com/firebasejs/10\.12\.2/firebase-app-compat\.js")', "$newScript`r`n    "
        Set-Content -Path $_.FullName -Value $c -NoNewline
        Write-Host "FIXED: $($_.Name)"
    }
}
