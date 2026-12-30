param(
    [switch]$Push,
    [ValidatePattern('^(main|[0-9a-f]{40})$')]
    [string]$Revision = 'main'
)

$ErrorActionPreference = 'Stop'
$repoRoot = Split-Path -Parent $PSScriptRoot
if ($Revision -ne 'main') {
    if ((git -C $repoRoot rev-parse HEAD) -ne $Revision) { throw 'Check out the requested revision first.' }
    git -C $repoRoot diff --quiet HEAD -- docs README.md llms.txt llms-full.txt
    if ($LASTEXITCODE -ne 0) { throw 'Documentation differs from the requested revision.' }
}
$repoName = gh repo view (git -C $repoRoot remote get-url origin) --json nameWithOwner --jq .nameWithOwner
if ($LASTEXITCODE -ne 0 -or -not $repoName) {
    throw 'Could not resolve the GitHub repository.'
}

$wikiUrl = "https://github.com/$repoName.wiki.git"
$wikiClone = Join-Path ([IO.Path]::GetTempPath()) ("wiki-" + [guid]::NewGuid().ToString('N'))
git clone $wikiUrl $wikiClone
if ($LASTEXITCODE -ne 0) {
    throw "Create the initial Home page at https://github.com/$repoName/wiki before cloning the wiki."
}

$mapping = [ordered]@{
    'docs/wiki/Home.md' = 'Home.md'
    'docs/wiki/_Sidebar.md' = '_Sidebar.md'
    'docs/ROADMAP.md' = 'Roadmap.md'
    'docs/ARCHITECTURE.md' = 'Architecture.md'
    'docs/DESIGN.md' = 'Design.md'
    'docs/SECURITY-ENGINEERING.md' = 'Security.md'
    'docs/QUALITY.md' = 'Quality.md'
    'docs/VERIFICATION.md' = 'Verification.md'
}
foreach ($source in $mapping.Keys) {
    $text = [IO.File]::ReadAllText((Join-Path $repoRoot $source))
    $text = $text.Replace('](VERIFICATION.md)', '](Verification)')
    $text = $text.Replace('](evidence/', "](https://github.com/$repoName/blob/$Revision/docs/evidence/")
    if ($Revision -ne 'main') {
        $text = $text.Replace("github.com/$repoName/blob/main/", "github.com/$repoName/blob/$Revision/")
        $text = $text.Replace("github.com/$repoName#", "github.com/$repoName/tree/$Revision#")
        $text = $text.Replace("raw.githubusercontent.com/$repoName/main/", "raw.githubusercontent.com/$repoName/$Revision/")
        if ($source -eq 'docs/wiki/Home.md') {
            $notice = "This guide covers the [tested revision](https://github.com/$repoName/tree/$Revision) under review. The default branch may differ."
            $text = $text.Replace('## Start with a neighborhood', "$notice`n`n## Start with a neighborhood")
        }
    }
    if ($source.StartsWith('docs/wiki/')) {
        foreach ($entry in $mapping.GetEnumerator()) {
            $path = $entry.Key.Replace('docs/wiki/', '').Replace('docs/', '../')
            $page = [IO.Path]::GetFileNameWithoutExtension($entry.Value)
            $text = $text.Replace("]($path)", "]($page)")
        }
    }
    [IO.File]::WriteAllText((Join-Path $wikiClone $mapping[$source]), $text)
}
git -C $wikiClone status --short
if (-not $Push) {
    Write-Output "Preview prepared at $wikiClone. Run with -Push to publish."
    return
}

git -C $wikiClone add -- Home.md _Sidebar.md Roadmap.md Architecture.md Design.md Security.md Quality.md Verification.md
if ($LASTEXITCODE -ne 0) { throw 'Wiki staging failed.' }

git -C $wikiClone diff --cached --quiet
if ($LASTEXITCODE -eq 0) {
    Write-Output "Wiki is already current: https://github.com/$repoName/wiki"
    return
}
if ($LASTEXITCODE -ne 1) { throw 'Could not inspect wiki changes.' }

git -C $wikiClone commit -m 'docs: publish project engineering guide'
if ($LASTEXITCODE -ne 0) { throw 'Wiki commit failed.' }
git -C $wikiClone push
if ($LASTEXITCODE -ne 0) { throw 'Wiki push failed.' }

Write-Output "Published https://github.com/$repoName/wiki"
