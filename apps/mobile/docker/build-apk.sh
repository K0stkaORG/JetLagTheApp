#!/usr/bin/env bash
set -euo pipefail

export CI=true
export EXPO_NO_TELEMETRY=1
BUILD_TYPE="${BUILD_TYPE:-dev}"
PREBUILD="${PREBUILD:-1}"
BUILD_AAB="${BUILD_AAB:-0}"
PNPM_FROZEN_LOCKFILE="${PNPM_FROZEN_LOCKFILE:-1}"
EXTRA_GRADLE_ARGS="${EXTRA_GRADLE_ARGS:-}"
REPO_CACHE_ROOT="/repo/.cache"

if [[ -z "${JAVA_HOME:-}" ]]; then
  export JAVA_HOME="/usr/lib/jvm/java-17-openjdk-amd64"
  export PATH="${JAVA_HOME}/bin:${PATH}"
fi

# Use a fixed in-container path for the Gradle cache.
export GRADLE_USER_HOME="/root/.gradle"
export PNPM_STORE_PATH="${REPO_CACHE_ROOT}/pnpm-store"
mkdir -p "${GRADLE_USER_HOME}" "${PNPM_STORE_PATH}"

cat <<'INFO'
Signing note: release builds require upload signing credentials.
Configure android/keystore.properties (recommended) or JETLAG_UPLOAD_* environment variables.
Google Play App Signing still requires your uploaded AAB to be signed with an upload key.
INFO

if [[ "${BUILD_TYPE}" == "prod" || "${BUILD_TYPE}" == "release" ]]; then
  GRADLE_TASKS=("assembleRelease")
  AAB_TASK=bundleRelease
  APK_GLOB="app-*-release.apk"
  AAB_GLOB="*.aab"
  APK_LABEL="release"
  AAB_LABEL="release"
  EXPECT_BUNDLE=1
  export NODE_ENV=production
else
  GRADLE_TASKS=("assembleDebug" "-PreactNativeArchitectures=arm64-v8a")
  AAB_TASK=bundleDebug
  APK_GLOB="app-*-debug.apk"
  AAB_GLOB="*.aab"
  APK_LABEL="debug"
  AAB_LABEL="debug"
  EXPECT_BUNDLE=0
  export NODE_ENV=development
fi
if [[ "${BUILD_AAB}" == "1" ]]; then
  GRADLE_TASKS+=("${AAB_TASK}")
fi

echo "Build type: ${BUILD_TYPE}"

if [[ ! -d "/repo/apps/mobile" ]]; then
  echo "Expected repo at /repo with apps/mobile" >&2
  exit 1
fi

mkdir -p /output

workspace=/build-workspace
native_cache=
# Keep native intermediates on Linux filesystems with symlink and file-lock support.
case "$(stat -f -c %T "${GRADLE_USER_HOME}")" in
  ext2/ext3|xfs|btrfs|zfs)
    if [[ "${PREBUILD}" == "1" && "${PNPM_FROZEN_LOCKFILE}" == "1" ]]; then
      native_cache="${GRADLE_USER_HOME}/jetlag-native-${APK_LABEL}"
      mkdir -p "${native_cache}"
      exec 9>"${native_cache}/lock"
      flock 9
      workspace="${native_cache}/workspace"
    fi
    ;;
esac

if [[ -n "${native_cache}" ]]; then
  native_key=$(
    cd /repo
    {
      sha256sum package.json pnpm-lock.yaml pnpm-workspace.yaml packages/shared-types/package.json "$0"
      find apps/mobile -type d \( -name node_modules -o -name .expo -o -name .gradle-cache -o -name .cache \
        -o -name ios -o -name output -o -path apps/mobile/src -o -path apps/mobile/tests \
        -o -name build -o -name .gradle -o -name .cxx \) -prune -o -type f -print0 |
        sort -z | xargs -0 -r sha256sum
      find "${ANDROID_HOME}" -name source.properties -type f -print0 |
        sort -z | xargs -0 -r sha256sum
      node --version
      java -version 2>&1
    } | sha256sum | cut -d ' ' -f 1
  )
  if [[ "$(cat "${native_cache}/key" 2>/dev/null || true)" != "${native_key}" || ! -f "${workspace}/apps/mobile/android/gradlew" ]]; then
    rm -f "${native_cache}/key"
    rm -rf -- "${workspace}"
  fi
fi

