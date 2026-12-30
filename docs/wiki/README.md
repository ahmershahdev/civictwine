# Wiki publication

The [GitHub wiki](https://github.com/ahmershahdev/civictwine/wiki) mirrors reviewed changes from the main branch. After merging documentation changes, run these commands from the repository root with an authenticated GitHub CLI.

```powershell
.\scripts\publish-wiki.ps1
.\scripts\publish-wiki.ps1 -Push
```

The first command prepares a reviewable temporary wiki clone. The second publishes current canonical documentation and sidebar. Unrelated wiki pages remain untouched. Update and republish pages as milestones close.

For an approved preview of a pushed revision under review, use
`./scripts/publish-wiki.ps1 -Revision (git rev-parse HEAD)`. Check the
generated pages and links before adding `-Push`. The wiki labels that
revision and links to its documentation and evidence. Republish from
the default branch after merge.
