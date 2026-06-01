#!/bin/bash
cd /home/z/my-project
while true; do
  bun next dev -p 3000 2>&1
  sleep 2
done
