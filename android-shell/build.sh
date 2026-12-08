#!/usr/bin/env bash
set -e

# 清除格式异常的代理变量
unset HTTP_PROXY HTTPS_PROXY http_proxy https_proxy ALL_PROXY all_proxy PROXY

export JAVA_HOME=/home/user/jdk17/jdk-17.0.20.1+1
export PATH="$JAVA_HOME/bin:$PATH"
export ANDROID_HOME=/home/user/android-sdk
BT="$ANDROID_HOME/build-tools/34.0.0"
AJAR="$ANDROID_HOME/platforms/android-34/android.jar"

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

rm -rf build/gen build/obj build/dex build/base.apk build/aligned.apk
mkdir -p build/gen build/obj build/dex dist assets/mobile

# 从仓库上级 mobile/ 同步触屏界面资源到壳工程 assets
cp ../mobile/* assets/mobile/

echo "[1/6] aapt2 link 资源与清单..."
"$BT/aapt2" link \
  -I "$AJAR" \
  --manifest AndroidManifest.xml \
  -A assets \
  --java build/gen \
  -o build/base.apk

echo "[2/6] javac 编译 Java 源码..."
find build/gen -name 'R.java' > build/sources.txt
echo "src/com/aerty1/launcher/MainActivity.java" >> build/sources.txt
javac -source 17 -target 17 -cp "$AJAR" -d build/obj @build/sources.txt

echo "[3/6] d8 转换 DEX..."
"$BT/d8" --output build/dex --lib "$AJAR" $(find build/obj -name '*.class')

echo "[4/6] 塞入 classes.dex 并对齐..."
( cd build/dex && zip -j ../base.apk classes.dex )
"$BT/zipalign" -f 4 build/base.apk build/aligned.apk

echo "[5/6] 生成调试签名密钥..."
if [ ! -f build/debug.keystore ]; then
  keytool -genkeypair -v -keystore build/debug.keystore -alias androiddebugkey \
    -keyalg RSA -keysize 2048 -validity 10000 \
    -storepass android -keypass android \
    -dname "CN=AE RTYI, OU=Dev, O=AE, L=HN, ST=HN, C=CN" >/dev/null 2>&1
fi

echo "[6/6] 签名 APK..."
"$BT/apksigner" sign \
  --ks build/debug.keystore \
  --ks-pass pass:android \
  --key-pass pass:android \
  --out dist/AE-RTYI-1.0.0.apk \
  build/aligned.apk

echo "=== 验证签名 ==="
"$BT/apksigner" verify --verbose dist/AE-RTYI-1.0.0.apk

echo "=== 产物 ==="
ls -lh dist/AE-RTYI-1.0.0.apk
