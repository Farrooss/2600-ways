package io.github.farrooss.w2600;

import android.os.Build;
import android.os.Bundle;
import android.view.Window;
import android.webkit.WebView;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

// The Android app's activity, copied over Capacitor's generated one by the Build workflow.
// Full screen: no status bar or navigation bar (a swipe from the edge shows them for a moment,
// then they hide again), and the game also draws beside a camera notch. The W2600 plugin lets the
// page close the app after "Quit 2600 Ways?" (src/main.js), and the system back gesture goes to the
// page as the 'w2600back' event (it acts like Esc) instead of closing the app. The web view gets the
// keyboard focus at once (so a controller works from the first press) and may play sound before
// the first touch (the title music starts by itself). GPL-3.0-or-later.
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(QuitPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = w.getAttributes();
            lp.layoutInDisplayCutoutMode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                ? WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
                : WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            w.setAttributes(lp);
        }
        hideBars();
        WebView web = bridge != null ? bridge.getWebView() : null;
        if (web != null) {
            // music may start when the app opens, without a touch first
            web.getSettings().setMediaPlaybackRequiresUserGesture(false);
            web.setFocusable(true);
            web.setFocusableInTouchMode(true);
        }
        focusGame();
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (bridge != null) bridge.triggerWindowJSEvent("w2600back");
            }
        });
    }

    @Override
    public void onResume() {
        super.onResume();
        hideBars();
        focusGame();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) { hideBars(); focusGame(); }
    }

    // A controller's buttons only reach the page while the web view has the keyboard focus. Without
    // this, A did nothing on a fresh start until a d-pad press happened to move the focus into it.
    private void focusGame() {
        WebView web = bridge != null ? bridge.getWebView() : null;
        if (web != null) web.post(() -> web.requestFocus());
    }

    private void hideBars() {
        Window w = getWindow();
        WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, w.getDecorView());
        c.setSystemBarsBehavior(WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        c.hide(WindowInsetsCompat.Type.systemBars());
    }

    // window.Capacitor.nativePromise('W2600', 'quit') closes the app.
    @CapacitorPlugin(name = "W2600")
    public static class QuitPlugin extends Plugin {
        @PluginMethod
        public void quit(PluginCall call) {
            call.resolve();
            getActivity().runOnUiThread(() -> getActivity().finishAndRemoveTask());
        }
    }
}
