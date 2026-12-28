#!/usr/bin/env bash
# Run optional local AI mode. Requires a locally installed llama-server and the verified Qwen GGUF.
set -euo pipefail
cd "$(dirname "$0")"
: "${LLAMA_SERVER:?Set LLAMA_SERVER to your local llama-server executable}"
: "${QWEN_MODEL:?Set QWEN_MODEL to the official Qwen3-1.7B-Q8_0.gguf}"
MODEL_SHA=061b54daade076b5d3362dac252678d17da8c68f07560be70818cace6590cb1a
printf '%s  %s\n' "$MODEL_SHA" "$QWEN_MODEL" | sha256sum -c -
"$LLAMA_SERVER" --model "$QWEN_MODEL" --alias qwen3-1.7b --host 127.0.0.1 --port 1234 \
  --ctx-size 4096 --parallel 1 --threads 2 --batch-size 128 --ubatch-size 64 --reasoning off &
pid=$!
trap 'kill "$pid" 2>/dev/null || true' EXIT
for n in $(seq 1 90); do
  if curl --noproxy '*' -fsS http://127.0.0.1:1234/health >/dev/null 2>&1; then
    python -B demo.py --port 8765 --advisor-port 1234
    exit
  fi
  kill -0 "$pid" || exit 1
  sleep 1
done
echo "Local model was not ready; run deterministic demo with python -B demo.py instead." >&2
exit 1
