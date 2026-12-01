#!/bin/bash
# Runs the script unit tests against a small mock of @minecraft/server (no game needed).
cd "$(dirname "$0")" && rm -rf node_modules && mkdir -p node_modules && cp -r mock/@minecraft node_modules/ && \
  ln -sfn "$PWD/node_modules" ../../TheWilds_BP/scripts/core/node_modules && node txn.test.mjs && node store.test.mjs; c=$?; rm -f ../../TheWilds_BP/scripts/core/node_modules; rm -rf node_modules; exit $c
