# source this before running scripts/smoke_test.mjs on OCI-ARM01 (no root needed)
export FONTCONFIG_FILE=/var/lib/orca-sdlc/nihontabi-browser-env/fonts.conf
export LD_LIBRARY_PATH=/var/lib/orca-sdlc/nihontabi-browser-env/libs/usr/lib/aarch64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}
export CHROME_PATH=/var/lib/orca-sdlc/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux-arm64/chrome-headless-shell
export PYTHONIOENCODING=utf-8
# repo needs:  npm i puppeteer-core playwright --no-save   (ONE command: installing them separately prunes the other)
export PATH=/var/lib/orca-sdlc/gcloud-install/google-cloud-sdk/bin:$PATH   # gcloud for tools/mobile_checks/cleanup_local.mjs (owner runs: gcloud auth login --no-launch-browser)
export PATH=/var/lib/orca-sdlc/nihontabi-browser-env/venv/bin:$PATH   # python with Pillow
export PATH=/var/lib/orca-sdlc/nihontabi-browser-env/bin:$PATH   # nt-* helper commands
