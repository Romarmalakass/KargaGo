package com.kargago.app;

import android.Manifest;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.widget.FrameLayout;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;
import java.util.ArrayList;
import java.util.List;

public class MainActivity extends BridgeActivity {
    private static final int KARGAGO_REQ_PERMS = 1042;

    private View statusBarScrim;
    private View navBarScrim;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(OtaUpdaterPlugin.class);
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setVerticalScrollBarEnabled(false);
            getBridge().getWebView().setHorizontalScrollBarEnabled(false);
        }
        setupSystemBarScrimsAndInsets();
        requestAppPermissions();
    }

    private void setupSystemBarScrimsAndInsets() {
        Window window = getWindow();
        WindowCompat.setDecorFitsSystemWindows(window, false);

        View decor = window.getDecorView();
        if (!(decor instanceof ViewGroup)) {
            return;
        }
        ViewGroup decorGroup = (ViewGroup) decor;
        View contentView = findViewById(android.R.id.content);

        statusBarScrim = new View(this);
        statusBarScrim.setBackgroundColor(Color.parseColor("#FF6B00"));
        FrameLayout.LayoutParams topLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            Gravity.TOP
        );
        decorGroup.addView(statusBarScrim, topLp);

        navBarScrim = new View(this);
        navBarScrim.setBackgroundColor(Color.parseColor("#FFFFFF"));
        FrameLayout.LayoutParams botLp = new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            Gravity.BOTTOM
        );
        decorGroup.addView(navBarScrim, botLp);

        WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, decor);
        if (controller != null) {
            controller.setAppearanceLightStatusBars(false);
            controller.setAppearanceLightNavigationBars(true);
        }

        ViewCompat.setOnApplyWindowInsetsListener(decorGroup, (v, insets) -> {
            Insets sys = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            Insets ime = insets.getInsets(WindowInsetsCompat.Type.ime());
            boolean keyboardVisible = insets.isVisible(WindowInsetsCompat.Type.ime());

            if (statusBarScrim != null) {
                ViewGroup.LayoutParams lp = statusBarScrim.getLayoutParams();
                if (lp.height != sys.top) {
                    lp.height = sys.top;
                    statusBarScrim.setLayoutParams(lp);
                }
            }
            if (navBarScrim != null) {
                ViewGroup.LayoutParams lp = navBarScrim.getLayoutParams();
                if (lp.height != sys.bottom) {
                    lp.height = sys.bottom;
                    navBarScrim.setLayoutParams(lp);
                }
            }
            if (contentView != null) {
                int bottomPad = keyboardVisible ? Math.max(sys.bottom, ime.bottom) : sys.bottom;
                contentView.setPadding(sys.left, sys.top, sys.right, bottomPad);
            }

            return new WindowInsetsCompat.Builder(insets)
                .setInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout(), Insets.NONE)
                .setInsets(WindowInsetsCompat.Type.ime(), Insets.NONE)
                .build();
        });

        ViewCompat.requestApplyInsets(decorGroup);
    }

    public void applySystemBarAppearance(String statusHex, boolean lightStatusIcons, String navHex, boolean lightNavIcons) {
        try {
            if (statusBarScrim != null && statusHex != null && !statusHex.isEmpty()) {
                statusBarScrim.setBackgroundColor(Color.parseColor(statusHex));
            }
            if (navBarScrim != null && navHex != null && !navHex.isEmpty()) {
                navBarScrim.setBackgroundColor(Color.parseColor(navHex));
            }
            Window window = getWindow();
            WindowInsetsControllerCompat controller = WindowCompat.getInsetsController(window, window.getDecorView());
            if (controller != null) {
                controller.setAppearanceLightStatusBars(lightStatusIcons);
                controller.setAppearanceLightNavigationBars(lightNavIcons);
            }
        } catch (Exception ignored) {}
    }

    private void requestAppPermissions() {
        List<String> needed = new ArrayList<>();
        String[] base = new String[] {
            Manifest.permission.ACCESS_FINE_LOCATION,
            Manifest.permission.ACCESS_COARSE_LOCATION,
            Manifest.permission.CAMERA
        };
        for (String perm : base) {
            if (ContextCompat.checkSelfPermission(this, perm) != PackageManager.PERMISSION_GRANTED) {
                needed.add(perm);
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS);
            }
        }
        if (!needed.isEmpty()) {
            ActivityCompat.requestPermissions(this, needed.toArray(new String[0]), KARGAGO_REQ_PERMS);
        }
    }
}
