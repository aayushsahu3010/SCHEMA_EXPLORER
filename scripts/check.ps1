foreach ($task in 'typecheck','lint','test','build') {
 npm.cmd run $task
 if ($LASTEXITCODE) {exit 1}
}
git add .
git -c user.name=Codex -c user.email=codex@localhost commit -qm $args[0]