echo "Syncing repository into build workspace..."
mkdir -p "${workspace}/apps/mobile" "${workspace}/packages/shared-types"
RSYNC_EXCLUDES=(
  --exclude='node_modules'
  --exclude='.git'
  --exclude='.cache'
  --exclude='.expo'
  --exclude='.gradle'
  --exclude='**/android/build'
  --exclude='**/android/app/build'
  --exclude='**/build'
  --exclude='**/dist'
  --exclude='output'
  --exclude='.gradle-cache'
)

rsync -a "${RSYNC_EXCLUDES[@]}" \
  /repo/package.json /repo/pnpm-lock.yaml /repo/pnpm-workspace.yaml /repo/tsconfig.base.json \
  "${workspace}/"
mobile_excludes=()
if [[ -n "${native_cache}" && -f "${native_cache}/key" ]]; then
  mobile_excludes=(--exclude='/android/' --exclude='/ios/')
fi
rsync -a --checksum --delete "${RSYNC_EXCLUDES[@]}" "${mobile_excludes[@]}" /repo/apps/mobile/ "${workspace}/apps/mobile/"
rsync -a --checksum --delete "${RSYNC_EXCLUDES[@]}" /repo/packages/shared-types/ "${workspace}/packages/shared-types/"
cd "${workspace}"

corepack enable >/dev/null 2>&1 || true
pnpm --version
echo "Installing dependencies (this may take a few minutes)..."
if [[ "${PNPM_FROZEN_LOCKFILE}" == "1" ]]; then
  pnpm install --frozen-lockfile --prefer-offline --store-dir "${PNPM_STORE_PATH}"
else
  pnpm install --prefer-offline --store-dir "${PNPM_STORE_PATH}"
fi

pushd "${workspace}/apps/mobile" >/dev/null
  if [[ "${PREBUILD}" == "1" ]]; then
    if [[ -n "${native_cache}" && -f "${native_cache}/key" ]]; then
      echo "Reusing generated Android project and native build workspace"
    else
      pnpm run prebuild -- --clean
      if [[ -n "${native_cache}" ]]; then
        printf '%s\n' "${native_key}" > "${native_cache}/key"
      fi
    fi
  fi

  pushd android >/dev/null
    sed -i 's/\r$//' ./gradlew
    chmod +x ./gradlew
    ./gradlew "${GRADLE_TASKS[@]}" ${EXTRA_GRADLE_ARGS} --build-cache --no-daemon --console=plain
  popd >/dev/null

  if [[ "${EXPECT_BUNDLE}" == "1" ]]; then
    BUNDLE_PATH=$(find android/app -path '*/release/*' -name 'index.android.bundle' | head -n 1)
    if [[ -z "${BUNDLE_PATH}" ]]; then
      echo "Release JS bundle not found. Ensure Expo export:embed ran during the build." >&2
      exit 1
    fi
    echo "Found release JS bundle at ${BUNDLE_PATH}"
  fi

  APK_PATH=$(find android/app/build/outputs/apk -type f -name "app-${APK_LABEL}.apk" | head -n 1)
  if [[ -z "${APK_PATH}" ]]; then
    APK_PATH=$(find android/app/build/outputs/apk -type f -name "${APK_GLOB}" | head -n 1)
  fi
  if [[ -z "${APK_PATH}" ]]; then
    APK_PATH=$(find android/app/build/outputs/apk -type f -name "*.apk" | head -n 1)
  fi

  if [[ -z "${APK_PATH}" ]]; then
    echo "APK not found. Available outputs:" >&2
    find android/app/build/outputs -maxdepth 5 -type f | sed 's#^#- #' >&2
    exit 1
  fi
  if [[ "${BUILD_AAB}" == "1" ]]; then
    AAB_PATH=$(find android/app/build/outputs/bundle -type f -name "app-${AAB_LABEL}.aab" -print -quit)
    if [[ -z "${AAB_PATH}" ]]; then
      AAB_PATH=$(find android/app/build/outputs/bundle -type f -name "${AAB_GLOB}" -print -quit)
    fi
    if [[ -z "${AAB_PATH}" ]]; then
      echo "AAB not found" >&2
      exit 1
    fi
    cp "${AAB_PATH}" "/output/app-${AAB_LABEL}.aab"
    echo "AAB copied to /output/app-${AAB_LABEL}.aab"
  fi

  cp "${APK_PATH}" "/output/app-${APK_LABEL}.apk"
  echo "APK copied to /output/app-${APK_LABEL}.apk"

popd >/dev/null
