package com.aerty1.launcher;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.util.Collections;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

// AE RTYI 触屏版安卓壳：用 WebView 加载 assets 内的触屏界面，
// 并通过 JS 桥把界面事件接到原生层。
public class MainActivity extends Activity {

    private static final String TAG = "AERTYI";
    private WebView web;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        // 注册 JS 桥：网页里用 window.AndroidBridge 调用原生方法。
        web.addJavascriptInterface(new Bridge(), "AndroidBridge");

        web.setWebViewClient(new WebViewClient());
        web.loadUrl("file:///android_asset/mobile/index.html");

        setContentView(web);
    }

    // 网页 -> 原生 的事件通道。方法必须带 @JavascriptInterface 才能被 JS 调到。
    private final class Bridge {
        private final Set<String> heldKeys = Collections.newSetFromMap(new ConcurrentHashMap<String, Boolean>());
        private final Set<String> heldMouse = Collections.newSetFromMap(new ConcurrentHashMap<String, Boolean>());

        @JavascriptInterface
        public void keyDown(String name) {
            heldKeys.add(name);
            Log.d(TAG, "keyDown " + name);
            injectKey(name, true);
        }

        @JavascriptInterface
        public void keyUp(String name) {
            heldKeys.remove(name);
            Log.d(TAG, "keyUp " + name);
            injectKey(name, false);
        }

        @JavascriptInterface
        public void mouseDown(String button) {
            heldMouse.add(button);
            Log.d(TAG, "mouseDown " + button);
            injectMouse(button, true);
        }

        @JavascriptInterface
        public void mouseUp(String button) {
            heldMouse.remove(button);
            Log.d(TAG, "mouseUp " + button);
            injectMouse(button, false);
        }

        @JavascriptInterface
        public void look(float dx, float dy) {
            injectLook(dx, dy);
        }

        // ===== 预留注入钩子 =====
        // 后续对接移植版运行时（或无障碍/Shizuku 输入通道）时，
        // 在下面三个方法里把事件转成游戏能识别的输入；当前先记录，不做系统级注入。
        private void injectKey(String name, boolean down) {
            // TODO: 对接运行时键盘输入
        }

        private void injectMouse(String button, boolean down) {
            // TODO: 对接运行时鼠标按键
        }

        private void injectLook(float dx, float dy) {
            // TODO: 对接运行时视角转动
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) {
            web.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
