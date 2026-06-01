#!/bin/bash
while true; do
  cd /home/z/my-project
  bun next dev -p 3000
  echo "Server crashed, restarting in 3s..." >> /tmp/next-restarts.log
  sleep 3
done
