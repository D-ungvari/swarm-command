#!/bin/bash
# shot.sh unit:2 out.png [poses] [t] [width] [height]      run it from the root of your worktree
# shot.sh strip unit:11 out.png [attack|walk|turn|death|idle] [frames=10]      film strip with foot slide and reach
# shot.sh strip unit:11,unit:2 out.png                                       attacker against target, real rules and effects
# Renders a contact sheet of a model. Starts and stops its own server; at most three renders run at a time and this waits its turn.
S=${SHOTS:-/tmp/swarm-shots}; mkdir -p "$S"
tool=model-shot; limit=75
[ "$1" = strip ] && { shift; tool=film-strip; limit=180; }
[[ "$1" =~ ^[0-9]+$ ]] && shift   # an old port argument is ignored
[ -e node_modules ] || ln -s "$(git rev-parse --path-format=absolute --git-common-dir)/../node_modules" node_modules
for _ in $(seq 170); do
  for n in 1 2 3; do
    exec 9>$S/render$n.lock
    if flock -n 9; then
      port=$((3300 + n))
      ./node_modules/.bin/vite --port $port --strictPort --host localhost --no-open --logLevel error >$S/render$n.log 2>&1 9>&- &
      server=$!
      trap 'kill $server 2>/dev/null' EXIT
      for _ in $(seq 60); do curl -s -o /dev/null http://localhost:$port/swarm-command/model-viewer.html && break; sleep 0.25; done
      VIEWER_URL=http://localhost:$port/swarm-command/model-viewer.html timeout $limit node tools/$tool.mjs "$@" 9>&-
      code=$?
      kill $server 2>/dev/null; wait $server 2>/dev/null
      exit $code
    fi
  done
  sleep 0.3
done
echo "All render slots were busy; run the same command again."; exit 3
